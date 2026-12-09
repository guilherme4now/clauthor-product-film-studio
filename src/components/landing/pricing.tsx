import { lazy, Suspense, useState } from "react";
import { Check, Film, Lock, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { CURRENCY_GUIDE, GLOBAL_PLANS, type GlobalPlanId } from "@/lib/billing/pricing-catalog";
import { useI18n } from "@/lib/i18n/provider";
import { useRouter } from "@/lib/next-compat/navigation";
import { saveSitePlanSelection, type SelectedPlanDraft } from "@/lib/onboarding/unified-session";

const LazyQuickAccountModal = lazy(() =>
  import("@/components/auth/quick-account-modal").then((m) => ({
    default: m.QuickAccountModal,
  })),
);

const plans = GLOBAL_PLANS.map((plan) => ({
  id: plan.id,
  name: plan.name,
  monthly: plan.monthlyPriceBrl,
  annual: plan.annualPriceBrl,
  featured: Boolean(plan.highlighted),
  creditsIncluded: plan.creditsIncluded,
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
  const [billing, setBilling] = useState<"monthly" | "annual">("annual");
  const [quickPlan, setQuickPlan] = useState<SelectedPlanDraft | null>(null);
  const copy = raw<Record<string, PlanCopy>>("pricing.plans");
  const guide = CURRENCY_GUIDE[locale === "en" ? "en" : locale === "es" ? "es" : "pt-BR"];

  const handleSelectPlan = async (planId: GlobalPlanId, planName: string) => {
    const selection: SelectedPlanDraft = { planId, billing, planName };
    saveSitePlanSelection(selection);
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        router.push(
          `/space?view=account&plan=${encodeURIComponent(planId)}&billing=${billing}&from=site`,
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
      ? ["No lock-in contract", "1-click cancellation", "PCI-DSS encrypted Stripe checkout"]
      : locale === "es"
        ? ["Sin permanencia", "Cancelación en 1 clic", "Pago protegido Stripe PCI-DSS"]
        : ["Sem fidelidade", "Cancelamento em 1 clique", "Checkout protegido Stripe PCI-DSS"];

  return (
    <section className="section public-dark-section" id="planos">
      <div className="section-inner">
        <p className="section-eyebrow">{t("pricing.eyebrow")}</p>
        <h2 className="section-title">{t("pricing.title")}</h2>
        <p className="section-sub">{t("pricing.sub")}</p>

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
          {plans.map((plan) => {
            const planCopy = copy[plan.id];
            const activePrice = isAnnual ? plan.annual : plan.monthly;
            return (
              <div key={plan.id} className={`plan-card ${plan.featured ? "featured" : ""}`}>
                {plan.featured && <span className="plan-badge">{t("pricing.badge")}</span>}
                <h3>{planCopy.name}</h3>
                <p className="desc">{planCopy.desc}</p>
                <div className="plan-price">
                  <small>R$</small>
                  <strong>{activePrice}</strong>
                  <small>{t("pricing.perMonth")}</small>
                  {isAnnual && <span className="plan-strike">R$ {plan.monthly}</span>}
                </div>
                {isAnnual && <p className="plan-annual-hint">{billedYearlyNote}</p>}
                <p className="plan-tokens">
                  <Zap
                    size={12}
                    style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }}
                  />
                  {planCopy.tokens}
                  {planCopy.videoCredits ? (
                    <>
                      <br />
                      <Film
                        size={12}
                        style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }}
                      />
                      {planCopy.videoCredits}
                    </>
                  ) : null}
                </p>
                <ul>
                  {planCopy.features.map((f) => (
                    <li key={f}>
                      <Check size={14} /> {f}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="plan-cta"
                  onClick={() => void handleSelectPlan(plan.id, planCopy.name || plan.name)}
                >
                  {t("pricing.cta")}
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
