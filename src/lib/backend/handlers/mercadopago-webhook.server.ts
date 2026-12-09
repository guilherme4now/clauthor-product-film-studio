import { createServiceClient } from "../clients.server";
import { SINGLE_ALBUM_OFFER, TOKENS_PER_ALBUM_PHOTO } from "@/lib/billing/pricing-catalog";
import { invalidateSubscriptionStatusCache } from "@/lib/ai/usage-guard.server";
import {
  normalizeMercadoPagoStatus,
  upsertPaymentLedgerRecord,
} from "@/lib/billing/payments-ledger.server";
import { pushAdminNotification } from "@/lib/admin/admin-notifications.server";

type MercadoPagoPayment = {
  id?: number | string;
  status?: string;
  status_detail?: string;
  transaction_amount?: number;
  installments?: number;
  payment_method_id?: string;
  payment_type_id?: string;
  external_reference?: string;
  payer?: {
    email?: string;
    first_name?: string;
    last_name?: string;
  };
  transaction_details?: {
    total_paid_amount?: number;
    installment_amount?: number;
  };
  metadata?: {
    user_id?: string;
    album_id?: string;
    posts_count?: number | string;
    offer_id?: string;
  };
};

/**
 * Receives Mercado Pago payment webhooks (Pix and Credit Card), re-verifies directly
 * against Mercado Pago's official API, records ALL statuses in the Admin payments ledger,
 * enforces idempotency via `subscription_events`, and unlocks the 15-post album on approval.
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

  const extParts = typeof payment.external_reference === "string" ? payment.external_reference.split(":") : [];
  const userId = payment.metadata?.user_id || extParts[0] || "";
  const albumId = payment.metadata?.album_id || extParts[1] || "album-natal-produtos";
  if (!userId) {
    return Response.json({ received: true, skipped: true }, { status: 200 });
  }

  const admin = createServiceClient();
  const normalizedStatus = normalizeMercadoPagoStatus(payment.status);
  const amountBrl = Number(payment.transaction_amount ?? SINGLE_ALBUM_OFFER.priceBrl) || SINGLE_ALBUM_OFFER.priceBrl;
  const totalPaidBrl = Number(payment.transaction_details?.total_paid_amount ?? amountBrl) || amountBrl;
  const installments = Math.max(1, Number(payment.installments ?? 1) || 1);
  const installmentAmountBrl =
    Number(payment.transaction_details?.installment_amount ?? totalPaidBrl / installments) ||
    Number((totalPaidBrl / installments).toFixed(2));
  const methodLabel =
    payment.payment_method_id === "pix"
      ? "Pix"
      : payment.payment_type_id === "credit_card"
        ? `Cartão (${(payment.payment_method_id || "crédito").toUpperCase()})`
        : payment.payment_method_id || "Mercado Pago";

  const { data: profileInfo } = await admin
    .from("company_profiles")
    .select("full_name, tokens_limit, tokens_used")
    .eq("id", userId)
    .maybeSingle();

  const payerName =
    (profileInfo as { full_name?: string | null } | null)?.full_name?.trim() ||
    [payment.payer?.first_name, payment.payer?.last_name].filter(Boolean).join(" ").trim() ||
    undefined;

  // Always record payment status in Admin Payments Ledger (approved, pending, in_process, rejected, cancelled, refunded)
  await upsertPaymentLedgerRecord({
    provider: "mercadopago",
    externalId: String(payment.id ?? paymentId),
    userId,
    userName: payerName,
    userEmail: payment.payer?.email,
    albumId,
    amountBrl,
    totalPaidBrl,
    paymentMethod: methodLabel,
    installments,
    installmentAmountBrl,
    status: normalizedStatus,
    statusDetail: payment.status_detail,
    historyDetail: `Webhook Mercado Pago: ${payment.status ?? normalizedStatus}${payment.status_detail ? ` (${payment.status_detail})` : ""}`,
  });

  if (normalizedStatus === "rejected" || normalizedStatus === "cancelled" || normalizedStatus === "refunded") {
    await pushAdminNotification({
      category: "payment_failure",
      severity: "error",
      userId,
      userEmail: payment.payer?.email,
      feature: "Mercado Pago Checkout",
      message: `Pagamento ${paymentId} (${methodLabel}) ficou com status "${normalizedStatus}"${payment.status_detail ? ` — ${payment.status_detail}` : ""}.`,
      errorCode: payment.status_detail || normalizedStatus,
    });
  }

  if (normalizedStatus !== "approved") {
    return Response.json({ received: true, status: normalizedStatus }, { status: 200 });
  }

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

  const baseTokens = Math.max(
    Number((profileInfo as { tokens_limit?: number } | null)?.tokens_limit ?? 0),
    Number((profileInfo as { tokens_used?: number } | null)?.tokens_used ?? 0),
  );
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
    detail: `Pagamento aprovado (${methodLabel} · ${installments}x · R$ ${totalPaidBrl.toFixed(2)} · ${detailKey}): +${postsCount} fotos limpas (${tokensToCredit.toLocaleString("pt-BR")} tokens).`,
  });

  return Response.json({ received: true, credited: true, postsCount }, { status: 200 });
}
