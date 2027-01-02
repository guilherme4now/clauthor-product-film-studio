import { VISUAL_FONTS, siteVisualSettingsSchema, siteAddedPagesSchema, siteSeoSchema, addedPagePath, type SiteElementStyle, type SiteSeo, type SiteAddedPage } from './site-visual-settings';
import { customSiteBlocksSchema, type CustomSiteBlock } from './custom-site-block';
import { SITE_MODEL_FILES } from './imported-site-files';
import type { ImportedSiteTemplate } from './imported-site-templates';
import type { ZipEntry } from '@/lib/studio/zip-export';

export type SiteDraft = {
  name: string;
  color: string;
  font: string;
  logo: string;
  whatsapp: string;
  whatsappMessage?: string;
  whatsappButton?: boolean;
  instagram: string;
  facebook: string;
  pages: Record<string, Record<string, string>>;
  extraSections?: Record<string, CustomSiteBlock[]>;
  sections?: Record<string, SiteSectionSetting[]>;
  translatedPages?: string[];
  visual?: Record<string,Record<string,SiteElementStyle>>;
  seo?: Record<string,SiteSeo>;
  addedPages?: SiteAddedPage[];
};
export type SiteSectionSetting = { key: string; hidden: boolean };
export type SiteSection = { key: string; label: string; group: string; aliases?: string[] };
export type SiteEditorBrand = { scope: string; name: string; color?: string; logo?: string };
export type EditField = { key: string; kind: 'text' | 'image'; label: string; value: string; heading?: boolean; headingGroup?: number; slot?: string; readOnly?:boolean };
export const SITE_FONTS = VISUAL_FONTS;
const colorPattern = /^#[0-9a-f]{6}$/i;
const rasterPattern = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i;
const svgPattern = /^data:image\/svg\+xml;base64,[a-z0-9+/=]+$/i;
const validRaster = (value: string) => value.length <= 1_500_000 && rasterPattern.test(value);
const validLogo = (value: string) => validRaster(value) || (value.length <= 500_000 && svgPattern.test(value));
const brandSelector = '.navbar-brand, .wordmark';
const omitted = 'script,style,svg,template,noscript,[aria-hidden="true"],.visually-hidden,.visually-hidden-focusable,[data-year],[role="note"]';
export function modelPages(id: string, draft?: Pick<SiteDraft,'addedPages'>) {
  const base=(SITE_MODEL_FILES[id] || []).filter(p => p.endsWith('.html')).sort((a,b) => a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b));
  return [...base,...(draft?.addedPages??[]).filter(p=>base.includes(p.source)&&!base.includes(p.path)).map(p=>p.path)];
}
export function sitePageSource(id:string,page:string,draft:SiteDraft){
  if(!modelPages(id,draft).includes(page))return null;
  return draft.addedPages?.find(p=>p.path===page)?.source??page;
}
export function duplicateSitePage(id:string,draft:SiteDraft,page:string,label:string):{draft:SiteDraft;page:string}|null{
  const source=sitePageSource(id,page,draft);
  if(!source||!label.trim()||label.trim().length>60||(draft.addedPages?.length??0)>=12)return null;
  const path=addedPagePath(label,modelPages(id,draft));
  return {page:path,draft:{...draft,addedPages:[...(draft.addedPages??[]),{path,source,label:label.trim()}],
    pages:{...draft.pages,[path]:{...draft.pages[page]}},
    ...(draft.visual?.[page]?{visual:{...draft.visual,[path]:draft.visual[page]}}:{}),
    ...(draft.sections?.[page]?{sections:{...draft.sections,[path]:draft.sections[page]}}:{}),
    ...(draft.extraSections?.[page]?{extraSections:{...draft.extraSections,[path]:draft.extraSections[page]}}:{}),
    ...(draft.seo?.[page]?{seo:{...draft.seo,[path]:draft.seo[page]}}:{}),
    ...(draft.translatedPages?.includes(page)?{translatedPages:[...draft.translatedPages,path]}:{})}};
}
export function removeAddedSitePage(draft:SiteDraft,page:string):SiteDraft{
  if(!draft.addedPages?.some(p=>p.path===page))return draft;
  const omit=<T,>(record:Record<string,T>|undefined)=>{const result={...record};delete result[page];return result;};
  return {...draft,addedPages:draft.addedPages.filter(p=>p.path!==page),pages:omit(draft.pages),
    ...(draft.visual?{visual:omit(draft.visual)}:{}),...(draft.seo?{seo:omit(draft.seo)}:{}),
    ...(draft.extraSections?{extraSections:omit(draft.extraSections)}:{}),...(draft.sections?{sections:omit(draft.sections)}:{}),
    ...(draft.translatedPages?{translatedPages:draft.translatedPages.filter(p=>p!==page)}:{})};
}
export function initialSiteDraft(brand?: SiteEditorBrand): SiteDraft {
  return { name: brand?.name || '', color: colorPattern.test(brand?.color || '') ? brand!.color! : '', font: 'Original',
    logo: validLogo(brand?.logo || '') ? brand!.logo! : '', whatsapp: '', instagram: '', facebook: '', pages: {} };
}
export function siteDraftKey(id: string, scope?: string) {
  return 'clauthor:visual-site:v1:' + (scope || 'public') + ':' + id;
}
export function readSiteDraft(id: string, brand?: SiteEditorBrand): SiteDraft {
  const initial = initialSiteDraft(brand);
  try {
    const raw = localStorage.getItem(siteDraftKey(id, brand?.scope));
    const value = raw ? JSON.parse(raw) : null;
    if (!value || typeof value !== 'object') return initial;
    const str = (k: keyof SiteDraft, max: number) => typeof value[k] === 'string' ? value[k].slice(0,max) : '';
    const parsedPages=siteAddedPagesSchema.safeParse(value.addedPages);
    const basePages=modelPages(id);
    const addedPages=parsedPages.success?parsedPages.data.filter(p=>basePages.includes(p.source)&&!basePages.includes(p.path)):[];
    const allowedPages=modelPages(id,{addedPages});
    const parsedVisual=siteVisualSettingsSchema.safeParse(value.visual);
    const visual=parsedVisual.success?Object.fromEntries(Object.entries(parsedVisual.data).filter(([p])=>allowedPages.includes(p))):undefined;
    const seo:Record<string,SiteSeo>={};
    for(const page of allowedPages){const parsed=siteSeoSchema.safeParse(value.seo?.[page]);if(parsed.success)seo[page]=parsed.data;}
    const pages: SiteDraft['pages'] = {};
    for (const page of allowedPages) {
      const edits = value.pages?.[page];
      if (!edits || typeof edits !== 'object') continue;
      pages[page] = {};
      for (const [key, text] of Object.entries(edits)) {
        if (typeof text !== 'string') continue;
        if (/^t\d+$/.test(key)) pages[page][key] = text.slice(0,4000);
        else if (/^i\d+$/.test(key) && validRaster(text)) pages[page][key] = text;
      }
    }
    const extraSections:NonNullable<SiteDraft['extraSections']>={};
    for(const page of allowedPages){const parsed=customSiteBlocksSchema.safeParse(value.extraSections?.[page]);if(parsed.success)extraSections[page]=parsed.data;}
    const sections:NonNullable<SiteDraft['sections']>={};
    for(const page of allowedPages){
      const list=value.sections?.[page];
      if(Array.isArray(list)&&list.length<=100&&list.every(x=>x&&/^s\d{1,3}$/.test(x.key)&&typeof x.hidden==='boolean')&&new Set(list.map(x=>x.key)).size===list.length)sections[page]=list.map(x=>({key:x.key,hidden:x.hidden}));
    }
    return { name:str('name',120), color:colorPattern.test(value.color) ? value.color : '',
      font:SITE_FONTS.includes(value.font) ? value.font : 'Original', logo: typeof value.logo === 'string' && validLogo(value.logo) ? value.logo : '',
      whatsapp:str('whatsapp',25), ...(typeof value.whatsappMessage==='string'?{whatsappMessage:value.whatsappMessage.slice(0,200)}:{}), ...(typeof value.whatsappButton==='boolean'?{whatsappButton:value.whatsappButton}:{}), instagram:str('instagram',200), facebook:str('facebook',200), pages, ...(addedPages.length?{addedPages}:{}), ...(visual?{visual}:{}), ...(Object.keys(seo).length?{seo}:{}), ...(Object.keys(extraSections).length?{extraSections}:{}), ...(Object.keys(sections).length?{sections}:{}), ...(Array.isArray(value.translatedPages)?{translatedPages:allowedPages.filter(p=>value.translatedPages.includes(p))}:{}) };
  } catch { return initial; }
}
export async function fetchModelFile(id: string, path: string): Promise<Response> {
  if (!(SITE_MODEL_FILES[id] || []).includes(path)) throw new Error('Arquivo do modelo inválido.');
  const response = await fetch('/site-models/' + id + '/' + path, { credentials:'omit' });
  if (!response.ok) throw new Error('Não foi possível carregar o arquivo ' + path + '.');
  return response;
}
function parseSource(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // Only locally bundled, known source files are editable. Never accept HTML from the customer.
  if (!doc.querySelector('meta[http-equiv="Content-Security-Policy"]') || (!doc.querySelector('script[src="assets/js/preview.bundle.js"]') && !doc.querySelector('meta[name="clauthor-site-scaffold"][content="free-v1"]'))) {
    throw new Error('O modelo não foi carregado corretamente.');
  }
  return doc;
}
function listFields(doc: Document) {
  const textNodes: Text[] = [];
  const walk = doc.createTreeWalker(doc.body, 4);
  while (walk.nextNode()) {
    const node = walk.currentNode as Text;
    if (node.parentElement?.closest(omitted) || !node.textContent?.trim()) continue;
    // Keep the wordmark under the global brand controls.
    if (node.parentElement?.closest(brandSelector)) continue;
    textNodes.push(node);
  }
  const images = Array.from(doc.body.querySelectorAll<HTMLImageElement>('img[src]')).filter(img => !img.closest(brandSelector));
  return {textNodes, images};
}
export function getEditFields(html: string): EditField[] {
  const doc=parseSource(html);
  const {textNodes, images} = listFields(doc);
  const headings=Array.from(doc.querySelectorAll('h1'));
  return [
    ...textNodes.map((node,i): EditField => ({key:'t'+i,kind:'text',label:node.parentElement?.tagName.toLowerCase() || 'texto',value:node.textContent!.trim(),heading:!!node.parentElement?.closest('h1'),headingGroup:node.parentElement?.closest('h1')?headings.indexOf(node.parentElement.closest('h1')!):undefined,slot:node.parentElement?.getAttribute('data-cl-slot')||undefined,readOnly:!!node.parentElement?.closest('code,pre,output,[data-total],[data-eff],[data-volume],[data-crossover]')})),
    ...images.map((img,i): EditField => ({key:'i'+i,kind:'image',label:img.alt || img.getAttribute('src')!.split('/').pop() || 'Imagem',value:img.getAttribute('src')!})),
  ];
}
/** Keep native section keys tied to the original document, not current order. */
export function getSiteSections(html:string):SiteSection[] {
  const doc=parseSource(html);
  const sections=Array.from(doc.querySelectorAll('body section')).filter(el=>!el.parentElement?.closest('section'));
  const parents=Array.from(new Set(sections.map(el=>el.parentElement)));
  return sections.map((el,i)=>{
    const aliases=[el.id,el.getAttribute('aria-label')||'',...Array.from(doc.querySelectorAll('nav a[href]')).filter(a=>el.id&&a.getAttribute('href')==='#'+el.id).map(a=>a.textContent?.trim()||'')].filter(Boolean);
    return {key:'s'+i,label:(el.querySelector('h1,h2,h3')?.textContent?.trim()||el.getAttribute('aria-label')||el.id||'Seção '+(i+1)).slice(0,100),group:String(parents.indexOf(el.parentElement)),aliases:[...new Set(aliases)]};
  });
}
export function orderedSiteSections(sections:SiteSection[],settings:SiteSectionSetting[]=[]):Array<SiteSection&{hidden:boolean}> {
  const rank=new Map(settings.map((item,i)=>[item.key,i]));
  return [...sections].sort((a,b)=>Number(a.group)-Number(b.group)||(rank.get(a.key)??9999)-(rank.get(b.key)??9999)).map(s=>({...s,hidden:settings.find(x=>x.key===s.key)?.hidden??false}));
}

export function siteContactLinks(draft: SiteDraft) {
function socialLink(value: string, host: string) {
  if (!value.trim()) return '';
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'https:' && (url.hostname === host || url.hostname === 'www.'+host) && !url.username && !url.password) return url.href;
  } catch { /* invalid */ }
  return '';
}

  const number = draft.whatsapp.replace(/\D/g,'');
  return [
    {label:'WhatsApp',href: number.length>=10 && number.length<=15 ? 'https://wa.me/'+number+(draft.whatsappMessage?.trim()?'?text='+encodeURIComponent(draft.whatsappMessage.trim().slice(0,200)):'') : ''},
    {label:'Instagram',href:socialLink(draft.instagram,'instagram.com')},
    {label:'Facebook',href:socialLink(draft.facebook,'facebook.com')},
  ].filter(c=>c.href);
}

/** Standalone: the same trusted DOM mutation runs in the interactive editor and on published model pages.
 * Keep every dependency local or passed explicitly: the public renderer serializes this function.
 */
export function applyImportedSiteContent(doc: Document, templateName: string, page: string, draft: SiteDraft, markEditable: boolean, fonts: readonly string[], contactsForDraft: (draft: SiteDraft) => Array<{label:string;href:string}>, publicPagePrefix?:string) {
  const colorPattern = /^#[0-9a-f]{6}$/i;
  const validRaster = (v: string) => v.length <= 1_500_000 && /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(v);
  const validLogo = (v: string) => validRaster(v) || (v.length <= 500_000 && /^data:image\/svg\+xml;base64,[a-z0-9+/=]+$/i.test(v));
  const brandSelector = '.navbar-brand, .wordmark';
  const omitted = 'script,style,svg,template,noscript,[aria-hidden="true"],.visually-hidden,.visually-hidden-focusable,[data-year],[role="note"]';
  function collectFields(document: Document) {
    const textNodes: Text[] = [];
    const walk = document.createTreeWalker(document.body, 4);
    while (walk.nextNode()) {
      const node = walk.currentNode as Text;
      if (node.parentElement?.closest(omitted) || !node.textContent?.trim() || node.parentElement?.closest(brandSelector)) continue;
      textNodes.push(node);
    }
    const images = Array.from(document.body.querySelectorAll<HTMLImageElement>('img[src]')).filter(img => !img.closest(brandSelector));
    return {textNodes, images};
  }
  const {textNodes, images} = collectFields(doc);
  const edits = draft.pages[page] || {};
  const visual = draft.visual?.[page] || {};
  // The public renderer serializes this function, so every guard stays local.
  const bounded=(n:unknown,lo:number,hi:number):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=lo&&n<=hi;
  const paint=(el:HTMLElement,key:string,kind:'text'|'image'|'section')=>{
    const v=visual[key];if(!v)return;
    const put=(property:string,value:string)=>el.style.setProperty(property,value,'important');
    if(kind==='text'){
      if(colorPattern.test(v.color||''))put('color',v.color!);
      if(v.font&&v.font!=='Original'&&fonts.includes(v.font))put('font-family','"'+v.font+'",sans-serif');
      if(bounded(v.size,12,96)){put('font-size','clamp(12px, '+(v.size/8)+'vw, '+v.size+'px)');put('line-height','1.25');}
      if(v.align&&['left','center','right'].includes(v.align))put('text-align',v.align);
      if(v.weight&&['normal','bold'].includes(v.weight))put('font-weight',v.weight);
    }else if(kind==='image'){
      if(v.ratio&&['1 / 1','4 / 3','3 / 4','16 / 9','9 / 16'].includes(v.ratio)){put('aspect-ratio',v.ratio);put('width','100%');put('height','auto');put('max-width','100%');}
      if(v.fit&&['cover','contain'].includes(v.fit))put('object-fit',v.fit);
      else if(v.ratio)put('object-fit','cover');
      if(bounded(v.focalX,0,100)||bounded(v.focalY,0,100))put('object-position',(bounded(v.focalX,0,100)?v.focalX:50)+'% '+(bounded(v.focalY,0,100)?v.focalY:50)+'%');
      if(bounded(v.radius,0,48))put('border-radius',v.radius+'px');
      if(typeof v.alt==='string')el.setAttribute('alt',v.alt.slice(0,180));
    }else{
      if(colorPattern.test(v.background||''))put('background',v.background!);
      if(colorPattern.test(v.color||''))put('color',v.color!);
      if(bounded(v.padding,0,120)){put('padding-top',v.padding+'px');put('padding-bottom',v.padding+'px');}
    }
  };
  if(draft.translatedPages?.includes(page))doc.documentElement.lang='pt-BR';
  textNodes.forEach((node,i) => {
    const key = 't'+i;
    if (typeof edits[key] === 'string') {
      const original = node.textContent || '';
      node.textContent = (original.match(/^\s*/)?.[0] || '') + edits[key] + (original.match(/\s*$/)?.[0] || '');
    }
    if(node.parentElement&&!node.parentElement.closest('code,pre,output,[data-total],[data-eff],[data-volume],[data-crossover]'))paint(node.parentElement,key,'text');
    if (markEditable && !node.parentElement!.hasAttribute('data-cl-edit')) node.parentElement!.setAttribute('data-cl-edit',key);
  });
  images.forEach((img,i) => {
    const key = 'i'+i;
    if (validRaster(edits[key] || '')) {
      img.src = edits[key]; img.removeAttribute('srcset');
      // Picture sources otherwise override the replacement on supported browsers.
      img.closest('picture')?.querySelectorAll('source').forEach(source=>source.remove());
      img.removeAttribute('data-src');img.removeAttribute('data-srcset');
    }
    paint(img,key,'image');
    if (markEditable) img.setAttribute('data-cl-edit',key);
  });
  // Reorder only sibling top-level sections; never move a nested widget or header/footer.
  const sections=Array.from(doc.querySelectorAll<HTMLElement>('body section')).filter(el=>!el.parentElement?.closest('section'));
  sections.forEach((el,i)=>{paint(el,'s'+i,'section');if(markEditable)el.setAttribute('data-cl-edit-section','s'+i);});
  const settings=draft.sections?.[page]??[];
  if(settings.length){
    const rank=new Map(settings.map((item,i)=>[item.key,i]));
    const groups=new Map<Element,Array<{key:string;el:HTMLElement}>>();
    sections.forEach((el,i)=>{const key='s'+i;const setting=settings.find(s=>s.key===key);if(setting?.hidden){el.hidden=true;el.style.setProperty('display','none','important');}
      const parent=el.parentElement;if(parent)groups.set(parent,[...(groups.get(parent)??[]),{key,el}]);});
    groups.forEach(group=>{
      const sorted=[...group].sort((a,b)=>(rank.get(a.key)??9999)-(rank.get(b.key)??9999));
      const anchors=group.map(({el})=>{const anchor=doc.createComment('section-position');el.before(anchor);el.remove();return anchor;});
      anchors.forEach((anchor,i)=>anchor.replaceWith(sorted[i].el));
    });
  }
  if (draft.name.trim() || validLogo(draft.logo)) {
    doc.querySelectorAll(brandSelector).forEach(el => {
      if (validLogo(draft.logo)) {
        const img = doc.createElement('img');
        img.src = draft.logo;
        img.alt = draft.name || templateName;
        img.style.cssText = 'max-width:170px;max-height:48px;width:auto;height:auto;object-fit:contain';
        el.replaceChildren(img);
      } else el.textContent = draft.name.trim();
    });
    if (draft.name.trim()) doc.title = draft.name.trim();
  }
  const seo=draft.seo?.[page];
  if(seo?.title?.trim())doc.title=seo.title.trim().slice(0,70);
  if(seo?.description?.trim()){
    let meta=doc.querySelector('meta[name="description"]');if(!meta){meta=doc.createElement('meta');meta.setAttribute('name','description');doc.head.append(meta);}
    meta.setAttribute('content',seo.description.trim().slice(0,160));
  }
  const css: string[] = [];
  if (colorPattern.test(draft.color)) {
    const channels=[1,3,5].map(i=>parseInt(draft.color.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
    const luminance=.2126*channels[0]+.7152*channels[1]+.0722*channels[2];
    css.push(`:root,[data-bs-theme]{
    --brand:${draft.color};--bs-primary:${draft.color};--primary:${draft.color};--accent:${draft.color};--custom-button-ink:${luminance>.179?'#000000':'#ffffff'};--button-ink:var(--custom-button-ink);--bs-primary-base:var(--brand);--bs-primary-bg:var(--brand);
    --bs-primary-fg:light-dark(color-mix(in oklab,var(--brand),black 14%),color-mix(in oklab,var(--brand),white 34%));
    --bs-primary-fg-emphasis:light-dark(color-mix(in oklab,var(--brand),black 38%),color-mix(in oklab,var(--brand),white 62%));
    --bs-primary-bg-subtle:light-dark(color-mix(in oklab,var(--brand),white 88%),color-mix(in oklab,var(--brand),black 64%));
    --bs-primary-bg-muted:light-dark(color-mix(in oklab,var(--brand),white 72%),color-mix(in oklab,var(--brand),black 46%));
    --bs-primary-border:light-dark(color-mix(in oklab,var(--brand),white 56%),color-mix(in oklab,var(--brand),black 28%));
    --bs-primary-focus-ring:color-mix(in oklab,var(--brand),transparent 70%);
  }`);
  }
  // Add only validated plain-text blocks, after collecting the original model's editable fields.
  // This function also runs in the published page and ZIP; keep dependencies self-contained.
  const blocks=draft.extraSections?.[page]??[];
  if(blocks.some(b=>b.enabled)){
    const extra=doc.createElement('div');extra.className='cl-custom-sections';
    const appendText=(parent:Element,tag:string,value:string)=>{if(!value.trim())return;const el=doc.createElement(tag);el.textContent=value;parent.append(el);};
    const free=doc.body.classList.contains('cl-free-site');
    const validLayouts=['hero','split','center','cards','faq','cta'];
    const validTones=['light','dark','accent','soft'];
    for(const [index,b] of blocks.filter(b=>b.enabled).entries()){
      const section=doc.createElement('section');section.className='cl-custom-section';section.id='cl-section-'+b.id;if(markEditable)section.setAttribute('data-cl-edit-block',b.id);
      const inner=doc.createElement('div');inner.className='cl-custom-inner';section.append(inner);
      const layout=b.design&&validLayouts.includes(b.design.layout)?b.design.layout:'center';
      const tone=b.design&&validTones.includes(b.design.tone)?b.design.tone:'light';
      const copy=doc.createElement('div');copy.className='cl-custom-copy';inner.append(copy);
      if(free){section.dataset.layout=layout;section.dataset.tone=tone;}
      appendText(copy,free&&index===0?'h1':'h2',b.title);appendText(copy,'p',b.body);
      const items=(b.items??[]).filter(i=>i.title.trim()||i.description.trim());
      if(items.length){const grid=doc.createElement('div');grid.className='cl-custom-grid';for(const i of items){const card=doc.createElement('article');appendText(card,'h3',i.title);appendText(card,'p',i.description);grid.append(card);}copy.append(grid);}
      for(const f of (b.faqs??[]).filter(f=>f.question.trim()&&f.answer.trim())){const details=doc.createElement('details');appendText(details,'summary',f.question);appendText(details,'p',f.answer);copy.append(details);}
      if(free&&b.ctaLabel?.trim()&&contactsForDraft(draft).length){
        const c=doc.createElement('a');c.className='cl-free-cta';c.href='#cl-site-contacts';c.textContent=b.ctaLabel;copy.append(c);
      }
      if(free&&b.design?.image&&validRaster(b.design.image)){
        const img=doc.createElement('img');img.className='cl-free-image';img.src=b.design.image;img.alt=b.design.imageAlt??'';img.loading=index===0?'eager':'lazy';inner.append(img);section.classList.add('cl-has-image');
      }else if(free&&markEditable&&(layout==='split'||layout==='hero')){
        const hint=doc.createElement('div');hint.className='cl-free-image-hint';hint.textContent='Clique no bloco para adicionar uma foto';inner.append(hint);section.classList.add('cl-has-image');
      }
      extra.append(section);
    }
    const footer=doc.querySelector('body > footer, body > * > footer');
    if(free)(doc.querySelector('main')??doc.body).append(extra);
    else if(footer)footer.before(extra);else (doc.querySelector('main')??doc.body).append(extra);
    if(free)css.push(`
      .cl-free-site header{border-top:4px solid var(--brand,#276756)}
      .cl-free-site .cl-custom-section{border:0;padding:clamp(56px,9vw,120px) max(24px,calc((100% - 1120px)/2));background:#fff;color:#182022}
      .cl-free-site .cl-custom-section[data-tone="dark"]{background:#142020;color:#f8f8f4}
      .cl-free-site .cl-custom-section[data-tone="soft"]{background:#eef2ed;color:#182022}
      .cl-free-site .cl-custom-section[data-tone="accent"]{background:var(--brand,#276756);color:var(--custom-button-ink,#fff)}
      .cl-free-site .cl-custom-inner{width:100%;max-width:1120px;margin:auto;min-width:0}
      .cl-free-site .cl-custom-section h1{font-size:clamp(2.65rem,7vw,5.4rem);letter-spacing:-.06em;margin:0 0 24px;line-height:1.04;max-width:18ch}
      .cl-free-site .cl-custom-section h2{font-size:clamp(1.9rem,4vw,3.5rem);letter-spacing:-.047em;margin:0 0 20px;font-weight:700}
      .cl-free-site .cl-custom-section p{font-size:clamp(1rem,1.5vw,1.2rem);max-width:64ch;margin:0 0 1rem;line-height:1.65}
      .cl-free-site [data-layout="hero"]{min-height:55vh;display:grid;align-items:center}
      .cl-free-site [data-layout="center"],.cl-free-site [data-layout="cta"]{text-align:center}
      .cl-free-site [data-layout="center"] h1,.cl-free-site [data-layout="center"] p,.cl-free-site [data-layout="cta"] p{margin-left:auto;margin-right:auto}
      .cl-free-site .cl-has-image .cl-custom-inner{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:clamp(24px,5vw,72px)}
      .cl-free-site .cl-free-image{width:100%;max-height:620px;object-fit:cover;border-radius:16px}
      .cl-free-site .cl-free-image-hint{border:1px dashed currentColor;opacity:.72;min-height:240px;display:grid;place-items:center;text-align:center;padding:20px;border-radius:16px}
      .cl-free-site .cl-custom-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:16px}
      .cl-free-site .cl-custom-grid article{border:1px solid color-mix(in srgb,currentColor 24%,transparent);padding:28px;border-radius:14px}
      .cl-free-site .cl-custom-grid h3{font-size:1.28rem;margin:0 0 12px}
      .cl-free-site .cl-custom-grid p{margin:0;font-size:1rem}
      .cl-free-site .cl-custom-section details{border:0;border-bottom:1px solid currentColor;border-radius:0;padding:18px 0}
      .cl-free-site .cl-free-cta{display:inline-flex;margin-top:16px;padding:13px 24px;background:var(--brand,#276756);color:var(--custom-button-ink,#fff);border-radius:8px;text-decoration:none;font-weight:bold;border:1px solid currentColor}
      .cl-free-site [data-tone="accent"] .cl-free-cta{background:transparent;color:inherit}
      @media(max-width:700px){.cl-free-site .cl-has-image .cl-custom-inner{grid-template-columns:1fr}.cl-free-site .cl-custom-section{padding:48px 24px}.cl-free-site [data-layout="hero"]{min-height:0}.cl-free-site .cl-free-image-hint{min-height:180px}}
    `);
    css.push('.cl-custom-section{padding:clamp(2.5rem,6vw,5rem) 1.25rem;border-top:1px solid currentColor;background:var(--bs-body-bg,inherit);color:inherit;overflow-wrap:anywhere}.cl-custom-inner{max-width:1120px;margin:auto}.cl-custom-section h2{font-size:clamp(1.5rem,3.5vw,2.5rem);margin:0 0 1rem}.cl-custom-section p{white-space:pre-wrap;line-height:1.65}.cl-custom-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:1rem;margin-top:1.5rem}.cl-custom-grid article,.cl-custom-section details{padding:1.25rem;border:1px solid currentColor;border-radius:12px}.cl-custom-section details{margin-top:.75rem}.cl-custom-section summary{cursor:pointer;font-weight:600}');
  }
  if (draft.font !== 'Original' && fonts.includes(draft.font)) css.push('body,h1,h2,h3,h4,h5,h6,button,input,select,textarea{font-family:"'+draft.font+'",sans-serif!important;}');
  if (css.length) {const style = doc.createElement('style');style.textContent=css.join('\n');doc.head.append(style);}
  if (!markEditable) doc.querySelectorAll('[data-cl-preview-only]').forEach(el=>el.remove());
  if(draft.addedPages?.length){
    const nav=doc.createElement('nav');nav.setAttribute('aria-label','Mais páginas');nav.style.cssText='display:flex;gap:1rem;flex-wrap:wrap;justify-content:center;padding:1rem;border-top:1px solid currentColor';
    const link=(path:string,label:string)=>{const a=doc.createElement('a');a.textContent=label;a.href=publicPagePrefix?publicPagePrefix+(path==='index.html'?'':'?pagina='+encodeURIComponent(path)):path;if(path===page)a.setAttribute('aria-current','page');nav.append(a);};
    link('index.html','Início');
    for(const p of draft.addedPages){if(/^pagina-[a-z0-9]+(?:-[a-z0-9]+)*\.html$/.test(p.path))link(p.path,p.label);}
    const main=doc.querySelector('body > main, body > * > main');
    if(main)main.before(nav);else {const footer=doc.querySelector('body > footer, body > * > footer');if(footer)footer.before(nav);else doc.body.append(nav);}
  }
  const contacts = contactsForDraft(draft);
  if(doc.body.classList.contains('cl-free-site')){
    const contact=doc.querySelector('header a[href="#contato"]');
    if(contacts.length)contact?.setAttribute('href','#cl-site-contacts');else contact?.remove();
  }
  if (contacts.length) {
    const footer = doc.createElement('nav');
    footer.setAttribute('aria-label','Contatos');footer.id='cl-site-contacts';
    footer.style.cssText='display:flex;flex-wrap:wrap;justify-content:center;gap:1rem;padding:1rem;background:#171717;color:#fff;position:relative;z-index:5';
    for (const c of contacts) {
      const a=doc.createElement('a');a.href=c.href;a.textContent=c.label;a.style.color='inherit';a.target='_blank';a.rel='noopener noreferrer';footer.append(a);
    }
    doc.body.append(footer);
    const whatsapp=contacts.find(c=>c.label==='WhatsApp');
    if(draft.whatsappButton&&whatsapp){
      const button=doc.createElement('a');button.href=whatsapp.href;button.target='_blank';button.rel='noopener noreferrer';button.textContent='Fale pelo WhatsApp';button.setAttribute('aria-label','Fale pelo WhatsApp');
      button.style.cssText='position:fixed;bottom:calc(16px + env(safe-area-inset-bottom,0px));right:16px;max-width:calc(100% - 32px);background:#12823b;color:white;border-radius:999px;padding:12px 18px;font:600 14px/1.4 Arial,sans-serif;text-decoration:none;box-shadow:0 4px 20px #0003;z-index:999';
      doc.body.append(button);
    }
  }
}

/** All changes operate on text nodes, constrained CSS values, and image URLs — not HTML interpolation. */
export function renderImportedSite(html: string, template: ImportedSiteTemplate, page: string, draft: SiteDraft, previewOrigin?: string) {
  const doc = parseSource(html);
  applyImportedSiteContent(doc,template.name,page,draft,!!previewOrigin,SITE_FONTS,siteContactLinks);
  if (previewOrigin) {
    const origin = new URL(previewOrigin).origin;
    const base = origin + '/site-models/' + template.id + '/' + (sitePageSource(template.id,page,draft)??page);
    const allowed = origin + '/site-models/';
    const csp = doc.querySelector('meta[http-equiv="Content-Security-Policy"]')!;
    csp.setAttribute('content', "default-src 'none'; script-src "+allowed+" 'unsafe-inline'; style-src "+allowed+" 'unsafe-inline'; img-src "+allowed+" data:; font-src "+allowed+" data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'");
    for (const el of doc.querySelectorAll('[src],link[href]')) {
      const attr = el.hasAttribute('src') ? 'src' : 'href';
      const src = el.getAttribute(attr)!;
      if (!src.startsWith('data:')) {
        const url = new URL(src,base).href;
        if (url.startsWith(allowed)) el.setAttribute(attr,url); else el.removeAttribute(attr);
      }
    }
    // Keep the preview isolated. Navigation between edited pages is handled by the host;
    // external contact links are rendered but never opened from the sandbox.
    const selectionStyle=doc.createElement('style');selectionStyle.textContent='html:not([data-cl-navigation]) [data-cl-edit]{cursor:pointer}html:not([data-cl-navigation]) [data-cl-edit-section]:hover,html:not([data-cl-navigation]) [data-cl-edit-block]:hover,html:not([data-cl-navigation]) [data-cl-edit]:hover{outline:2px solid #2563eb;outline-offset:2px}html:not([data-cl-navigation]) [data-cl-selected]{outline:3px solid #2563eb!important;outline-offset:3px}';
    doc.head.append(selectionStyle);
    const script = doc.createElement('script');
    script.textContent = `document.addEventListener('click',function(e){
      var target=e.target.closest && e.target.closest('[data-cl-edit]');
      var block=e.target.closest && e.target.closest('[data-cl-edit-block]');
      var section=e.target.closest && e.target.closest('[data-cl-edit-section]');
      var anchor=e.target.closest && e.target.closest('a[href]');
      if((block || (section && (!target || e.altKey))) && !document.documentElement.hasAttribute('data-cl-navigation')){
        e.preventDefault();e.stopPropagation();parent.postMessage({type:block?'cl-site-block':'cl-site-section',key:block?block.getAttribute('data-cl-edit-block'):section.getAttribute('data-cl-edit-section')},'*');return;
      }
      if(target && !e.altKey && !document.documentElement.hasAttribute('data-cl-navigation')){
        e.preventDefault();e.stopPropagation();
        document.querySelectorAll('[data-cl-selected]').forEach(function(el){el.removeAttribute('data-cl-selected');});
        target.setAttribute('data-cl-selected','');
        parent.postMessage({type:'cl-site-edit',key:target.getAttribute('data-cl-edit')},'*');return;
      }
      if(anchor){var href=anchor.getAttribute('href');e.preventDefault();
        if(href && href.charAt(0)==='#'){var section=document.getElementById(href.slice(1));if(section)section.scrollIntoView({behavior:'smooth'});}
        else if(href && /^[a-z0-9-]+\\.html(?:#[a-z0-9_-]+)?$/i.test(href)) parent.postMessage({type:'cl-site-page',page:href.split('#')[0]},'*');
      }
    },true);
    window.addEventListener('message',function(e){if(e.source===parent&&e.data&&e.data.type==='cl-site-restore'&&typeof e.data.y==='number'){document.documentElement.toggleAttribute('data-cl-navigation',!!e.data.navigation);window.scrollTo(0,e.data.y);if(typeof e.data.key==='string'&&/^[ti]\\d+$/.test(e.data.key)){var el=document.querySelector('[data-cl-edit="'+e.data.key+'"]');if(el)el.setAttribute('data-cl-selected','');}}else if(e.source===parent&&e.data&&e.data.type==='cl-site-mode'){document.documentElement.toggleAttribute('data-cl-navigation',!!e.data.navigation);}});
    window.addEventListener('scroll',function(){parent.postMessage({type:'cl-site-scroll',y:window.scrollY},'*');},{passive:true});`;
    doc.body.append(script);
  } else {
    // The ZIP is self-contained, with index.html at its root.
    for (const el of doc.querySelectorAll('[src],[href]')) {
      for (const attr of ['src','href']) {
        const v=el.getAttribute(attr); if(v?.startsWith('../_vendor/'))el.setAttribute(attr,v.slice(3));
      }
    }
  }
  return '<!doctype html>\n'+doc.documentElement.outerHTML;
}

export async function buildImportedSiteZip(template: ImportedSiteTemplate, draft: SiteDraft, onProgress?: (completed:number,total:number)=>void): Promise<ZipEntry[]> {
  const shared = (template.id==='personalizado-livre'?[]:SITE_MODEL_FILES._vendor).map(p=>({id:'_vendor',path:p,name:'_vendor/'+p}));
  const own = SITE_MODEL_FILES[template.id].map(p=>({id:template.id,path:p,name:p}));
  const additions=(draft.addedPages??[]).filter(p=>modelPages(template.id).includes(p.source)).map(p=>({id:template.id,path:p.source,name:p.path}));
  const assets = [...own,...shared,...additions];
  const entries: ZipEntry[] = [];
  const enc = new TextEncoder();
  for (let i=0;i<assets.length;i+=5) {
    const batch = await Promise.all(assets.slice(i,i+5).map(async asset=>{
      const response=await fetchModelFile(asset.id,asset.path);
      const data=asset.path.endsWith('.html') ? enc.encode(renderImportedSite(await response.text(),template,asset.name,draft)) : new Uint8Array(await response.arrayBuffer());
      return {filename:asset.name,data};
    }));
    entries.push(...batch);onProgress?.(entries.length,assets.length+1);
  }
  const license=await fetch('/site-models/LICENSE.txt',{credentials:'omit'});
  if(!license.ok)throw new Error('Não foi possível incluir a licença do modelo.');
  entries.push({filename:'LICENSE.txt',data:new Uint8Array(await license.arrayBuffer())});
  entries.push({filename:'LEIA-ME.txt',data:enc.encode('Site HTML estático. Envie todos os arquivos para a raiz da hospedagem e configure seu domínio junto ao provedor. As páginas e animações originais foram mantidas. Formulários, carrinho e pagamentos demonstrativos não enviam dados nem efetuam compras; conecte serviços reais antes de publicar. Revise todos os textos, imagens, preços e informações ilustrativas. Consulte LICENSE.txt e CREDITS.txt.')});
  onProgress?.(assets.length+1,assets.length+1);
  return entries;
}
