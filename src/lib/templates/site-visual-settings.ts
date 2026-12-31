import { z } from 'zod';

// Allowlisted values only; never accept raw CSS, HTML or URLs from a site draft.
export const VISUAL_FONTS = ['Original', 'Arial', 'Georgia', 'Verdana', 'Trebuchet MS', 'Times New Roman'] as const;
const color=z.string().regex(/^#[a-f0-9]{6}$/i);
export const siteElementStyleSchema=z.object({
  color:color.optional(), font:z.enum(VISUAL_FONTS).optional(),
  size:z.number().int().min(12).max(96).optional(),
  align:z.enum(['left','center','right']).optional(),
  weight:z.enum(['normal','bold']).optional(),
  fit:z.enum(['cover','contain']).optional(),
  ratio:z.enum(['1 / 1','4 / 3','3 / 4','16 / 9','9 / 16']).optional(),
  focalX:z.number().int().min(0).max(100).optional(),
  focalY:z.number().int().min(0).max(100).optional(),
  radius:z.number().int().min(0).max(48).optional(),
  alt:z.string().max(180).optional(),
  background:color.optional(), padding:z.number().int().min(0).max(120).optional(),
}).strict();
export type SiteElementStyle=z.infer<typeof siteElementStyleSchema>;
export const siteVisualSettingsSchema=z.record(z.record(siteElementStyleSchema)).superRefine((pages,ctx)=>{
  for(const values of Object.values(pages)){
    if(Object.keys(values).length>2000)ctx.addIssue({code:'custom',message:'Muitos elementos personalizados.'});
    for(const key of Object.keys(values))if(!/^[tis]\d{1,4}$/.test(key))ctx.addIssue({code:'custom',message:'Elemento inválido.'});
  }
});
export const siteSeoSchema=z.object({title:z.string().max(70),description:z.string().max(160)}).strict();
export type SiteSeo=z.infer<typeof siteSeoSchema>;
export const siteAddedPageSchema=z.object({path:z.string().regex(/^pagina-[a-z0-9]+(?:-[a-z0-9]+)*\.html$/).max(64),source:z.string().regex(/^[a-z0-9-]+\.html$/).max(80),label:z.string().trim().min(1).max(60)}).strict();
export const siteAddedPagesSchema=z.array(siteAddedPageSchema).max(12).refine(p=>new Set(p.map(x=>x.path)).size===p.length);
export type SiteAddedPage=z.infer<typeof siteAddedPageSchema>;

export function addedPagePath(label:string,existing:readonly string[]){
  const slug=label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,42).replace(/-+$/,'')||'nova';
  let path='pagina-'+slug+'.html',i=2;
  while(existing.includes(path)){path='pagina-'+slug+'-'+i+'.html';i++;}
  return path;
}
