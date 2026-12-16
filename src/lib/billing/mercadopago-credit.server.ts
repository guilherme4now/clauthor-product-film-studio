import { createServiceClient } from '@/lib/backend/clients.server';
import { SINGLE_ALBUM_OFFER, TOKENS_PER_ALBUM_PHOTO } from '@/lib/billing/pricing-catalog';
import { invalidateSubscriptionStatusCache } from '@/lib/ai/usage-guard.server';
import { upsertPaymentLedgerRecord } from '@/lib/billing/payments-ledger.server';

/** In-process mutex per paymentId so simultaneous webhook + polling calls never double-credit. */
const inflightCredits = new Map<string, Promise<CreditMercadoPagoResult>>();

export interface CreditMercadoPagoParams {
  admin?: ReturnType<typeof createServiceClient>;
  userId: string;
  paymentId: string;
  postsCountRaw?: number | string;
  methodLabel?: string;
  installments?: number;
  amountBrl?: number;
  totalPaidBrl?: number;
  source: 'webhook' | 'active_check' | 'popup_card';
  userName?: string;
  userEmail?: string;
  albumId?: string;
}

export interface CreditMercadoPagoResult {
  credited: boolean;
  duplicate: boolean;
  postsCount: number;
  tokensCredited: number;
  nextTokensLimit?: number;
}

/**
 * Idempotently credits a verified Mercado Pago approved payment to a single user's account.
 * Guarantees:
 * - Same paymentId can never be credited twice (in-flight lock + subscription_events guard).
 * - Rolls back the idempotency row if updating company_profiles fails, so paid credits are never lost.
 * - Individual per-user balance only (company_profiles.id = userId).
 * - Never produces negative balance.
 */
export async function creditApprovedMercadoPagoPaymentOnce(
  params: CreditMercadoPagoParams,
): Promise<CreditMercadoPagoResult> {
  const cleanPaymentId = String(params.paymentId || '').trim();
  const detailKey = `mp:${cleanPaymentId}`;

  const existingPromise = inflightCredits.get(detailKey);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async (): Promise<CreditMercadoPagoResult> => {
    const admin = params.admin ?? createServiceClient();
    const parsedPosts = Number(params.postsCountRaw);
    const postsCount =
      Number.isFinite(parsedPosts) && parsedPosts >= 1
        ? Math.round(parsedPosts)
        : SINGLE_ALBUM_OFFER.postsCount;
    const tokensToCredit = postsCount * TOKENS_PER_ALBUM_PHOTO;

    // Strict idempotency check in DB
    const { data: dup } = await admin
      .from('subscription_events')
      .select('id')
      .eq('event', 'mercadopago_pix_album_paid')
      .eq('detail', detailKey)
      .maybeSingle();

    if (dup) {
      return { credited: false, duplicate: true, postsCount, tokensCredited: 0 };
    }

    // Record idempotency event first to minimize any cross-instance race window
    const { error: eventInsertErr } = await admin.from('subscription_events').insert({
      profile_id: params.userId,
      actor_id: params.userId,
      event: 'mercadopago_pix_album_paid',
      detail: detailKey,
    });

    if (eventInsertErr) {
      // Unique constraint / duplicate race
      return { credited: false, duplicate: true, postsCount, tokensCredited: 0 };
    }

    const { data: profile, error: profileErr } = await admin
      .from('company_profiles')
      .select('full_name, tokens_limit, tokens_used, tokens_reserved')
      .eq('id', params.userId)
      .maybeSingle();

    if (profileErr) {
      await admin
        .from('subscription_events')
        .delete()
        .eq('event', 'mercadopago_pix_album_paid')
        .eq('detail', detailKey);
      throw new Error(`profile_lookup_failed: ${profileErr.message}`);
    }

    const currentLimit = Math.max(0, Number(profile?.tokens_limit ?? 0));
    const currentUsed = Math.max(0, Number(profile?.tokens_used ?? 0));
    const currentReserved = Math.max(0, Number((profile as { tokens_reserved?: number | null } | null)?.tokens_reserved ?? 0));
    const baseTokens = Math.max(currentLimit, currentUsed + currentReserved);
    const nextLimit = baseTokens + tokensToCredit;

    const { error: updateErr } = await admin
      .from('company_profiles')
      .update({
        tokens_limit: nextLimit,
        subscription_status: 'active',
        payment_provider: 'mercadopago',
      })
      .eq('id', params.userId);

    if (updateErr) {
      // Roll back idempotency guard so retries/webhooks can credit the user safely
      await admin
        .from('subscription_events')
        .delete()
        .eq('event', 'mercadopago_pix_album_paid')
        .eq('detail', detailKey);
      throw new Error(`credit_update_failed: ${updateErr.message}`);
    }

    invalidateSubscriptionStatusCache(params.userId);

    const methodLabel = params.methodLabel || 'Mercado Pago';
    const installments = Math.max(1, Number(params.installments ?? 1) || 1);
    const amountBrl = Number(params.amountBrl ?? params.totalPaidBrl ?? SINGLE_ALBUM_OFFER.priceBrl) || SINGLE_ALBUM_OFFER.priceBrl;
    const totalPaidBrl = Number(params.totalPaidBrl ?? amountBrl) || amountBrl;

    if (params.source !== 'webhook' && params.source !== 'popup_card') {
      await upsertPaymentLedgerRecord({
        provider: 'mercadopago',
        externalId: cleanPaymentId,
        userId: params.userId,
        userName: params.userName || (profile as { full_name?: string | null } | null)?.full_name || undefined,
        userEmail: params.userEmail,
        albumId: params.albumId,
        photoCount: postsCount,
        amountBrl,
        totalPaidBrl,
        paymentMethod: methodLabel,
        installments,
        status: 'approved',
        historyDetail: 'Pagamento confirmado via verificação ativa Mercado Pago',
      });
    }

    try {
      await admin.from('audit_logs').insert({
        user_id: params.userId,
        event_type: 'mercadopago_pix_album_paid',
        metadata: {
          paymentId: cleanPaymentId,
          referenceId: detailKey,
          provider: 'Mercado Pago',
          method: methodLabel,
          installments,
          amountBrl: totalPaidBrl,
          tokensGranted: tokensToCredit,
          photosGranted: postsCount,
          label: `Compra confirmada (${methodLabel} · +${postsCount} fotos)`,
          detail: `Compra confirmada (${methodLabel} · ${installments}x · R$ ${totalPaidBrl.toFixed(2)} · ${detailKey}): +${postsCount} fotos liberadas.`,
        },
      });
    } catch {
      // non-blocking history audit
    }

    return {
      credited: true,
      duplicate: false,
      postsCount,
      tokensCredited: tokensToCredit,
      nextTokensLimit: nextLimit,
    };
  })();

  inflightCredits.set(detailKey, run);
  try {
    return await run;
  } finally {
    inflightCredits.delete(detailKey);
  }
}
