import { ALBUM_LAUNCH_ONLY } from '@/lib/billing/album-only-access';
import { lazy, Suspense, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Film, Lock, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { CURRENCY_GUIDE, GLOBAL_PLANS, SINGLE_ALBUM_OFFER, type GlobalPlanId } from "@/lib/billing/pricing-catalog";
import { getPublicPricingCatalog } from "@/lib/billing/plans-store.functions";
import type { DynamicPlanSpec } from "@/lib/billing/plans-store.server";
import { useI18n } from "@/lib/i18n/provider";
import { useRouter } from "@/lib/next-compat/navigation";
import { saveSitePlanSelection, type SelectedPlanDraft } from "@/lib/onboarding/unified-session";

const LazyQuickAccountModal = lazy(() =>
  import("@/components/auth/quick-account-modal").then((m) => ({
    default: m.QuickAccountModal,
  })),
);

const FALLBACK_PLANS: DynamicPlanSpec[] = GLOBAL_PLANS.map((plan, idx) => ({
  ...plan,
  billingType: "subscription",
  status: "active",
  badge: plan.highlighted ? "Mais escolhido" : undefined,
  isBuiltIn: true,
  sortOrder: (idx + 1) * 10,
}));

type PlanCopy = {
  name: string;
  desc: string;
  tokens: string;
  videoCredits?: string;
  features: string[];
};

export function Pricing() {
  const { locale, t, raw } = useI18n();
  const router = useRouter();
  const fetchPublicCatalog = useServerFn(getPublicPricingCatalog);
  const [albumOffer, setAlbumOffer] = useState(SINGLE_ALBUM_OFFER);
  const [livePlans, setLivePlans] = useState<DynamicPlanSpec[]>(FALLBACK_PLANS);
  const [billing, setBilling] = useState<"monthly" | "annual">("annual");
  const [quickPlan, setQuickPlan] = useState<SelectedPlanDraft | null>(null);
  const copy = raw<Record<string, PlanCopy>>("pricing.plans");
  const guide = CURRENCY_GUIDE[locale === "en" ? "en" : locale === "es" ? "es" : "pt-BR"];

  useEffect(() => {
    let mounted = true;
    void fetchPublicCatalog()
      .then((res) => {
        if (mounted && res.ok) setAlbumOffer(res.singleAlbumOffer);
        if (mounted && res.ok && res.plans.length > 0) {
          setLivePlans(res.plans);
        }
      })
      .catch(() => {
        // Fallback to built-in plans offline
      });
    return () => {
      mounted = false;
    };
  }, [fetchPublicCatalog]);

  const handleSelectPlan = async (plan: DynamicPlanSpec, displayName: string) => {
    if (ALBUM_LAUNCH_ONLY || plan.status === "coming_soon") return;
    if (plan.ctaUrl && /^https?:\/\//i.test(plan.ctaUrl)) {
      window.open(plan.ctaUrl, "_blank", "noopener,noreferrer");
      return;
    }
    const safePlanId: GlobalPlanId =
      plan.id === "essential" || plan.id === "scale" || plan.id === "enterprise"
        ? plan.id
        : "enterprise";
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
  const saveBadge = locale === "en" ? "Save 20%" : locale === "es" ? "Ahorra 20%" : "Economize 20%";
  const billedYearlyNote =
    locale === "en"
      ? "Billed annually · 20% off"
      : locale === "es"
        ? "Facturación anual · 20% de ahorro"
        : "Cobrança anual · 20% de desconto";
  const trustItems =
    locale === "en"
      ? ["No lock-in contract", "1-click cancellation", "Secure Mercado Pago checkout"]
      : locale === "es"
        ? ["Sin permanencia", "Cancelación en 1 clic", "Pago seguro Mercado Pago"]
        : ["Sem fidelidade", "Cancelamento em 1 clique", "Pagamento seguro Mercado Pago"];



  return (
    <section className="section public-dark-section" id="planos">
      <div className="section-inner">
        <p className="section-eyebrow">{t("pricing.eyebrow")}</p>
        <h2 className="section-title">{t("pricing.title")}</h2>
        <p className="section-sub">{t("pricing.sub")}</p>
        {ALBUM_LAUNCH_ONLY && <div className="mx-auto my-8 max-w-xl rounded-3xl border border-zinc-200 bg-white p-8 text-center text-zinc-900">
          <h3 className="text-2xl font-semibold">Álbum avulso · Disponível agora</h3>
          <p className="mt-3 text-3xl font-bold">R$ {albumOffer.priceBrl} · {albumOffer.postsCount} fotos</p>
          <p className="mt-2">Primeira prévia grátis. Pix ou cartão pelo Mercado Pago. Sem mensalidade.</p>
          <a href="/estudio?colecao=todos#galeria" className="mt-5 inline-flex rounded-full bg-black px-6 py-3 font-semibold text-white">Escolher álbum</a>
          <p className="mt-5 text-sm text-zinc-600">Os planos abaixo são uma apresentação dos próximos recursos · Em breve.</p>
        </div>}

        {/* Segmented Billing Cycle Toggle */}
        <div className="pricing-toggle-wrap">
          <div className="pricing-toggle" role="tablist" aria-label="Ciclo de cobrança">
            <button
              type="button"
              role="tab"
              aria-selected={!isAnnual}
              className={`pricing-toggle-btn ${!isAnnual ? "is-active" : ""}`}
              onClick={() => setBilling("monthly")}
            >
              {monthlyLabel}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isAnnual}
              className={`pricing-toggle-btn ${isAnnual ? "is-active" : ""}`}
              onClick={() => setBilling("annual")}
            >
              <span>{annualLabel}</span>
              <span className="pricing-save-pill">{saveBadge}</span>
            </button>
          </div>
        </div>

        <div className="pricing-grid">
          {livePlans.map((plan) => {
            const planCopy = locale !== "pt-BR" ? copy[plan.id] : undefined;
            const displayName = planCopy?.name || plan.name;
            const displayDesc = planCopy?.desc || plan.tagline;
            const displayFeatures =
              planCopy?.features && plan.isBuiltIn ? planCopy.features : plan.features;
            const activePrice = isAnnual ? plan.annualPriceBrl : plan.monthlyPriceBrl;
            const hasCustomPrice = Boolean(plan.customPriceLabel?.trim());
            const comingSoon = ALBUM_LAUNCH_ONLY || plan.status === "coming_soon";
            return (
              <div key={plan.id} className={`plan-card ${plan.highlighted ? "featured" : ""}`}>
                {(plan.highlighted || plan.badge || comingSoon) && (
                  <span className="plan-badge">
                    {comingSoon ? "Em breve" : plan.badge || t("pricing.badge")}
                  </span>
                )}
                <h3>{displayName}</h3>
                <p className="desc">{displayDesc}</p>
                <div className="plan-price">
                  {hasCustomPrice ? (
                    <strong>{plan.customPriceLabel}</strong>
                  ) : (
                    <>
                      <small>R$</small>
                      <strong>{activePrice}</strong>
                      <small>
                        {plan.billingType === "one_time" ? "/único" : t("pricing.perMonth")}
                      </small>
                      {isAnnual && plan.monthlyPriceBrl > plan.annualPriceBrl && (
                        <span className="plan-strike">R$ {plan.monthlyPriceBrl}</span>
                      )}
                    </>
                  )}
                </div>
                {isAnnual && !hasCustomPrice && plan.billingType === "subscription" && (
                  <p className="plan-annual-hint">{billedYearlyNote}</p>
                )}
                <p className="plan-tokens">
                  <Zap
                    size={12}
                    style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }}
                  />
                  {planCopy?.tokens ??
                    `${plan.approxPhotos} fotos (${(plan.tokensLimit / 1_000_000).toFixed(1)}M tokens)`}
                  {plan.creditsIncluded > 0 ? (
                    <>
                      <br />
                      <Film
                        size={12}
                        style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }}
                      />
                      {planCopy?.videoCredits ?? `${plan.creditsIncluded} créditos de vídeo`}
                    </>
                  ) : null}
                </p>
                <ul>
                  {displayFeatures.map((f) => (
                    <li key={f}>
                      <Check size={14} /> {f}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="plan-cta"
                  disabled={comingSoon}
                  onClick={() => void handleSelectPlan(plan, displayName)}
                >
                  {comingSoon ? "Em breve" : plan.ctaLabel || t("pricing.cta")}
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
        <div
          style={{
            marginTop: 28,
            borderRadius: 20,
            border: "1px solid rgba(255,255,255,0.1)",
            background: "rgba(255,255,255,0.03)",
            padding: "22px 24px",
          }}
        >
          <p
            style={{
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              opacity: 0.65,
              margin: 0,
            }}
          >
            {guide.eyebrow}
          </p>
          <h3 style={{ fontSize: 17, fontWeight: 600, margin: "6px 0 14px", color: "#fff" }}>
            {guide.title}
          </h3>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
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
          <p style={{ fontSize: 12, opacity: 0.72, margin: "12px 0 0" }}>{guide.topUpNote}</p>
        </div>

        <div className="pricing-trust-strip" aria-label="Garantias de pagamento">
          <span>
            <ShieldCheck size={14} /> {trustItems[0]}
          </span>
          <span>
            <Sparkles size={14} /> {trustItems[1]}
          </span>
          <span>
            <Lock size={14} /> {trustItems[2]}
          </span>
        </div>
        <p className="pricing-note">
          <Sparkles size={13} /> {t("pricing.note")}
        </p>
      </div>
    </section>
  );
}
