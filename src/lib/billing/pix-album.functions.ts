import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServiceClient } from "@/lib/backend/clients.server";
import { SINGLE_ALBUM_OFFER } from "@/lib/billing/pricing-catalog";

export type SingleAlbumPixResult =
  | {
      ok: true;
      status: "pending_pix";
      provider: "asaas" | "mercadopago" | "stripe";
      amountBrl: number;
      postsCount: number;
      albumId: string;
      checkoutUrl?: string;
      pixCopyPaste?: string;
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

/**
 * Prepares a single-album one-time Pix checkout (15 posts for R$ 50,00 by default).
 *
 * IMPORTANT: Never fakes Pix confirmation or unlocks entitlements without a verified
 * payment gateway response / webhook. When no Pix provider key is configured in Secrets,
 * returns an honest `notConfigured: true` status.
 */
export const createSingleAlbumPixCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { albumId: string; returnOrigin?: string }) => {
    const albumId =
      typeof input?.albumId === "string" && input.albumId.trim()
        ? input.albumId.trim()
        : "album-natal-produtos";
    const returnOrigin = typeof input?.returnOrigin === "string" ? input.returnOrigin.trim() : "";
    return { albumId, returnOrigin };
  })
  .handler(async ({ data, context }): Promise<SingleAlbumPixResult> => {
    const { data: userData } = await context.supabase.auth.getUser();
    const user = userData.user;
    if (!user) {
      return {
        ok: false,
        amountBrl: SINGLE_ALBUM_OFFER.priceBrl,
        postsCount: SINGLE_ALBUM_OFFER.postsCount,
        albumId: data.albumId,
        message: "Faça login para gerar o pagamento Pix do seu álbum.",
      };
    }

    const asaasKey = process.env.ASAAS_API_KEY?.trim();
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

    if (!asaasKey && !mpToken) {
      return {
        ok: false,
        notConfigured: true,
        amountBrl: SINGLE_ALBUM_OFFER.priceBrl,
        postsCount: SINGLE_ALBUM_OFFER.postsCount,
        albumId: data.albumId,
        message:
          "O pagamento via Pix ainda está sendo conectado no servidor (cole o Access Token do Mercado Pago em Admin → APIs → Mercado Pago). Nenhuma cobrança foi gerada e seu álbum continua salvo.",
      };
    }

    // Real Mercado Pago Pix payment creation when MERCADO_PAGO_ACCESS_TOKEN is configured (Secrets or Admin APIs)
    if (mpToken) {
      try {
        const publicBase = (
          process.env.APP_PUBLIC_URL?.trim() || "https://clauthor.com"
        ).replace(/\/+$/, "");

        const res = await fetch("https://api.mercadopago.com/v1/payments", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${mpToken}`,
            "Content-Type": "application/json",
            "X-Idempotency-Key": `album-${user.id}-${data.albumId}-${Date.now()}`,
          },
          body: JSON.stringify({
            transaction_amount: SINGLE_ALBUM_OFFER.priceBrl,
            description: `Clauthor — Álbum (${SINGLE_ALBUM_OFFER.postsCount} postagens)`,
            payment_method_id: "pix",
            notification_url: `${publicBase}/api/public/mercadopago/webhook`,
            payer: {
              email: user.email || `cliente-${user.id}@clauthor.app`,
            },
            metadata: {
              user_id: user.id,
              album_id: data.albumId,
              posts_count: SINGLE_ALBUM_OFFER.postsCount,
              offer_id: SINGLE_ALBUM_OFFER.id,
            },
          }),
        });

        const payload = (await res.json().catch(() => ({}))) as {
          point_of_interaction?: {
            transaction_data?: { qr_code?: string; ticket_url?: string };
          };
          message?: string;
        };

        if (!res.ok) {
          return {
            ok: false,
            amountBrl: SINGLE_ALBUM_OFFER.priceBrl,
            postsCount: SINGLE_ALBUM_OFFER.postsCount,
            albumId: data.albumId,
            message:
              payload.message ||
              "Não foi possível gerar o QR Code Pix agora. Tente novamente em instantes.",
          };
        }

        const qrCode = payload.point_of_interaction?.transaction_data?.qr_code;
        const ticketUrl = payload.point_of_interaction?.transaction_data?.ticket_url;

        return {
          ok: true,
          status: "pending_pix",
          provider: "mercadopago",
          amountBrl: SINGLE_ALBUM_OFFER.priceBrl,
          postsCount: SINGLE_ALBUM_OFFER.postsCount,
          albumId: data.albumId,
          pixCopyPaste: qrCode,
          checkoutUrl: ticketUrl,
          message:
            "Pix gerado! Após a confirmação automática do pagamento, suas 15 postagens serão liberadas.",
        };
      } catch {
        return {
          ok: false,
          amountBrl: SINGLE_ALBUM_OFFER.priceBrl,
          postsCount: SINGLE_ALBUM_OFFER.postsCount,
          albumId: data.albumId,
          message: "Erro ao conectar com o gateway Pix. Tente novamente em instantes.",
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
        "A chave Asaas está detectada, mas o webhook de confirmação automática do álbum avulso ainda precisa ser finalizado para liberar o Pix.",
    };
  });
