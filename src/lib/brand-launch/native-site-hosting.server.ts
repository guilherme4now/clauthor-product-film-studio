import { readSitePublicationAccess } from '@/lib/templates/site-publication-access.server';
import { bindBasicHosting, readBasicHostingAccess } from '@/lib/templates/basic-site-hosting.server';
import type { WebsiteProject } from './website';

export async function readNativeSiteAccess(ownerId:string){
  const [crm,basic]=await Promise.all([readSitePublicationAccess(ownerId),readBasicHostingAccess(ownerId)]);
  return {crm,basic};
}
/** Do not grant publication on a client flag, an unrelated receipt, or a trial. */
export async function authorizeNativeSitePublication(ownerId:string,projectId:string):Promise<NonNullable<WebsiteProject['nativeHosting']>>{
  const {crm,basic}=await readNativeSiteAccess(ownerId);
  if(crm==='active')return {kind:'crm'};
  if(basic==='active')return {kind:'basic',binding:await bindBasicHosting(ownerId,projectId)};
  throw new Error(crm==='review'||basic==='review'?'Não foi possível verificar o pagamento. Não faça outra cobrança.':'Ative a hospedagem antes de publicar o site.');
}
