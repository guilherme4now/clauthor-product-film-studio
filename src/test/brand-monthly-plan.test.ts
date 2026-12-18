import { describe, expect, it } from 'vitest';
import { BRAND_MONTHLY_PLAN_ID, buildPendingBrandMonthlyPlan, mergePendingBrandMonthlyPlan, normalizePendingBrandMonthlyPlan } from '@/lib/billing/brand-monthly-plan';

describe('Brand Mensal reserved offer', () => {
  it('defines R$87 and 15 posts, with no general token or video-credit grant', () => {
    const plan = buildPendingBrandMonthlyPlan();
    expect(plan.monthlyPriceBrl).toBe(87);
    expect(plan.approxPhotos).toBe(15);
    expect(plan.annualPriceBrl).toBe(0);
    expect(plan.tokensLimit).toBe(0);
    expect(plan.creditsIncluded).toBe(0);
    expect(plan.status).toBe('coming_soon');
    expect(plan.paymentGateway).toBe('mercado_pago');
  });
  it('does not activate or grant other credits through a stale catalog', () => {
    const plan = normalizePendingBrandMonthlyPlan({ ...buildPendingBrandMonthlyPlan(), status: 'active', tokensLimit: 999, creditsIncluded: 999, annualPriceBrl: 999 });
    expect(plan.status).toBe('coming_soon');
    expect(plan.tokensLimit).toBe(0);
    expect(plan.creditsIncluded).toBe(0);
    expect(plan.annualPriceBrl).toBe(0);
  });
  it('preserves existing plans and Admin price/hidden preference without duplicating Brand', () => {
    const base = { ...buildPendingBrandMonthlyPlan(), id: 'essential' };
    const brand = { ...buildPendingBrandMonthlyPlan(), monthlyPriceBrl: 90, status: 'hidden' as const };
    const merged = mergePendingBrandMonthlyPlan([base,brand,brand]);
    expect(merged[0]).toEqual(base);
    expect(merged.filter(p => p.id === BRAND_MONTHLY_PLAN_ID).length).toBe(1);
    expect(merged[1].monthlyPriceBrl).toBe(90);
    expect(merged[1].status).toBe('hidden');
  });
});
