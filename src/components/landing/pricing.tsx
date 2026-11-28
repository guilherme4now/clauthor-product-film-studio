import { useState } from 'react';
import { Check, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { localizedPath } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';

const plans = [
  { id: 'essential', monthly: 120, annual: 96, featured: false },
  { id: 'scale', monthly: 397, annual: 317, featured: true },
  { id: 'enterprise', monthly: null, annual: null, featured: false },
] as const;

type PlanCopy = { name: string; desc: string; tokens: string; features: string[] };

export function Pricing() {
  const { locale, t, raw } = useI18n();
  const [billing, setBilling] = useState<'monthly' | 'annual'>('annual');
  const copy = raw<Record<string, PlanCopy>>('pricing.plans');

  const isAnnual = billing === 'annual';
  const monthlyLabel = locale === 'en' ? 'Monthly' : locale === 'es' ? 'Mensual' : 'Mensal';
  const annualLabel = locale === 'en' ? 'Annual' : locale === 'es' ? 'Anual' : 'Anual';
  const saveBadge = locale === 'en' ? 'Save 20%' : locale === 'es' ? 'Ahorra 20%' : 'Economize 20%';
  const billedYearlyNote =
    locale === 'en'
      ? 'Billed annually · 20% off'
      : locale === 'es'
      ? 'Facturación anual · 20% de ahorro'
      : 'Cobrança anual · 20% de desconto';
  const trustItems =
    locale === 'en'
      ? ['No lock-in contract', '1-click cancellation', 'PCI-DSS encrypted Stripe checkout']
      : locale === 'es'
      ? ['Sin permanencia', 'Cancelación en 1 clic', 'Pago protegido Stripe PCI-DSS']
      : ['Sem fidelidade', 'Cancelamento em 1 clique', 'Checkout protegido Stripe PCI-DSS'];

  return (
    <section className="section public-dark-section" id="planos">
      <div className="section-inner">
        <p className="section-eyebrow">{t('pricing.eyebrow')}</p>
        <h2 className="section-title">{t('pricing.title')}</h2>
        <p className="section-sub">{t('pricing.sub')}</p>

        {/* Segmented Billing Cycle Toggle */}
        <div className="pricing-toggle-wrap">
          <div className="pricing-toggle" role="tablist" aria-label="Ciclo de cobrança">
            <button
              type="button"
              role="tab"
              aria-selected={!isAnnual}
              className={`pricing-toggle-btn ${!isAnnual ? 'is-active' : ''}`}
              onClick={() => setBilling('monthly')}
            >
              {monthlyLabel}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isAnnual}
              className={`pricing-toggle-btn ${isAnnual ? 'is-active' : ''}`}
              onClick={() => setBilling('annual')}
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
              <div key={plan.id} className={`plan-card ${plan.featured ? 'featured' : ''}`}>
                {plan.featured && <span className="plan-badge">{t('pricing.badge')}</span>}
                <h3>{planCopy.name}</h3>
                <p className="desc">{planCopy.desc}</p>
                <div className="plan-price">
                  {activePrice === null ? (
                    <strong>{t('pricing.customPrice')}</strong>
                  ) : (
                    <>
                      <small>R$</small>
                      <strong>{activePrice}</strong>
                      <small>{t('pricing.perMonth')}</small>
                      {isAnnual && plan.monthly && (
                        <span className="plan-strike">R$ {plan.monthly}</span>
                      )}
                    </>
                  )}
                </div>
                {isAnnual && activePrice !== null && (
                  <p className="plan-annual-hint">{billedYearlyNote}</p>
                )}
                <p className="plan-tokens">{planCopy.tokens}</p>
                <ul>
                  {planCopy.features.map((f) => (
                    <li key={f}>
                      <Check size={14} /> {f}
                    </li>
                  ))}
                </ul>
                <a href={localizedPath(locale, '/login')} className="plan-cta">
                  {t('pricing.cta')}
                </a>
              </div>
            );
          })}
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
          <Sparkles size={13} /> {t('pricing.note')}
        </p>
      </div>
    </section>
  );
}
