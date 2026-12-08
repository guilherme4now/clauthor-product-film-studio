import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { GLOBAL_PLANS, SINGLE_ALBUM_OFFER, type GlobalPlanId } from "@/lib/billing/pricing-catalog";
import { checkSingleAlbumPixStatus, createSingleAlbumPixCheckout } from "@/lib/billing/pix-album.functions";
import { patchOnboardingSession, setPostAlbumOfferState } from "@/lib/onboarding/unified-session";

export interface PostAlbumOfferModalProps {
  open: boolean;
  albumId: string;
  albumTitle?: string;
  onClose: () => void;
  onChoosePlan: (planId: GlobalPlanId) => void;
  onPixApproved?: () => void;
}

function resolveQrImageSrc(qrCodeBase64?: string, pixCode?: string, fallbackToUrl?: boolean): string | null {
  if (!fallbackToUrl && qrCodeBase64 && qrCodeBase64.trim().length > 20) {
    const clean = qrCodeBase64.trim();
    if (clean.startsWith("data:image/")) return clean;
    return `data:image/png;base64,${clean.replace(/\s+/g, "")}`;
  }
  if (pixCode && pixCode.trim().length > 10) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&ecc=M&data=${encodeURIComponent(pixCode.trim())}`;
  }
  return null;
}

export function PostAlbumOfferModal({
  open,
  albumId,
  albumTitle = "seu álbum",
  onClose,
  onChoosePlan,
  onPixApproved,
}: PostAlbumOfferModalProps) {
  const requestPixCheckout = useServerFn(createSingleAlbumPixCheckout);
  const pollPixStatus = useServerFn(checkSingleAlbumPixStatus);
  const [selectedPlanId, setSelectedPlanId] = useState<GlobalPlanId>("scale");
  const [pixLoading, setPixLoading] = useState(false);
  const [pixApproved, setPixApproved] = useState(false);
  const [pixFeedback, setPixFeedback] = useState<{
    type: "info" | "success" | "error";
    text: string;
    paymentId?: string;
    pixCode?: string;
    qrCodeBase64?: string;
    checkoutUrl?: string;
  } | null>(null);
  const [qrImgFallback, setQrImgFallback] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);

  const isPixReady = pixFeedback?.type === "success" && Boolean(pixFeedback.pixCode || pixFeedback.qrCodeBase64);

  // Real-time Pix confirmation polling (every 4s) so payment auto-unlocks and starts generating 15 clean photos
  useEffect(() => {
    if (!open || !isPixReady || pixApproved) return;
    let active = true;
    let closeTimer: number | null = null;

    const checkOnce = async () => {
      try {
        const res = await pollPixStatus({ data: { paymentId: pixFeedback?.paymentId } });
        if (!active || !res?.paid) return;
        setPixApproved(true);
        patchOnboardingSession(() => ({
          albumEntitlement: {
            albumId,
            postsCount: SINGLE_ALBUM_OFFER.postsCount,
            status: "paid",
            updatedAt: new Date().toISOString(),
          },
        }));
        closeTimer = window.setTimeout(() => {
          if (!active) return;
          onClose();
          onPixApproved?.();
        }, 1400);
      } catch {
        // silent retry on next tick
      }
    };

    const intervalId = window.setInterval(() => {
      void checkOnce();
    }, 4000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      if (closeTimer) window.clearTimeout(closeTimer);
    };
  }, [open, isPixReady, pixApproved, pixFeedback?.paymentId, albumId, pollPixStatus, onClose, onPixApproved]);

  if (!open) return null;

  const qrSrc = isPixReady
    ? resolveQrImageSrc(pixFeedback?.qrCodeBase64, pixFeedback?.pixCode, qrImgFallback)
    : null;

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
    setPixApproved(false);
    setQrImgFallback(false);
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
          paymentId: res.paymentId,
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
    window.setTimeout(() => setCopiedPix(false), 2600);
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
      <div className={`cl-offer-modal ${isPixReady ? "is-pix-stage" : ""}`}>
        <button
          type="button"
          className="cl-offer-close"
          onClick={handleDismiss}
          disabled={pixLoading}
          aria-label="Fechar janela de pagamento"
        >
          <X size={18} />
        </button>

        {/* Top Security & Credibility Bar */}
        <div className="cl-offer-trustbar">
          <span>
            <Lock size={12} aria-hidden="true" /> Checkout Seguro SSL
          </span>
          <span className="cl-offer-trust-dot" aria-hidden="true">·</span>
          <span>
            <ShieldCheck size={12} aria-hidden="true" /> Mercado Pago · Pix Oficial
          </span>
          <span className="cl-offer-trust-dot" aria-hidden="true">·</span>
          <span>Liberação automática em segundos</span>
        </div>

        {isPixReady ? (
          /* ── DEDICATED HIGH-TRUST PIX CHECKOUT VIEW ── */
          <div className="cl-pix-stage">
            <div className="cl-pix-stage-head">
              <span className="cl-pix-status-pill">
                <span className="cl-pix-pulse" aria-hidden="true" />
                {pixApproved ? "Pagamento Pix confirmado!" : "Aguardando pagamento Pix · Verificação automática"}
              </span>
              <h2 id="post-album-offer-title">
                {pixApproved
                  ? "Pix aprovado! Gerando suas 15 postagens em 2K…"
                  : "Escaneie o QR Code ou copie o código Pix"}
              </h2>
              <p>
                {pixApproved ? (
                  <>Tudo liberado sem marca d&apos;água. Redirecionando para o seu álbum agora…</>
                ) : (
                  <>
                    Assim que o banco confirmar, suas <strong>15 postagens em 2K sem marca d&apos;água</strong> de {albumTitle} começam a ser geradas automaticamente.
                  </>
                )}
              </p>
            </div>

            <div className="cl-pix-summary-bar">
              <div>
                <strong>{SINGLE_ALBUM_OFFER.title}</strong>
                <span>Pagamento único · Sem mensalidade · Garantia de fidelidade</span>
              </div>
              <div className="cl-pix-summary-price">
                <strong>{SINGLE_ALBUM_OFFER.priceLabel}</strong>
                <small>R$ 3,33/foto</small>
              </div>
            </div>

            <div className="cl-pix-stage-body">
              <div className="cl-pix-qr-card">
                {qrSrc ? (
                  <img
                    src={qrSrc}
                    alt="QR Code Pix para liberar 15 postagens"
                    className="cl-pix-qr-img"
                    onError={() => {
                      if (!qrImgFallback && pixFeedback?.pixCode) {
                        setQrImgFallback(true);
                      }
                    }}
                  />
                ) : (
                  <div className="cl-pix-qr-placeholder">
                    <QrCode size={42} />
                    <span>Use o código Pix Copia e Cola ao lado</span>
                  </div>
                )}
                <span className="cl-pix-qr-caption">
                  <Lock size={11} aria-hidden="true" /> Pix Banco Central · Mercado Pago
                </span>
              </div>

              <div className="cl-pix-actions-col">
                <div className="cl-pix-steps">
                  <div>
                    <span className="cl-pix-step-num">1</span>
                    <span>Abra o app do seu banco e escolha <strong>Pix</strong></span>
                  </div>
                  <div>
                    <span className="cl-pix-step-num">2</span>
                    <span>Aponte a câmera para o QR Code ou toque em <strong>Copiar código</strong></span>
                  </div>
                  <div>
                    <span className="cl-pix-step-num">3</span>
                    <span>Confirme R$ 50,00 — liberação automática em segundos</span>
                  </div>
                </div>

                {pixFeedback?.pixCode && (
                  <>
                    <div className="cl-pix-code-preview" title={pixFeedback.pixCode}>
                      {pixFeedback.pixCode}
                    </div>
                    <button
                      type="button"
                      className={`cl-offer-cta is-primary cl-pix-copy-main ${copiedPix ? "is-copied" : ""}`}
                      onClick={handleCopyPix}
                    >
                      {copiedPix ? (
                        <>
                          <CheckCircle2 size={16} aria-hidden="true" />
                          Código Pix copiado! Abra seu banco
                        </>
                      ) : (
                        <>
                          <Copy size={15} aria-hidden="true" />
                          Copiar código Pix (Copia e Cola)
                        </>
                      )}
                    </button>
                  </>
                )}

                {pixFeedback?.checkoutUrl && (
                  <a
                    href={pixFeedback.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cl-pix-external-link"
                  >
                    <ExternalLink size={13} aria-hidden="true" />
                    Abrir comprovante oficial no Mercado Pago
                  </a>
                )}
              </div>
            </div>

            <div className="cl-pix-stage-footer">
              <button
                type="button"
                className="cl-offer-skip"
                onClick={() => setPixFeedback(null)}
              >
                <ArrowLeft size={13} aria-hidden="true" /> Voltar para opções de planos
              </button>
              <button type="button" className="cl-offer-skip" onClick={handleDismiss}>
                Já paguei · Voltar ao meu álbum
              </button>
            </div>
          </div>
        ) : (
          /* ── INITIAL OFFER COMPARISON VIEW ── */
          <>
            <div className="cl-offer-header">
              <span className="cl-offer-eyebrow">
                <Sparkles size={13} aria-hidden="true" />
                Liberação imediata · 2K sem marca d&apos;água
              </span>
              <h2 id="post-album-offer-title">
                Libere 15 postagens em 2K de {albumTitle}
              </h2>
              <p>
                Pague uma única vez no Pix com aprovação instantânea ou escolha uma assinatura mensal para liberar todos os times de IA.
              </p>
            </div>

            <div className="cl-offer-grid">
              {/* OPTION 1 — ÁLBUM AVULSO VIA PIX (DESTAQUE PRINCIPAL) */}
              <div className="cl-offer-card is-highlighted">
                <span className="cl-offer-pill">
                  <QrCode size={12} aria-hidden="true" />
                  Mais escolhido · Pagamento único
                </span>
                <h3>{SINGLE_ALBUM_OFFER.title}</h3>
                <div className="cl-offer-single-price">
                  <strong>{SINGLE_ALBUM_OFFER.priceLabel}</strong>
                  <span>R$ 3,33 por foto · Sem mensalidade</span>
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

                {pixFeedback && pixFeedback.type !== "success" && (
                  <div className={`cl-offer-pix-box is-${pixFeedback.type}`} role="status">
                    <p>{pixFeedback.text}</p>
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
                      Gerando QR Code Pix…
                    </>
                  ) : (
                    <>
                      <QrCode size={15} aria-hidden="true" />
                      Gerar QR Code Pix · R$ 50
                      <ArrowRight size={15} aria-hidden="true" />
                    </>
                  )}
                </button>
                <p className="cl-offer-card-note">
                  ★★★★★ 4,9/5 (+1.200 fotos geradas) · Pix seguro Mercado Pago
                </p>
              </div>

              {/* OPTION 2 — ASSINATURA CLAUTHOR */}
              <div className="cl-offer-card">
                <span className="cl-offer-pill is-subtle">
                  <Crown size={12} aria-hidden="true" />
                  Para quem posta todo mês
                </span>
                <h3>Assinatura Clauthor</h3>
                <p className="cl-offer-desc">
                  Desbloqueie o álbum e tenha acesso contínuo aos agentes de IA, Influencer IA, Reels Studio e campanhas mensais.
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
                    Álbuns sazonais + fotos em 2K sem marca d&apos;água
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
                  Ver planos e fazer upgrade
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="cl-offer-footer">
              <button type="button" className="cl-offer-skip" onClick={handleDismiss}>
                Agora não, quero continuar vendo minha prévia
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
