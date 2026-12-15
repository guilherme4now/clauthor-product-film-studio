import { createServiceClient } from "../clients.server";
import { invalidateSubscriptionStatusCache } from "@/lib/ai/usage-guard.server";
import { upsertPaymentLedgerRecord } from "@/lib/billing/payments-ledger.server";

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyStripeSignature(rawBody: string, signatureHeader: string | null, webhookSecret: string): Promise<boolean> {
  if (!signatureHeader || !webhookSecret) return false;
  const parts = signatureHeader.split(",").map((p) => p.trim());
  let timestamp = "";
  const signatures: string[] = [];
  for (const part of parts) {
    const [k, v] = part.split("=");
    if (k === "t" && v) timestamp = v;
    if (k === "v1" && v) signatures.push(v);
  }
  if (!timestamp || signatures.length === 0) return false;

  // Replay attack protection: reject signatures older than 5 minutes
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false;
  }

  const expected = await hmacSha256Hex(webhookSecret, `${timestamp}.${rawBody}`);
  return signatures.some((sig) => safeEqual(sig, expected));
}

async function loadStripeWebhookSecret(): Promise<string | null> {
  const envSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (envSecret) return envSecret;
  try {
    const admin = createServiceClient();
    const { data } = await admin
      .from("api_keys_config")
      .select("config_data")
      .eq("id", "stripe")
      .maybeSingle();
    const cfg = (data?.config_data ?? {}) as Record<string, unknown>;
    const dbSecret = typeof cfg.webhook_secret === "string" ? cfg.webhook_secret.trim() : "";
    return dbSecret || null;
  } catch (err) {
    console.error("[stripe-webhook] failed to load webhook secret", err);
    return null;
  }
}

type StripeCheckoutSession = {
  id: string;
  payment_status?: string;
  customer?: string;
  metadata?: {
    user_id?: string;
    pack_id?: string;
    plan_id?: string;
    tokens?: string;
    credits?: string;
    squad_id?: string;
    squad_name?: string;
    kind?: string;
  };
};

type StripeEvent = {
  id: string;
  type: string;
  data?: { object?: Record<string, unknown> };
};

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const signatureHeader = req.headers.get("stripe-signature");
  if (!signatureHeader) {
    return Response.json({ error: "Missing Stripe signature" }, { status: 400 });
  }

  const webhookSecret = await loadStripeWebhookSecret();
  if (!webhookSecret) {
    return Response.json({ error: "Stripe webhook secret not configured" }, { status: 503 });
  }

  const rawBody = await req.text();
  if (rawBody.length > 512_000) {
    return Response.json({ error: "Payload too large" }, { status: 413 });
  }

  const sigValid = await verifyStripeSignature(rawBody, signatureHeader, webhookSecret);
  if (!sigValid) {
    return Response.json({ error: "Invalid Stripe signature" }, { status: 401 });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return Response.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const admin = createServiceClient();

  if (event.type === "checkout.session.completed") {
    const session = (event.data?.object ?? {}) as unknown as StripeCheckoutSession;
    if (session.payment_status !== "paid" || !session.id || !session.metadata?.user_id) {
      return Response.json({ received: true, skipped: true }, { status: 200 });
    }

    const userId = session.metadata.user_id;
    const kind = session.metadata.kind;
    const rawSessionObj = (event.data?.object ?? {}) as Record<string, unknown>;
    const amountTotalCents = Number(rawSessionObj.amount_total ?? 0);
    const amountBrl = Number.isFinite(amountTotalCents) && amountTotalCents > 0 ? amountTotalCents / 100 : 0;
    const customerEmail =
      typeof (rawSessionObj.customer_details as { email?: string } | undefined)?.email === "string"
        ? (rawSessionObj.customer_details as { email?: string }).email
        : undefined;

    await upsertPaymentLedgerRecord({
      provider: "stripe",
      externalId: session.id,
      userId,
      userEmail: customerEmail,
      albumId: session.metadata.plan_id || session.metadata.pack_id || session.metadata.squad_id || kind,
      amountBrl,
      totalPaidBrl: amountBrl,
      paymentMethod: "Cartão (Stripe)",
      installments: 1,
      status: "approved",
      historyDetail: `Stripe checkout.session.completed (${kind || "plan"})`,
    });

    // 1. Video Credits Pack
    if (kind === "video_credits") {
      const creditsToAdd = Number(session.metadata.credits ?? 0);
      if (Number.isFinite(creditsToAdd) && creditsToAdd > 0) {
        const { data: existing } = await admin
          .from("subscription_events")
          .select("id")
          .eq("event", "stripe_video_credits_purchase")
          .eq("detail", session.id)
          .maybeSingle();
        if (!existing) {
          const { data: profile } = await admin
            .from("company_profiles")
            .select("credits")
            .eq("id", userId)
            .single();
          const nextCredits = Number(profile?.credits ?? 0) + creditsToAdd;
          await admin.from("company_profiles").update({ credits: nextCredits }).eq("id", userId);
          await admin.from("subscription_events").insert({
            profile_id: userId,
            actor_id: userId,
            event: "stripe_video_credits_purchase",
            detail: session.id,
          });
        }
      }
      return Response.json({ received: true }, { status: 200 });
    }

    // 2. Team Upgrade Subscription
    if (kind === "team_upgrade" && session.metadata.squad_id) {
      const squadId = session.metadata.squad_id;
      const squadName = session.metadata.squad_name || squadId;
      const { data: existing } = await admin
        .from("subscription_events")
        .select("id")
        .eq("event", "stripe_team_upgrade")
        .eq("detail", session.id)
        .maybeSingle();
      if (!existing) {
        await admin.from("user_squad_subscriptions").upsert(
          {
            user_id: userId,
            squad_id: squadId,
            squad_name: squadName,
            status: "active",
            plan: "paid",
          },
          { onConflict: "user_id,squad_id" },
        );
        await admin.from("subscription_events").insert({
          profile_id: userId,
          actor_id: userId,
          event: "stripe_team_upgrade",
          detail: session.id,
        });
      }
      return Response.json({ received: true }, { status: 200 });
    }

    // 2.5. SaaS Plan Upgrade Subscription (idempotent + credits included + preserves extra purchased tokens)
    if (kind === "plan_upgrade" && session.metadata.plan_id) {
      const planId = session.metadata.plan_id;
      const planLimits: Record<string, { tokens: number; credits: number }> = {
        essential: { tokens: 1_000_000, credits: 3 },
        scale: { tokens: 3_000_000, credits: 9 },
        enterprise: { tokens: 10_000_000, credits: 25 },
      };
      const planSpec = planLimits[planId] ?? { tokens: 1_000_000, credits: 3 };
      const { data: existing } = await admin
        .from("subscription_events")
        .select("id")
        .eq("event", "stripe_plan_upgrade")
        .eq("detail", session.id)
        .maybeSingle();
      if (!existing) {
        const { data: profile } = await admin
          .from("company_profiles")
          .select("tokens_limit, tokens_used, credits")
          .eq("id", userId)
          .single();
        const baseTokens = Math.max(Number(profile?.tokens_limit ?? 0), Number(profile?.tokens_used ?? 0));
        const nextLimit = baseTokens + planSpec.tokens;
        const nextCredits = Number(profile?.credits ?? 0) + planSpec.credits;
        await admin
          .from("company_profiles")
          .update({
            plan: planId,
            tokens_limit: nextLimit,
            credits: nextCredits,
            subscription_status: "active",
            payment_provider: "stripe",
            cycle_started_at: new Date().toISOString(),
            ...(session.customer ? { payment_customer_id: session.customer } : {}),
          })
          .eq("id", userId);
        invalidateSubscriptionStatusCache(userId);
        await admin.from("subscription_events").insert({
          profile_id: userId,
          actor_id: userId,
          event: "stripe_plan_upgrade",
          detail: session.id,
        });
        await admin.from("subscription_events").insert({
          profile_id: userId,
          actor_id: userId,
          event: "plan_changed",
          detail: `Plano atualizado para ${planId} via Stripe (+${planSpec.credits} créditos de vídeo · ${session.id}).`,
        });
      }
      return Response.json({ received: true }, { status: 200 });
    }

    // 3. Token Pack Purchase
    const tokensToAdd = Number(session.metadata.tokens ?? 0);
    if (Number.isFinite(tokensToAdd) && tokensToAdd > 0) {
      const { data: existing } = await admin
        .from("subscription_events")
        .select("id")
        .eq("event", "stripe_token_purchase")
        .eq("detail", session.id)
        .maybeSingle();
      if (!existing) {
        const { data: profile } = await admin
          .from("company_profiles")
          .select("tokens_limit, tokens_used")
          .eq("id", userId)
          .single();
        const baseTokens = Math.max(Number(profile?.tokens_limit ?? 0), Number(profile?.tokens_used ?? 0));
        const nextLimit = baseTokens + tokensToAdd;
        await admin.from("company_profiles").update({ tokens_limit: nextLimit, subscription_status: "active" }).eq("id", userId);
        invalidateSubscriptionStatusCache(userId);
        await admin.from("subscription_events").insert({
          profile_id: userId,
          actor_id: userId,
          event: "stripe_token_purchase",
          detail: session.id,
        });
      }
    }

    return Response.json({ received: true }, { status: 200 });
  }

  if (
    event.type === "customer.subscription.deleted" ||
    event.type === "invoice.payment_failed" ||
    event.type === "invoice.paid"
  ) {
    const obj = (event.data?.object ?? {}) as Record<string, unknown>;
    const customerId = typeof obj.customer === "string" ? obj.customer : null;
    if (customerId) {
      const nextStatus =
        event.type === "customer.subscription.deleted"
          ? "canceled"
          : event.type === "invoice.payment_failed"
          ? "past_due"
          : "active";
      const { data: updatedProfiles } = await admin
        .from("company_profiles")
        .update({ subscription_status: nextStatus })
        .eq("payment_customer_id", customerId)
        .select("id, plan, tokens_limit, tokens_used, credits");

      if (Array.isArray(updatedProfiles) && updatedProfiles.length > 0) {
        const planLimits: Record<string, { tokens: number; credits: number }> = {
          essential: { tokens: 1_000_000, credits: 3 },
          scale: { tokens: 3_000_000, credits: 9 },
          enterprise: { tokens: 10_000_000, credits: 25 },
        };
        const isRecurringRenewal =
          event.type === "invoice.paid" &&
          obj.billing_reason === "subscription_cycle" &&
          typeof obj.id === "string" &&
          obj.id.length > 0;

        for (const row of updatedProfiles as Array<{
          id?: string;
          plan?: string | null;
          tokens_limit?: number | null;
          tokens_used?: number | null;
          credits?: number | null;
        }>) {
          if (!row.id) continue;
          if (isRecurringRenewal) {
            const invoiceId = String(obj.id);
            const planSpec = planLimits[String(row.plan ?? "").toLowerCase()];
            if (planSpec) {
              const { error: evErr } = await admin.from("subscription_events").insert({
                profile_id: row.id,
                actor_id: row.id,
                event: "stripe_plan_renewal",
                detail: invoiceId,
              });
              if (!evErr) {
                const baseTokens = Math.max(Number(row.tokens_limit ?? 0), Number(row.tokens_used ?? 0));
                await admin
                  .from("company_profiles")
                  .update({
                    tokens_limit: baseTokens + planSpec.tokens,
                    credits: Number(row.credits ?? 0) + planSpec.credits,
                    cycle_started_at: new Date().toISOString(),
                  })
                  .eq("id", row.id);
              }
            }
          }
          invalidateSubscriptionStatusCache(row.id);
        }
      } else {
        invalidateSubscriptionStatusCache();
      }
    }
    return Response.json({ received: true }, { status: 200 });
  }

  return Response.json({ received: true }, { status: 200 });
}
