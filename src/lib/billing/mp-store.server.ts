import { isPaymentAfterCutover, mercadoPagoPaymentKey } from './payment-integrity';
import { createServiceClient } from '@/lib/backend/clients.server';
import { invalidateSubscriptionStatusCache } from '@/lib/ai/usage-guard.server';
import { normalizeMercadoPagoStatus, upsertPaymentLedgerRecord } from '@/lib/billing/payments-ledger.server';
import {
  isMpPaymentValidFor,
  isMpSubscriptionPaymentValid,
  type MpStoreGrant,
} from './mp-store-catalog';
import { resolveMpCheckoutReference } from './mp-checkout-intent.server';
import { applyBillingDelta } from './atomic-billing.server';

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
  transaction_amount_refunded?: number;
  date_approved?: string;
  installments?: number;
  transaction_details?: { total_paid_amount?: number };
  payment_method_id?: string;
  payment_type_id?: string;
  external_reference?: string;
  payer?: { email?: string };
};

async function applyGrant(userId: string, grant: MpStoreGrant, event: string, detail: string, provider: string, customer?:string, activate=true, subscriptionCreatedAt=0, subscriptionStatus?:string, confirmedPaidAt?:string) {
  const admin = createServiceClient();
  const annualMultiplier = grant.kind === 'plan' && grant.interval === 'year' ? 12 : 1;
  const tokensGranted = grant.tokens * annualMultiplier;
  const creditsGranted = grant.credits * annualMultiplier;
  const result = await applyBillingDelta({
    userId,event,detail,tokens:tokensGranted,credits:creditsGranted,confirmedPaidAt,
    ...(grant.kind==='plan' ? {plan:grant.planId,provider,customer,activate: Boolean(customer && activate),...(!customer?{status:'paid'}:{}),...(customer?{subscription:customer,eventAt:subscriptionCreatedAt,status:subscriptionStatus}: {})} : {}),
  });
  invalidateSubscriptionStatusCache(userId);
  if (result.duplicate && !result.verified) return {credited:false,duplicate:true,reconciliationRequired:true};
  if (grant.kind === 'ecosystem_addon') {
    const {error:addonError}=await admin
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
      );
    if(addonError) throw new Error('addon_activation_failed');
  }
  if(result.duplicate) return {credited:false,duplicate:true,reconciliationRequired:!result.verified};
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
  return { credited: true, duplicate: false, reconciliationRequired:false };
}

/** Confirms a one-off Mercado Pago payment (Pix or Checkout Pro) for tokens, credits, add-ons or a plan period. */
export async function confirmMpStorePayment(paymentId: string, expectedUserId?: string) {
  if (!/^\d+$/.test(paymentId)) return { handled: false as const };
  const token = await resolveMpAccessToken();
  if (!token) throw new Error('mp_not_configured');
  const { ok, json: payment } = await mpFetch<MpPayment>(token, `v1/payments/${paymentId}`);
  if (!ok) throw new Error('mp_fetch_failed');
  const parsed = await resolveMpCheckoutReference(payment.external_reference);
  if (!parsed) return { handled: false as const };
  if (expectedUserId && parsed.userId !== expectedUserId) return { handled: true as const, status: 'forbidden' };
  const grant = parsed.grant;
  if (parsed.method === 'subscription') return {handled:true as const,status:'pending',grant:grant??undefined};
  if (!grant) return { handled: true as const, status: 'invalid' };
  if(String(payment.id ?? '') !== paymentId) throw new Error('mp_payment_identity_mismatch');

  const annualMultiplier = grant.kind === 'plan' && grant.interval === 'year' ? 12 : 1;
  const photosGranted = grant.tokens > 0 ? Math.floor((grant.tokens * annualMultiplier) / 50_000) : 0;
  const videoCreditsGranted = grant.credits * annualMultiplier;

  await upsertPaymentLedgerRecord({
    provider: 'mercadopago',
    externalId: String(payment.id ?? paymentId),
    userId: parsed.userId,
    userEmail: payment.payer?.email,
    albumTitle: grant.title,
    productId: grant.kind === 'ecosystem_addon' ? grant.ref : undefined,
    photoCount: photosGranted > 0 ? photosGranted : undefined,
    videoCredits: videoCreditsGranted > 0 ? videoCreditsGranted : undefined,
    amountBrl: Number(payment.transaction_amount ?? 0),
    totalPaidBrl: payment.status === 'approved' ? Number(payment.transaction_details?.total_paid_amount ?? payment.transaction_amount ?? 0) : undefined,
    providerConfirmed: payment.status === 'approved' && payment.currency_id === 'BRL' && (payment.transaction_amount_refunded ?? 0) === 0,
    paidAt: payment.date_approved,
    paymentMethod: payment.payment_method_id === 'pix' ? 'Pix' : payment.payment_method_id || 'Mercado Pago',
    installments: payment.installments ?? 1,
    status: normalizeMercadoPagoStatus(payment.status),
    statusDetail: payment.status_detail,
    historyDetail: `Mercado Pago: ${payment.status ?? ''} — ${grant.title}`,
  });

  if (!isMpPaymentValidFor(payment, grant)) return { handled: true as const, status: payment.status === 'approved' ? 'amount_mismatch' : payment.status ?? 'unknown', grant };
  const event =
    grant.kind === 'token_pack'
      ? 'mp_token_purchase'
      : grant.kind === 'credit_pack'
        ? 'mp_credit_purchase'
        : grant.kind === 'ecosystem_addon'
          ? 'mp_addon_purchase'
          : 'mp_plan_pix';
  if (parsed.legacy || !isPaymentAfterCutover(payment.date_approved, process.env.BILLING_CREDIT_CUTOVER_AT)) return { handled:true as const,status:'legacy_review',grant,credited:false };
  const res = await applyGrant(parsed.userId, grant, event, mercadoPagoPaymentKey(paymentId), 'mercadopago',undefined,false,0,undefined,payment.date_approved);
  return { handled: true as const, status: res.reconciliationRequired ? 'legacy_review' : 'approved', grant, credited: res.credited };
}

type MpPreapproval = {
  id?: string;
  status?: string;
  external_reference?: string;
  auto_recurring?: { transaction_amount?: number; currency_id?: string };
  next_payment_date?: string;
  last_modified?: string;
  date_created?: string;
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
  if (pre.id !== preapprovalId) throw new Error('mp_subscription_identity_mismatch');
  const parsed = await resolveMpCheckoutReference(pre.external_reference);
  if (!parsed || !parsed.grant || parsed.grant.kind !== 'plan') return { handled: false as const };
  if (expectedUserId && parsed.userId !== expectedUserId) return { handled: true as const, status: 'forbidden' };
  const grant = parsed.grant;
  if (!parsed.legacy && parsed.method !== 'subscription') return {handled:true as const,status:'invalid'};
  const customer = `mp-sub:${preapprovalId}`;
  if (pre.status === 'cancelled' || pre.status === 'paused') {
    // Compare the provider subscription identity inside the same profile transaction.
    await applyBillingDelta({userId:parsed.userId,event:'mp_subscription_state',detail:`${customer}:${pre.status}:${pre.last_modified ?? pre.next_payment_date ?? 'unknown'}`,customer,status:pre.status==='paused'?'past_due':'canceled',eventAt:Math.floor((Date.parse(pre.last_modified??'')||0)/1000)});
    invalidateSubscriptionStatusCache(parsed.userId);
  }
  // A preapproval with a valid card is not a paid invoice.
  if (!authorizedPaymentId && expectedUserId && pre.status==='authorized') {
    const found=await mpFetch<{results?:Array<{id?:number;date_created?:string;payment?:{status?:string}}>}>(token,`authorized_payments/search?preapproval_id=${encodeURIComponent(preapprovalId)}&limit=20`);
    if(!found.ok) throw new Error('mp_invoice_search_failed');
    const paid=found.json.results?.filter(r=>r.id&&r.payment?.status==='approved').sort((a,b)=>(b.date_created??'').localeCompare(a.date_created??''))[0];
    if(paid?.id) authorizedPaymentId=String(paid.id);
  }
  if (!authorizedPaymentId) return {handled:true as const,status:pre.status ?? 'unknown',grant,credited:false};
  if (!/^\d+$/.test(authorizedPaymentId)) throw new Error('invalid_mp_invoice_id');
  const invoice = await mpFetch<{id?:string|number;preapproval_id?:string;currency_id?:string;transaction_amount?:number;date_created?:string;payment?:{id?:number;status?:string}}>(token,`authorized_payments/${authorizedPaymentId}`);
  if(!invoice.ok) throw new Error('mp_invoice_fetch_failed');
  const charge=invoice.json;
  if(String(charge.id??'')!==authorizedPaymentId) throw new Error('mp_invoice_identity_mismatch');
  if(charge.preapproval_id!==preapprovalId || !charge.payment?.id) return {handled:true as const,status:'pending',grant,credited:false};
  const paymentId=String(charge.payment.id);
  const verified=await mpFetch<MpPayment>(token,`v1/payments/${paymentId}`);
  if(!verified.ok) throw new Error('mp_payment_fetch_failed');
  const payment=verified.json;
  if(String(payment.id)!==paymentId) throw new Error('mp_payment_identity_mismatch');
  if(!/^\d+$/.test(paymentId)) throw new Error('invalid_mp_payment_id');
  const valid=isMpSubscriptionPaymentValid(charge,payment,preapprovalId,grant);
  const annualMultiplier=grant.interval==='year'?12:1;
  await upsertPaymentLedgerRecord({
    provider:'mercadopago',externalId:paymentId,userId:parsed.userId,albumTitle:grant.title,
    photoCount:Math.floor(grant.tokens*annualMultiplier/50_000),videoCredits:grant.credits*annualMultiplier,
    amountBrl:Number(payment.transaction_amount ?? 0),
    totalPaidBrl:payment.status==='approved'?Number(payment.transaction_details?.total_paid_amount ?? payment.transaction_amount ?? 0):undefined,
    providerConfirmed:payment.status==='approved'&&payment.currency_id==='BRL'&&(payment.transaction_amount_refunded??0)===0,paidAt:payment.date_approved,
    paymentMethod:'Assinatura Cartão (Mercado Pago)',installments:payment.installments??1,
    status:normalizeMercadoPagoStatus(payment.status),historyDetail:`Cobrança recorrente ${authorizedPaymentId}: ${payment.status ?? 'pending'}`,
  });
  if (payment.status==='rejected' || payment.status==='cancelled') {
    await applyBillingDelta({userId:parsed.userId,event:'mp_subscription_state',detail:`${customer}:failed:${authorizedPaymentId}`,customer,status:'past_due',eventAt:Math.floor((Date.parse(charge.date_created??'')||0)/1000)});
    invalidateSubscriptionStatusCache(parsed.userId);
  }
  if(!valid || charge.payment.status!=='approved') return {handled:true as const,status:payment.status==='approved'?'amount_mismatch':payment.status??'pending',grant,credited:false};
  // Recurring and one-off flows use exactly the same provider payment identity.
  // Legacy authorization IDs cannot safely prove which capture received credits.
  if (!isPaymentAfterCutover(payment.date_approved, process.env.BILLING_CREDIT_CUTOVER_AT)) return {handled:true as const,status:'legacy_review',grant,credited:false};
  const admin=createServiceClient();
  if (parsed.legacy) {
    const {data:authorization,error:authorizationError}=await admin.from('subscription_events').select('id').eq('profile_id',parsed.userId).eq('event','mp_plan_subscription').eq('detail',customer).maybeSingle();
    if(authorizationError) throw new Error('mp_legacy_check_failed');
    if(authorization) return {handled:true as const,status:'legacy_review',grant,credited:false};
  }
  const {data:old,error}=await admin.from('subscription_events').select('id').eq('event','mp_plan_subscription').eq('detail',`mp-sub-pay:${authorizedPaymentId}`).maybeSingle();
  if(error) throw new Error('mp_legacy_check_failed');
  if(old) return {handled:true as const,status:'legacy_review',grant,credited:false};
  const createdAt=Math.floor(Date.parse(pre.date_created??'')/1000);
  if(!Number.isSafeInteger(createdAt) || createdAt<=0) throw new Error('mp_subscription_created_at_missing');
  const res=await applyGrant(parsed.userId,grant,'mp_plan_subscription',mercadoPagoPaymentKey(paymentId),'mercadopago_subscription',customer,pre.status==='authorized',createdAt,pre.status==='cancelled'?'canceled':pre.status==='paused'?'past_due':undefined,payment.date_approved);
  return {handled:true as const,status:res.reconciliationRequired?'legacy_review':'approved',grant,credited:res.credited};
}

