import type { BasicHostingBinding } from '@/lib/billing/site-hosting-offer';
import { z } from 'zod';
import {siteVisualSettingsSchema,siteSeoSchema,siteAddedPagesSchema} from './site-visual-settings';
import { customSiteBlocksSchema } from './custom-site-block';
import { IMPORTED_SITE_TEMPLATES } from './imported-site-templates';
import { modelPages, SITE_FONTS, type SiteDraft } from './imported-site-editor';

export const SITE_PUBLISH_ADDON = 'site-publish-49';
export const SITE_CNAME_TARGET = 'sites.clauthor.site';
export const SITE_DNS_TXT_PREFIX = '_clauthor-verification.';
const image = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i;
const logo = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i;

export const siteDraftSchema = z.object({
  name:z.string().trim().min(2,'Informe o nome da marca.').max(120),
  color:z.string().regex(/^(?:#[a-f0-9]{6})?$/i),
  font:z.enum(SITE_FONTS),
  logo:z.string().max(1_500_000).refine(v=>!v||logo.test(v)),
  whatsapp:z.string().max(25),
  whatsappMessage:z.string().max(200).optional(),
  whatsappButton:z.boolean().optional(),
  instagram:z.string().max(200),
  facebook:z.string().max(200),
  pages:z.record(z.record(z.string().max(1_500_000))),
  extraSections:z.record(customSiteBlocksSchema).optional(),
  translatedPages:z.array(z.string().max(80)).max(100).optional(),
  visual:siteVisualSettingsSchema.optional(),
  seo:z.record(siteSeoSchema).optional(),
  addedPages:siteAddedPagesSchema.optional(),
  sections:z.record(z.array(z.object({key:z.string().regex(/^s\d{1,3}$/),hidden:z.boolean()})).max(100).refine(v=>new Set(v.map(s=>s.key)).size===v.length)).optional(),
});
export const importedPublishSchema = z.object({
  templateId:z.string().max(40),
  runId:z.string().uuid().optional(),
  draft:siteDraftSchema,
}).superRefine((v,ctx)=>{
  if(!IMPORTED_SITE_TEMPLATES.some(t=>t.id===v.templateId))ctx.addIssue({code:'custom',message:'Modelo inválido.'});
  const basePages=modelPages(v.templateId);
  if(v.draft.addedPages?.some(p=>!basePages.includes(p.source)||basePages.includes(p.path)))ctx.addIssue({code:'custom',message:'Página duplicada inválida.'});
  const pages=modelPages(v.templateId,v.draft);
  if(JSON.stringify(v.draft).length>3_000_000)ctx.addIssue({code:'custom',message:'Site muito grande. Reduza o tamanho das imagens para publicar.'});
  for(const page of [...Object.keys(v.draft.extraSections??{}),...Object.keys(v.draft.sections??{}),...Object.keys(v.draft.visual??{}),...Object.keys(v.draft.seo??{}),...(v.draft.translatedPages??[])])if(!pages.includes(page))ctx.addIssue({code:'custom',message:'Página de blocos inválida.'});
  for(const [page,edits] of Object.entries(v.draft.pages)){
    if(!pages.includes(page)||Object.keys(edits).length>2000){ctx.addIssue({code:'custom',message:'Página ou edição inválida.'});continue;}
    for(const [key,value] of Object.entries(edits)){
      if(!(/^t\d{1,4}$/.test(key)&&value.length<=4000)&&!(/^i\d{1,4}$/.test(key)&&image.test(value)))ctx.addIssue({code:'custom',message:'Conteúdo da página inválido.'});
    }
  }
});
export type ImportedSiteDomain = { hostname:string; token:string; dnsVerified:boolean; checkedAt?:string };
export type HostingerRelease = {hostname:string;jobId:string;version:number;status:'queued'|'running'|'succeeded'|'failed'};
export type ImportedSitePublication = { templateId:string; draft:SiteDraft; domain?:ImportedSiteDomain; basicHosting?:BasicHostingBinding; hostinger?:HostingerRelease };

export function normalizeCustomerDomain(raw:string):string|null {
  const host=raw.trim().toLowerCase().replace(/\.$/,'');
  // A bare customer hostname only. No URLs, IPs, local/private or Clauthor-owned names.
  if(host.length>120||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host))return null;
  if(host==='clauthor.com'||host.endsWith('.clauthor.com')||host==='clauthor.site'||host.endsWith('.clauthor.site')||host.endsWith('.local')||host.endsWith('.internal'))return null;
  return host;
}
export function importedSiteHref(slug:string,page='index.html') {
  return '/site/'+encodeURIComponent(slug)+(page==='index.html'?'':'?pagina='+encodeURIComponent(page));
}
