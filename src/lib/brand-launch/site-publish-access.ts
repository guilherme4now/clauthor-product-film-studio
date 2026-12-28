export const BRAND_SITE_ADDON_ID = 'site-publish-49' as const;
export type BrandSitePublishAccess = 'active' | 'purchase_required' | 'review';

export type BrandSiteAddonEvidence = {
  user_id: string; addon_id: string; status: string;
  payment_provider: string | null; external_reference: string | null;
};
export type BrandSitePaymentEvidence = {
  provider?: string; externalId?: string; userId?: string; productId?: string;
  status?: string; providerConfirmed?: boolean;
};

export function brandSitePaymentId(ownerId: string, addon: BrandSiteAddonEvidence | null): string | null {
  if (!addon || addon.user_id !== ownerId || addon.addon_id !== BRAND_SITE_ADDON_ID ||
      addon.status !== 'active' || addon.payment_provider !== 'mercadopago') return null;
  return /^mp:(\d+)$/.exec(addon.external_reference ?? '')?.[1] ?? null;
}

/** A mutable active add-on is insufficient: require its exact server-confirmed
 * payment ledger entry and the corresponding successful billing journal event.
 * An uncertain or legacy purchase must be reconciled, never silently recharged. */
export function evaluateBrandSitePublishAccess(input: {
  ownerId: string;
  addon: BrandSiteAddonEvidence | null;
  payment: BrandSitePaymentEvidence | null;
  hasGrant: boolean;
}): BrandSitePublishAccess {
  if (!input.addon) return 'purchase_required';
  const id = brandSitePaymentId(input.ownerId, input.addon);
  if (!id || !input.payment || !input.hasGrant) return 'review';
  const p = input.payment;
  if (p.provider !== 'mercadopago' || p.externalId !== id || p.userId !== input.ownerId ||
      p.productId !== BRAND_SITE_ADDON_ID) return 'review';
  if (p.status === 'refunded' || p.status === 'cancelled' || p.status === 'rejected') return 'purchase_required';
  if (p.status !== 'approved' || p.providerConfirmed !== true) return 'review';
  return 'active';
}
