
import { Check, Sparkles } from 'lucide-react';
import { localizedPath } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';

const plans = [
  { id: 'essential', price: '120', featured: false },
  { id: 'scale', price: '397', featured: true },
  { id: 'enterprise', price: null, featured: false },
] as const;

type PlanCopy = { name: string; desc: string; tokens: string; features: string[] };

export function Pricing() {
  const { locale, t, raw } = useI18n();
  const copy = raw<Record<string, PlanCopy>>('pricing.plans');
  return (
    <section className="section public-dark-section" id="planos">
      <div className="section-inner">
        <p className="section-eyebrow">{t('pricing.eyebrow')}</p>
        <h2 className="section-title">{t('pricing.title')}</h2>
        <p className="section-sub">{t('pricing.sub')}</p>
        <div className="pricing-grid">
          {plans.map((plan) => {
            const planCopy = copy[plan.id];
            return (
              <div key={plan.id} className={`plan-card ${plan.featured ? 'featured' : ''}`}>
                {plan.featured && <span className="plan-badge">{t('pricing.badge')}</span>}
                <h3>{planCopy.name}</h3>
                <p className="desc">{planCopy.desc}</p>
                <div className="plan-price">
                  {plan.price === null ? <strong>{t('pricing.customPrice')}</strong> : <><small>R$</small><strong>{plan.price}</strong><small>{t('pricing.perMonth')}</small></>}
                </div>
                <p className="plan-tokens">{planCopy.tokens}</p>
                <ul>
                  {planCopy.features.map((f) => (<li key={f}><Check size={14} /> {f}</li>))}
                </ul>
                <a href={localizedPath(locale, '/login')} className="plan-cta">{t('pricing.cta')}</a>
              </div>
            );
          })}
        </div>
        <p className="pricing-note"><Sparkles size={13} /> {t('pricing.note')}</p>
      </div>
    </section>
  );
}
