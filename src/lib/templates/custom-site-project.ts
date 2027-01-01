import { planToDraft, type FreeSitePlan } from './free-site-plan';
import { cleanSiteBrief, isSaasBrief, normalizeSiteText } from './site-brief';
import { detectSegmentFromFilenameOrText } from '@/lib/branding/segment-intelligence';
import { IMPORTED_SITE_TEMPLATES, type ImportedSiteTemplate } from './imported-site-templates';
import { fetchModelFile, getEditFields, initialSiteDraft, readSiteDraft, siteDraftKey, type EditField, type SiteDraft, type SiteEditorBrand } from './imported-site-editor';

type CustomTemplate = Extract<ImportedSiteTemplate,{custom:true}>;
export type CustomSiteProject = {id:string; templateId:CustomTemplate['id']; brief:string; name:string; ownerScope:string};
const projectIdPattern=/^[a-f0-9-]{36}$/i;
export const validCustomProjectId=(value:unknown):value is string=>typeof value==='string'&&projectIdPattern.test(value);
const metaKey=(id:string)=>'clauthor:custom-site:v1:'+id;
const listKey=(scope:string)=>'clauthor:custom-sites:v1:'+scope;
export const customDraftScope=(id:string)=>'custom:'+id;
export function customSiteTemplate(id:string):CustomTemplate|undefined {
  return IMPORTED_SITE_TEMPLATES.find((t):t is CustomTemplate=>'custom' in t && t.id===id);
}
export function chooseCustomSiteTemplate(brief:string):CustomTemplate {
  const detected=detectSegmentFromFilenameOrText(brief);
  const technical=isSaasBrief(brief)||detected==='tech'||detected==='saas'||/\b(software|plataforma digital|aplicativo)\b/.test(normalizeSiteText(brief));
  const product=detected==='produtos'||detected==='ecommerce'||detected==='produtos-luxo'||detected==='produtos-naturais'||/\b(loja|catalogo de produtos|e-commerce|ecommerce)\b/.test(normalizeSiteText(brief));
  return customSiteTemplate(technical?'personalizado-software':product?'personalizado-produtos':'personalizado-servicos')!;
}
export function seedCustomSiteDraft(brief:string, brand:SiteEditorBrand|undefined, fields:EditField[]):SiteDraft {
  const title=cleanSiteBrief(brief).slice(0,180);
  if (!title) throw new Error('Descreva o que seu site deve apresentar.');
  const name=brand?.name.trim()||'Minha marca';
  const base=initialSiteDraft({...brand,scope:brand?.scope||'public',name});
  const values:Record<string,string>={
    title:title.charAt(0).toLocaleUpperCase('pt-BR')+title.slice(1),
    description:'Conheça nossa proposta e converse com a equipe para saber mais.',
    about:'Nossa proposta: '+title+'.',
    offer:'Saiba mais sobre '+title.charAt(0).toLocaleLowerCase('pt-BR')+title.slice(1)+'.',
    approach:'Converse com a equipe para saber mais e avaliar se a proposta atende à sua necessidade.',
  };
  const entries=Object.fromEntries(fields.filter(f=>f.kind==='text'&&f.slot&&Object.hasOwn(values,f.slot)).map(f=>[f.key,values[f.slot!]]));
  if (!fields.some(f=>f.heading&&f.slot==='title')||!Object.keys(entries).length) throw new Error('Não foi possível preparar a estrutura. Tente novamente.');
  return {...base,pages:{'index.html':entries}};
}
export function readCustomSiteProject(id:string):CustomSiteProject|null {
  if (!validCustomProjectId(id)) return null;
  try {
    const item=JSON.parse(localStorage.getItem(metaKey(id))||'null');
    if (item?.id!==id||!customSiteTemplate(item.templateId)||typeof item.brief!=='string'||!item.brief.trim()||typeof item.name!=='string'||typeof item.ownerScope!=='string') return null;
    // Missing drafts must not look like successful saved projects.
    if (!localStorage.getItem(siteDraftKey(item.templateId,customDraftScope(id))))return null;
    const name=readSiteDraft(item.templateId,{scope:customDraftScope(id),name:item.name.slice(0,120)}).name||item.name.slice(0,120);
    return {id,templateId:item.templateId,brief:item.brief.slice(0,300),name,ownerScope:item.ownerScope};
  } catch { return null; }
}
export function listCustomSiteProjects(scope='public'):CustomSiteProject[] {
  try {
    const items=JSON.parse(localStorage.getItem(listKey(scope))||'[]');
    if (!Array.isArray(items)) return [];
    return items.filter(validCustomProjectId).map(readCustomSiteProject).filter((p):p is CustomSiteProject=>!!p&&p.ownerScope===scope);
  } catch { return []; }
}
export async function createCustomSiteProject(raw:string,brand?:SiteEditorBrand):Promise<CustomSiteProject> {
  const brief=cleanSiteBrief(raw);
  if (!brief) throw new Error('Descreva o negócio para criar seu site.');
  const template=chooseCustomSiteTemplate(brief);
  const source=await fetchModelFile(template.id,'index.html').then(res=>res.text());
  const draft=seedCustomSiteDraft(brief,brand,getEditFields(source));
  return persistCustomProject(template,brief,draft,brand);
}
export function createFreeSiteProject(raw:string,plan:FreeSitePlan,brand?:SiteEditorBrand):CustomSiteProject {
  const brief=cleanSiteBrief(raw);
  if(!brief)throw new Error('Descreva seu negócio antes de gerar.');
  return persistCustomProject(customSiteTemplate('personalizado-livre')!,brief,planToDraft(plan,brand),brand);
}
function persistCustomProject(template:CustomTemplate,brief:string,draft:SiteDraft,brand?:SiteEditorBrand):CustomSiteProject {
  const id=crypto.randomUUID(),ownerScope=brand?.scope||'public';
  const project:CustomSiteProject={id,templateId:template.id,brief,name:draft.name,ownerScope};
  const draftKey=siteDraftKey(template.id,customDraftScope(id));
  try {
    const prior=listCustomSiteProjects(ownerScope).map(p=>p.id);
    localStorage.setItem(draftKey,JSON.stringify(draft));
    localStorage.setItem(metaKey(id),JSON.stringify(project));
    localStorage.setItem(listKey(ownerScope),JSON.stringify([id,...prior]));
    return project;
  } catch {
    // Only this new project is removed; old projects are never overwritten.
    try {localStorage.removeItem(draftKey);localStorage.removeItem(metaKey(id));} catch { /* browser may block storage */ }
    throw new Error('Não foi possível salvar o novo projeto neste navegador. Libere espaço ou habilite o armazenamento.');
  }
}


// Restoring a selected cloud revision never replaces a different local custom project.
export function restoreCloudCustomSiteProject(meta:{id:string;brief:string},templateId:string,draft:SiteDraft,ownerScope:string):CustomSiteProject {
  const model=customSiteTemplate(templateId);
  if(!model)throw new Error('Modelo personalizado inválido.');
  const existing=readCustomSiteProject(meta.id);
  const id=existing&&existing.ownerScope!==ownerScope?crypto.randomUUID():meta.id;
  const project:CustomSiteProject={id,templateId:model.id,brief:meta.brief,name:draft.name||'Minha marca',ownerScope};
  const prior=listCustomSiteProjects(ownerScope).map(p=>p.id).filter(id=>id!==project.id);
  // The explicit restore is allowed to replace this project's local draft; keep the source version immutable.
  try{localStorage.setItem(siteDraftKey(templateId,customDraftScope(id)),JSON.stringify(draft));localStorage.setItem(metaKey(id),JSON.stringify(project));localStorage.setItem(listKey(ownerScope),JSON.stringify([id,...prior]));}catch{/* cloud source remains available; editor can still open in memory */}
  return project;
}
