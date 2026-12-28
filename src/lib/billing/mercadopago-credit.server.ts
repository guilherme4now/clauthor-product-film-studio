import { isPaymentAfterCutover, mercadoPagoPaymentKey } from './payment-integrity';
import { applyBillingDelta } from './atomic-billing.server';
import { createServiceClient } from '@/lib/backend/clients.server';
import { TOKENS_PER_ALBUM_PHOTO } from '@/lib/billing/pricing-catalog';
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
  paidAt?: string;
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
  if (!/^\d+$/.test(cleanPaymentId) || !params.userId || !params.albumId) throw new Error('invalid_album_payment_identity');
  // Validate before writing a payment ledger record or joining a concurrent request.
  const parsedPosts = Number(params.postsCountRaw);
  if (!Number.isSafeInteger(parsedPosts) || parsedPosts < 1 || parsedPosts > 1000 || !Number.isFinite(Number(params.amountBrl)) || Number(params.amountBrl) <= 0) throw new Error('invalid_album_payment_grant');
  if (!isPaymentAfterCutover(params.paidAt, process.env.BILLING_CREDIT_CUTOVER_AT)) throw new Error('payment_requires_manual_reconciliation');
  const detailKey = mercadoPagoPaymentKey(cleanPaymentId);
  const lockKey = `${params.userId}:${detailKey}`;

  const existingPromise = inflightCredits.get(lockKey);
  if (existingPromise) {
    // A second caller must receive the database's duplicate/conflict decision,
    // not the first caller's "credited: true" result or an unrelated grant payload.
    await existingPromise.catch(() => undefined);
    return creditApprovedMercadoPagoPaymentOnce(params);
  }

  const run = (async (): Promise<CreditMercadoPagoResult> => {
    const admin = params.admin ?? createServiceClient();
    const postsCount = parsedPosts;
    const tokensToCredit = postsCount * TOKENS_PER_ALBUM_PHOTO;

    const methodLabel = params.methodLabel || 'Mercado Pago';
    const installments = Math.max(1, Number(params.installments ?? 1) || 1);
    const amountBrl = Number(params.amountBrl);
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
        providerConfirmed: true,
        paidAt:params.paidAt,
        historyDetail: 'Pagamento confirmado via verificação ativa Mercado Pago',
      });
    }

    const result = await applyBillingDelta({userId:params.userId,event:'mercadopago_pix_album_paid',detail:detailKey,tokens:tokensToCredit,confirmedPaidAt:params.paidAt});
    if(result.duplicate && !result.verified) throw new Error('legacy_credit_requires_reconciliation');
    if(result.duplicate) { invalidateSubscriptionStatusCache(params.userId); return {credited:false,duplicate:true,postsCount,tokensCredited:0,nextTokensLimit:result.tokensLimit}; }
    const nextLimit=result.tokensLimit;
    invalidateSubscriptionStatusCache(params.userId);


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

  inflightCredits.set(lockKey, run);
  try {
    return await run;
  } finally {
    inflightCredits.delete(lockKey);
  }
}

