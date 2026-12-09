import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  Lock,
  QrCode,
  X,
} from "lucide-react";
import { GLOBAL_PLANS, SINGLE_ALBUM_OFFER, type GlobalPlanId } from "@/lib/billing/pricing-catalog";
import {
  checkSingleAlbumPixStatus,
  createSingleAlbumPixCheckout,
  getMercadoPagoInstallments,
  type MercadoPagoInstallmentOption,
} from "@/lib/billing/pix-album.functions";
import { patchOnboardingSession, setPostAlbumOfferState } from "@/lib/onboarding/unified-session";

export interface PostAlbumOfferModalProps {
  open: boolean;
  albumId: string;
  albumTitle?: string;
  onClose: () => void;
  onChoosePlan: (planId: GlobalPlanId) => void;
  onPixApproved?: () => void;
}

function formatCpfInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

function formatCnpjInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 14);
  return digits
    .replace(/(\d{2})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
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
  const fetchInstallments = useServerFn(getMercadoPagoInstallments);
  const [mode, setMode] = useState<"pix" | "subscription">("pix");
  const [singlePayMethod, setSinglePayMethod] = useState<"pix" | "card">("pix");
  const [installmentOptions, setInstallmentOptions] = useState<MercadoPagoInstallmentOption[]>([]);
  const [selectedInstallmentCount, setSelectedInstallmentCount] = useState<number>(5);
  const [selectedPlanId, setSelectedPlanId] = useState<GlobalPlanId>("scale");
  const [payerCpf, setPayerCpf] = useState("");
  const [wantsInvoice, setWantsInvoice] = useState(false);
  const [fiscalType, setFiscalType] = useState<"pf" | "pj">("pf");
  const [fiscalName, setFiscalName] = useState("");
  const [fiscalDoc, setFiscalDoc] = useState("");
  const [fiscalEmail, setFiscalEmail] = useState("");
  const [fiscalMunicipal, setFiscalMunicipal] = useState("");
  const [fiscalAddress, setFiscalAddress] = useState("");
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

  const isPixQrReady =
    pixFeedback?.type === "success" && Boolean(pixFeedback.pixCode || pixFeedback.qrCodeBase64);
  const isHostedCheckoutReady =
    pixFeedback?.type === "success" && !isPixQrReady && Boolean(pixFeedback.checkoutUrl);

  // Load real installment terms (1x-5x with real interest) from Mercado Pago API when modal opens
  useEffect(() => {
    if (!open) return;
    let active = true;
    void fetchInstallments()
      .then((res) => {
        if (active && res?.ok && res.options.length > 0) {
          setInstallmentOptions(res.options);
          const maxOpt = res.options[res.options.length - 1];
          if (maxOpt) setSelectedInstallmentCount(maxOpt.installments);
        }
      })
      .catch(() => {
        // Honest fallback: checkout displays exact rates at Mercado Pago
      });
    return () => {
      active = false;
    };
  }, [open, fetchInstallments]);

  // Real-time Pix / Card confirmation polling (every 4s) so payment auto-unlocks and starts generating 15 clean photos
  useEffect(() => {
    if (!open || (!isPixQrReady && !isHostedCheckoutReady) || pixApproved) return;
    let active = true;
    let closeTimer: number | null = null;

    const checkOnce = async () => {
      try {
        const res = await pollPixStatus({ data: { paymentId: pixFeedback?.paymentId, albumId } });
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
  }, [
    open,
    isPixQrReady,
    isHostedCheckoutReady,
    pixApproved,
    pixFeedback?.paymentId,
    albumId,
    pollPixStatus,
    onClose,
    onPixApproved,
  ]);

  if (!open) return null;

  const qrSrc = isPixQrReady
    ? resolveQrImageSrc(pixFeedback?.qrCodeBase64, pixFeedback?.pixCode, qrImgFallback)
    : null;

  const selectedPlan = GLOBAL_PLANS.find((p) => p.id === selectedPlanId) ?? GLOBAL_PLANS[1];
  const activeInstallment =
    installmentOptions.find((o) => o.installments === selectedInstallmentCount) ??
    installmentOptions[installmentOptions.length - 1] ??
    null;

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
        planName: selectedPlan?.name ?? "Profissional",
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
      const fiscalPayload = wantsInvoice
        ? fiscalType === "pf"
          ? {
              personType: "pf" as const,
              fullName: fiscalName.trim(),
              cpf: (fiscalDoc || payerCpf).replace(/\D/g, ""),
              email: fiscalEmail.trim(),
              address: fiscalAddress.trim() || undefined,
            }
          : {
              personType: "pj" as const,
              companyName: fiscalName.trim(),
              cnpj: fiscalDoc.replace(/\D/g, ""),
              municipalInscription: fiscalMunicipal.trim() || undefined,
              email: fiscalEmail.trim(),
              address: fiscalAddress.trim() || undefined,
            }
        : undefined;

      const res = await requestPixCheckout({
        data: {
          albumId,
          returnOrigin: typeof window !== "undefined" ? window.location.origin : "",
          payerCpf: payerCpf.replace(/\D/g, ""),
          paymentMethod: singlePayMethod,
          fiscal: fiscalPayload,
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
        text: "Não conseguimos iniciar o pagamento agora. Seu álbum continua salvo.",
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

  const isPixMode = mode === "pix";
  const isCardSelected = isPixMode && singlePayMethod === "card";
  const cardInstallmentSummary = activeInstallment
    ? `${activeInstallment.installments}x de ${formatBrl(activeInstallment.installmentAmount)}${activeInstallment.installmentRate > 0 ? " (com juros)" : ""}`
    : "Até 5x no cartão (com juros do Mercado Pago)";
  const cardTotalLabel = activeInstallment
    ? formatBrl(activeInstallment.totalAmount)
    : `${SINGLE_ALBUM_OFFER.priceLabel} + juros`;
  const summaryTitle = isPixMode
    ? `Álbum 2K · ${SINGLE_ALBUM_OFFER.postsCount} fotos`
    : `Assinatura ${selectedPlan.name}`;
  const summarySubtitle = isPixMode
    ? isCardSelected
      ? `${albumTitle} · ${cardInstallmentSummary}`
      : `${albumTitle} · À vista no Pix`
    : `${selectedPlan.tokensLimit / 1_000_000}M tokens/mês · ${selectedPlan.creditsIncluded} créditos de vídeo`;
  const summaryPrice = isPixMode
    ? SINGLE_ALBUM_OFFER.priceLabel
    : `R$ ${selectedPlan.monthlyPriceBrl},00`;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-album-offer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !pixLoading) handleDismiss();
      }}
    >
      <div className="relative max-h-[92vh] w-full max-w-[820px] overflow-y-auto rounded-[22px] bg-[#F8F8FA] text-[#111111] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.5)]">
        {/* Minimal Centered Top Header Bar */}
        <div className="relative flex items-center justify-center border-b border-[#EAEAEF] bg-white px-6 py-4">
          <h2
            id="post-album-offer-title"
            className="text-[15px] font-semibold tracking-[-0.015em] text-[#111111]"
          >
            Finalizar pagamento
          </h2>
          <button
            type="button"
            onClick={handleDismiss}
            disabled={pixLoading}
            aria-label="Fechar janela de pagamento"
            className="absolute right-4 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#71717A] transition-colors hover:bg-[#F3F3F6] hover:text-[#111111]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 2-Column Ultra-Minimalist Checkout Grid */}
        <div className="grid grid-cols-1 gap-6 p-5 sm:p-8 md:grid-cols-12 md:items-start">
          {/* LEFT CARD — Payment Method / Visual Card / QR Code */}
          <div className="rounded-2xl border border-[#EAEAEF] bg-white p-6 shadow-[0_12px_32px_-16px_rgba(17,17,17,0.1)] md:col-span-6">
            {isPixMode ? (
              isPixQrReady ? (
                <div className="space-y-4 text-center">
                  <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                    {pixApproved ? "Pagamento confirmado!" : "Aguardando pagamento Pix"}
                  </div>

                  <div className="mx-auto flex w-fit flex-col items-center rounded-2xl border border-[#EAEAEF] bg-[#FAFAFC] p-4">
                    {qrSrc ? (
                      <img
                        src={qrSrc}
                        alt="QR Code Pix"
                        className="h-44 w-44 rounded-lg bg-white p-1"
                        onError={() => {
                          if (!qrImgFallback && pixFeedback?.pixCode) {
                            setQrImgFallback(true);
                          }
                        }}
                      />
                    ) : (
                      <div className="flex h-44 w-44 flex-col items-center justify-center gap-2 text-xs text-[#71717A]">
                        <QrCode className="h-10 w-10" />
                        <span>Use o código abaixo</span>
                      </div>
                    )}
                  </div>

                  {pixFeedback?.pixCode && (
                    <div className="space-y-2.5 text-left">
                      <div className="truncate rounded-xl border border-[#E4E4E7] bg-[#FAFAFC] px-3 py-2 font-mono text-[11px] text-[#52525B]">
                        {pixFeedback.pixCode}
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyPix}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-black"
                      >
                        {copiedPix ? (
                          <>
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            Código Pix copiado!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copiar Pix Copia e Cola
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {pixFeedback?.checkoutUrl && (
                    <a
                      href={pixFeedback.checkoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4F46E5] underline underline-offset-4 hover:text-[#3730A3]"
                    >
                      Abrir no Mercado Pago <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ) : isHostedCheckoutReady && pixFeedback?.checkoutUrl ? (
                <div className="space-y-4">
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#4F6EF7] via-[#6B84FA] to-[#9AAEFD] p-5 text-white shadow-inner">
                    <div className="flex items-center justify-between text-xs font-semibold opacity-90">
                      <span>Mercado Pago · Checkout Seguro</span>
                      <Lock className="h-3.5 w-3.5" />
                    </div>
                    <div className="mt-7 font-mono text-lg font-semibold tracking-wider">
                      {isCardSelected ? cardInstallmentSummary : SINGLE_ALBUM_OFFER.priceLabel}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] opacity-90">
                      <span>{isCardSelected ? `Total: ${cardTotalLabel}` : "À vista no Pix ou até 5x no cartão"}</span>
                      <span>Liberação automática</span>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[#52525B]">
                    Seu link seguro do Mercado Pago está pronto. Conclua via{" "}
                    <strong>{isCardSelected ? cardInstallmentSummary : "Pix ou Cartão (até 5x)"}</strong> e suas 15 fotos 2K são liberadas automaticamente após confirmação.
                  </p>
                  <a
                    href={pixFeedback.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-black"
                  >
                    Abrir checkout Mercado Pago <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setPixFeedback(null)}
                    className="w-full text-center text-[11.5px] font-medium text-[#52525B] underline underline-offset-4 hover:text-[#111111]"
                  >
                    Trocar forma de pagamento
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Pix vs Cartão até 5x toggle */}
                  <div
                    role="tablist"
                    aria-label="Forma de pagamento do álbum"
                    className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F2F2F6] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={singlePayMethod === "pix"}
                      onClick={() => {
                        setSinglePayMethod("pix");
                        setPixFeedback(null);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                        singlePayMethod === "pix"
                          ? "bg-white text-[#111111] shadow-sm"
                          : "text-[#52525B] hover:text-[#111111]"
                      }`}
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Pix · R$ 50 à vista
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={singlePayMethod === "card"}
                      onClick={() => {
                        setSinglePayMethod("card");
                        setPixFeedback(null);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                        singlePayMethod === "card"
                          ? "bg-white text-[#111111] shadow-sm"
                          : "text-[#52525B] hover:text-[#111111]"
                      }`}
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      Cartão · até 5x
                    </button>
                  </div>

                  {/* Sculptural Clean Visual Card */}
                  {isCardSelected ? (
                    <div className="space-y-3">
                      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#18181B] via-[#27272A] to-[#3F3F46] p-5 text-white shadow-sm">
                        <div className="flex items-center justify-between">
                          <CreditCard className="h-5 w-5 opacity-90" />
                          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] opacity-95">
                            MERCADO PAGO · ATÉ 5X
                          </span>
                        </div>
                        <div className="mt-6 font-mono text-base font-semibold tracking-wide sm:text-lg">
                          {cardInstallmentSummary}
                        </div>
                        <div className="mt-2.5 flex items-center justify-between text-[11px] opacity-90">
                          <span>Total: {cardTotalLabel}</span>
                          <span>À vista: {SINGLE_ALBUM_OFFER.priceLabel}</span>
                        </div>
                      </div>

                      {installmentOptions.length > 0 ? (
                        <div>
                          <label htmlFor="mp-installment-select" className="block text-xs font-semibold text-[#111111]">
                            Simular parcelas (taxas oficiais Mercado Pago)
                          </label>
                          <select
                            id="mp-installment-select"
                            value={selectedInstallmentCount}
                            onChange={(e) => setSelectedInstallmentCount(Number(e.target.value))}
                            className="mt-1.5 w-full rounded-xl border border-[#E4E4E7] bg-white px-3 py-2.5 text-xs font-medium text-[#111111] focus:border-[#111111] focus:outline-none"
                          >
                            {installmentOptions.map((opt) => (
                              <option key={opt.installments} value={opt.installments}>
                                {opt.installments}x de {formatBrl(opt.installmentAmount)} · Total {formatBrl(opt.totalAmount)}
                                {opt.installmentRate > 0 ? " (com juros)" : " (à vista)"}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <p className="text-[11px] leading-relaxed text-[#52525B]">
                          Parcelamento em até <strong>5x com juros</strong> calculados diretamente pelo Mercado Pago no checkout seguro (valor à vista: <strong>{SINGLE_ALBUM_OFFER.priceLabel}</strong>).
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#526BF5] via-[#758AF8] to-[#A5B4FC] p-5 text-white shadow-sm">
                      <div className="flex items-center justify-between">
                        <QrCode className="h-5 w-5 opacity-90" />
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] opacity-95">
                          PIX · À VISTA
                        </span>
                      </div>
                      <div className="mt-7 font-mono text-xl font-semibold tracking-wide">
                        {SINGLE_ALBUM_OFFER.priceLabel}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-[11.5px] opacity-90">
                        <span>15 fotos 2K sem marca d&apos;água</span>
                        <span>R$ 3,33/foto</span>
                      </div>
                    </div>
                  )}

                  {/* Minimal Clean Input */}
                  <div>
                    <label htmlFor="pix-cpf-input" className="block text-xs font-semibold text-[#111111]">
                      CPF do pagador <span className="font-normal text-[#71717A]">(opcional)</span>
                    </label>
                    <input
                      id="pix-cpf-input"
                      type="text"
                      inputMode="numeric"
                      value={payerCpf}
                      onChange={(e) => setPayerCpf(formatCpfInput(e.target.value))}
                      placeholder="000.000.000-00"
                      className="mt-1.5 w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-sm text-[#111111] placeholder:text-[#A1A1AA] focus:border-[#111111] focus:outline-none"
                    />
                  </div>

                  {/* Optional Fiscal / Nota Fiscal PF / PJ Section */}
                  <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFC] p-3">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#111111]">
                      <input
                        type="checkbox"
                        checked={wantsInvoice}
                        onChange={(e) => setWantsInvoice(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#111111]"
                      />
                      <span>Informar dados para Nota Fiscal (PF ou PJ)</span>
                    </label>
                    {wantsInvoice && (
                      <div className="mt-3 space-y-2.5">
                        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#ECECF1] p-1">
                          <button
                            type="button"
                            onClick={() => {
                              setFiscalType("pf");
                              setFiscalDoc("");
                            }}
                            className={`rounded-md py-1.5 text-[11px] font-semibold ${
                              fiscalType === "pf" ? "bg-white text-[#111111] shadow-sm" : "text-[#52525B]"
                            }`}
                          >
                            Pessoa Física (CPF)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFiscalType("pj");
                              setFiscalDoc("");
                            }}
                            className={`rounded-md py-1.5 text-[11px] font-semibold ${
                              fiscalType === "pj" ? "bg-white text-[#111111] shadow-sm" : "text-[#52525B]"
                            }`}
                          >
                            Pessoa Jurídica (CNPJ)
                          </button>
                        </div>
                        <input
                          type="text"
                          value={fiscalName}
                          onChange={(e) => setFiscalName(e.target.value)}
                          placeholder={fiscalType === "pf" ? "Nome completo" : "Razão Social"}
                          className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs text-[#111111]"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={fiscalDoc}
                          onChange={(e) =>
                            setFiscalDoc(
                              fiscalType === "pf"
                                ? formatCpfInput(e.target.value)
                                : formatCnpjInput(e.target.value),
                            )
                          }
                          placeholder={fiscalType === "pf" ? "CPF (000.000.000-00)" : "CNPJ (00.000.000/0001-00)"}
                          className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs text-[#111111]"
                        />
                        <input
                          type="email"
                          value={fiscalEmail}
                          onChange={(e) => setFiscalEmail(e.target.value)}
                          placeholder="E-mail para envio da nota fiscal"
                          className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs text-[#111111]"
                        />
                        {fiscalType === "pj" && (
                          <input
                            type="text"
                            value={fiscalMunicipal}
                            onChange={(e) => setFiscalMunicipal(e.target.value)}
                            placeholder="Inscrição Municipal / Estadual (opcional)"
                            className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs text-[#111111]"
                          />
                        )}
                        <input
                          type="text"
                          value={fiscalAddress}
                          onChange={(e) => setFiscalAddress(e.target.value)}
                          placeholder={fiscalType === "pf" ? "Endereço (opcional)" : "Endereço fiscal completo"}
                          className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs text-[#111111]"
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setPixFeedback(null);
                      setMode("subscription");
                    }}
                    className="text-xs font-medium text-[#4F46E5] underline underline-offset-4 transition-colors hover:text-[#3730A3]"
                  >
                    Ver outras opções (Assinatura mensal)
                  </button>
                </div>
              )
            ) : (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#111111]">Assinatura Clauthor</h3>
                  <p className="mt-1 text-xs text-[#71717A]">
                    Libere este álbum + créditos recorrentes de estúdio 2K.
                  </p>
                </div>

                <div className="space-y-2.5" role="radiogroup" aria-label="Escolha o plano Clauthor">
                  {GLOBAL_PLANS.map((plan) => {
                    const active = selectedPlanId === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setSelectedPlanId(plan.id)}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-all ${
                          active
                            ? "border-[#111111] bg-[#FAFAFC] ring-1 ring-[#111111]"
                            : "border-[#E4E4E7] bg-white hover:border-[#A1A1AA]"
                        }`}
                      >
                        <div>
                          <strong className="block text-xs font-semibold text-[#111111]">{plan.name}</strong>
                          <span className="text-[11px] text-[#71717A]">
                            {plan.tokensLimit / 1_000_000}M tokens/mês · {plan.creditsIncluded} vídeos
                          </span>
                        </div>
                        <span className="text-xs font-bold text-[#111111]">
                          R$ {plan.monthlyPriceBrl}
                          <span className="font-normal text-[#71717A]">/mês</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setMode("pix")}
                  className="text-xs font-medium text-[#4F46E5] underline underline-offset-4 transition-colors hover:text-[#3730A3]"
                >
                  Voltar para álbum avulso (Pix R$ 50 ou até 5x)
                </button>
              </div>
            )}
          </div>

          {/* RIGHT CARD — Order Summary (Resumo do Pedido) */}
          <div className="rounded-2xl border border-[#EAEAEF] bg-white p-6 shadow-[0_12px_32px_-16px_rgba(17,17,17,0.1)] md:col-span-6">
            <h3 className="text-[15px] font-semibold text-[#111111]">Resumo do pedido</h3>

            <div className="mt-4 flex items-center justify-between gap-3 border-b border-[#F1F1F4] pb-4">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src="/images/christmas/natal-produto-globo-cristal-neve.jpg"
                  alt="Álbum 2K"
                  className="h-12 w-12 shrink-0 rounded-xl border border-[#EAEAEF] object-cover"
                />
                <div className="min-w-0">
                  <strong className="block truncate text-xs font-semibold text-[#111111]">
                    {summaryTitle}
                  </strong>
                  <span className="block truncate text-[11px] text-[#71717A]">{summarySubtitle}</span>
                </div>
              </div>
              <span className="shrink-0 text-xs font-semibold text-[#111111]">{summaryPrice}</span>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between text-[#52525B]">
                <span>Valor à vista</span>
                <span className="font-medium text-[#111111]">{summaryPrice}</span>
              </div>
              {isCardSelected && (
                <div className="flex items-center justify-between text-[#52525B]">
                  <span>Parcelamento</span>
                  <span className="font-semibold text-[#111111]">{cardInstallmentSummary}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-[#52525B]">
                <span>Marca d&apos;água</span>
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                  <Check className="h-3 w-3" /> Removida
                </span>
              </div>
              <div className="flex items-center justify-between text-[#52525B]">
                <span>Entrega</span>
                <span className="font-medium text-[#111111]">Imediata após confirmação (2K)</span>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#F1F1F4] pt-4 text-sm font-bold text-[#111111]">
              <span>Total final</span>
              <span>{isCardSelected ? cardTotalLabel : summaryPrice}</span>
            </div>

            {pixFeedback && pixFeedback.type !== "success" && (
              <div
                role="status"
                className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-rose-800"
              >
                {pixFeedback.text}
              </div>
            )}

            <div className="mt-5">
              {isPixMode ? (
                isHostedCheckoutReady && pixFeedback?.checkoutUrl ? (
                  <a
                    href={pixFeedback.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-5 py-3.5 text-xs font-semibold text-white transition-all hover:bg-black"
                  >
                    Finalizar no Mercado Pago <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={pixLoading}
                    onClick={handleBuySingleAlbum}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-5 py-3.5 text-xs font-semibold text-white transition-all hover:bg-black disabled:opacity-60"
                  >
                    {pixLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {isCardSelected ? "Abrindo Mercado Pago…" : "Gerando Pix…"}
                      </>
                    ) : isPixQrReady ? (
                      "Gerar novo QR Code Pix"
                    ) : isCardSelected ? (
                      `Pagar no cartão · ${cardInstallmentSummary}`
                    ) : (
                      `Finalizar compra no Pix · ${SINGLE_ALBUM_OFFER.priceLabel}`
                    )}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={handleChooseSubscription}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-5 py-3.5 text-xs font-semibold text-white transition-all hover:bg-black"
                >
                  Continuar assinatura · {summaryPrice}/mês
                </button>
              )}
            </div>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-[#71717A]">
              <Lock className="h-3 w-3" /> Pagamento seguro · Liberação automática
            </p>
          </div>
        </div>

        {/* Bottom-left minimal Back button (exact reference layout) */}
        <div className="px-6 pb-6 sm:px-8">
          <button
            type="button"
            onClick={handleDismiss}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#52525B] transition-colors hover:text-[#111111]"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Voltar
          </button>
        </div>
      </div>
    </div>
  );
}
