import { TOKENS_PER_ALBUM_PHOTO, ALBUM_VIDEO_CREDITS_COST, INFLUENCER_VIDEO_CREDITS_COST } from './pricing-catalog';
import type { DynamicPlanSpec, DynamicPaymentConfig } from './plans-store.server';

export function getPublicPlanPresentation(
  plan: DynamicPlanSpec,
  billing: 'monthly' | 'annual',
  config: DynamicPaymentConfig | null,
) {
  const annual = billing === 'annual' && plan.billingType === 'subscription';
  const activePrice = annual ? plan.annualPriceBrl : plan.monthlyPriceBrl;
  const hasCustomPrice = Boolean(plan.customPriceLabel?.trim());
  const knownPlan = ['essential', 'scale', 'enterprise'].includes(plan.id);
  const external = Boolean(plan.ctaUrl && /^https?:\/\//i.test(plan.ctaUrl));
  const selectable = plan.status === 'active' && (external || (
    knownPlan && plan.billingType === 'subscription' && !hasCustomPrice &&
    activePrice > 0 && config?.officialGateway === 'mercado_pago' && config.subscriptionEnabled
  ));
  return {
    annual, activePrice, annualTotal: annual ? activePrice * 12 : null, hasCustomPrice, external, selectable,
    photos: Math.max(0, Math.min(Math.floor(plan.approxPhotos), Math.floor(plan.tokensLimit / TOKENS_PER_ALBUM_PHOTO))),
    animated: Math.max(0, Math.floor(plan.creditsIncluded / ALBUM_VIDEO_CREDITS_COST)),
    influencer: Math.max(0, Math.floor(plan.creditsIncluded / INFLUENCER_VIDEO_CREDITS_COST)),
    features: plan.features.filter((feature) => !/branding|est[úu]dio reels|war room|stripe|tokens|R\$\s*\d/i.test(feature)),
  };
}
