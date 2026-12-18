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
    const { data: dup, error: duplicateLookupError } = await admin
      .from('subscription_events')
      .select('id, profile_id')
      .eq('event', 'mercadopago_pix_album_paid')
      .eq('detail', detailKey)
      .maybeSingle();

    if (duplicateLookupError) throw new Error('payment_event_lookup_failed');
    if (dup) {
      if (dup.profile_id !== params.userId) throw new Error('payment_owner_mismatch');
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
      if (eventInsertErr.code === '23505') return { credited: false, duplicate: true, postsCount, tokensCredited: 0 };
      throw new Error('payment_event_insert_failed');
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

    if (!profile) {
      await admin.from('subscription_events').delete().eq('profile_id', params.userId).eq('event', 'mercadopago_pix_album_paid').eq('detail', detailKey);
      throw new Error('profile_not_found');
    }
    // Compare-and-swap the existing balance so concurrent purchases or usage cannot overwrite a newer balance.
    // A definitive no-row match is retried; an uncertain write is left for reconciliation, never blindly recredited.
    let snapshot = profile;
    let nextLimit = 0;
    let credited = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      const currentLimit = Math.max(0, Number(snapshot.tokens_limit ?? 0));
      const currentUsed = Math.max(0, Number(snapshot.tokens_used ?? 0));
      const currentReserved = Math.max(0, Number(snapshot.tokens_reserved ?? 0));
      nextLimit = Math.max(currentLimit, currentUsed + currentReserved) + tokensToCredit;
      let update = admin.from('company_profiles').update({
        tokens_limit: nextLimit, subscription_status: 'active', payment_provider: 'mercadopago',
      }).eq('id', params.userId);
      update = snapshot.tokens_limit === null ? update.is('tokens_limit', null) : update.eq('tokens_limit', snapshot.tokens_limit);
      update = snapshot.tokens_used === null ? update.is('tokens_used', null) : update.eq('tokens_used', snapshot.tokens_used);
      update = snapshot.tokens_reserved === null ? update.is('tokens_reserved', null) : update.eq('tokens_reserved', snapshot.tokens_reserved);
      const { data: updated, error: updateErr } = await update.select('id').maybeSingle();
      if (updateErr) throw new Error('credit_update_uncertain: ' + updateErr.message);
      if (updated) { credited = true; break; }
      const { data: latest, error: latestErr } = await admin.from('company_profiles')
        .select('full_name, tokens_limit, tokens_used, tokens_reserved').eq('id', params.userId).maybeSingle();
      if (latestErr || !latest) break;
      snapshot = latest;
    }
    if (!credited) {
      await admin.from('subscription_events').delete().eq('profile_id', params.userId).eq('event', 'mercadopago_pix_album_paid').eq('detail', detailKey);
      throw new Error('credit_update_conflict');
    }

    invalidateSubscriptionStatusCache(params.userId);

    const methodLabel = params.methodLabel || 'Mercado Pago';
    const installments = Math.max(1, Number(params.installments ?? 1) || 1);
    const amountBrl = Number(params.amountBrl ?? params.totalPaidBrl ?? SINGLE_ALBUM_OFFER.priceBrl) || SINGLE_ALBUM_OFFER.priceBrl;
    const totalPaidBrl = Number(params.totalPaidBrl ?? amountBrl) || amountBrl;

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
      }).catch((error) => console.error('[mercadopago] payment ledger sync failed', error));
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
