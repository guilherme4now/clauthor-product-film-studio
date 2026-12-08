import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Check, Copy, Crown, Loader2, QrCode, Sparkles, X } from "lucide-react";
import { GLOBAL_PLANS, SINGLE_ALBUM_OFFER, type GlobalPlanId } from "@/lib/billing/pricing-catalog";
import { createSingleAlbumPixCheckout } from "@/lib/billing/pix-album.functions";
import { patchOnboardingSession, setPostAlbumOfferState } from "@/lib/onboarding/unified-session";

export interface PostAlbumOfferModalProps {
  open: boolean;
  albumId: string;
  albumTitle?: string;
  onClose: () => void;
  onChoosePlan: (planId: GlobalPlanId) => void;
}

export function PostAlbumOfferModal({
  open,
  albumId,
  albumTitle = "seu álbum",
  onClose,
  onChoosePlan,
}: PostAlbumOfferModalProps) {
  const requestPixCheckout = useServerFn(createSingleAlbumPixCheckout);
  const [selectedPlanId, setSelectedPlanId] = useState<GlobalPlanId>("scale");
  const [pixLoading, setPixLoading] = useState(false);
  const [pixFeedback, setPixFeedback] = useState<{
    type: "info" | "success" | "error";
    text: string;
    pixCode?: string;
    qrCodeBase64?: string;
    checkoutUrl?: string;
  } | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);

  if (!open) return null;

  const handleDismiss = () => {
    setPostAlbumOfferState("dismissed");
    onClose();
  };

  const handleChooseSubscription = () => {
    setPostAlbumOfferState("chose_plan");
    patchOnboardingSession(() => ({
      selectedPlan: {
        planId: selectedPlanId,
        billing: "monthly",
        planName: GLOBAL_PLANS.find((p) => p.id === selectedPlanId)?.name ?? "Profissional",
      },
    }));
    onChoosePlan(selectedPlanId);
  };

  const handleBuySingleAlbum = async () => {
    setPixLoading(true);
    setPixFeedback(null);
    try {
      const res = await requestPixCheckout({
        data: {
          albumId,
          returnOrigin: typeof window !== "undefined" ? window.location.origin : "",
        },
      });
      if (res.ok) {
        setPostAlbumOfferState("chose_album");
        patchOnboardingSession(() => ({
          albumEntitlement: {
            albumId,
            postsCount: res.postsCount,
            status: "pending_pix",
            updatedAt: new Date().toISOString(),
          },
        }));
        setPixFeedback({
          type: "success",
          text: res.message,
          pixCode: res.pixCopyPaste,
          qrCodeBase64: res.qrCodeBase64,
          checkoutUrl: res.checkoutUrl,
        });
      } else {
        setPixFeedback({
          type: res.notConfigured ? "info" : "error",
          text: res.message,
        });
      }
    } catch {
      setPixFeedback({
        type: "error",
        text: "Não conseguimos iniciar o pagamento Pix agora. Seu álbum continua salvo no painel.",
      });
    } finally {
      setPixLoading(false);
    }
  };

  const handleCopyPix = () => {
    if (!pixFeedback?.pixCode) return;
    navigator.clipboard?.writeText(pixFeedback.pixCode).catch(() => {});
    setCopiedPix(true);
    window.setTimeout(() => setCopiedPix(false), 2000);
  };

  return (
    <div
      className="cl-offer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-album-offer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !pixLoading) handleDismiss();
      }}
    >
      <div className="cl-offer-modal">
        <button
          type="button"
          className="cl-offer-close"
          onClick={handleDismiss}
          disabled={pixLoading}
          aria-label="Continuar no álbum"
        >
          <X size={18} />
        </button>

        <div className="cl-offer-header">
          <span className="cl-offer-eyebrow">
            <Sparkles size={13} aria-hidden="true" />
            Gostou da prévia? Libere seu álbum completo agora
          </span>
          <h2 id="post-album-offer-title">Libere 15 postagens em 2K de {albumTitle} sem marca d&apos;água</h2>
          <p>
            Pagamento único via Pix com aprovação instantânea no Mercado Pago — ou assine um plano para ter agentes de IA, Reels e vídeos todo mês.
          </p>
        </div>

        <div className="cl-offer-grid">
          {/* OPTION 1 — COMPRAR SOMENTE O ÁLBUM (PIX — PRIMARY) */}
          <div className="cl-offer-card is-highlighted">
            <span className="cl-offer-pill">
              <QrCode size={12} aria-hidden="true" />
              {SINGLE_ALBUM_OFFER.badge}
            </span>
            <h3>{SINGLE_ALBUM_OFFER.title}</h3>
            <div className="cl-offer-single-price">
              <strong>{SINGLE_ALBUM_OFFER.priceLabel}</strong>
              <span>{SINGLE_ALBUM_OFFER.postsCount} postagens · pagamento único</span>
            </div>
            <p className="cl-offer-desc">{SINGLE_ALBUM_OFFER.description}</p>

            <ul className="cl-offer-list">
              {SINGLE_ALBUM_OFFER.highlights.map((item) => (
                <li key={item}>
                  <Check size={14} aria-hidden="true" />
                  {item}
                </li>
              ))}
              <li>
                <Check size={14} aria-hidden="true" />
                Garantia de fidelidade: não ficou igualzinho? Refazemos grátis
              </li>
            </ul>

            {pixFeedback && (
              <div className={`cl-offer-pix-box is-${pixFeedback.type}`} role="status">
                <p>{pixFeedback.text}</p>
                {pixFeedback.qrCodeBase64 && (
                  <div style={{ display: "flex", justifyContent: "center", margin: "10px 0" }}>
                    <img
                      src={`data:image/png;base64,${pixFeedback.qrCodeBase64}`}
                      alt="QR Code Pix"
                      style={{
                        width: 184,
                        height: 184,
                        borderRadius: 12,
                        background: "#ffffff",
                        padding: 8,
                      }}
                    />
                  </div>
                )}
                {pixFeedback.pixCode && (
                  <button type="button" className="cl-offer-pix-copy" onClick={handleCopyPix}>
                    <Copy size={13} aria-hidden="true" />
                    {copiedPix ? "Código Pix copiado!" : "Copiar código Pix"}
                  </button>
                )}
                {pixFeedback.checkoutUrl && (
                  <a
                    href={pixFeedback.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cl-offer-pix-link"
                  >
                    Abrir QR Code Pix
                  </a>
                )}
              </div>
            )}

            <button
              type="button"
              className="cl-offer-cta is-primary"
              disabled={pixLoading}
              onClick={handleBuySingleAlbum}
            >
              {pixLoading ? (
                <>
                  <Loader2 size={15} className="ms-spinner" aria-hidden="true" />
                  Preparando Pix…
                </>
              ) : (
                <>
                  {SINGLE_ALBUM_OFFER.ctaLabel}
                  <ArrowRight size={15} aria-hidden="true" />
                </>
              )}
            </button>
            <p style={{ margin: "10px 0 0", fontSize: 11, opacity: 0.72, textAlign: "center" }}>
              ★★★★★ 4,9/5 (+1.200 fotos geradas) · Pix processado com segurança pelo Mercado Pago
            </p>
          </div>

          {/* OPTION 2 — ASSINATURA CLAUTHOR */}
          <div className="cl-offer-card">
            <span className="cl-offer-pill is-subtle">
              <Crown size={12} aria-hidden="true" />
              Acesso completo mensal
            </span>
            <h3>Assinatura Clauthor</h3>
            <p className="cl-offer-desc">
              Além de desbloquear seu álbum, tenha acesso aos agentes de IA, chat unificado, vídeos
              com Influencer IA, Reels Studio e campanhas todos os meses.
            </p>

            <div
              className="cl-offer-plan-picker"
              role="radiogroup"
              aria-label="Escolha o plano Clauthor"
            >
              {GLOBAL_PLANS.map((plan) => {
                const active = selectedPlanId === plan.id;
                const tokensMillions = `${plan.tokensLimit / 1_000_000}M tokens/mês`;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`cl-offer-plan-option ${active ? "is-selected" : ""}`}
                    onClick={() => setSelectedPlanId(plan.id)}
                  >
                    <div>
                      <strong>{plan.name}</strong>
                      <span>
                        {tokensMillions} · {plan.creditsIncluded} créditos de vídeo
                      </span>
                    </div>
                    <span className="cl-offer-plan-price">
                      R$ {plan.monthlyPriceBrl}
                      <small>/mês</small>
                    </span>
                  </button>
                );
              })}
            </div>

            <ul className="cl-offer-list">
              <li>
                <Check size={14} aria-hidden="true" />
                Álbuns sazonais + fotos em alta resolução sem marca d&apos;água
              </li>
              <li>
                <Check size={14} aria-hidden="true" />
                Agentes de IA, Reels Studio e Influencer IA incluídos
              </li>
              <li>
                <Check size={14} aria-hidden="true" />
                Cancele quando quiser, sem fidelidade
              </li>
            </ul>

            <button
              type="button"
              className="cl-offer-cta is-secondary"
              onClick={handleChooseSubscription}
            >
              Conhecer planos e fazer upgrade
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="cl-offer-footer">
          <button type="button" className="cl-offer-skip" onClick={handleDismiss}>
            Agora não, quero continuar editando meu álbum
          </button>
        </div>
      </div>
    </div>
  );
}
