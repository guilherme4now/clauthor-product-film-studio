import { verifiedAlbumPayment, isPaymentAfterCutover } from '@/lib/billing/payment-integrity';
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
  transaction_amount_refunded?: number;
  currency_id?: string;
  date_approved?: string;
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
    amount_brl?: number;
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

  // Store purchases (tokens, video credits, plans via Pix/Checkout Pro or card subscription)
  try {
    const store = await import("@/lib/billing/mp-store.server");
    if (eventType === "subscription_preapproval" && /^[A-Za-z0-9]+$/.test(paymentId)) {
      await store.syncMpStoreSubscription(paymentId);
      return Response.json({ received: true }, { status: 200 });
    }
    if (eventType === "subscription_authorized_payment" && /^\d+$/.test(paymentId)) {
      const { ok, status, json } = await store.mpFetch<{ preapproval_id?: string; status?: string }>(mpToken, `authorized_payments/${paymentId}`);
      if (!ok) return Response.json({ error: "retry" }, { status: status === 404 ? 500 : 502 });
      if (json.preapproval_id) {
        await store.syncMpStoreSubscription(json.preapproval_id, undefined, paymentId);
      }
      return Response.json({ received: true }, { status: 200 });
    }
    if ((!eventType || eventType === "payment") && /^\d+$/.test(paymentId)) {
      const res = await store.confirmMpStorePayment(paymentId);
      if (res.handled) return Response.json({ received: true, status: res.status }, { status: 200 });
    }
  } catch {
    return Response.json({ error: "Store payment processing failed" }, { status: 500 });
  }

  if (!/^\d+$/.test(paymentId) || (eventType && eventType !== "payment")) {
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

  if (payment.external_reference?.startsWith('album15|')) {
    try {
      const {confirmAlbumDeliveryPayment}=await import('@/lib/studio/album-delivery.server');
      const result=await confirmAlbumDeliveryPayment(payment as unknown as Record<string,unknown>);
      return Response.json({received:true,...result},{status:200});
    } catch {
      return Response.json({error:'Album confirmation requires retry'},{status:500});
    }
  }

  const extParts = typeof payment.external_reference === "string" ? payment.external_reference.split(":") : [];
  const userId = payment.metadata?.user_id || extParts[0] || "";
  const albumId = payment.metadata?.album_id || extParts[1] || '';
  if (!userId) {
    return Response.json({ received: true, skipped: true }, { status: 200 });
  }

  const admin = createServiceClient();
  const normalizedStatus = normalizeMercadoPagoStatus(payment.status);
  const amountBrl = Number(payment.transaction_amount ?? 0);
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
  const parsedPostsCount = Number(payment.metadata?.posts_count);
  const photoCount =
    Number.isFinite(parsedPostsCount) && parsedPostsCount >= 1
      ? Math.round(parsedPostsCount)
      : SINGLE_ALBUM_OFFER.postsCount;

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
    photoCount,
    amountBrl,
    totalPaidBrl,
    providerConfirmed: payment.status === 'approved' && payment.currency_id === 'BRL' && amountBrl > 0 && (payment.transaction_amount_refunded ?? 0) === 0,
    paidAt: payment.date_approved,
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

  // Only Clauthor album payments with server-generated metadata can unlock album credits.
  if (!verifiedAlbumPayment(payment,{userId,albumId,paymentId}) ||
      !isPaymentAfterCutover(payment.date_approved,process.env.BILLING_CREDIT_CUTOVER_AT)) {
    return Response.json({received:true,status:"manual_review"},{status:200});
  }
  const { creditApprovedMercadoPagoPaymentOnce } = await import(
    "@/lib/billing/mercadopago-credit.server"
  );
  const creditRes = await creditApprovedMercadoPagoPaymentOnce({
    admin,
    userId,
    paymentId,
    postsCountRaw: photoCount,
    methodLabel,
    installments,
    amountBrl,
    totalPaidBrl,
    source: "webhook",
    userName: payerName,
    userEmail: payment.payer?.email,
    albumId,
  });

  if (creditRes.duplicate) {
    return Response.json({ received: true, duplicate: true }, { status: 200 });
  }

  return Response.json(
    { received: true, credited: creditRes.credited, postsCount: creditRes.postsCount },
    { status: 200 },
  );
}

