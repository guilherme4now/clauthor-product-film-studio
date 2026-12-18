import { createServiceClient } from '@/lib/backend/clients.server';
import type { Json } from '@/integrations/supabase/types';
import { parseMpStoreReference, type MpStoreGrant } from './mp-store-catalog';
import { resolveDynamicMpStoreItem } from './plans-store.server';

export async function createMpCheckoutIntent(userId:string, requestKey:string, grant:MpStoreGrant, method:string) {
  const admin = createServiceClient();
  const { error } = await admin.from('billing_checkout_intents').upsert({
    id:crypto.randomUUID(),request_key:requestKey,profile_id:userId,grant_data:{...grant,purchaseMethod:method} as unknown as Json,
  },{onConflict:'request_key',ignoreDuplicates:true});
  if(error) throw new Error('Não foi possível registrar a compra.');
  const {data,error:readError}=await admin.from('billing_checkout_intents').select('id,profile_id,grant_data').eq('request_key',requestKey).single();
  if(readError||!data||data.profile_id!==userId) throw new Error('Compra não localizada.');
  return {reference:'mpv2|'+data.id,id:data.id,grant:data.grant_data as unknown as MpStoreGrant};
}

export async function resolveMpCheckoutReference(reference:unknown) {
  if(typeof reference==='string' && reference.startsWith('mpv2|')){
    const id=reference.slice(5);
    if(!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const {data,error}=await createServiceClient().from('billing_checkout_intents').select('profile_id,grant_data').eq('id',id).maybeSingle();
    if(error) throw new Error('Falha ao consultar a compra registrada.');
    if(!data) throw new Error('Compra registrada não localizada.');
    return {userId:data.profile_id,grant:data.grant_data as unknown as MpStoreGrant,method:(data.grant_data as {purchaseMethod?:string}).purchaseMethod,legacy:false};
  }
  const parsed=parseMpStoreReference(reference);
  if(!parsed) return null;
  const grant=await resolveDynamicMpStoreItem(parsed.item,true,false);
  return {userId:parsed.userId,grant,method:undefined,legacy:true};
}
