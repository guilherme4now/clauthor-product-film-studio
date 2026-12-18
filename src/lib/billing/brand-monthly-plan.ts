import type { DynamicPlanSpec } from './plans-store.server';

export const BRAND_MONTHLY_PLAN_ID = 'brand-monthly-15';
export const BRAND_MONTHLY_PRICE_BRL = 87;
export const BRAND_MONTHLY_POSTS = 15;

/** Reserved offer. General token balances are not a dedicated monthly post entitlement. */
export function buildPendingBrandMonthlyPlan(): DynamicPlanSpec {
  return {
    id: BRAND_MONTHLY_PLAN_ID,
    name: 'Brand Mensal',
    studioName: 'Brand Studio',
    tagline: '15 postagens por mês com a identidade da sua marca.',
    billingType: 'subscription',
    monthlyPriceBrl: BRAND_MONTHLY_PRICE_BRL,
    annualPriceBrl: 0,
    tokensLimit: 0,
    approxPhotos: BRAND_MONTHLY_POSTS,
    creditsIncluded: 0,
    approxAlbumVideos: 0,
    approxInfluencerVideos: 0,
    status: 'coming_soon',
    ctaLabel: 'Em breve',
    paymentGateway: 'mercado_pago',
    allowedMethods: ['pix', 'card'],
    features: ['15 postagens por mês', 'Planejamento mensal', 'Identidade visual da marca', 'Legendas e edição de texto'],
    studioFeatures: ['15 postagens por mês', 'Campanhas mensais com a identidade visual'],
    isBuiltIn: true,
    sortOrder: 40,
  };
}

/** Keep existing Admin price/visibility preferences, but never advertise an enabled checkout or generic credit grant. */
export function normalizePendingBrandMonthlyPlan(plan?: DynamicPlanSpec): DynamicPlanSpec {
  const defaults = buildPendingBrandMonthlyPlan();
  return {
    ...defaults,
    monthlyPriceBrl: Number.isFinite(plan?.monthlyPriceBrl) && Number(plan?.monthlyPriceBrl) > 0
      ? Number(plan?.monthlyPriceBrl) : defaults.monthlyPriceBrl,
    status: plan?.status === 'hidden' ? 'hidden' : 'coming_soon',
  };
}

/** Add the offer to old stored catalogs without changing existing plans. */
export function mergePendingBrandMonthlyPlan(plans: DynamicPlanSpec[]): DynamicPlanSpec[] {
  const existing = plans.find(p => p.id === BRAND_MONTHLY_PLAN_ID);
  return [...plans.filter(p => p.id !== BRAND_MONTHLY_PLAN_ID), normalizePendingBrandMonthlyPlan(existing)];
}
