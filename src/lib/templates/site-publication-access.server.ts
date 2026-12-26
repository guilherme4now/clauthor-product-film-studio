import { createServiceClient } from '@/lib/backend/clients.server';
import { SITE_PUBLISH_ADDON } from './imported-site-publication';

export type SitePublicationAccess = 'active'|'purchase_required'|'review';
type Addon = { status?:string; payment_provider?:string; external_reference?:string };
type Ledger = { userId?:string; status?:string; providerConfirmed?:boolean; externalId?:string; provider?:string };
export function confirmedSitePublicationAccess(userId:string,addon:Addon|null,ledger:Ledger|null,hasGrant:boolean):SitePublicationAccess {
  if(!addon || addon.status!=='active')return 'purchase_required';
  const id=addon.external_reference?.match(/^mp:(\d+)$/)?.[1];
  if(!id||addon.payment_provider!=='mercadopago'||!ledger||ledger.userId!==userId||ledger.externalId!==id||ledger.provider!=='mercadopago'||ledger.status!=='approved'||ledger.providerConfirmed!==true||!hasGrant)return 'review';
  return 'active';
}

/** Existing Admin-priced add-on, confirmed payment only. No charge or token operation. */
export async function readSitePublicationAccess(userId:string):Promise<SitePublicationAccess> {
  const client=createServiceClient();
  const {data:addon,error}=await client.from('user_addons').select('status,payment_provider,external_reference').eq('user_id',userId).eq('addon_id',SITE_PUBLISH_ADDON).maybeSingle();
  if(error)return 'review';
  if(!addon||addon.status!=='active')return 'purchase_required';
  const id=String(addon.external_reference||'').match(/^mp:(\d+)$/)?.[1];
  if(!id)return 'review';
  const [ledger,grant]=await Promise.all([
    client.from('billing_payment_records').select('record').eq('provider','mercadopago').eq('external_id',id).maybeSingle(),
    client.from('subscription_events').select('id').eq('profile_id',userId).eq('event','mp_addon_purchase').eq('detail','mp:'+id).maybeSingle(),
  ]);
  if(ledger.error||grant.error)return 'review';
  return confirmedSitePublicationAccess(userId,addon,ledger.data?.record??null,!!grant.data);
}
