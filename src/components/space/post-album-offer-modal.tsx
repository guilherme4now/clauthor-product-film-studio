import { ALBUM_LAUNCH_ONLY } from "@/lib/billing/album-only-access";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  Copy,
  CreditCard,
  Loader2,
  Lock,
  QrCode,
  X,
} from "lucide-react";
import { GLOBAL_PLANS, SINGLE_ALBUM_OFFER, type GlobalPlanId } from "@/lib/billing/pricing-catalog";
import {
  chargeSingleAlbumCardInPopup,
  checkSingleAlbumPixStatus,
  createSingleAlbumPixCheckout,
  getAuthenticatedAlbumInstallments,
  getAuthenticatedAlbumPaymentConfig,
  type MercadoPagoInstallmentOption,
} from "@/lib/billing/pix-album.functions";
import { patchOnboardingSession, setPostAlbumOfferState } from "@/lib/onboarding/unified-session";

interface MercadoPagoSdkInstance {
  createCardToken: (params: {
    cardNumber: string;
    cardholderName: string;
    cardExpirationMonth: string;
    cardExpirationYear: string;
    securityCode: string;
    identificationType: string;
    identificationNumber: string;
  }) => Promise<{ id?: string; message?: string }>;
  getPaymentMethods: (params: { bin: string }) => Promise<{
    results?: Array<{ id?: string; issuer?: { id?: number | string } }>;
  }>;
}

declare global {
  interface Window {
    MercadoPago?: new (publicKey: string, options?: { locale?: string }) => MercadoPagoSdkInstance;
  }
}

let mpSdkScriptPromise: Promise<void> | null = null;
function loadMercadoPagoSdkV2(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no_window"));
  if (window.MercadoPago) return Promise.resolve();
  if (mpSdkScriptPromise) return mpSdkScriptPromise;
  mpSdkScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sdk.mercadopago.com/js/v2";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      mpSdkScriptPromise = null;
      reject(new Error("mp_sdk_load_failed"));
    };
    document.head.appendChild(script);
  });
  return mpSdkScriptPromise;
}

function formatCardNumberInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

function formatExpiryInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export interface PostAlbumOfferModalProps {
  open: boolean;
  albumId: string;
  albumTitle?: string;
  launchRestricted?: boolean;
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

function resolveQrImageSrc(localQr: string | null, qrCodeBase64?: string, pixCode?: string, fallbackToUrl?: boolean): string | null {
  if (localQr) return localQr;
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
  launchRestricted = ALBUM_LAUNCH_ONLY,
  onClose,
  onChoosePlan,
  onPixApproved,
}: PostAlbumOfferModalProps) {
  const requestPixCheckout = useServerFn(createSingleAlbumPixCheckout);
  const chargeCardInPopup = useServerFn(chargeSingleAlbumCardInPopup);
  const pollPixStatus = useServerFn(checkSingleAlbumPixStatus);
  const fetchInstallments = useServerFn(getAuthenticatedAlbumInstallments);
  const fetchMpPublicConfig = useServerFn(getAuthenticatedAlbumPaymentConfig);

  const [mode, setMode] = useState<"pix" | "subscription">("pix");
  const [singlePayMethod, setSinglePayMethod] = useState<"pix" | "card">("pix");
  const [mpPublicKey, setMpPublicKey] = useState<string | null>(null);
  const [liveAmountBrl, setLiveAmountBrl] = useState<number>(SINGLE_ALBUM_OFFER.priceBrl);
  const [quoteReady, setQuoteReady] = useState(false);
  const [maxInstallments, setMaxInstallments] = useState(1);
  const [livePostsCount, setLivePostsCount] = useState<number>(SINGLE_ALBUM_OFFER.postsCount);
  const [installmentOptions, setInstallmentOptions] = useState<MercadoPagoInstallmentOption[]>([]);
  const [selectedInstallmentCount, setSelectedInstallmentCount] = useState<number>(5);
  const [selectedPlanId, setSelectedPlanId] = useState<GlobalPlanId>("scale");

  // In-popup Card Form fields (tokenized directly via MercadoPago.js v2 — never sent raw to our server)
  const [cardNumber, setCardNumber] = useState("");
  const [cardHolderName, setCardHolderName] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");

  const [payerCpf, setPayerCpf] = useState("");
  const [wantsInvoice, setWantsInvoice] = useState(false);
  const [fiscalType, setFiscalType] = useState<"pf" | "pj">("pf");
  const [fiscalName, setFiscalName] = useState("");
  const [fiscalDoc, setFiscalDoc] = useState("");
  const [fiscalEmail, setFiscalEmail] = useState("");
  const [fiscalMunicipal, setFiscalMunicipal] = useState("");
  const [fiscalAddress, setFiscalAddress] = useState("");
  const [pixLoading, setPixLoading] = useState(false);
  const paymentInFlightRef = useRef(false);
  const requestIdsRef = useRef(new Map<string,string>());
  const [pixApproved, setPixApproved] = useState(false);
  const [pixFeedback, setPixFeedback] = useState<{
    type: "info" | "success" | "error";
    text: string;
    paymentId?: string;
    orderRef?: string;
    expiresAt?: string;
    pixStatus?: "pending" | "approved" | "expired" | "cancelled" | "rejected";
    pixCode?: string;
    qrCodeBase64?: string;
  } | null>(null);
  const [qrImgFallback, setQrImgFallback] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);
  const [localQr, setLocalQr] = useState<string | null>(null);
  // Draw the QR locally from the Pix "copia e cola" code so it never depends on an external image service
  useEffect(() => {
    const code = pixFeedback?.pixCode?.trim();
    setLocalQr(null);
    if (!code) return;
    let active = true;
    void import('qrcode')
      .then((m) => m.toDataURL(code, { width: 480, margin: 1, errorCorrectionLevel: 'M' }))
      .then((url) => { if (active) setLocalQr(url); })
      .catch(() => {});
    return () => { active = false; };
  }, [pixFeedback?.pixCode]);

  const isPixQrReady =
    pixFeedback?.type === "success" && Boolean(pixFeedback.pixCode || pixFeedback.qrCodeBase64);

  const isPaymentPending = Boolean(pixFeedback?.paymentId && pixFeedback.pixStatus === "pending");
  const pendingAlbumRef = useRef<string | null>(null);
  // Preserve an existing pending payment when reopening the same album; never request it twice.
  useEffect(() => {
    if (!open) return;
    if (!(pendingAlbumRef.current === albumId && isPaymentPending)) {
      setPixApproved(false);
      setPixFeedback(null);
      setLocalQr(null);
    }
    setCopiedPix(false);
    setQrImgFallback(false);
    setPixLoading(false);

    let active = true;
    setQuoteReady(false);
    setInstallmentOptions([]);
    void fetchMpPublicConfig()
      .then((cfg) => {
        if (!active || !cfg?.ok) return;
        setMpPublicKey(cfg.publicKey);
        setLiveAmountBrl(cfg.amountBrl);
        setLivePostsCount(cfg.postsCount);
        setMaxInstallments(cfg.maxInstallments);
        setSelectedInstallmentCount(1);
        setQuoteReady(true);
      })
      .catch(() => { if (active) setPixFeedback({type:'error',text:'Não foi possível consultar o preço atualizado. Feche e abra novamente antes de pagar.'}); });

    void fetchInstallments()
      .then((res) => {
        if (active && res?.ok && res.options.length > 0) {
          setInstallmentOptions(res.options);
          const maxOpt = res.options[res.options.length - 1];
          if (maxOpt) setSelectedInstallmentCount(maxOpt.installments);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, albumId, fetchInstallments, fetchMpPublicConfig]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onPixApprovedRef = useRef(onPixApproved);
  onPixApprovedRef.current = onPixApproved;

  // Real-time Pix confirmation polling (every 4s) so payment auto-unlocks inside the popup.
  // NOTE: Do NOT include `pixApproved` or inline callback props in the dependency array or cleanup
  // will cancel the 1.6s auto-close timer whenever the parent re-renders!
  useEffect(() => {
    if (!open || !isPaymentPending || !pixFeedback?.paymentId) return;
    if (
      pixFeedback?.pixStatus === "approved" ||
      pixFeedback?.pixStatus === "expired" ||
      pixFeedback?.pixStatus === "cancelled" ||
      pixFeedback?.pixStatus === "rejected"
    ) {
      return;
    }
    let active = true;
    let settled = false;


    const checkOnce = async () => {
      if (settled || !active) return;
      try {
        if (pixFeedback?.expiresAt && Date.now() > Date.parse(pixFeedback.expiresAt)) {
          settled = true;
          setPixFeedback((prev) => (prev ? { ...prev, pixStatus: "expired" } : prev));
          return;
        }
        const res = await pollPixStatus({ data: { paymentId: pixFeedback?.paymentId, albumId } });
        if (!active || settled || !res) return;
        if (res.status === "cancelled" || res.status === "expired" || res.status === "rejected") {
          settled = true;
          requestIdsRef.current.delete(albumId+':pix');
          requestIdsRef.current.delete(albumId+':card');
          setPixFeedback((prev) =>
            prev
              ? {
                  ...prev,
                  pixStatus: res.status as "cancelled" | "expired" | "rejected",
                }
              : prev,
          );
          return;
        }
        if (!res.paid) return;
        settled = true;
        window.clearInterval(intervalId);
        setPixApproved(true);
        setPixFeedback((prev) => (prev ? { ...prev, pixStatus: "approved" } : prev));
        patchOnboardingSession(() => ({
          albumEntitlement: {
            albumId,
            postsCount: livePostsCount,
            status: "paid",
            updatedAt: new Date().toISOString(),
          },
        }));
        // Resume first: a credit event or parent re-render must not cancel continuation.
        pendingAlbumRef.current = null;
        requestIdsRef.current.delete(albumId+':pix');
        requestIdsRef.current.delete(albumId+':card');
        onPixApprovedRef.current?.();
        onCloseRef.current();
      } catch {
        // silent retry on next tick
      }
    };

    const intervalId = window.setInterval(() => {
      void checkOnce();
    }, 4000);

    void checkOnce();
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [
    open,
    isPaymentPending,
    pixFeedback?.paymentId,
    pixFeedback?.expiresAt,
    albumId,
    livePostsCount,
    pollPixStatus,
  ]);

  if (!open) return null;

  const qrSrc = isPixQrReady
    ? resolveQrImageSrc(localQr, pixFeedback?.qrCodeBase64, pixFeedback?.pixCode, qrImgFallback)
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
    if (launchRestricted) return;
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
    if (!quoteReady || paymentInFlightRef.current || isPaymentPending || pixApproved) return;
    paymentInFlightRef.current = true;
    const requestKey = albumId+':'+singlePayMethod;
    const requestId = requestIdsRef.current.get(requestKey) ?? crypto.randomUUID();
    requestIdsRef.current.set(requestKey,requestId);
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

      if (singlePayMethod === "card") {
        if (!mpPublicKey) {
          setPixFeedback({
            type: "info",
            text: "Para cobrar cartão diretamente neste popup sem redirecionar, cole a Public Key do Mercado Pago em Admin → APIs → Mercado Pago. Enquanto isso, você pode pagar no Pix aqui mesmo no popup.",
          });
          return;
        }
        const rawCard = cardNumber.replace(/\D/g, "");
        const rawCpf = payerCpf.replace(/\D/g, "");
        const [expMonth, expYearShort] = cardExpiry.split("/");
        const expYear = expYearShort && expYearShort.length === 2 ? `20${expYearShort}` : expYearShort || "";
        if (rawCard.length < 13 || !cardHolderName.trim() || !expMonth || expYear.length !== 4 || cardCvv.trim().length < 3) {
          setPixFeedback({
            type: "error",
            text: "Preencha número do cartão, nome do titular, validade (MM/AA) e código CVV.",
          });
          return;
        }
        if (rawCpf.length !== 11) {
          setPixFeedback({
            type: "error",
            text: "Informe o CPF completo (11 dígitos) do titular do cartão.",
          });
          return;
        }

        await loadMercadoPagoSdkV2();
        if (!window.MercadoPago) {
          setPixFeedback({
            type: "error",
            text: "Não foi possível carregar o módulo seguro de cartão do Mercado Pago. Tente novamente ou use o Pix.",
          });
          return;
        }

        const mp = new window.MercadoPago(mpPublicKey, { locale: "pt-BR" });
        const [tokenRes, methodRes] = await Promise.all([
          mp.createCardToken({
            cardNumber: rawCard,
            cardholderName: cardHolderName.trim(),
            cardExpirationMonth: expMonth.padStart(2, "0"),
            cardExpirationYear: expYear,
            securityCode: cardCvv.trim(),
            identificationType: "CPF",
            identificationNumber: rawCpf,
          }),
          mp.getPaymentMethods({ bin: rawCard.slice(0, 6) }).catch(() => ({ results: [] })),
        ]);

        if (!tokenRes?.id) {
          setPixFeedback({
            type: "error",
            text: tokenRes?.message || "Não foi possível validar os dados do cartão. Confira os campos e tente novamente.",
          });
          return;
        }

        const matchedMethod = methodRes?.results?.[0];
        const paymentMethodId = matchedMethod?.id || (rawCard.startsWith("4") ? "visa" : "master");
        const issuerId = matchedMethod?.issuer?.id ? String(matchedMethod.issuer.id) : undefined;

        const cardRes = await chargeCardInPopup({
          data: {
            albumId,
            requestId,
            expectedPriceCents: Math.round(liveAmountBrl * 100),
            expectedPosts: livePostsCount,
            token: tokenRes.id,
            paymentMethodId,
            issuerId,
            installments: Math.min(selectedInstallmentCount, maxInstallments),
            payerCpf: rawCpf,
            payerEmail: fiscalEmail.trim() || undefined,
            fiscal: fiscalPayload,
          },
        });

        if (cardRes.ok && cardRes.paid) {
          setPixApproved(true);
          setPostAlbumOfferState("chose_album");
          patchOnboardingSession(() => ({
            albumEntitlement: {
              albumId,
              postsCount: livePostsCount,
              status: "paid",
              updatedAt: new Date().toISOString(),
            },
          }));
          setPixFeedback({
            type: "success",
            text: cardRes.message,
            paymentId: cardRes.paymentId,
          });
          pendingAlbumRef.current = null;
          requestIdsRef.current.delete(requestKey);
          onPixApprovedRef.current?.();
          onCloseRef.current();
        } else {
          if (cardRes.ok && cardRes.paymentId) pendingAlbumRef.current = albumId;
          if (['rejected','cancelled','invalid_token','invalid_cpf'].includes(cardRes.status)) requestIdsRef.current.delete(requestKey);
          setPixFeedback({
            pixStatus: cardRes.ok && cardRes.paymentId ? "pending" : undefined,
            type: cardRes.ok ? "info" : "error",
            text: cardRes.message,
            paymentId: cardRes.paymentId,
          });
        }
        return;
      }

      const res = await requestPixCheckout({
        data: {
          albumId,
          requestId,
          expectedPriceCents: Math.round(liveAmountBrl * 100),
          expectedPosts: livePostsCount,
          returnOrigin: typeof window !== "undefined" ? window.location.origin : "",
          payerCpf: payerCpf.replace(/\D/g, ""),
          paymentMethod: "pix",
          fiscal: fiscalPayload,
        },
      });
      if (res.ok) {
        if (!res.pixCopyPaste && !res.qrCodeBase64) {
          setPixFeedback({
            type: "error",
            text: "Não recebemos o QR Code Pix do Mercado Pago. Confirme se sua conta Mercado Pago possui uma Chave Pix ativa cadastrada e tente novamente.",
          });
          return;
        }
        setPostAlbumOfferState("chose_album");
        patchOnboardingSession(() => ({
          albumEntitlement: {
            albumId,
            postsCount: res.postsCount,
            status: "pending_pix",
            updatedAt: new Date().toISOString(),
          },
        }));
        pendingAlbumRef.current = albumId;
        setPixFeedback({
          type: "success",
          text: res.message,
          paymentId: res.paymentId,
          orderRef: res.orderRef,
          expiresAt: res.expiresAt,
          pixStatus: "pending",
          pixCode: res.pixCopyPaste,
          qrCodeBase64: res.qrCodeBase64,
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
        text: "Não conseguimos concluir o pagamento agora. Seu álbum continua salvo.",
      });
    } finally {
      paymentInFlightRef.current = false;
      setPixLoading(false);
    }
  };

  const handleCopyPix = () => {
    if (!pixFeedback?.pixCode) return;
    navigator.clipboard?.writeText(pixFeedback.pixCode).catch(() => {});
    setCopiedPix(true);
    window.setTimeout(() => setCopiedPix(false), 2600);
  };

  const livePriceLabel = formatBrl(liveAmountBrl);
  const isPixMode = launchRestricted || mode === "pix";
  const isCardSelected = isPixMode && singlePayMethod === "card";
  const cardInstallmentSummary = activeInstallment
    ? `${activeInstallment.installments}x de ${formatBrl(activeInstallment.installmentAmount)}${activeInstallment.installmentRate > 0 ? " (com juros)" : ""}`
    : maxInstallments === 1 ? 'Cartão à vista' : `Até ${maxInstallments}x no cartão`;
  const summaryPrice = isPixMode
    ? livePriceLabel
    : `R$ ${selectedPlan.monthlyPriceBrl},00`;

  const pixIsExpiredOrCancelled =
    pixFeedback?.pixStatus === "expired" ||
    pixFeedback?.pixStatus === "cancelled" ||
    pixFeedback?.pixStatus === "rejected";

  return createPortal(
    <div
      className="fixed inset-0 z-[180] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-album-offer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !pixLoading) handleDismiss();
      }}
    >
      <div className="relative max-h-[92dvh] w-full max-w-[460px] overflow-y-auto overscroll-contain rounded-[24px] bg-white text-[#111111] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.55)]">
        {/* Clean Header */}
        <div className="flex items-center justify-between border-b border-[#F1F1F4] px-5 py-4">
          <div>
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#E5484D]">
              {pixApproved ? "Etapa 6 de 6 · Geração" : "Etapa 5 de 6 · Pagamento"}
            </span>
            <h2
              id="post-album-offer-title"
              className="text-base font-bold tracking-[-0.02em] text-[#111111]"
            >
              {pixApproved ? "Pagamento confirmado!" : "Finalizar pagamento"}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            disabled={pixLoading}
            aria-label="Fechar janela de pagamento"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#71717A] transition-colors hover:bg-[#F3F3F6] hover:text-[#111111]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Clear 2-option switcher: Single Album Avulso vs Subscription Plan (Better Value) */}
          {!launchRestricted && !isPixQrReady && !pixApproved && (
            <div
              role="tablist"
              aria-label="Tipo de liberação"
              className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F2F2F6] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={isPixMode}
                onClick={() => {
                  setPixFeedback(null);
                  setMode("pix");
                }}
                className={`rounded-lg px-2.5 py-2 text-xs font-bold transition-all ${
                  isPixMode ? "bg-white text-[#111111] shadow-sm" : "text-[#52525B] hover:text-[#111111]"
                }`}
              >
                1 Álbum Avulso
                <span className="block text-[10px] font-medium text-[#71717A]">Sem mensalidade</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={!isPixMode}
                onClick={() => {
                  setPixFeedback(null);
                  setMode("subscription");
                }}
                className={`relative rounded-lg px-2.5 py-2 text-xs font-bold transition-all ${
                  !isPixMode ? "bg-[#111111] text-white shadow-sm" : "text-[#111111] hover:bg-white/60"
                }`}
              >
                Assinar Plano
                <span
                  className={`block text-[10px] font-semibold ${
                    !isPixMode ? "text-emerald-300" : "text-emerald-700"
                  }`}
                >
                  Mais fotos + vídeos IA
                </span>
              </button>
            </div>
          )}

          {/* Compact 1-Line Order Strip */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#EAEAEF] bg-[#FAFAFC] px-4 py-3">
            <div className="min-w-0">
              <strong className="block truncate text-sm font-bold text-[#111111]">
                {isPixMode ? `Álbum 2K · ${livePostsCount} fotos` : `Plano ${selectedPlan.name}`}
              </strong>
              <span className="block truncate text-xs text-[#71717A]">
                {isPixMode
                  ? "Sem marca d'água · Compre quantas vezes quiser · Álbuns anteriores preservados"
                  : `${selectedPlan.approxPhotos} fotos/mês + ${selectedPlan.creditsIncluded} cr. vídeo + Branding & Reels`}
              </span>
            </div>
            <div className="shrink-0 text-right">
              <strong className="text-base font-extrabold text-[#111111]">{summaryPrice}</strong>
              {!isPixMode && <span className="block text-[10px] text-[#71717A]">/mês</span>}
            </div>
          </div>

          {isPixMode ? (
            isPixQrReady ? (
              /* PIX QR CODE READY VIEW */
              <div className="space-y-4 text-center">
                <div
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                    pixApproved
                      ? "bg-emerald-100 text-emerald-800"
                      : pixIsExpiredOrCancelled
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      pixApproved
                        ? "bg-emerald-600"
                        : pixIsExpiredOrCancelled
                          ? "bg-amber-500"
                          : "animate-pulse bg-emerald-500"
                    }`}
                  />
                  {pixApproved
                    ? "Pagamento confirmado!"
                    : pixIsExpiredOrCancelled
                      ? "Pix expirado ou cancelado"
                      : "Aguardando pagamento Pix"}
                </div>

                <p className="text-xs leading-relaxed text-[#52525B]">
                  {pixApproved
                    ? "Pagamento confirmado! Agora estamos preparando suas fotos. Você não precisa fazer mais nada."
                    : "Agora só falta o pagamento! Escaneie o QR Code com o app do seu banco ou copie o código Pix."}
                </p>

                {!pixIsExpiredOrCancelled && (
                  <div className="mx-auto flex w-fit flex-col items-center rounded-2xl border border-[#EAEAEF] bg-[#FAFAFC] p-4">
                    {qrSrc ? (
                      <img
                        src={qrSrc}
                        alt="QR Code Pix"
                        className="h-48 w-48 rounded-lg bg-white p-1.5"
                        onError={() => {
                          if (!qrImgFallback && pixFeedback?.pixCode) {
                            setQrImgFallback(true);
                          }
                        }}
                      />
                    ) : (
                      <div className="flex h-48 w-48 flex-col items-center justify-center gap-2 text-xs text-[#71717A]">
                        <QrCode className="h-10 w-10" />
                        <span>Use o botão copiar abaixo</span>
                      </div>
                    )}
                    <div className="mt-2.5 flex items-center gap-3 text-[11px] text-[#71717A]">
                      <span>
                        Pedido{" "}
                        <strong className="font-mono text-[#111111]">
                          {pixFeedback?.orderRef || (pixFeedback?.paymentId ? `PED-${pixFeedback.paymentId.slice(-6)}` : "PIX")}
                        </strong>
                      </span>
                      {pixFeedback?.expiresAt && (
                        <>
                          <span>·</span>
                          <span>
                            Válido até{" "}
                            {new Date(pixFeedback.expiresAt).toLocaleTimeString("pt-BR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {pixFeedback?.pixCode && !pixIsExpiredOrCancelled && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleCopyPix}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 py-3.5 text-xs font-bold uppercase tracking-wide text-white transition-colors hover:bg-black"
                    >
                      {copiedPix ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          CÓDIGO PIX COPIADO!
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          COPIAR CÓDIGO PIX
                        </>
                      )}
                    </button>
                    <div className="truncate rounded-xl border border-[#EAEAEF] bg-[#FAFAFC] px-3 py-2 font-mono text-[10.5px] text-[#71717A]">
                      {pixFeedback.pixCode}
                    </div>
                  </div>
                )}

                {pixIsExpiredOrCancelled && (
                  <button
                    type="button"
                    disabled={pixLoading}
                    onClick={() => void handleBuySingleAlbum()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 py-3.5 text-xs font-bold text-white hover:bg-black"
                  >
                    Gerar novo QR Code Pix
                  </button>
                )}

                {!pixApproved && !pixIsExpiredOrCancelled && (
                  <p className="text-[11px] text-[#71717A]">
                    1. Abra seu banco · 2. Pix Copia e Cola ou QR Code · 3. Volte aqui (liberação automática).
                  </p>
                )}

                {pixApproved && (
                  <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-3 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Pagamento confirmado! Agora estamos preparando suas fotos. Você não precisa fazer mais nada.</span>
                  </div>
                )}
              </div>
            ) : (
              /* PAYMENT METHOD SELECTION (PIX vs CARD) */
              <div className="space-y-4">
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
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-bold transition-all ${
                      singlePayMethod === "pix"
                        ? "bg-white text-[#111111] shadow-sm"
                        : "text-[#52525B] hover:text-[#111111]"
                    }`}
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Pix · {livePriceLabel}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={singlePayMethod === "card"}
                    onClick={() => {
                      setSinglePayMethod("card");
                      setPixFeedback(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-bold transition-all ${
                      singlePayMethod === "card"
                        ? "bg-white text-[#111111] shadow-sm"
                        : "text-[#52525B] hover:text-[#111111]"
                    }`}
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    Cartão · {maxInstallments === 1 ? 'à vista' : `até ${maxInstallments}x`}
                  </button>
                </div>

                {isCardSelected ? (
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="mp-card-number" className="block text-xs font-semibold text-[#111111]">
                        Número do cartão
                      </label>
                      <input
                        id="mp-card-number"
                        type="text"
                        inputMode="numeric"
                        autoComplete="cc-number"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(formatCardNumberInput(e.target.value))}
                        placeholder="0000 0000 0000 0000"
                        className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 font-mono text-sm text-[#111111] placeholder:text-[#A1A1AA] focus:border-[#111111] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="mp-card-name" className="block text-xs font-semibold text-[#111111]">
                        Nome impresso no cartão
                      </label>
                      <input
                        id="mp-card-name"
                        type="text"
                        autoComplete="cc-name"
                        value={cardHolderName}
                        onChange={(e) => setCardHolderName(e.target.value.toUpperCase())}
                        placeholder="COMO ESTÁ NO CARTÃO"
                        className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-sm text-[#111111] placeholder:text-[#A1A1AA] focus:border-[#111111] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="mp-card-exp" className="block text-xs font-semibold text-[#111111]">
                          Validade (MM/AA)
                        </label>
                        <input
                          id="mp-card-exp"
                          type="text"
                          inputMode="numeric"
                          autoComplete="cc-exp"
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                          placeholder="12/29"
                          className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 font-mono text-sm text-[#111111] placeholder:text-[#A1A1AA] focus:border-[#111111] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="mp-card-cvv" className="block text-xs font-semibold text-[#111111]">
                          CVV
                        </label>
                        <input
                          id="mp-card-cvv"
                          type="password"
                          inputMode="numeric"
                          autoComplete="cc-csc"
                          maxLength={4}
                          value={cardCvv}
                          onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, "").slice(0, 4))}
                          placeholder="123"
                          className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 font-mono text-sm text-[#111111] placeholder:text-[#A1A1AA] focus:border-[#111111] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="pix-cpf-input" className="block text-xs font-semibold text-[#111111]">
                        CPF do titular
                      </label>
                      <input
                        id="pix-cpf-input"
                        type="text"
                        inputMode="numeric"
                        value={payerCpf}
                        onChange={(e) => setPayerCpf(formatCpfInput(e.target.value))}
                        placeholder="000.000.000-00"
                        className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-sm text-[#111111] placeholder:text-[#A1A1AA] focus:border-[#111111] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="mp-installment-select" className="block text-xs font-semibold text-[#111111]">
                        Parcelas
                      </label>
                      <select
                        id="mp-installment-select"
                        value={selectedInstallmentCount}
                        onChange={(e) => setSelectedInstallmentCount(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-white px-3 py-2.5 text-xs font-medium text-[#111111] focus:border-[#111111] focus:outline-none"
                      >
                        {installmentOptions.length > 0
                          ? installmentOptions.map((opt) => (
                              <option key={opt.installments} value={opt.installments}>
                                {opt.installments}x de {formatBrl(opt.installmentAmount)} · Total {formatBrl(opt.totalAmount)}
                              </option>
                            ))
                          : [1, 2, 3, 4, 5].map((n) => (
                              <option key={n} value={n}>
                                {n === 1 ? `1x de ${livePriceLabel} (à vista)` : `${n}x no cartão`}
                              </option>
                            ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 text-center">
                    <p className="text-xs leading-relaxed text-[#52525B]">
                      Clique abaixo para gerar o <strong>QR Code</strong> e o código <strong>Pix Copia e Cola</strong> aqui mesmo nesta tela.
                    </p>
                  </div>
                )}

                {/* Error / Info Alert */}
                {pixFeedback && pixFeedback.type !== "success" && (
                  <div
                    role="alert"
                    className={
                      pixFeedback.type === "info"
                        ? "rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900"
                        : "rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-800"
                    }
                  >
                    {pixFeedback.text}
                  </div>
                )}

                {/* Primary Action Button */}
                <button
                  type="button"
                  disabled={!quoteReady || pixLoading || pixApproved || isPaymentPending}
                  onClick={handleBuySingleAlbum}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-5 py-4 text-sm font-bold text-white shadow-sm transition-all hover:bg-black disabled:opacity-60"
                >
                  {isPaymentPending ? "Aguardando confirmação do pagamento…" : !quoteReady ? "Consultando valor do álbum…" : pixLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {isCardSelected ? "Processando cartão…" : "Gerando QR Code Pix…"}
                    </>
                  ) : isCardSelected ? (
                    `Pagar no cartão · ${cardInstallmentSummary}`
                  ) : (
                    <>
                      <QrCode className="h-4 w-4" />
                      Gerar QR Code Pix · {livePriceLabel}
                    </>
                  )}
                </button>

                {/* Optional Nota Fiscal (collapsed by default to keep screen ultra clean) */}
                <div className="pt-1">
                  <label className="flex cursor-pointer items-center justify-center gap-2 text-xs text-[#71717A] hover:text-[#111111]">
                    <input
                      type="checkbox"
                      checked={wantsInvoice}
                      onChange={(e) => setWantsInvoice(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#111111]"
                    />
                    <span>Informar CPF/CNPJ para Nota Fiscal (opcional)</span>
                  </label>
                  {wantsInvoice && (
                    <div className="mt-3 space-y-2 rounded-xl border border-[#EAEAEF] bg-[#FAFAFC] p-3">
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
                          placeholder="Inscrição Municipal (opcional)"
                          className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs text-[#111111]"
                        />
                      )}
                      <input
                        type="text"
                        value={fiscalAddress}
                        onChange={(e) => setFiscalAddress(e.target.value)}
                        placeholder="Endereço (opcional)"
                        className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs text-[#111111]"
                      />
                    </div>
                  )}
                </div>

                {/* Compact Subscription vs Avulso Value Callout */}
                {!launchRestricted && <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-left">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold text-emerald-950">
                        Assinatura compensa muito mais que créditos avulsos
                      </p>
                      <p className="text-[11px] leading-relaxed text-emerald-900/85">
                        Mais fotos em 2K por menos por foto, vídeos IA inclusos, Branding + 15 Artes + Reels e todos os segmentos. Seus álbuns e créditos avulsos continuam somados.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPixFeedback(null);
                      setMode("subscription");
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-900 underline underline-offset-2 hover:text-emerald-950"
                  >
                    Comparar planos e benefícios →
                  </button>
                </div>}
              </div>
            )
          ) : (
            /* SUBSCRIPTION MODE */
            <div className="space-y-3.5">
              {/* Clear comparison of why a subscription beats single album credits */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-[11px] text-emerald-950">
                <p className="font-bold">Por que assinar é melhor que comprar avulso?</p>
                <ul className="mt-1.5 space-y-1 text-emerald-900/90">
                  <li className="flex items-start gap-1.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>
                      <strong>Muito mais barato por foto</strong> do que {livePriceLabel} por álbum avulso ({formatBrl(liveAmountBrl / Math.max(1, livePostsCount))}/foto)
                    </span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>
                      <strong>Vídeos IA + Reels + Branding + 15 Artes</strong> inclusos no mesmo plano
                    </span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>
                      <strong>Todos os segmentos de álbuns</strong> liberados e <strong>soma com créditos avulsos</strong> que você já tiver
                    </span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>
                      <strong>Seus álbuns anteriores continuam salvos</strong> em Meus Álbuns e você pode cancelar quando quiser
                    </span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2" role="radiogroup" aria-label="Escolha o plano Clauthor">
                {GLOBAL_PLANS.map((plan) => {
                  const active = selectedPlanId === plan.id;
                  const perPhoto = plan.approxPhotos > 0 ? plan.monthlyPriceBrl / plan.approxPhotos : 0;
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
                        <strong className="block text-xs font-semibold text-[#111111]">
                          {plan.name}
                          {plan.highlighted && (
                            <span className="ml-1.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[9.5px] font-bold text-emerald-800">
                              Melhor custo-benefício
                            </span>
                          )}
                        </strong>
                        <span className="text-[11px] text-[#71717A]">
                          ~{plan.approxPhotos} fotos ({perPhoto > 0 ? `~${formatBrl(perPhoto)}/foto` : ''}) · {plan.creditsIncluded} cr. vídeo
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
                onClick={handleChooseSubscription}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-5 py-3.5 text-sm font-bold text-white hover:bg-black"
              >
                Ver planos e assinar · {summaryPrice}/mês
              </button>
            </div>
          )}

          {/* Minimal Footer */}
          <div className="flex items-center justify-between border-t border-[#F1F1F4] pt-3 text-[11px] text-[#71717A]">
            <button
              type="button"
              onClick={handleDismiss}
              className="inline-flex items-center gap-1 font-medium text-[#52525B] hover:text-[#111111]"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Voltar
            </button>
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3 w-3" /> Pagamento seguro
            </span>
            {!launchRestricted && <button
              type="button"
              onClick={() => {
                setPixFeedback(null);
                setMode(isPixMode ? "subscription" : "pix");
              }}
              className="font-medium text-[#52525B] underline underline-offset-2 hover:text-[#111111]"
            >
              {isPixMode ? "Assinatura mensal" : "Pagar só 1 álbum"}
            </button>}
          </div>
        </div>
      </div>
    </div>, document.body,
  );
}
