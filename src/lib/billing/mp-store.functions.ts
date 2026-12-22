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
  expectedPriceCents: z.number().int().positive().optional(),
});

export type MpStoreStartResult =
  | { ok: true; mode: 'pix'; paymentId: string; pixCopyPaste?: string; qrCodeBase64?: string; amountBrl: number; title: string }
  | { ok: true; mode: 'redirect'; url: string; amountBrl: number; title: string }
  | { ok: false; message: string };

export const getMercadoPagoStoreQuote = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => itemSchema.parse(input))
  .handler(async ({ data }) => {
    const { resolveDynamicMpStoreItem } = await import('./plans-store.server');
    const grant = await resolveDynamicMpStoreItem(data, true);
    if (!grant) return { ok: false as const, message: 'Item inválido ou pausado.' };
    return { ok: true as const, amountBrl: grant.amountBrl };
  });

export const startMercadoPagoPurchase = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => startSchema.parse(input))
  .handler(async ({ data, context }): Promise<MpStoreStartResult> => {
    if (!isBillingCutoverConfigured(process.env.BILLING_CREDIT_CUTOVER_AT)) return {ok:false,message:'Compras temporariamente indisponíveis para sincronização. Não faça novo pagamento.'};
    const { readAlbumLaunchRestricted } = await import('@/lib/auth/tester-access.server');
    if (await readAlbumLaunchRestricted(context.userId)) return {ok:false,message:'Planos e pacotes extras em breve. Compre somente álbuns de fotos nesta fase.'};
    const { readAlbumOnlyAccess } = await import('./album-only-access.server');
    const { canStartAlbumOnlyPurchase, ALBUM_ONLY_MESSAGE } = await import('./album-only-access');
    if (!canStartAlbumOnlyPurchase(await readAlbumOnlyAccess(context.userId), data.item.kind)) {
      return { ok: false, message: ALBUM_ONLY_MESSAGE };
    }
    const { pickMpReturnOrigin } = await import('./mp-store-catalog');
    const { resolveDynamicMpStoreItem, readDynamicPricingCatalog } = await import('./plans-store.server');
    const { resolveMpAccessToken, mpFetch } = await import('./mp-store.server');
    const [requestedGrant, catalog] = await Promise.all([
      resolveDynamicMpStoreItem(data.item,true),
      readDynamicPricingCatalog(true),
    ]);
    if (catalog.paymentConfig.officialGateway !== 'mercado_pago') return {ok:false,message:'Mercado Pago não está definido como gateway oficial no Admin.'};
    if (!requestedGrant) return { ok: false, message: 'Item inválido ou pausado no painel Admin.' };
    if (data.expectedPriceCents !== undefined && data.expectedPriceCents !== Math.round(requestedGrant.amountBrl * 100)) return {ok:false,message:'O preço foi atualizado. Reabra o pagamento para confirmar o novo valor.'};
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
    if (data.expectedPriceCents !== undefined && data.expectedPriceCents !== Math.round(grant.amountBrl * 100)) return {ok:false,message:'Já existe uma solicitação com outro preço. Consulte a cobrança anterior antes de pagar novamente.'};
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

