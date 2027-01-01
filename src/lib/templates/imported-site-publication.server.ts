import {verifyCustomerDomainDns} from './customer-domain-verification.server';
import type { BasicHostingBinding } from '@/lib/billing/site-hosting-offer';
import type { BrandRepository } from '@/lib/brand-launch/repository';
import { brandBriefSchema } from '@/lib/brand-launch/domain';
import { sanitizeSubdomain, type WebsiteProject } from '@/lib/brand-launch/website';
import { IMPORTED_SITE_TEMPLATES } from './imported-site-templates';
import { importedPublishSchema, normalizeCustomerDomain, type ImportedSiteDomain, type ImportedSitePublication } from './imported-site-publication';
import type { SitePublicationAccess } from './site-publication-access.server';
import type { z } from 'zod';

export type ImportedPublishInput=z.infer<typeof importedPublishSchema>;
export async function publishImportedSite(repo:BrandRepository,userId:string,input:ImportedPublishInput,access:SitePublicationAccess, bindHosting?: (projectId:string)=>Promise<BasicHostingBinding>) {
  const data=importedPublishSchema.parse(input);
  if(access!=='active')throw new Error(access==='review'?'Pagamento em conferência. Não faça outro pagamento.':'Ative a publicação de sites pelo Mercado Pago.');
  const template=IMPORTED_SITE_TEMPLATES.find(t=>t.id===data.templateId)!;
  let run=data.runId?await repo.getRun(userId,data.runId):null;
  if(data.runId&&!run)throw new Error('Site não encontrado nesta conta.');
  if(!run){
    const created=await repo.createProjectAndRun(userId,brandBriefSchema.parse({brief:'Site HTML · '+data.draft.name,segment:template.label,checkTrademark:false,checkDomains:false,generateIdentity:false,generateMockups:false,generateWebsite:false}));
    run=created.run;
  }
  const previous=await repo.getWebsite(userId,run.projectId);
  if(data.runId&&(!previous?.importedSite||previous.importedSite.templateId!==template.id))throw new Error('O modelo não corresponde a este site.');
  // UUID-based address prevents collisions even in the legacy storage-backed repository.
  const slug=previous?.subdomain||sanitizeSubdomain(data.draft.name).slice(0,6).replace(/-+$/,'')+'-'+run.projectId.replace(/-/g,'');
  const now=new Date().toISOString();
  const publication:ImportedSitePublication={templateId:template.id,draft:data.draft,domain:previous?.importedSite?.domain,basicHosting:previous?.importedSite?.basicHosting,hostinger:previous?.importedSite?.hostinger};
  const website:WebsiteProject={
    brandName:data.draft.name, theme:'dark_luxury', subdomain:slug,customDomain:'',published:true,publishedAt:previous?.publishedAt||now,
    primaryColor:data.draft.color||'#171717',secondaryColor:'#FFFFFF',accentColor:data.draft.color||'#171717',headingsFont:data.draft.font,bodyFont:data.draft.font,googleFontsUrl:'',
    blocks:[],updatedAt:now,version:(previous?.version||0)+1,importedSite:publication,
  };
  // Persist the draft before claiming the one-site slot so an interrupted first
  // publication can be recovered from Meus sites without another payment.
  if (bindHosting) {
    if (!previous && !await repo.saveWebsite(userId,run.projectId,{...website,published:false,publishedAt:null})) throw new Error('Não foi possível salvar o rascunho.');
    publication.basicHosting = await bindHosting(run.projectId);
  }
  const saved=await repo.saveWebsite(userId,run.projectId,website);
  // Do not claim publication unless the public lookup actually sees the saved version.
  const publicSite=saved?await repo.getPublishedWebsiteBySubdomain(slug):null;
  if(!saved||!publicSite?.website.importedSite||publicSite.website.version!==saved.version)throw new Error('Não foi possível confirmar a publicação. Tente abrir seus sites salvos antes de criar outro.');
  await repo.audit(userId,'brand.imported_site.published',run.projectId,{templateId:template.id,subdomain:slug});
  return {runId:run.id,subdomain:slug,brandName:website.brandName,published:true,domain:publication.domain};
}
export async function listImportedSites(repo:BrandRepository,userId:string,templateId:string){
  const projects=(await repo.listProjects(userId)).filter(p=>p.project.title.startsWith('Site HTML · ')&&p.run).slice(0,50);
  const sites=await Promise.all(projects.map(async p=>{
    const site=await repo.getWebsite(userId,p.project.id);
    return site?.importedSite?.templateId===templateId?{runId:p.run!.id,subdomain:site.subdomain,brandName:site.brandName,published:site.published}:null;
  }));
  return sites.filter((s):s is NonNullable<typeof s>=>s!==null);
}
export async function getOwnedImportedSite(repo:BrandRepository,userId:string,runId:string){
  const run=await repo.getRun(userId,runId);
  if(!run)throw new Error('Site não encontrado nesta conta.');
  const site=await repo.getWebsite(userId,run.projectId);
  if(!site?.importedSite)throw new Error('Site não encontrado nesta conta.');
  return {run,site,publication:site.importedSite};
}
export async function prepareImportedDomain(repo:BrandRepository,userId:string,runId:string,rawDomain:string){
  const host=normalizeCustomerDomain(rawDomain);
  if(!host)throw new Error('Informe um hostname válido (ex.: www.suamarca.com.br).');
  const {run,site,publication}=await getOwnedImportedSite(repo,userId,runId);
  if(!site.published)throw new Error('Publique o site primeiro.');
  if(publication.domain?.hostname===host)return publication.domain;
  const domain:ImportedSiteDomain={hostname:host,token:crypto.randomUUID(),dnsVerified:false};
  const saved=await repo.saveWebsite(userId,run.projectId,{...site,importedSite:{...publication,domain}});
  if(!saved)throw new Error('Não foi possível salvar o domínio.');
  return domain;
}
export async function verifyImportedDomain(repo:BrandRepository,userId:string,runId:string,fetcher=fetch){
  const {run,site,publication}=await getOwnedImportedSite(repo,userId,runId);
  if(!site.published)throw new Error('Publique o site primeiro.');
  const domain=publication.domain;
  if(!domain)throw new Error('Informe o domínio primeiro.');
  const result=await verifyCustomerDomainDns(domain,fetcher);
  const checked=result.domain;
  const latest=await getOwnedImportedSite(repo,userId,runId);
  if(latest.publication.domain?.token!==domain.token)throw new Error('O domínio mudou. Verifique novamente.');
  const saved=await repo.saveWebsite(userId,run.projectId,{...latest.site,importedSite:{...latest.publication,domain:checked}});
  if(!saved)throw new Error('Não foi possível salvar a verificação.');
  // DNS and ownership are not certificate provisioning. Do not set customDomain/live URL.
  return result;
}

export async function unpublishImportedSite(repo:BrandRepository,userId:string,runId:string){
  const {run,site}=await getOwnedImportedSite(repo,userId,runId);
  const saved=await repo.saveWebsite(userId,run.projectId,{...site,published:false,publishedAt:null,updatedAt:new Date().toISOString()});
  if(!saved)throw new Error('Não foi possível retirar o site do ar.');
  await repo.audit(userId,'brand.imported_site.unpublished',run.projectId,{subdomain:site.subdomain});
  return {published:false as const};
}
