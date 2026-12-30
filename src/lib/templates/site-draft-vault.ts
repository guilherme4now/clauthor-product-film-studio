import { z } from 'zod';
import { importedPublishSchema,siteDraftSchema } from './imported-site-publication';
import { IMPORTED_SITE_TEMPLATES } from './imported-site-templates';

export const siteDraftOwnerSchema=z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/);
const scopeSchema=z.union([z.literal('account'),z.string().uuid()]);
export const siteDraftAccessSchema=z.object({owner:siteDraftOwnerSchema,scope:scopeSchema});
export const siteDraftVaultRecordSchema=z.object({
  templateId:z.string().max(40),
  draft:siteDraftSchema.extend({name:z.string().max(120)}),
  customProject:z.object({id:z.string().uuid(),brief:z.string().min(1).max(300)}).optional(),
}).superRefine((r,ctx)=>{
  // A name may be unfinished in a draft; all other publishing constraints still apply.
  if(!importedPublishSchema.safeParse({templateId:r.templateId,draft:{...r.draft,name:r.draft.name.trim().length>=2?r.draft.name:'Rascunho'}}).success)
    ctx.addIssue({code:'custom',message:'Rascunho inválido ou grande demais. Reduza as imagens e tente novamente.'});
  const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===r.templateId);
  if(!model||Boolean('custom' in model)!==Boolean(r.customProject))ctx.addIssue({code:'custom',message:'Projeto de site inválido.'});
});
export type SiteDraftVaultRecord=z.infer<typeof siteDraftVaultRecordSchema>;
export const siteDraftVersionSchema=z.string().regex(/^\d{13}_[a-z0-9-]{1,40}_[a-z0-9-]{1,60}_[a-f0-9-]{36}\.json$/);
export type SiteDraftVersion={id:string;templateId:string;label:string;savedAt:string};
export function siteDraftFolder(userId:string,expectedOwner:string,scope:string){
  const access=siteDraftAccessSchema.parse({owner:expectedOwner,scope});
  if(userId!==access.owner)throw new Error('A conta mudou. Entre novamente para acessar seus sites.');
  return `${siteDraftOwnerSchema.parse(userId)}/site-draft-vault/v1/${access.scope}`;
}
export function siteDraftVersionName(record:SiteDraftVaultRecord,now=Date.now(),id=crypto.randomUUID()){
  const label=record.draft.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'rascunho';
  return siteDraftVersionSchema.parse(`${String(now).padStart(13,'0')}_${record.templateId}_${label}_${id}.json`);
}
export function parseSiteDraftVersion(id:string):SiteDraftVersion|null {
  if(!siteDraftVersionSchema.safeParse(id).success)return null;
  const [stamp,templateId,label]=id.split('_');
  if(!IMPORTED_SITE_TEMPLATES.some(t=>t.id===templateId))return null;
  return {id,templateId,label:label.replace(/-/g,' '),savedAt:new Date(Number(stamp)).toISOString()};
}
