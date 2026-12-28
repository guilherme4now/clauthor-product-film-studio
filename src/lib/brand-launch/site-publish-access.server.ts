import { createServiceClient } from '@/lib/backend/clients.server';
import {
  BRAND_SITE_ADDON_ID, brandSitePaymentId, evaluateBrandSitePublishAccess,
  type BrandSitePublishAccess, type BrandSiteAddonEvidence, type BrandSitePaymentEvidence,
} from './site-publish-access';

/** Read-only authorization for the existing Site + CRM add-on.
 * No balance, admin role, client flags or arbitrary payment IDs grant publishing. */
export async function readBrandSitePublishAccess(ownerId: string): Promise<BrandSitePublishAccess> {
  try {
    const client = createServiceClient();
    const { data: addon, error } = await client.from('user_addons')
      .select('user_id,addon_id,status,payment_provider,external_reference')
      .eq('user_id', ownerId).eq('addon_id', BRAND_SITE_ADDON_ID).maybeSingle();
    if (error) return 'review';
    if (!addon) return 'purchase_required';
    const evidence = addon as BrandSiteAddonEvidence;
    const id = brandSitePaymentId(ownerId, evidence);
    if (!id) return 'review';
    const [ledger, grant] = await Promise.all([
      client.from('billing_payment_records').select('record')
        .eq('provider', 'mercadopago').eq('external_id', id).maybeSingle(),
      client.from('subscription_events').select('id').eq('profile_id', ownerId)
        .eq('event', 'mp_addon_purchase').eq('detail', 'mp:' + id).maybeSingle(),
    ]);
    if (ledger.error || grant.error) return 'review';
    return evaluateBrandSitePublishAccess({
      ownerId, addon: evidence,
      payment: (ledger.data?.record ?? null) as BrandSitePaymentEvidence | null,
      hasGrant: Boolean(grant.data),
    });
  } catch {
    return 'review';
  }
}
