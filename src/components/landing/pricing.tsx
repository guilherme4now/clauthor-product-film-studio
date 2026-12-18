import { lazy, Suspense, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Film, Lock, Zap } from "lucide-react";
import { CURRENCY_GUIDE } from "@/lib/billing/pricing-catalog";
import { getPublicPlanPresentation } from "@/lib/billing/public-pricing-display";
import { getPublicPricingCatalog } from "@/lib/billing/plans-store.functions";
import type { DynamicPaymentConfig, DynamicPlanSpec } from "@/lib/billing/plans-store.server";
import { useI18n } from "@/lib/i18n/provider";
import { useRouter } from "@/lib/next-compat/navigation";
import { saveSitePlanSelection, type SelectedPlanDraft } from "@/lib/onboarding/unified-session";

const LazyQuickAccountModal = lazy(() =>
  import("@/components/auth/quick-account-modal").then((m) => ({
    default: m.QuickAccountModal,
  })),
);

export function Pricing() {
  const { locale, t } = useI18n();
  const router = useRouter();
  const fetchPublicCatalog = useServerFn(getPublicPricingCatalog);
  const [livePlans, setLivePlans] = useState<DynamicPlanSpec[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<DynamicPaymentConfig | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");
  const [quickPlan, setQuickPlan] = useState<SelectedPlanDraft | null>(null);
  const guide = CURRENCY_GUIDE[locale === "en" ? "en" : locale === "es" ? "es" : "pt-BR"];

  useEffect(() => {
    let mounted = true;
    void fetchPublicCatalog()
      .then((res) => {
        if (mounted && res.ok) {
          setLivePlans(res.plans);
          setPaymentConfig(res.paymentConfig);
          setCatalogStatus("ready");
        }
      })
      .catch(() => {
        if (mounted) setCatalogStatus("error");
      });
    return () => {
      mounted = false;
    };
  }, [fetchPublicCatalog, retry]);

  const handleSelectPlan = async (plan: DynamicPlanSpec, displayName: string) => {
    if (!getPublicPlanPresentation(plan, billing, paymentConfig).selectable) return;
    if (plan.ctaUrl && /^https?:\/\//i.test(plan.ctaUrl)) {
      window.open(plan.ctaUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (plan.id !== "essential" && plan.id !== "scale" && plan.id !== "enterprise") return;
    if (plan.billingType !== "subscription" || plan.customPriceLabel?.trim() || !paymentConfig?.subscriptionEnabled || paymentConfig.officialGateway !== "mercado_pago") return;
    const safePlanId = plan.id;
    const selection: SelectedPlanDraft = { planId: safePlanId, billing, planName: displayName };
    saveSitePlanSelection(selection);
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        router.push(
          `/space?view=account&plan=${encodeURIComponent(plan.id)}&billing=${billing}&from=site`,
        );
        return;
      }
    } catch {
      /* open modal */
    }
    setQuickPlan(selection);
  };

  const isAnnual = billing === "annual";
  const monthlyLabel = locale === "en" ? "Monthly" : locale === "es" ? "Mensual" : "Mensal";
  const annualLabel = locale === "en" ? "Annual" : locale === "es" ? "Anual" : "Anual";
  const words = locale === "en"
    ? { title: "Choose your plan", sub: "See the photos and video credits included before you subscribe.", cycle: "Billing cycle", annual: "Total billed every 12 months", monthly: "Billed monthly", upTo: "Up to", photos: "album photos", credits: "video credits", or: "or", animated: "animated videos", influencer: "AI influencer videos", details: "Plan details", loading: "Loading current plans…", error: "We couldn't load the current plans.", retry: "Try again", empty: "No plans available at the moment.", soon: "Coming soon", unavailable: "Currently unavailable", payment: "Payments via Mercado Pago", single: "/one-time" }
    : locale === "es"
      ? { title: "Elige tu plan", sub: "Consulta las fotos y créditos de video incluidos antes de suscribirte.", cycle: "Ciclo de cobro", annual: "Total cobrado cada 12 meses", monthly: "Cobro mensual", upTo: "Hasta", photos: "fotos de álbum", credits: "créditos de video", or: "o", animated: "videos animados", influencer: "videos de Influencer IA", details: "Detalles del plan", loading: "Cargando planes actuales…", error: "No pudimos cargar los planes actuales.", retry: "Reintentar", empty: "No hay planes disponibles ahora.", soon: "Próximamente", unavailable: "No disponible", payment: "Pagos vía Mercado Pago", single: "/único" }
      : { title: "Escolha seu plano", sub: "Veja quantas fotos e créditos de vídeo estão incluídos antes de assinar.", cycle: "Ciclo de cobrança", annual: "Total cobrado a cada 12 meses", monthly: "Cobrança mensal", upTo: "Até", photos: "fotos de álbum", credits: "créditos de vídeo", or: "ou", animated: "vídeos animados", influencer: "vídeos de Influencer IA", details: "Detalhes do plano", loading: "Carregando os planos atuais…", error: "Não conseguimos carregar os planos atuais.", retry: "Tentar novamente", empty: "Nenhum plano disponível no momento.", soon: "Em breve", unavailable: "Indisponível no momento", payment: "Pagamento via Mercado Pago", single: "/único" };
  const formatMoney = (price: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(price);

  return (
    <section className="section public-dark-section" id="planos">
      <div className="section-inner">
        <p className="section-eyebrow">{t("pricing.eyebrow")}</p>
        <h2 className="section-title">{words.title}</h2>
        <p className="section-sub">{words.sub}</p>

        {/* Segmented Billing Cycle Toggle */}
        <div className="pricing-toggle-wrap">
          <div className="pricing-toggle" role="group" aria-label={words.cycle}>
            <button
              type="button"
              aria-pressed={!isAnnual}
              className={`pricing-toggle-btn min-h-11 ${!isAnnual ? "is-active" : ""}`}
              onClick={() => setBilling("monthly")}
            >
              {monthlyLabel}
            </button>
            <button
              type="button"
              aria-pressed={isAnnual}
              className={`pricing-toggle-btn ${isAnnual ? "is-active" : ""}`}
              onClick={() => setBilling("annual")}
            >
              <span>{annualLabel}</span>
            </button>
          </div>
        </div>

        {catalogStatus === "loading" && <p role="status" className="py-8 text-center text-white/80">{words.loading}</p>}
        {catalogStatus === "error" && <div role="alert" className="py-8 text-center text-white/80"><p>{words.error}</p><button type="button" className="mt-3 min-h-11 rounded-full border border-white/30 px-5 font-semibold text-white" onClick={() => { setCatalogStatus("loading"); setRetry((n) => n + 1); }}>{words.retry}</button></div>}
        {catalogStatus === "ready" && livePlans.length === 0 && <p role="status" className="py-8 text-center text-white/80">{words.empty}</p>}
        <div className="pricing-grid">
          {livePlans.map((plan) => {
            const displayName = plan.name;
            const { features: displayFeatures, annual, activePrice, annualTotal, hasCustomPrice, selectable, photos, animated, influencer } = getPublicPlanPresentation(plan, billing, paymentConfig);
            const comingSoon = plan.status === "coming_soon";
            return (
              <div key={plan.id} className={`plan-card ${plan.highlighted ? "featured" : ""}`}>
                {(plan.highlighted || plan.badge || comingSoon) && (
                  <span className="plan-badge">
                    {comingSoon ? words.soon : plan.badge === "Mais escolhido" || !plan.badge ? (locale === "en" ? "Recommended" : locale === "es" ? "Recomendado" : "Recomendado") : plan.badge}
                  </span>
                )}
                <h3>{displayName}</h3>
                <p className="desc">{plan.tagline}</p>
                <div className="plan-price">
                  {hasCustomPrice ? (
                    <strong>{plan.customPriceLabel}</strong>
                  ) : (
                    <>
                      <small>R$</small>
                      <strong>{new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(activePrice)}</strong>
                      <small>
                        {plan.billingType === "one_time" ? words.single : plan.billingType === "subscription" ? t("pricing.perMonth") : ""}
                      </small>
                      {annual && plan.monthlyPriceBrl > plan.annualPriceBrl && (
                        <span className="plan-strike">{formatMoney(plan.monthlyPriceBrl)}</span>
                      )}
                    </>
                  )}
                </div>
                {!hasCustomPrice && plan.billingType === "subscription" && (
                  <p className="plan-annual-hint">{annual ? `${words.annual}: ${formatMoney(annualTotal ?? activePrice)}` : words.monthly}</p>
                )}
                <div className="space-y-2 border-y border-white/10 py-4 text-sm text-white">
                  <p className="flex items-center gap-2"><Zap size={16} aria-hidden="true" className="shrink-0" /> {words.upTo} <strong>{photos} {words.photos}</strong></p>
                  {plan.creditsIncluded > 0 && <>
                    <p className="flex items-center gap-2"><Film size={16} aria-hidden="true" className="shrink-0" /> <strong>{plan.creditsIncluded} {words.credits}</strong></p>
                    <p className="text-xs leading-relaxed text-white/70">{words.upTo} {animated} {words.animated} {words.or} {influencer} {words.influencer}.</p>
                  </>}
                </div>
                {displayFeatures.length > 0 && <details className="py-3">
                  <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-white focus-visible:outline-white">{words.details}</summary>
                  <ul>
                    {displayFeatures.map((f) => <li key={f}><Check size={14} /> {f}</li>)}
                  </ul>
                </details>}
                <button
                  type="button"
                  className="plan-cta"
                  disabled={!selectable}
                  onClick={() => void handleSelectPlan(plan, displayName)}
                >
                  {comingSoon ? words.soon : !selectable ? words.unavailable : plan.ctaLabel || t("pricing.cta")}
                </button>
              </div>
            );
          })}
        </div>

        {quickPlan && (
          <Suspense fallback={null}>
            <LazyQuickAccountModal
              open
              source="site"
              selectedPlan={quickPlan}
              onClose={() => setQuickPlan(null)}
              onSuccess={() => {
                const targetPlan = quickPlan?.planId ?? "scale";
                const targetBilling = quickPlan?.billing ?? billing;
                setQuickPlan(null);
                router.push(
                  `/space?view=account&plan=${encodeURIComponent(targetPlan)}&billing=${targetBilling}&from=site`,
                );
              }}
            />
          </Suspense>
        )}

        {/* Localized Tokens vs Video Credits clarity box */}
        <details
          style={{
            marginTop: 28,
            borderRadius: 20,
            border: "1px solid rgba(255,255,255,0.1)",
            background: "rgba(255,255,255,0.03)",
            padding: "22px 24px",
          }}
        >
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-white">{guide.title}</summary>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
              gap: 14,
            }}
          >
            <div
              style={{
                borderRadius: 14,
                border: "1px solid rgba(255,255,255,0.08)",
                background: "rgba(255,255,255,0.02)",
                padding: "14px 16px",
              }}
            >
              <strong
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 13,
                  color: "#fff",
                }}
              >
                <Zap size={14} color="#fbbf24" /> {guide.tokensTitle}
              </strong>
              <p style={{ fontSize: 12, opacity: 0.78, margin: "6px 0 10px", lineHeight: 1.5 }}>
                {guide.tokensSummary}
              </p>
              <span style={{ fontSize: 11, fontWeight: 600, color: "#fde68a" }}>
                {guide.tokensRate}
              </span>
            </div>
            <div
              style={{
                borderRadius: 14,
                border: "1px solid rgba(255,255,255,0.08)",
                background: "rgba(255,255,255,0.02)",
                padding: "14px 16px",
              }}
            >
              <strong
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 13,
                  color: "#fff",
                }}
              >
                <Film size={14} color="#f43f5e" /> {guide.creditsTitle}
              </strong>
              <p style={{ fontSize: 12, opacity: 0.78, margin: "6px 0 10px", lineHeight: 1.5 }}>
                {guide.creditsSummary}
              </p>
              <span style={{ fontSize: 11, fontWeight: 600, color: "#fda4af" }}>
                {guide.creditsRate}
              </span>
            </div>
          </div>
        </details>

        {paymentConfig?.officialGateway === "mercado_pago" && <div className="pricing-trust-strip">
          <span><Lock size={14} aria-hidden="true" /> {words.payment}</span>
        </div>}
      </div>
    </section>
  );
}
