import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { importedPublishSchema } from './imported-site-publication';

export const getImportedPublishAccessFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>z.object({templateId:z.string().max(40)}).parse(input))
  .handler(async({data,context})=>{
    const {readSitePublicationAccess}=await import('./site-publication-access.server');
    const {listImportedSites}=await import('./imported-site-publication.server');
    const {getServerBrandRepository}=await import('@/lib/brand-launch/supabase-repository.server');
    const {readBasicHostingAccess}=await import('./basic-site-hosting.server');
    const legacy=await readSitePublicationAccess(context.userId);
    const basic=await readBasicHostingAccess(context.userId);
    const access=legacy==='active'||basic==='active'?'active':legacy==='review'||basic==='review'?'review':'purchase_required';
    return {access,hostingType:legacy==='active'?'legacy' as const:basic==='active'?'basic' as const:null,sites:await listImportedSites(getServerBrandRepository(),context.userId,data.templateId)};
  });
export const publishImportedSiteFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>importedPublishSchema.parse(input))
  .handler(async({data,context})=>{
    const {readSitePublicationAccess}=await import('./site-publication-access.server');
    const {publishImportedSite}=await import('./imported-site-publication.server');
    const {getServerBrandRepository}=await import('@/lib/brand-launch/supabase-repository.server');
    const {readBasicHostingAccess,bindBasicHosting}=await import('./basic-site-hosting.server');
    const legacy=await readSitePublicationAccess(context.userId);
    if(legacy==='active') return publishImportedSite(getServerBrandRepository(),context.userId,data,legacy);
    const basic=await readBasicHostingAccess(context.userId);
    const access=basic==='active'?'active':legacy==='review'||basic==='review'?'review':'purchase_required';
    return publishImportedSite(getServerBrandRepository(),context.userId,data,access,projectId=>bindBasicHosting(context.userId,projectId));
  });
export const loadImportedSiteFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>z.object({runId:z.string().uuid()}).parse(input))
  .handler(async({data,context})=>{
    const {getOwnedImportedSite}=await import('./imported-site-publication.server');
    const {getServerBrandRepository}=await import('@/lib/brand-launch/supabase-repository.server');
    const {site,publication}=await getOwnedImportedSite(getServerBrandRepository(),context.userId,data.runId);
    return {subdomain:site.subdomain,published:site.published,...publication};
  });
export const prepareImportedDomainFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>z.object({runId:z.string().uuid(),hostname:z.string().max(120)}).parse(input))
  .handler(async({data,context})=>{
    const {prepareImportedDomain}=await import('./imported-site-publication.server');
    const {getServerBrandRepository}=await import('@/lib/brand-launch/supabase-repository.server');
    const {readSitePublicationAccess}=await import('./site-publication-access.server');
    if(await readSitePublicationAccess(context.userId)!=='active')throw new Error('Publicação sem pagamento confirmado.');
    return prepareImportedDomain(getServerBrandRepository(),context.userId,data.runId,data.hostname);
  });
export const verifyImportedDomainFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>z.object({runId:z.string().uuid()}).parse(input))
  .handler(async({data,context})=>{
    const {verifyImportedDomain}=await import('./imported-site-publication.server');
    const {getServerBrandRepository}=await import('@/lib/brand-launch/supabase-repository.server');
    const {readSitePublicationAccess}=await import('./site-publication-access.server');
    if(await readSitePublicationAccess(context.userId)!=='active')throw new Error('Publicação sem pagamento confirmado.');
    return verifyImportedDomain(getServerBrandRepository(),context.userId,data.runId);
  });

export const unpublishImportedSiteFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>z.object({runId:z.string().uuid()}).parse(input))
  .handler(async({data,context})=>{
    const {unpublishImportedSite}=await import('./imported-site-publication.server');
    const {getServerBrandRepository}=await import('@/lib/brand-launch/supabase-repository.server');
    return unpublishImportedSite(getServerBrandRepository(),context.userId,data.runId);
  });
