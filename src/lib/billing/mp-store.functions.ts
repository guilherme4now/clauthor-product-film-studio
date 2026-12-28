import { BASIC_SITE_HOSTING } from './site-hosting-offer';
import { isBillingCutoverConfigured, stagingBillingOrigin } from './payment-integrity';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const itemSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('token_pack'), packId: z.string().max(40) }),
  z.object({ kind: z.literal('credit_pack'), packId: z.string().max(40) }),
  z.object({ kind: z.literal('ecosystem_addon'), packId: z.string().max(40) }),
  z.object({ kind: z.literal('plan'), planId: z.string().max(40), interval: z.enum(['month', 'year']) }),
]);

const startSchema = z.object({
  item: itemSchema,
  method: z.enum(['pix', 'checkout', 'subscription']),
  returnOrigin: z.string().max(300).optional(),
  attempt: z.number().int().min(0).max(1000).default(0),
  requestId: z.string().uuid().optional(),
});

export type MpStoreStartResult =
  | { ok: true; mode: 'pix'; paymentId: string; pixCopyPaste?: string; qrCodeBase64?: string; amountBrl: number; title: string }
  | { ok: true; mode: 'redirect'; url: string; amountBrl: number; title: string }
  | { ok: false; message: string };

export const startMercadoPagoPurchase = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => startSchema.parse(input))
  .handler(async ({ data, context }): Promise<MpStoreStartResult> => {
    if (!isBillingCutoverConfigured(process.env.BILLING_CREDIT_CUTOVER_AT)) return {ok:false,message:'Compras temporariamente indisponíveis para sincronização. Não faça novo pagamento.'};
    const { pickMpReturnOrigin } = await import('./mp-store-catalog');
    const { resolveDynamicMpStoreItem, readDynamicPricingCatalog } = await import('./plans-store.server');
    const { resolveMpAccessToken, mpFetch } = await import('./mp-store.server');
    const [requestedGrant, catalog] = await Promise.all([
      resolveDynamicMpStoreItem(data.item,true),
      readDynamicPricingCatalog(true),
    ]);
    if (catalog.paymentConfig.officialGateway !== 'mercado_pago') return {ok:false,message:'Mercado Pago não está definido como gateway oficial no Admin.'};
    if (!requestedGrant) return { ok: false, message: 'Item inválido ou pausado no painel Admin.' };
    if (requestedGrant.ref === BASIC_SITE_HOSTING.id && requestedGrant.kind === 'ecosystem_addon') {
      if (process.env.SITE_BASIC_HOSTING_CHECKOUT_ENABLED !== 'true') return {ok:false,message:'Hospedagem em homologação. Continue editando seu site gratuitamente.'};
      const {readBasicHostingAccess}=await import('@/lib/templates/basic-site-hosting.server');
      const access=await readBasicHostingAccess(context.userId);
      if(access!=='purchase_required')return {ok:false,message:access==='active'?'Sua hospedagem já está ativa. Não pague novamente.':'O pagamento precisa de conferência. Não pague novamente.'};
      if(requestedGrant.amountBrl!==BASIC_SITE_HOSTING.priceBrl || requestedGrant.tokens!==0 || requestedGrant.credits!==0) return {ok:false,message:'Oferta de hospedagem inválida.'};
    }
    if (data.method === 'subscription' && requestedGrant.kind !== 'plan') {
      return { ok: false, message: 'Assinatura só vale para planos.' };
    }
    const payCfg = catalog.paymentConfig;
    if (data.method === 'pix' && !payCfg.pixEnabled) {
      return { ok: false, message: 'Pagamento via Pix está desativado nas configurações do Admin.' };
    }
    if (data.method === 'checkout' && !payCfg.cardEnabled) {
      return { ok: false, message: 'Checkout por Cartão (Mercado Pago) está desativado no Admin.' };
    }
    if (data.method === 'subscription' && !payCfg.subscriptionEnabled) {
      return { ok: false, message: 'Assinatura recorrente no Mercado Pago está desativada no Admin.' };
    }

    const token = await resolveMpAccessToken();
    if (!token) return { ok: false, message: 'O Mercado Pago ainda não foi configurado (Admin → APIs → Mercado Pago).' };

    const userId = context.userId;
    const rawEmail = typeof context.claims?.email === 'string' ? context.claims.email : '';
    const email = rawEmail && !rawEmail.endsWith('@whatsapp.clauthor.app') ? rawEmail : `cliente-${userId.slice(0, 8)}@clauthor.com`;
    const { createMpCheckoutIntent } = await import('./mp-checkout-intent.server');
    const key = `${userId}:${requestedGrant.kind}:${requestedGrant.ref}:${data.method}:${data.requestId ?? `${data.attempt}:${new Date().toISOString().slice(0,13)}`}`;
    const intent = await createMpCheckoutIntent(userId,key,requestedGrant,data.method);
    const {grant,reference}=intent;
    const origin = stagingBillingOrigin(process.env.BILLING_ENVIRONMENT,process.env.BILLING_STAGING_ORIGIN) ?? pickMpReturnOrigin(data.returnOrigin);
    const notificationUrl = `${origin}/api/public/mercadopago/webhook`;
    const backUrl = `${origin}/space?view=account&mp=return`;
    const idem = intent.id;
    const statementDescriptor = payCfg.statementDescriptor || 'CLAUTHOR';

    if (data.method === 'subscription') {
      const { ok, json } = await mpFetch<{ init_point?: string; message?: string }>(token, 'preapproval', {
        method: 'POST',
        idempotencyKey: idem,
        body: {
          reason: grant.title,
          external_reference: reference,
          payer_email: email,
          back_url: backUrl,
          status: 'pending',
          auto_recurring: {
            frequency: grant.interval === 'year' ? 12 : 1,
            frequency_type: 'months',
            transaction_amount: grant.amountBrl,
            currency_id: 'BRL',
          },
        },
      });
      if (!ok || !json.init_point) return { ok: false, message: `Não foi possível iniciar a assinatura no Mercado Pago${json.message ? ` (${json.message})` : ''}.` };
      return { ok: true, mode: 'redirect', url: json.init_point, amountBrl: grant.amountBrl, title: grant.title };
    }

    if (data.method === 'checkout') {
      const { ok, json } = await mpFetch<{ init_point?: string; message?: string }>(token, 'checkout/preferences', {
        method: 'POST',
        idempotencyKey: idem,
        body: {
          items: [{ id: grant.ref, title: grant.title, quantity: 1, currency_id: 'BRL', unit_price: grant.amountBrl }],
          payer: { email },
          payment_methods:{excluded_payment_types:[{id:'ticket'},{id:'atm'},{id:'debit_card'},{id:'prepaid_card'},{id:'account_money'}]},
          external_reference: reference,
          notification_url: notificationUrl,
          back_urls: { success: backUrl, pending: backUrl, failure: backUrl },
          auto_return: 'approved',
          statement_descriptor: statementDescriptor,
        },
      });
      if (!ok || !json.init_point) return { ok: false, message: `Não foi possível abrir o checkout do Mercado Pago${json.message ? ` (${json.message})` : ''}.` };
      return { ok: true, mode: 'redirect', url: json.init_point, amountBrl: grant.amountBrl, title: grant.title };
    }

    const { ok, json } = await mpFetch<{
      id?: number | string;
      message?: string;
      cause?: Array<{ description?: string }>;
      point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } };
    }>(token, 'v1/payments', {
      method: 'POST',
      idempotencyKey: idem,
      body: {
        transaction_amount: grant.amountBrl,
        description: grant.title,
        payment_method_id: 'pix',
        external_reference: reference,
        notification_url: notificationUrl,
        payer: { email, first_name: 'Cliente', last_name: 'Clauthor' },
      },
    });
    const td = json.point_of_interaction?.transaction_data;
    if (!ok || json.id === undefined || (!td?.qr_code && !td?.qr_code_base64)) {
      const detail = json.cause?.[0]?.description || json.message || '';
      const hint = /key|pix|financial/i.test(detail)
        ? ' A conta Mercado Pago precisa de uma Chave Pix ativa e de um Access Token de Produção.'
        : '';
      return { ok: false, message: `Não foi possível gerar o Pix${detail ? ` (${detail})` : ''}.${hint}` };
    }
    return {
      ok: true,
      mode: 'pix',
      paymentId: String(json.id),
      pixCopyPaste: td?.qr_code,
      qrCodeBase64: td?.qr_code_base64,
      amountBrl: grant.amountBrl,
      title: grant.title,
    };
  });

const checkSchema = z.object({
  paymentId: z.string().regex(/^\d+$/).max(30).optional(),
  preapprovalId: z.string().regex(/^[A-Za-z0-9]+$/).max(80).optional(),
});

export const checkMercadoPagoPurchase = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => checkSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { confirmMpStorePayment, syncMpStoreSubscription } = await import('./mp-store.server');
    try {
      const res = data.preapprovalId
        ? await syncMpStoreSubscription(data.preapprovalId, context.userId)
        : data.paymentId
          ? await confirmMpStorePayment(data.paymentId, context.userId)
          : { handled: false as const };
      if (!res.handled || res.status === 'forbidden' || res.status === 'invalid') {
        return { status: 'unknown' as const, title: '' };
      }
      const status = res.status === 'approved' ? 'paid' : ['rejected','cancelled','refunded'].includes(res.status ?? '') ? 'failed' : ['legacy_review','amount_mismatch'].includes(res.status ?? '') ? 'review' : 'pending';
      return { status: status as 'paid'|'failed'|'review'|'pending', title: res.grant?.title ?? '' };
    } catch {
      return { status: 'error' as const, title: '' };
    }
  });

