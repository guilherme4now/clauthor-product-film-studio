import { matchesDisplayedAlbumPrice } from './album-test-pricing';
import { verifiedAlbumPayment, isBillingCutoverConfigured, stagingBillingOrigin, type MercadoPagoReceipt } from './payment-integrity';
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServiceClient } from "@/lib/backend/clients.server";
import { SINGLE_ALBUM_OFFER, TOKENS_PER_ALBUM_PHOTO } from "@/lib/billing/pricing-catalog";
import {
  formatSingleAlbumOffer,
  resolveAuthenticatedAlbumOffer,
  readDynamicPricingCatalog,
} from "@/lib/billing/plans-store.server";
import { invalidateSubscriptionStatusCache } from "@/lib/ai/usage-guard.server";
import {
  normalizeMercadoPagoStatus,
  upsertPaymentLedgerRecord,
  type FiscalCustomerData,
} from "@/lib/billing/payments-ledger.server";
import { pickMpReturnOrigin } from "./mp-store-catalog";
import { validateFiscalCustomerData } from "@/lib/billing/nfse.server";
import { pushAdminNotification } from "@/lib/admin/admin-notifications.server";

export interface MercadoPagoInstallmentOption {
  installments: number;
  installmentRate: number;
  installmentAmount: number;
  totalAmount: number;
  recommendedMessage: string;
}

export type SingleAlbumPixResult =
  | {
      ok: true;
      status: "pending_pix";
      provider: "asaas" | "mercadopago" | "stripe";
      amountBrl: number;
      postsCount: number;
      albumId: string;
      paymentId?: string;
      orderRef?: string;
      expiresAt?: string;
      checkoutUrl?: string;
      pixCopyPaste?: string;
      qrCodeBase64?: string;
      message: string;
    }
  | {
      ok: false;
      notConfigured?: boolean;
      amountBrl: number;
      postsCount: number;
      albumId: string;
      message: string;
    };

async function stableAlbumIdempotencyKey(userId:string,albumId:string,requestId:string,method:string):Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([userId,albumId,requestId,method])));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}

async function resolveMercadoPagoToken(): Promise<string> {
  let mpToken =
    process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim() ||
    process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() ||
    "";
  if (!mpToken) {
    try {
      const admin = createServiceClient();
      const { data: cfgRow } = await admin
        .from("api_keys_config")
        .select("config_data")
        .eq("id", "mercado_pago")
        .maybeSingle();
      const cfg = (cfgRow?.config_data ?? {}) as Record<string, unknown>;
      if (typeof cfg.access_token === "string" && cfg.access_token.trim()) {
        mpToken = cfg.access_token.trim();
      }
    } catch {
      // fallback stays empty
    }
  }
  return mpToken;
}

/**
 * Fetches REAL installment options (1x to 5x) and actual interest rates directly from the
 * merchant's Mercado Pago account. Never invents or hardcodes fake interest rates.
 */
async function readAlbumInstallments(liveOffer: typeof SINGLE_ALBUM_OFFER): Promise<{
    ok: boolean;
    amountBrl: number;
    maxInstallments: number;
    options: MercadoPagoInstallmentOption[];
    source: "mercadopago_api" | "unavailable";
  }> {
    const amount = Number(liveOffer.priceBrl.toFixed(2));
    const maxInstallments = liveOffer.installmentsCount;
    const mpToken = await resolveMercadoPagoToken();
    if (!mpToken) {
      return { ok: false, amountBrl: amount, maxInstallments, options: [], source: "unavailable" };
    }

    try {
      const res = await fetch(
        `https://api.mercadopago.com/v1/payment_methods/installments?amount=${amount}&payment_method_id=visa`,
        {
          headers: { Authorization: `Bearer ${mpToken}` },
          signal: AbortSignal.timeout(8_000),
        },
      );
      if (!res.ok) {
        return { ok: false, amountBrl: amount, maxInstallments, options: [], source: "unavailable" };
      }
      const payload = (await res.json().catch(() => [])) as Array<{
        payer_costs?: Array<{
          installments?: number;
          installment_rate?: number;
          installment_amount?: number;
          total_amount?: number;
          recommended_message?: string;
        }>;
      }>;
      const costs = payload?.[0]?.payer_costs ?? [];
      const options: MercadoPagoInstallmentOption[] = costs
        .filter((c) => typeof c.installments === "number" && c.installments >= 1 && c.installments <= maxInstallments)
        .map((c) => ({
          installments: c.installments!,
          installmentRate: Number(c.installment_rate ?? 0),
          installmentAmount: Number(c.installment_amount ?? amount / c.installments!),
          totalAmount: Number(c.total_amount ?? amount),
          recommendedMessage:
            c.recommended_message ||
            `${c.installments}x de R$ ${Number(c.installment_amount ?? amount / c.installments!).toFixed(2).replace(".", ",")} (Total R$ ${Number(c.total_amount ?? amount).toFixed(2).replace(".", ",")})`,
        }));
      return {
        ok: options.length > 0,
        amountBrl: amount,
        maxInstallments,
        options,
        source: options.length > 0 ? "mercadopago_api" : "unavailable",
      };
    } catch {
      return { ok: false, amountBrl: amount, maxInstallments, options: [], source: "unavailable" };
    }
  }

export const getMercadoPagoInstallments = createServerFn({ method: "GET" }).handler(async () =>
  readAlbumInstallments(formatSingleAlbumOffer((await readDynamicPricingCatalog()).singleAlbumOffer)));

export const getAuthenticatedAlbumInstallments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: { user } } = await context.supabase.auth.getUser();
    if (!user) throw new Error('Faça login para continuar.');
    return readAlbumInstallments(resolveAuthenticatedAlbumOffer(await readDynamicPricingCatalog(true), user));
  });

/**
 * Prepares a single-album one-time Pix or Credit Card (up to 5x) checkout via Mercado Pago.
 *
 * IMPORTANT: Never fakes confirmation or unlocks entitlements without a verified
 * payment gateway response / webhook.
 */
export const createSingleAlbumPixCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      albumId: string;
      returnOrigin?: string;
      payerCpf?: string;
      paymentMethod?: "pix" | "card";
      requestId?: string;
      expectedPriceCents?: number;
      expectedPosts?: number;
      fiscal?: Partial<FiscalCustomerData>;
    }) => {
      const albumId =
        typeof input?.albumId === "string" && input.albumId.trim()
          ? input.albumId.trim()
          : "";
      const returnOrigin = typeof input?.returnOrigin === "string" ? input.returnOrigin.trim() : "";
      const payerCpf =
        typeof input?.payerCpf === "string" ? input.payerCpf.replace(/\D/g, "").slice(0, 11) : "";
      const paymentMethod = input?.paymentMethod === "card" ? "card" : "pix";
      const fiscalCheck = input?.fiscal ? validateFiscalCustomerData(input.fiscal) : { valid: false };
      return {
        albumId,
        expectedPriceCents: input?.expectedPriceCents,
        expectedPosts: input?.expectedPosts,
        requestId: typeof input?.requestId === 'string' && /^[0-9a-f-]{36}$/i.test(input.requestId) ? input.requestId : '',
        returnOrigin,
        payerCpf,
        paymentMethod,
        fiscal: fiscalCheck.valid ? fiscalCheck.sanitized : undefined,
      };
    },
  )
  .handler(async ({ data, context }): Promise<SingleAlbumPixResult> => {
    const { data: userData } = await context.supabase.auth.getUser();
    const user = userData.user;
    if (!user) {
      return {
        ok: false,
        amountBrl: SINGLE_ALBUM_OFFER.priceBrl,
        postsCount: SINGLE_ALBUM_OFFER.postsCount,
        albumId: data.albumId,
        message: "Faça login para gerar o pagamento do seu álbum.",
      };
    }

    if (!data.albumId) return {ok:false,amountBrl:SINGLE_ALBUM_OFFER.priceBrl,postsCount:SINGLE_ALBUM_OFFER.postsCount,albumId:'',message:'Escolha um álbum antes de pagar.'};
    const catalog = await readDynamicPricingCatalog(true);
    const paymentUnavailable = !isBillingCutoverConfigured(process.env.BILLING_CREDIT_CUTOVER_AT)
      ? 'O pagamento está temporariamente bloqueado para sincronização segura dos créditos (PIX_SYNC_REQUIRED).'
      : catalog.paymentConfig.officialGateway !== 'mercado_pago'
        ? 'O Mercado Pago não está configurado como gateway oficial (PIX_GATEWAY_DISABLED).'
        : (data.paymentMethod === 'pix' ? !catalog.paymentConfig.pixEnabled : !catalog.paymentConfig.cardEnabled)
          ? 'A forma de pagamento selecionada está desativada (PAYMENT_METHOD_DISABLED).'
          : null;
    if (paymentUnavailable) {
      return {ok:false,amountBrl:SINGLE_ALBUM_OFFER.priceBrl,postsCount:SINGLE_ALBUM_OFFER.postsCount,albumId:data.albumId,message:paymentUnavailable + ' Não faça outra cobrança; fale com o suporte.'};
    }
    const checkoutOffer = resolveAuthenticatedAlbumOffer(catalog, user);
    if (!matchesDisplayedAlbumPrice(checkoutOffer.priceBrl, checkoutOffer.postsCount, data.expectedPriceCents, data.expectedPosts)) {
      return { ok: false, amountBrl: checkoutOffer.priceBrl, postsCount: checkoutOffer.postsCount, albumId: data.albumId, message: 'O preço foi atualizado. Feche e reabra a cobrança para conferir o novo valor antes de pagar.' };
    }
    const requestId = data.requestId || crypto.randomUUID();

    const mpToken = await resolveMercadoPagoToken();

    if (!mpToken) {
      return {
        ok: false,
        notConfigured: true,
        amountBrl: SINGLE_ALBUM_OFFER.priceBrl,
        postsCount: SINGLE_ALBUM_OFFER.postsCount,
        albumId: data.albumId,
        message:
          "O pagamento via Mercado Pago ainda está sendo conectado no servidor (cole o Access Token do Mercado Pago em Admin → APIs → Mercado Pago).",
      };
    }

    // Real Mercado Pago checkout creation (Pix QR Code or Credit Card up to 5x R$ 10 sem juros)
    if (mpToken) {
      try {
        const cleanOrigin = stagingBillingOrigin(process.env.BILLING_ENVIRONMENT,process.env.BILLING_STAGING_ORIGIN) ?? pickMpReturnOrigin(data.returnOrigin || process.env.APP_PUBLIC_URL);
        const notificationUrl = `${cleanOrigin}/api/public/mercadopago/webhook`;

        const rawEmail = user.email?.trim() || "";
        const primaryEmail =
          rawEmail && !rawEmail.endsWith("@whatsapp.clauthor.app")
            ? rawEmail
            : `cliente-${user.id.slice(0, 8)}@clauthor.com`;
        const fallbackPayerEmail = `pagador-${user.id.slice(0, 8)}@clauthor.com`;

        const createCheckoutProPreference = async (
          preferCard: boolean,
        ): Promise<SingleAlbumPixResult | null> => {
          const prefPayer: Record<string, unknown> = { email: primaryEmail };
          if (data.payerCpf && data.payerCpf.length === 11) {
            prefPayer.identification = { type: "CPF", number: data.payerCpf };
          }

          const excludedTypes: Array<{ id: string }> = [
            { id: "ticket" },
            { id: "atm" },
            { id: "debit_card" },
            { id: "prepaid_card" },
            { id: "account_money" },
          ];

          const liveOffer = checkoutOffer;
          const uniqueExtRef = `${user.id}:${data.albumId}:${requestId}`;
          const prefBody: Record<string, unknown> = {
            items: [
              {
                id: liveOffer.id,
                title: `Clauthor — Álbum de Estúdio (${liveOffer.postsCount} fotos)`,
                quantity: 1,
                currency_id: "BRL",
                unit_price: Number(liveOffer.priceBrl.toFixed(2)),
              },
            ],
            payer: prefPayer,
            payment_methods: {
              excluded_payment_types: excludedTypes,
              installments: liveOffer.installmentsCount,
              default_installments: preferCard ? liveOffer.installmentsCount : 1,
            },
            statement_descriptor: "CLAUTHOR",
            metadata: {
              user_id: user.id,
              album_id: data.albumId,
              posts_count: liveOffer.postsCount,
              offer_id: liveOffer.id,
              amount_brl: liveOffer.priceBrl,
              payment_method: preferCard ? "credit_card" : "pix",
            },
            external_reference: uniqueExtRef,
          };

          if (cleanOrigin) {
            prefBody.back_urls = {
              success: `${cleanOrigin}/space?view=studio&album=${encodeURIComponent(data.albumId)}&checkout=paid`,
              pending: `${cleanOrigin}/space?view=studio&album=${encodeURIComponent(data.albumId)}&checkout=pending`,
              failure: `${cleanOrigin}/space?view=studio&album=${encodeURIComponent(data.albumId)}&checkout=failure`,
            };
            prefBody.auto_return = "approved";
          }
          if (notificationUrl) {
            prefBody.notification_url = notificationUrl;
          }

          const prefRes = await fetch("https://api.mercadopago.com/checkout/preferences", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${mpToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(prefBody),
            signal: AbortSignal.timeout(15_000),
          });
          const prefJson = (await prefRes.json().catch(() => ({}))) as {
            id?: string;
            init_point?: string;
            sandbox_init_point?: string;
            message?: string;
          };
          const hostedUrl = prefJson.init_point || prefJson.sandbox_init_point;
          if (prefRes.ok && hostedUrl) {
            await upsertPaymentLedgerRecord({
              provider: "mercadopago",
              externalId: String(prefJson.id || `pref-${Date.now()}`),
              userId: user.id,
              userEmail: primaryEmail,
              albumId: data.albumId,
              photoCount: liveOffer.postsCount,
              amountBrl: liveOffer.priceBrl,
              paymentMethod: preferCard ? "Cartão de Crédito (Checkout Pro)" : "Mercado Pago (Pix/Cartão)",
              installments: preferCard ? liveOffer.installmentsCount : 1,
              status: "pending",
              fiscal: data.fiscal,
              historyDetail: "Checkout Pro Mercado Pago gerado — aguardando pagamento",
            });
            return {
              ok: true,
              status: "pending_pix",
              provider: "mercadopago",
              amountBrl: liveOffer.priceBrl,
              postsCount: liveOffer.postsCount,
              albumId: data.albumId,
              paymentId: uniqueExtRef,
              checkoutUrl: hostedUrl,
              message: preferCard
                ? `Checkout seguro Mercado Pago pronto! Escolha o parcelamento em até ${liveOffer.installmentsCount}x no cartão.`
                : `Checkout seguro Mercado Pago pronto! Pague via Pix ou em até ${liveOffer.installmentsCount}x no cartão.`,
            };
          }
          return null;
        };

        // Credit Card flow: open Mercado Pago Checkout Pro directly with up to 5x installments
        if (data.paymentMethod === "card") {
          const cardPref = await createCheckoutProPreference(true);
          if (cardPref) return cardPref;
          void pushAdminNotification({
            category: "payment_failure",
            severity: "error",
            userId: user.id,
            userEmail: primaryEmail,
            feature: "Mercado Pago Cartão",
            message: "Falha ao criar preferência de cartão no Mercado Pago Checkout Pro.",
            errorCode: "mp_preference_failed",
          });
          return {
            ok: false,
            amountBrl: SINGLE_ALBUM_OFFER.priceBrl,
            postsCount: SINGLE_ALBUM_OFFER.postsCount,
            albumId: data.albumId,
            message:
              "Não foi possível iniciar o checkout de cartão no Mercado Pago agora. Verifique o Access Token em Admin → APIs.",
          };
        }

        const livePixOffer = checkoutOffer;
        // Mercado Pago /v1/payments requires explicit timezone offset (e.g. -00:00), rejecting trailing 'Z'
        const requestedExpiration = new Date(Date.now() + 30 * 60 * 1000)
          .toISOString()
          .replace("Z", "-00:00");

        const requestMpPix = async (payerEmail: string, includeExpiration: boolean) => {
          const payerObj: Record<string, unknown> = {
            email: payerEmail,
            first_name: "Cliente",
            last_name: "Clauthor",
          };
          if (data.payerCpf && data.payerCpf.length === 11) {
            payerObj.identification = { type: "CPF", number: data.payerCpf };
          }
          const bodyPayload: Record<string, unknown> = {
            transaction_amount: Number(livePixOffer.priceBrl.toFixed(2)),
            description: `Clauthor — Álbum (${livePixOffer.postsCount} postagens)`,
            payment_method_id: "pix",
            external_reference: `${user.id}:${data.albumId}:${requestId}`,
            payer: payerObj,
            metadata: {
              user_id: user.id,
              album_id: data.albumId,
              posts_count: livePixOffer.postsCount,
              offer_id: livePixOffer.id,
              amount_brl: livePixOffer.priceBrl,
            },
          };
          if (includeExpiration) {
            bodyPayload.date_of_expiration = requestedExpiration;
          }
          if (notificationUrl) {
            bodyPayload.notification_url = notificationUrl;
          }

          const res = await fetch("https://api.mercadopago.com/v1/payments", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${mpToken}`,
              "Content-Type": "application/json",
              "X-Idempotency-Key": await stableAlbumIdempotencyKey(user.id,data.albumId,requestId,includeExpiration?'pix-expiry':payerEmail===primaryEmail?'pix-no-expiry':'pix-fallback'),
            },
            body: JSON.stringify(bodyPayload),
            signal: AbortSignal.timeout(15_000),
          });
          const payload = (await res.json().catch(() => ({}))) as {
            id?: number | string;
            date_of_expiration?: string;
            point_of_interaction?: {
              transaction_data?: {
                qr_code?: string;
                qr_code_base64?: string;
                ticket_url?: string;
              };
            };
            message?: string;
            cause?: Array<{ code?: number | string; description?: string }>;
          };
          return { res, payload };
        };

        let { res, payload } = await requestMpPix(primaryEmail, true);

        // Retry 1: if Mercado Pago rejects date_of_expiration format on this account, retry without it
        let firstCause = payload.cause?.[0]?.description || payload.message || "";
        if (!res.ok && !payload.id && res.status === 400 && /expiration|date_of_expiration/i.test(firstCause)) {
          ({ res, payload } = await requestMpPix(primaryEmail, false));
          firstCause = payload.cause?.[0]?.description || payload.message || "";
        }

        // Retry 2: if the account owner is testing with their own Mercado Pago email, auto-retry with neutral payer email
        if (
          !res.ok && !payload.id && res.status === 400 &&
          primaryEmail !== fallbackPayerEmail &&
          /collector|same user|payer|email/i.test(firstCause)
        ) {
          ({ res, payload } = await requestMpPix(fallbackPayerEmail, false));
          firstCause = payload.cause?.[0]?.description || payload.message || "";
        }

        if (!res.ok) {
          const detail =
            payload.cause?.[0]?.description ||
            payload.message ||
            `Mercado Pago retornou HTTP ${res.status}.`;
          const friendlyHint = /key|pix|financial|without key/i.test(detail)
            ? " Cadastre e ative uma Chave Pix na sua conta Mercado Pago (ou verifique se o Access Token em Admin → APIs é de Produção APP_USR-...)."
            : /unauthorized|401|invalid|token/i.test(detail)
              ? " Verifique se o Access Token de Produção (APP_USR-...) em Admin → APIs → Mercado Pago está correto."
              : "";
          return {
            ok: false,
            amountBrl: livePixOffer.priceBrl,
            postsCount: livePixOffer.postsCount,
            albumId: data.albumId,
            message: `Não foi possível gerar o QR Code Pix (${detail}).${friendlyHint}`,
          };
        }

        const paymentId = payload.id !== undefined ? String(payload.id) : undefined;
        const orderRef = paymentId ? `PED-${paymentId.slice(-6).toUpperCase()}` : `PED-${Date.now().toString().slice(-6)}`;
        const expiresAt = payload.date_of_expiration || requestedExpiration;
        const qrCode = payload.point_of_interaction?.transaction_data?.qr_code;
        const qrCodeBase64 = payload.point_of_interaction?.transaction_data?.qr_code_base64;
        const ticketUrl = payload.point_of_interaction?.transaction_data?.ticket_url;

        if (!qrCode && !qrCodeBase64) {
          return {
            ok: false,
            amountBrl: livePixOffer.priceBrl,
            postsCount: livePixOffer.postsCount,
            albumId: data.albumId,
            message:
              "O Mercado Pago criou a cobrança mas não retornou o QR Code Pix. Verifique se a sua conta Mercado Pago tem uma Chave Pix ativa cadastrada.",
          };
        }

        if (paymentId) {
          await upsertPaymentLedgerRecord({
            provider: "mercadopago",
            externalId: paymentId,
            userId: user.id,
            userEmail: primaryEmail,
            albumId: data.albumId,
            photoCount: livePixOffer.postsCount,
            amountBrl: livePixOffer.priceBrl,
            paymentMethod: "Pix",
            installments: 1,
            installmentAmountBrl: livePixOffer.priceBrl,
            status: "pending",
            fiscal: data.fiscal,
            historyDetail: `Pix QR Code gerado (${orderRef}) — aguardando pagamento`,
          });
        }

        return {
          ok: true,
          status: "pending_pix",
          provider: "mercadopago",
          amountBrl: livePixOffer.priceBrl,
          postsCount: livePixOffer.postsCount,
          albumId: data.albumId,
          paymentId,
          orderRef,
          expiresAt,
          pixCopyPaste: qrCode,
          qrCodeBase64,
          checkoutUrl: ticketUrl,
          message:
            "Agora só falta o pagamento! Escaneie o QR Code com o aplicativo do seu banco ou copie o código Pix para pagar.",
        };
      } catch {
        return {
          ok: false,
          amountBrl: SINGLE_ALBUM_OFFER.priceBrl,
          postsCount: SINGLE_ALBUM_OFFER.postsCount,
          albumId: data.albumId,
          message: "Erro ao conectar com o Mercado Pago. Tente novamente em instantes.",
        };
      }
    }

    return {
      ok: false,
      notConfigured: true,
      amountBrl: SINGLE_ALBUM_OFFER.priceBrl,
      postsCount: SINGLE_ALBUM_OFFER.postsCount,
      albumId: data.albumId,
      message:
        "O Mercado Pago ainda não está configurado para liberar os créditos.",
    };
  });

async function creditApprovedMercadoPagoPayment(
  admin: ReturnType<typeof createServiceClient>,
  userId: string,
  paymentId: string,
  postsCountRaw?: number | string,
  source: "active_check" | "popup_card" = "active_check",
  extra?: { amountBrl?: number; totalPaidBrl?: number; methodLabel?: string; installments?: number; albumId?: string; paidAt?: string },
): Promise<void> {
  const { creditApprovedMercadoPagoPaymentOnce } = await import(
    "@/lib/billing/mercadopago-credit.server"
  );
  const result = await creditApprovedMercadoPagoPaymentOnce({
    admin,
    userId,
    paymentId,
    postsCountRaw,
    source,
    amountBrl: extra?.amountBrl,
    totalPaidBrl: extra?.totalPaidBrl,
    methodLabel: extra?.methodLabel,
    installments: extra?.installments,
    albumId: extra?.albumId,
    paidAt: extra?.paidAt,
  });
  if (!result.credited && !result.duplicate) throw new Error('payment_credit_pending_reconciliation');
}

/**
 * Polls Mercado Pago / Supabase for Pix or Credit Card payment approval and idempotently credits
 * the 15-post album immediately on approval (even if webhook delivery is delayed).
 * Never trusts browser state or previous subscription_status when verifying a specific paymentId.
 */
export const checkSingleAlbumPixStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { paymentId?: string; albumId?: string }) => ({
    paymentId: typeof input?.paymentId === "string" ? input.paymentId.trim() : "",
    albumId: typeof input?.albumId === "string" ? input.albumId.trim() : "",
  }))
  .handler(async ({ data, context }) => {
    const userId = context.userId;
    const admin = createServiceClient();
    const mpToken = await resolveMercadoPagoToken();

    if (data.paymentId) {
      const isDirectPaymentId = /^\d+$/.test(data.paymentId);
      if (isDirectPaymentId) {
        if (mpToken) {
          try {
            const verifyRes = await fetch(
              `https://api.mercadopago.com/v1/payments/${encodeURIComponent(data.paymentId)}`,
              {
                headers: { Authorization: `Bearer ${mpToken}` },
                signal: AbortSignal.timeout(10_000),
              },
            );
            if (verifyRes.ok) {
              const payment = (await verifyRes.json().catch(() => ({}))) as MercadoPagoReceipt;
              if (verifiedAlbumPayment(payment,{userId,albumId:data.albumId,paymentId:data.paymentId})) {
                await creditApprovedMercadoPagoPayment(
                  admin,
                  userId,
                  data.paymentId,
                  payment.metadata?.posts_count,
                  "active_check",
                  {
                    amountBrl: payment.transaction_amount,
                    paidAt:payment.date_approved,
                    totalPaidBrl: payment.transaction_amount,
                    methodLabel: "Pix",
                    albumId: payment.metadata?.album_id || data.albumId,
                  },
                );
                return { ok: true as const, paid: true, status: "approved" };
              }
              return {
                ok: true as const,
                paid: false,
                status: payment.status === "approved" ? "pending" : payment.status || "pending",
              };
            }
          } catch {
            // Do not falsely approve on network error when verifying a specific paymentId
          }
        }

        return { ok: true as const, paid: false, status: "pending" };
      } else if (mpToken && data.albumId) {
        // Checkout Pro preference unique reference (never match legacy non-unique refs from old purchases)
        const expectedPrefix = `${userId}:${data.albumId}:`;
        if (!data.paymentId.startsWith(expectedPrefix)) {
          return { ok: true as const, paid: false, status: "pending" };
        }
        try {
          const searchRes = await fetch(
            `https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(data.paymentId)}&status=approved&sort=date_created&criteria=desc&limit=1`,
            {
              headers: { Authorization: `Bearer ${mpToken}` },
              signal: AbortSignal.timeout(10_000),
            },
          );
          if (searchRes.ok) {
            const searchJson = (await searchRes.json().catch(() => ({}))) as {results?: MercadoPagoReceipt[]};
            const candidateId = String(searchJson.results?.[0]?.id ?? '');
            // Search results can be stale. Re-fetch the exact payment before granting.
            if (!/^\d+$/.test(candidateId)) return {ok:true as const,paid:false,status:'pending'};
            const receipt = await fetch(`https://api.mercadopago.com/v1/payments/${candidateId}`, {
              headers: {Authorization:`Bearer ${mpToken}`},signal:AbortSignal.timeout(10_000),
            });
            if (!receipt.ok) return {ok:true as const,paid:false,status:'pending'};
            const matched = (await receipt.json()) as MercadoPagoReceipt;
            if (verifiedAlbumPayment(matched,{userId,albumId:data.albumId,paymentId:candidateId,reference:data.paymentId})) {
              await creditApprovedMercadoPagoPayment(
                admin,
                userId,
                String(matched.id),
                matched.metadata?.posts_count,
                "active_check",
                {
                  amountBrl: matched.transaction_amount,
                  paidAt:matched.date_approved,
                  totalPaidBrl: matched.transaction_amount,
                  albumId: matched.metadata?.album_id || data.albumId,
                },
              );
              return { ok: true as const, paid: true, status: "approved" };
            }
          }
        } catch {
          // Do not falsely approve on network error
        }
        return { ok: true as const, paid: false, status: "pending" };
      }
    }

    return { ok: true as const, paid: false, status: "pending" };
  });

async function resolveMercadoPagoPublicKey(): Promise<string> {
  const fromEnv =
    process.env.MERCADO_PAGO_PUBLIC_KEY?.trim() ||
    process.env.MERCADOPAGO_PUBLIC_KEY?.trim() ||
    process.env.VITE_MERCADOPAGO_PUBLIC_KEY?.trim() ||
    "";
  if (fromEnv) return fromEnv;
  try {
    const admin = createServiceClient();
    const { data: cfgRow } = await admin
      .from("api_keys_config")
      .select("config_data")
      .eq("id", "mercado_pago")
      .maybeSingle();
    const configObj = (cfgRow?.config_data ?? {}) as Record<string, unknown>;
    const key =
      typeof configObj.public_key === "string"
        ? configObj.public_key.trim()
        : typeof configObj.publicKey === "string"
          ? configObj.publicKey.trim()
          : "";
    return key;
  } catch {
    return "";
  }
}

/**
 * Returns the Mercado Pago Public Key (safe for browser tokenization via MercadoPago.js v2)
 * along with the live single-album price & max installments from Admin.
 */
export const getMercadoPagoPublicConfig = createServerFn({ method: "GET" }).handler(
  async (): Promise<{
    ok: true;
    publicKey: string | null;
    amountBrl: number;
    postsCount: number;
    maxInstallments: number;
  }> => {
    const [publicKey, catalog] = await Promise.all([
      resolveMercadoPagoPublicKey(),
      readDynamicPricingCatalog(),
    ]);
    const liveOffer = formatSingleAlbumOffer(catalog.singleAlbumOffer);
    return {
      ok: true,
      publicKey: publicKey || null,
      amountBrl: liveOffer.priceBrl,
      postsCount: liveOffer.postsCount,
      maxInstallments: liveOffer.installmentsCount,
    };
  },
);

export const getAuthenticatedAlbumPaymentConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: { user } } = await context.supabase.auth.getUser();
    if (!user) throw new Error('Faça login para continuar.');
    const [publicKey, catalog] = await Promise.all([resolveMercadoPagoPublicKey(), readDynamicPricingCatalog(true)]);
    const offer = resolveAuthenticatedAlbumOffer(catalog, user);
    return { ok: true as const, publicKey: publicKey || null, amountBrl: offer.priceBrl, postsCount: offer.postsCount, maxInstallments: offer.installmentsCount };
  });

const CARD_REJECTION_MESSAGES: Record<string, string> = {
  cc_rejected_insufficient_amount: "Saldo ou limite insuficiente no cartão.",
  cc_rejected_bad_filled_security_code: "Código de segurança (CVV) inválido. Verifique e tente novamente.",
  cc_rejected_bad_filled_date: "Data de validade do cartão inválida.",
  cc_rejected_bad_filled_card_number: "Número do cartão inválido. Confira os dígitos.",
  cc_rejected_call_for_authorize: "Seu banco pediu autorização para esta compra. Libere no app do banco e tente novamente.",
  cc_rejected_high_risk: "Pagamento recusado por segurança pelo emissor. Tente outro cartão ou pague no Pix.",
  cc_rejected_duplicated_payment: "Pagamento duplicado detectado. Aguarde alguns instantes.",
};

/**
 * Processes an in-popup credit card payment using a PCI-DSS MercadoPago.js v2 card token.
 * Never receives raw card numbers and never redirects the user away from the popup.
 */
export const chargeSingleAlbumCardInPopup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      albumId: string;
      token: string;
      paymentMethodId: string;
      requestId?: string;
      expectedPriceCents?: number;
      expectedPosts?: number;
      issuerId?: string;
      installments: number;
      payerCpf: string;
      payerEmail?: string;
      fiscal?: Partial<FiscalCustomerData>;
    }) => {
      const albumId =
        typeof input?.albumId === "string" && input.albumId.trim()
          ? input.albumId.trim()
          : "";
      const token = typeof input?.token === "string" ? input.token.trim() : "";
      const paymentMethodId =
        typeof input?.paymentMethodId === "string" ? input.paymentMethodId.trim() : "";
      const issuerId = typeof input?.issuerId === "string" ? input.issuerId.trim() : "";
      const installments = Math.max(1, Math.min(12, Math.round(Number(input?.installments) || 1)));
      const payerCpf =
        typeof input?.payerCpf === "string" ? input.payerCpf.replace(/\D/g, "").slice(0, 11) : "";
      const payerEmail = typeof input?.payerEmail === "string" ? input.payerEmail.trim() : "";
      const fiscalCheck = input?.fiscal ? validateFiscalCustomerData(input.fiscal) : { valid: false };
      return {
        albumId,
        expectedPriceCents: input?.expectedPriceCents,
        expectedPosts: input?.expectedPosts,
        requestId: typeof input?.requestId === 'string' && /^[0-9a-f-]{36}$/i.test(input.requestId) ? input.requestId : '',
        token,
        paymentMethodId,
        issuerId,
        installments,
        payerCpf,
        payerEmail,
        fiscal: fiscalCheck.valid ? fiscalCheck.sanitized : undefined,
      };
    },
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{
      ok: boolean;
      paid: boolean;
      status: string;
      paymentId?: string;
      message: string;
    }> => {
      const { data: userData } = await context.supabase.auth.getUser();
      const user = userData.user;
      if (!user) {
        return { ok: false, paid: false, status: "unauthorized", message: "Faça login para concluir o pagamento." };
      }
      if (!data.albumId) return {ok:false,paid:false,status:'invalid_album',message:'Escolha um álbum antes de pagar.'};
      if (!data.token || !data.paymentMethodId) {
        return {
          ok: false,
          paid: false,
          status: "invalid_token",
          message: "Dados do cartão incompletos. Verifique número, validade e CVV.",
        };
      }
      if (data.payerCpf.length !== 11) {
        return {
          ok: false,
          paid: false,
          status: "invalid_cpf",
          message: "Informe um CPF válido (11 dígitos) do titular do cartão.",
        };
      }

      const mpToken = await resolveMercadoPagoToken();
      if (!mpToken) {
        return {
          ok: false,
          paid: false,
          status: "not_configured",
          message: "Mercado Pago não configurado no servidor.",
        };
      }

      const catalog = await readDynamicPricingCatalog(true);
      if (!isBillingCutoverConfigured(process.env.BILLING_CREDIT_CUTOVER_AT) || catalog.paymentConfig.officialGateway !== 'mercado_pago' || !catalog.paymentConfig.cardEnabled) {
        return {ok:false,paid:false,status:'not_configured',message:'Pagamento temporariamente indisponível. Não faça outra cobrança.'};
      }
      const liveOffer = resolveAuthenticatedAlbumOffer(catalog, user);
      if (!matchesDisplayedAlbumPrice(liveOffer.priceBrl, liveOffer.postsCount, data.expectedPriceCents, data.expectedPosts)) {
        return {ok:false,paid:false,status:'price_changed',message:'O preço foi atualizado. Feche e reabra a cobrança para conferir o novo valor antes de pagar.'};
      }
      const safeInstallments = Math.min(data.installments, liveOffer.installmentsCount);
      const payerEmail =
        data.payerEmail && data.payerEmail.includes("@")
          ? data.payerEmail
          : user.email || "cliente@clauthor.com";

      const admin = createServiceClient();
      const requestId = data.requestId || data.token;
      const idempotencyKey = await stableAlbumIdempotencyKey(user.id,data.albumId,requestId,'card');
      const externalReference = `${user.id}:${data.albumId}:${data.requestId || idempotencyKey}`;

      const payload: Record<string, unknown> = {
        transaction_amount: Number(liveOffer.priceBrl.toFixed(2)),
        token: data.token,
        description: `Clauthor — Álbum de Estúdio (${liveOffer.postsCount} postagens)`,
        installments: safeInstallments,
        payment_method_id: data.paymentMethodId,
        payer: {
          email: payerEmail,
          identification: {
            type: "CPF",
            number: data.payerCpf,
          },
        },
        metadata: {
          user_id: user.id,
          album_id: data.albumId,
          posts_count: liveOffer.postsCount,
          offer_id: liveOffer.id,
          amount_brl: liveOffer.priceBrl,
          payment_method: "credit_card",
        },
        external_reference: externalReference,
        notification_url:`${stagingBillingOrigin(process.env.BILLING_ENVIRONMENT,process.env.BILLING_STAGING_ORIGIN) ?? pickMpReturnOrigin(process.env.APP_PUBLIC_URL)}/api/public/mercadopago/webhook`,
      };
      if (data.issuerId && /^\d+$/.test(data.issuerId)) {
        payload.issuer_id = Number(data.issuerId);
      }

      try {
        const res = await fetch("https://api.mercadopago.com/v1/payments", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${mpToken}`,
            "Content-Type": "application/json",
            "X-Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(15_000),
        });

        const mpJson = (await res.json().catch(() => ({}))) as {
          id?: number | string;
          status?: string;
          status_detail?: string;
          currency_id?:string;
          transaction_amount?:number;
          date_approved?:string;
          message?: string;
          transaction_details?: {
            total_paid_amount?: number;
            installment_amount?: number;
          };
        };

        const paymentId = mpJson.id ? String(mpJson.id) : undefined;
        const normalizedStatus = normalizeMercadoPagoStatus(mpJson.status);
        let verifiedReceipt: MercadoPagoReceipt | undefined;
        if (res.ok && mpJson.status === 'approved' && paymentId && /^\d+$/.test(paymentId)) {
          const checked = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`,{headers:{Authorization:`Bearer ${mpToken}`},signal:AbortSignal.timeout(10_000)}).catch(() => null);
          if (checked?.ok) verifiedReceipt = await checked.json().catch(() => undefined) as MercadoPagoReceipt | undefined;
        }
        const verifiedApproved = Boolean(verifiedReceipt && paymentId && verifiedAlbumPayment(verifiedReceipt, {userId:user.id,albumId:data.albumId,paymentId,reference:externalReference}) && verifiedReceipt.payment_type_id==='credit_card' &&
          Number(verifiedReceipt.metadata?.posts_count) === liveOffer.postsCount &&
          Math.round(Number(verifiedReceipt.transaction_amount)*100) === Math.round(liveOffer.priceBrl*100));
        const totalPaid = Number(mpJson.transaction_details?.total_paid_amount ?? liveOffer.priceBrl);
        const installmentVal = Number(
          mpJson.transaction_details?.installment_amount ?? totalPaid / safeInstallments,
        );

        if (paymentId) {
          await upsertPaymentLedgerRecord({
            provider: "mercadopago",
            externalId: paymentId,
            userId: user.id,
            userEmail: payerEmail,
            albumId: data.albumId,
            albumTitle: `Álbum (${liveOffer.postsCount} fotos)`,
            photoCount: liveOffer.postsCount,
            amountBrl: liveOffer.priceBrl,
            totalPaidBrl: verifiedApproved ? totalPaid : undefined,
            providerConfirmed: verifiedApproved,
            paidAt:verifiedReceipt?.date_approved,
            paymentMethod: `credit_card (${data.paymentMethodId})`,
            installments: safeInstallments,
            installmentAmountBrl: Number(installmentVal.toFixed(2)),
            status: normalizedStatus === "approved" && !verifiedApproved ? "pending" : normalizedStatus,
            statusDetail: mpJson.status_detail,
            fiscal: data.fiscal,
            nfseStatus: data.fiscal ? "pending_issuer_config" : "not_requested",
            historyDetail: `Pagamento transparente no popup (${mpJson.status ?? "unknown"})`,
          });
        }

        if (verifiedApproved && paymentId) {
          try {
          await creditApprovedMercadoPagoPayment(
            admin,
            user.id,
            paymentId,
            liveOffer.postsCount,
            "popup_card",
            {
              amountBrl: liveOffer.priceBrl,
              paidAt:verifiedReceipt?.date_approved,
              totalPaidBrl: totalPaid,
              methodLabel: `Cartão (${data.paymentMethodId.toUpperCase()})`,
              installments: safeInstallments,
              albumId: data.albumId,
            },
          );
          } catch {
            return { ok: true, paid: false, status: "pending", paymentId, message: "Pagamento aprovado pelo Mercado Pago. Aguardando sincronização dos créditos; não pague novamente." };
          }
          return {
            ok: true,
            paid: true,
            status: "approved",
            paymentId,
            message: `Pagamento aprovado! Liberando suas ${liveOffer.postsCount} fotos agora...`,
          };
        }

        if (mpJson.status === "approved" || mpJson.status === "in_process" || mpJson.status === "pending") {
          return {
            ok: true,
            paid: false,
            status: mpJson.status === "approved" ? "pending" : mpJson.status,
            paymentId,
            message: "Pagamento em análise pelo banco. Assim que confirmar, suas fotos serão liberadas automaticamente.",
          };
        }

        const friendlyReason =
          (mpJson.status_detail && CARD_REJECTION_MESSAGES[mpJson.status_detail]) ||
          mpJson.message ||
          "Pagamento recusado pelo emissor do cartão. Tente outro cartão ou pague à vista no Pix.";

        return {
          ok: false,
          paid: false,
          status: mpJson.status || "rejected",
          paymentId,
          message: friendlyReason,
        };
      } catch {
        return {
          ok: true,
          paid: false,
          status: "pending",
          paymentId: externalReference,
          message: "Confirmação pendente após falha de comunicação. Não pague novamente enquanto verificamos."
        };
      }
    },
  );


