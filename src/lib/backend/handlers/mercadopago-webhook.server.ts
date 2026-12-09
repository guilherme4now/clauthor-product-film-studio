import { createServiceClient } from "../clients.server";
import { SINGLE_ALBUM_OFFER, TOKENS_PER_ALBUM_PHOTO } from "@/lib/billing/pricing-catalog";
import { invalidateSubscriptionStatusCache } from "@/lib/ai/usage-guard.server";

type MercadoPagoPayment = {
  id?: number | string;
  status?: string;
  transaction_amount?: number;
  metadata?: {
    user_id?: string;
    album_id?: string;
    posts_count?: number | string;
    offer_id?: string;
  };
};

/**
 * Receives Mercado Pago Pix payment webhooks, re-verifies the payment directly
 * against Mercado Pago's official API (never trusting unverified webhook payloads),
 * enforces idempotency via `subscription_events`, and unlocks the 15-post album
 * + clean image access automatically.
 */
export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  let mpToken =
    process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim() ||
    process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() ||
    "";

  if (!mpToken) {
    try {
      const adminClient = createServiceClient();
      const { data: cfgRow } = await adminClient
        .from("api_keys_config")
        .select("config_data")
        .eq("id", "mercado_pago")
        .maybeSingle();
      const cfg = (cfgRow?.config_data ?? {}) as Record<string, unknown>;
      if (typeof cfg.access_token === "string" && cfg.access_token.trim()) {
        mpToken = cfg.access_token.trim();
      }
    } catch {
      // ignore
    }
  }

  if (!mpToken) {
    return Response.json({ error: "Mercado Pago token not configured" }, { status: 503 });
  }

  const url = new URL(req.url);
  const body = (await req.json().catch(() => ({}))) as {
    type?: string;
    topic?: string;
    data?: { id?: string | number };
  };

  const eventType = body.type || body.topic || url.searchParams.get("topic") || "";
  const paymentId = String(body.data?.id || url.searchParams.get("data.id") || url.searchParams.get("id") || "").trim();

  if (!paymentId || (eventType && eventType !== "payment")) {
    return Response.json({ received: true, skipped: true }, { status: 200 });
  }

  // Always re-verify payment state directly with Mercado Pago API
  let payment: MercadoPagoPayment;
  try {
    const verifyRes = await fetch(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,
      {
        headers: { Authorization: `Bearer ${mpToken}` },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!verifyRes.ok) {
      return Response.json({ error: "Unable to verify payment with Mercado Pago" }, { status: 502 });
    }
    payment = (await verifyRes.json()) as MercadoPagoPayment;
  } catch {
    return Response.json({ error: "Network error verifying Mercado Pago payment" }, { status: 502 });
  }

  if (payment.status !== "approved") {
    return Response.json({ received: true, status: payment.status ?? "pending" }, { status: 200 });
  }

  const userId = payment.metadata?.user_id;
  if (!userId) {
    return Response.json({ received: true, skipped: true }, { status: 200 });
  }

  const admin = createServiceClient();
  const detailKey = `mp:${paymentId}`;

  // Strict idempotency check
  const { data: existing } = await admin
    .from("subscription_events")
    .select("id")
    .eq("event", "mercadopago_pix_album_paid")
    .eq("detail", detailKey)
    .maybeSingle();

  if (existing) {
    return Response.json({ received: true, duplicate: true }, { status: 200 });
  }

  const postsCount = Math.max(
    SINGLE_ALBUM_OFFER.postsCount,
    Number(payment.metadata?.posts_count ?? SINGLE_ALBUM_OFFER.postsCount) || SINGLE_ALBUM_OFFER.postsCount,
  );
  const tokensToCredit = postsCount * TOKENS_PER_ALBUM_PHOTO;

  const { data: profile } = await admin
    .from("company_profiles")
    .select("tokens_limit, tokens_used")
    .eq("id", userId)
    .maybeSingle();

  const baseTokens = Math.max(Number(profile?.tokens_limit ?? 0), Number(profile?.tokens_used ?? 0));
  const nextLimit = baseTokens + tokensToCredit;

  await admin
    .from("company_profiles")
    .update({
      tokens_limit: nextLimit,
      subscription_status: "active",
      payment_provider: "mercadopago",
    })
    .eq("id", userId);
  invalidateSubscriptionStatusCache(userId);

  await admin.from("subscription_events").insert({
    profile_id: userId,
    actor_id: userId,
    event: "mercadopago_pix_album_paid",
    detail: detailKey,
  });

  await admin.from("audit_logs").insert({
    profile_id: userId,
    actor_id: userId,
    event: "mercadopago_pix_album_paid",
    detail: `Pix aprovado (${detailKey}): +${postsCount} fotos limpas (${tokensToCredit.toLocaleString("pt-BR")} tokens) liberadas automaticamente.`,
  });

  return Response.json({ received: true, credited: true, postsCount }, { status: 200 });
}
