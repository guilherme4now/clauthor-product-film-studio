import { z } from 'zod';
import { FREE_SITE_LAYOUTS, FREE_SITE_TONES, type CustomSiteBlock } from './custom-site-block';
import { initialSiteDraft, type SiteDraft, type SiteEditorBrand } from './imported-site-editor';
import { VISUAL_FONTS } from './site-visual-settings';
import { addedPagePath } from './site-visual-settings';

const text = (max:number) => z.string().trim().min(1).max(max);
const blockSchema = z.object({
  layout:z.enum(FREE_SITE_LAYOUTS), tone:z.enum(FREE_SITE_TONES),
  title:text(150), body:z.string().max(800), ctaLabel:z.string().max(100),
  items:z.array(z.object({title:text(120),description:text(300)}).strict()).max(6),
  faqs:z.array(z.object({question:text(150),answer:text(300)}).strict()).max(6),
}).strict().superRefine((b,ctx)=>{
  if(b.layout==='cards' && !b.items.length)ctx.addIssue({code:'custom',message:'Cards sem itens.'});
  if(b.layout==='faq' && !b.faqs.length)ctx.addIssue({code:'custom',message:'FAQ sem perguntas.'});
});
export const freeSitePlanSchema=z.object({
  name:text(120), color:z.string().regex(/^#[a-f0-9]{6}$/i),
  font:z.enum(VISUAL_FONTS),
  pages:z.array(z.object({
    label:text(60), title:text(70), description:text(160),
    blocks:z.array(blockSchema).min(2).max(8),
  }).strict()).min(1).max(4),
}).strict();
export type FreeSitePlan=z.infer<typeof freeSitePlanSchema>;
export const freeSiteRequestSchema=z.object({
  brief:text(300), brand:z.string().max(120), color:z.string().regex(/^#[a-f0-9]{6}$/i).optional(),
  referenceUrl:z.string().trim().max(2048).optional(),
  referenceImage:z.string().max(350_000).regex(/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/).optional(),
}).strict();

export function planToDraft(input:unknown, brand?:SiteEditorBrand):SiteDraft {
  const plan=freeSitePlanSchema.parse(input);
  const draft:SiteDraft={...initialSiteDraft(brand),name:brand?.name.trim()||plan.name,color:brand?.color&&/^#[a-f0-9]{6}$/i.test(brand.color)?brand.color:plan.color,font:plan.font,pages:{},extraSections:{},addedPages:[],seo:{},translatedPages:[]};
  const paths=['index.html'];
  plan.pages.forEach((p,index)=>{
    const path=index===0?'index.html':addedPagePath(p.label,paths);
    if(index){paths.push(path);draft.addedPages!.push({path,source:'index.html',label:p.label});}
    draft.pages[path]={};
    draft.seo![path]={title:p.title,description:p.description};
    draft.translatedPages!.push(path);
    draft.extraSections![path]=p.blocks.map((b,i):CustomSiteBlock=>({
      id:'custom-ai-'+index+'-'+i,kind:'custom',label:b.title.slice(0,120),enabled:true,title:b.title,body:b.body,
      design:{layout:b.layout,tone:b.tone},ctaLabel:b.ctaLabel,
      ...(b.items.length?{items:b.items}:b.layout==='cards'?{items:[]}:{}),
      ...(b.faqs.length?{faqs:b.faqs}:b.layout==='faq'?{faqs:[]}:{}),
    }));
  });
  return draft;
}
