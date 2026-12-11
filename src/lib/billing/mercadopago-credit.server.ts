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
    const postsCount = Math.max(
      SINGLE_ALBUM_OFFER.postsCount,
      Number(params.postsCountRaw ?? SINGLE_ALBUM_OFFER.postsCount) || SINGLE_ALBUM_OFFER.postsCount,
    );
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

    const { data: profile } = await admin
      .from('company_profiles')
      .select('full_name, tokens_limit, tokens_used')
      .eq('id', params.userId)
      .maybeSingle();

    const currentLimit = Math.max(0, Number(profile?.tokens_limit ?? 0));
    const currentUsed = Math.max(0, Number(profile?.tokens_used ?? 0));
    const baseTokens = Math.max(currentLimit, currentUsed);
    const nextLimit = baseTokens + tokensToCredit;

    await admin
      .from('company_profiles')
      .update({
        tokens_limit: nextLimit,
        subscription_status: 'active',
        payment_provider: 'mercadopago',
      })
      .eq('id', params.userId);
    invalidateSubscriptionStatusCache(params.userId);

    const methodLabel = params.methodLabel || 'Mercado Pago';
    const installments = Math.max(1, Number(params.installments ?? 1) || 1);
    const totalPaidBrl = Number(params.totalPaidBrl ?? SINGLE_ALBUM_OFFER.priceBrl) || SINGLE_ALBUM_OFFER.priceBrl;

    if (params.source !== 'webhook') {
      await upsertPaymentLedgerRecord({
        provider: 'mercadopago',
        externalId: cleanPaymentId,
        userId: params.userId,
        userName: params.userName || (profile as { full_name?: string | null } | null)?.full_name || undefined,
        userEmail: params.userEmail,
        albumId: params.albumId,
        amountBrl: SINGLE_ALBUM_OFFER.priceBrl,
        totalPaidBrl,
        paymentMethod: methodLabel,
        installments,
        status: 'approved',
        historyDetail:
          params.source === 'popup_card'
            ? 'Pagamento confirmado no popup (Cartão)'
            : 'Pagamento confirmado via verificação ativa Mercado Pago',
      });
    }

    await admin.from('audit_logs').insert({
      profile_id: params.userId,
      actor_id: params.userId,
      event: 'mercadopago_pix_album_paid',
      detail: `Compra confirmada (${methodLabel} · ${installments}x · R$ ${totalPaidBrl.toFixed(2)} · ${detailKey}): +${postsCount} fotos liberadas.`,
    });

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
