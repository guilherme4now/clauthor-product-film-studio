import { applyBillingDelta } from './atomic-billing.server';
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
 * - Same paymentId is credited once in a locked database transaction.
 * - Event and balance changes share the same database transaction.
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

    const result = await applyBillingDelta({userId:params.userId,event:'mercadopago_pix_album_paid',detail:detailKey,tokens:tokensToCredit,activate:true});
    if(result.duplicate) return {credited:false,duplicate:true,postsCount,tokensCredited:0,nextTokensLimit:result.tokensLimit};
    const nextLimit=result.tokensLimit;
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
        userName: params.userName,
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
