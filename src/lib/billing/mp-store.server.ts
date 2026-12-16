import { createServiceClient } from '@/lib/backend/clients.server';
import { invalidateSubscriptionStatusCache } from '@/lib/ai/usage-guard.server';
import { normalizeMercadoPagoStatus, upsertPaymentLedgerRecord } from '@/lib/billing/payments-ledger.server';
import {
  isMpPaymentValidFor,
  parseMpStoreReference,
  type MpStoreGrant,
} from './mp-store-catalog';
import { resolveDynamicMpStoreItem } from './plans-store.server';

export async function resolveMpAccessToken(): Promise<string> {
  const env = process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim() || process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (env) return env;
  try {
    const { data } = await createServiceClient()
      .from('api_keys_config')
      .select('config_data')
      .eq('id', 'mercado_pago')
      .maybeSingle();
    const cfg = (data?.config_data ?? {}) as Record<string, unknown>;
    return typeof cfg.access_token === 'string' ? cfg.access_token.trim() : '';
  } catch {
    return '';
  }
}

export async function mpFetch<T>(token: string, path: string, init: { method?: string; body?: unknown; idempotencyKey?: string } = {}): Promise<{ ok: boolean; status: number; json: T }> {
  const res = await fetch(`https://api.mercadopago.com/${path}`, {
    method: init.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.idempotencyKey ? { 'X-Idempotency-Key': init.idempotencyKey } : {}),
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as T;
  if (!res.ok) console.error(`Mercado Pago ${path} failed [${res.status}]`, JSON.stringify(json).slice(0, 500));
  return { ok: res.ok, status: res.status, json };
}

export type MpPayment = {
  id?: number | string;
  status?: string;
  status_detail?: string;
  currency_id?: string;
  transaction_amount?: number;
  payment_method_id?: string;
  external_reference?: string;
  payer?: { email?: string };
};

async function applyGrant(userId: string, grant: MpStoreGrant, event: string, detail: string, provider: string) {
  const admin = createServiceClient();
  // Insert the idempotency event first; the unique index rejects a second credit.
  const { error: evErr } = await admin.from('subscription_events').insert({ profile_id: userId, actor_id: userId, event, detail });
  if (evErr) return { credited: false, duplicate: true };

  const { data: profile } = await admin
    .from('company_profiles')
    .select('tokens_limit, tokens_used, tokens_reserved, credits, subscription_status')
    .eq('id', userId)
    .single();
  const tokensLimit = Math.max(0, Number(profile?.tokens_limit ?? 0));
  const tokensUsed = Math.max(0, Number(profile?.tokens_used ?? 0));
  const tokensReserved = Math.max(0, Number((profile as { tokens_reserved?: number | null } | null)?.tokens_reserved ?? 0));
  const baseTokens = Math.max(tokensLimit, tokensUsed + tokensReserved);
  const credits = Math.max(0, Number(profile?.credits ?? 0));
  const currentSubStatus = String(profile?.subscription_status ?? '').toLowerCase();
  const reactivateIfBlocked =
    currentSubStatus === 'canceled' || currentSubStatus === 'past_due' || currentSubStatus === 'unpaid'
      ? { subscription_status: 'active' }
      : {};

  // Annual one-off Pix/Checkout Pro pays 12 months upfront, so grant all 12 months of tokens & video credits.
  const annualMultiplier =
    grant.kind === 'plan' && grant.interval === 'year' && provider !== 'mercadopago_subscription' ? 12 : 1;
  const tokensGranted = grant.tokens * annualMultiplier;
  const creditsGranted = grant.credits * annualMultiplier;

  const update: Record<string, unknown> =
    grant.kind === 'token_pack'
      ? { tokens_limit: baseTokens + tokensGranted, ...reactivateIfBlocked }
      : grant.kind === 'credit_pack'
        ? { credits: credits + creditsGranted, ...reactivateIfBlocked }
        : grant.kind === 'ecosystem_addon'
          ? {
              tokens_limit: baseTokens + tokensGranted,
              credits: credits + creditsGranted,
              ...reactivateIfBlocked,
            }
          : {
              plan: grant.planId,
              tokens_limit: baseTokens + tokensGranted,
              credits: credits + creditsGranted,
              subscription_status: 'active',
              payment_provider: provider,
              cycle_started_at: new Date().toISOString(),
            };
  const { error } = await admin.from('company_profiles').update(update).eq('id', userId);
  if (error) {
    await admin.from('subscription_events').delete().eq('event', event).eq('detail', detail);
    throw new Error('credit_failed');
  }
  invalidateSubscriptionStatusCache(userId);
  if (grant.kind === 'ecosystem_addon') {
    await admin
      .from('user_addons')
      .upsert(
        {
          user_id: userId,
          addon_id: grant.ref,
          status: 'active',
          payment_provider: provider,
          external_reference: detail,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,addon_id' },
      )
      .then(() => undefined, () => undefined);
  }
  if (grant.kind === 'plan') {
    await admin.from('subscription_events').insert({
      profile_id: userId,
      actor_id: userId,
      event: 'plan_changed',
      detail: `Plano atualizado para ${grant.planId} via Mercado Pago (${detail}).`,
    });
  }
  try {
    const photosGranted = tokensGranted > 0 ? Math.floor(tokensGranted / 50_000) : 0;
    const auditDetail =
      photosGranted > 0
        ? `Recarga confirmada (${grant.title} · ${detail}): +${photosGranted} fotos liberadas.`
        : `Recarga confirmada (${grant.title} · ${detail}): +${creditsGranted} créditos de vídeo.`;
    await admin.from('audit_logs').insert({
      user_id: userId,
      event_type: event,
      metadata: {
        referenceId: detail,
        provider: 'Mercado Pago',
        label: grant.title,
        amountBrl: grant.amountBrl,
        tokensGranted,
        photosGranted,
        credits: creditsGranted,
        detail: auditDetail,
      },
    });
  } catch {
    // non-blocking credit history log
  }
  return { credited: true, duplicate: false };
}

/** Confirms a one-off Mercado Pago payment (Pix or Checkout Pro) for tokens, credits, add-ons or a plan period. */
export async function confirmMpStorePayment(paymentId: string, expectedUserId?: string) {
  if (!/^\d+$/.test(paymentId)) return { handled: false as const };
  const token = await resolveMpAccessToken();
  if (!token) throw new Error('mp_not_configured');
  const { ok, json: payment } = await mpFetch<MpPayment>(token, `v1/payments/${paymentId}`);
  if (!ok) throw new Error('mp_fetch_failed');
  const parsed = parseMpStoreReference(payment.external_reference);
  if (!parsed) return { handled: false as const };
  if (expectedUserId && parsed.userId !== expectedUserId) return { handled: true as const, status: 'forbidden' };
  const grant = await resolveDynamicMpStoreItem(parsed.item);
  if (!grant) return { handled: true as const, status: 'invalid' };

  const annualMultiplier = grant.kind === 'plan' && grant.interval === 'year' ? 12 : 1;
  const photosGranted = grant.tokens > 0 ? Math.floor((grant.tokens * annualMultiplier) / 50_000) : 0;
  const videoCreditsGranted = grant.credits * annualMultiplier;

  await upsertPaymentLedgerRecord({
    provider: 'mercadopago',
    externalId: String(payment.id ?? paymentId),
    userId: parsed.userId,
    userEmail: payment.payer?.email,
    albumTitle: grant.title,
    photoCount: photosGranted > 0 ? photosGranted : undefined,
    videoCredits: videoCreditsGranted > 0 ? videoCreditsGranted : undefined,
    amountBrl: grant.amountBrl,
    paymentMethod: payment.payment_method_id === 'pix' ? 'Pix' : payment.payment_method_id || 'Mercado Pago',
    installments: 1,
    status: normalizeMercadoPagoStatus(payment.status),
    statusDetail: payment.status_detail,
    historyDetail: `Mercado Pago: ${payment.status ?? ''} — ${grant.title}`,
  }).catch(() => undefined);

  if (!isMpPaymentValidFor(payment, grant)) return { handled: true as const, status: payment.status ?? 'unknown', grant };
  const event =
    grant.kind === 'token_pack'
      ? 'mp_token_purchase'
      : grant.kind === 'credit_pack'
        ? 'mp_credit_purchase'
        : grant.kind === 'ecosystem_addon'
          ? 'mp_addon_purchase'
          : 'mp_plan_pix';
  const res = await applyGrant(parsed.userId, grant, event, `mp:${paymentId}`, 'mercadopago');
  return { handled: true as const, status: 'approved', grant, credited: res.credited };
}

type MpPreapproval = {
  id?: string;
  status?: string;
  external_reference?: string;
  auto_recurring?: { transaction_amount?: number; currency_id?: string };
  next_payment_date?: string;
};

/** Syncs a Mercado Pago card subscription (preapproval) for a plan, including monthly renewals via authorizedPaymentId. */
export async function syncMpStoreSubscription(
  preapprovalId: string,
  expectedUserId?: string,
  authorizedPaymentId?: string,
) {
  if (!/^[A-Za-z0-9]+$/.test(preapprovalId)) return { handled: false as const };
  const token = await resolveMpAccessToken();
  if (!token) throw new Error('mp_not_configured');
  const { ok, status, json: pre } = await mpFetch<MpPreapproval>(token, `preapproval/${preapprovalId}`);
  if (!ok) {
    if (status === 404) return { handled: false as const };
    throw new Error('mp_fetch_failed');
  }
  const parsed = parseMpStoreReference(pre.external_reference);
  if (!parsed || parsed.item.kind !== 'plan') return { handled: false as const };
  if (expectedUserId && parsed.userId !== expectedUserId) return { handled: true as const, status: 'forbidden' };
  const grant = await resolveDynamicMpStoreItem(parsed.item);
  if (!grant) return { handled: true as const, status: 'invalid' };

  if (pre.status === 'authorized') {
    const amountOk =
      Math.abs(Number(pre.auto_recurring?.transaction_amount ?? 0) - grant.amountBrl) < 0.01 &&
      (pre.auto_recurring?.currency_id ?? 'BRL') === 'BRL';
    if (!amountOk) return { handled: true as const, status: 'amount_mismatch', grant };
    const idempotencyDetail = authorizedPaymentId
      ? `mp-sub-pay:${authorizedPaymentId}`
      : `mp-sub:${preapprovalId}`;
    const res = await applyGrant(
      parsed.userId,
      grant,
      'mp_plan_subscription',
      idempotencyDetail,
      'mercadopago_subscription',
    );
    if (res.credited) {
      await createServiceClient().from('company_profiles').update({ payment_customer_id: `mp-sub:${preapprovalId}` }).eq('id', parsed.userId);
      await upsertPaymentLedgerRecord({
        provider: 'mercadopago',
        externalId: authorizedPaymentId || `sub-${preapprovalId}`,
        userId: parsed.userId,
        albumTitle: grant.title,
        photoCount: Math.floor(grant.tokens / 50_000),
        videoCredits: grant.credits,
        amountBrl: grant.amountBrl,
        paymentMethod: 'Assinatura Cartão (Mercado Pago)',
        installments: 1,
        status: 'approved',
        historyDetail: authorizedPaymentId
          ? `Renovação recorrente autorizada (${authorizedPaymentId})`
          : `Assinatura recorrente autorizada (${preapprovalId})`,
      }).catch(() => undefined);
    }
    return { handled: true as const, status: 'authorized', grant, credited: res.credited };
  }
  if (pre.status === 'cancelled' || pre.status === 'paused') {
    const admin = createServiceClient();
    const { data: prof } = await admin.from('company_profiles').select('payment_customer_id').eq('id', parsed.userId).maybeSingle();
    if (prof?.payment_customer_id === `mp-sub:${preapprovalId}`) {
      await admin.from('company_profiles').update({ subscription_status: pre.status === 'paused' ? 'past_due' : 'canceled' }).eq('id', parsed.userId);
      invalidateSubscriptionStatusCache(parsed.userId);
    }
  }
  return { handled: true as const, status: pre.status ?? 'unknown', grant };
}
