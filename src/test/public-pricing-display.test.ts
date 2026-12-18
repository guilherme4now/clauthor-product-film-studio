import { describe, it, expect } from 'vitest';
import { getPublicPlanPresentation } from '@/lib/billing/public-pricing-display';
import { GLOBAL_PLANS } from '@/lib/billing/pricing-catalog';
import type { DynamicPlanSpec, DynamicPaymentConfig } from '@/lib/billing/plans-store.server';

const plan: DynamicPlanSpec = { ...GLOBAL_PLANS[0]!, status: 'active', billingType: 'subscription', sortOrder: 1 };
const config: DynamicPaymentConfig = { officialGateway: 'mercado_pago', pixEnabled: true, cardEnabled: true, subscriptionEnabled: true, stripeFallbackEnabled: false, statementDescriptor: 'CLAUTHOR' };
describe('public pricing display', () => {
  it('uses configured prices, cycle and quotas', () => {
    const updated = { ...plan, monthlyPriceBrl: 150, annualPriceBrl: 120, tokensLimit: 1_000_000, approxPhotos: 99, creditsIncluded: 9 };
    expect(getPublicPlanPresentation(updated, 'monthly', config)).toMatchObject({ activePrice: 150, annualTotal: null, photos: 20, animated: 4, influencer: 3, selectable: true });
    expect(getPublicPlanPresentation(updated, 'annual', config)).toMatchObject({ activePrice: 120, annualTotal: 1440, annual: true });
  });
  it('never substitutes enterprise for another plan or sells disabled plans', () => {
    expect(getPublicPlanPresentation({ ...plan, id: 'custom' }, 'monthly', config).selectable).toBe(false);
    expect(getPublicPlanPresentation({ ...plan, status: 'coming_soon' }, 'monthly', config).selectable).toBe(false);
    expect(getPublicPlanPresentation(plan, 'monthly', { ...config, subscriptionEnabled: false }).selectable).toBe(false);
    expect(getPublicPlanPresentation(plan, 'monthly', null).selectable).toBe(false);
  });
  it('uses a one-time price without annualizing and filters unavailable marketing', () => {
    const oneTime = { ...plan, billingType: 'one_time' as const, features: ['Branding & Reels', 'Download em ZIP', 'Recargas Stripe'] };
    expect(getPublicPlanPresentation(oneTime, 'annual', config)).toMatchObject({ activePrice: 117, annual: false, annualTotal: null, features: ['Download em ZIP'] });
  });
});
