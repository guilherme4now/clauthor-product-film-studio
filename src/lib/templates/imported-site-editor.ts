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
  instagram: string;
  facebook: string;
  pages: Record<string, Record<string, string>>;
  extraSections?: Record<string, CustomSiteBlock[]>;
  sections?: Record<string, SiteSectionSetting[]>;
  translatedPages?: string[];
};
export type SiteSectionSetting = { key: string; hidden: boolean };
export type SiteSection = { key: string; label: string; group: string };
export type SiteEditorBrand = { scope: string; name: string; color?: string; logo?: string };
export type EditField = { key: string; kind: 'text' | 'image'; label: string; value: string; heading?: boolean; slot?: string; readOnly?:boolean };
export const SITE_FONTS = ['Original', 'Arial', 'Georgia', 'Verdana', 'Trebuchet MS', 'Times New Roman'] as const;
const colorPattern = /^#[0-9a-f]{6}$/i;
const rasterPattern = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i;
const svgPattern = /^data:image\/svg\+xml;base64,[a-z0-9+/=]+$/i;
const validRaster = (value: string) => value.length <= 1_500_000 && rasterPattern.test(value);
const validLogo = (value: string) => validRaster(value) || (value.length <= 500_000 && svgPattern.test(value));
const brandSelector = '.navbar-brand, .wordmark';
const omitted = 'script,style,svg,template,noscript,[aria-hidden="true"],.visually-hidden,.visually-hidden-focusable,[data-year],[role="note"]';
export function modelPages(id: string) {
  return (SITE_MODEL_FILES[id] || []).filter(p => p.endsWith('.html')).sort((a,b) => a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b));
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
    const pages: SiteDraft['pages'] = {};
    for (const page of modelPages(id)) {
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
    for(const page of modelPages(id)){const parsed=customSiteBlocksSchema.safeParse(value.extraSections?.[page]);if(parsed.success)extraSections[page]=parsed.data;}
    const sections:NonNullable<SiteDraft['sections']>={};
    for(const page of modelPages(id)){
      const list=value.sections?.[page];
      if(Array.isArray(list)&&list.length<=100&&list.every(x=>x&&/^s\d{1,3}$/.test(x.key)&&typeof x.hidden==='boolean')&&new Set(list.map(x=>x.key)).size===list.length)sections[page]=list.map(x=>({key:x.key,hidden:x.hidden}));
    }
    return { name:str('name',120), color:colorPattern.test(value.color) ? value.color : '',
      font:SITE_FONTS.includes(value.font) ? value.font : 'Original', logo: typeof value.logo === 'string' && validLogo(value.logo) ? value.logo : '',
      whatsapp:str('whatsapp',25), instagram:str('instagram',200), facebook:str('facebook',200), pages, ...(Object.keys(extraSections).length?{extraSections}:{}), ...(Object.keys(sections).length?{sections}:{}), ...(Array.isArray(value.translatedPages)?{translatedPages:modelPages(id).filter(p=>value.translatedPages.includes(p))}:{}) };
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
  if (!doc.querySelector('meta[http-equiv="Content-Security-Policy"]') || !doc.querySelector('script[src="assets/js/preview.bundle.js"]')) {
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
  const {textNodes, images} = listFields(parseSource(html));
  return [
    ...textNodes.map((node,i): EditField => ({key:'t'+i,kind:'text',label:node.parentElement?.tagName.toLowerCase() || 'texto',value:node.textContent!.trim(),heading:!!node.parentElement?.closest('h1'),slot:node.parentElement?.getAttribute('data-cl-slot')||undefined,readOnly:!!node.parentElement?.closest('code,pre,output,[data-total],[data-eff],[data-volume],[data-crossover]')})),
    ...images.map((img,i): EditField => ({key:'i'+i,kind:'image',label:img.alt || img.getAttribute('src')!.split('/').pop() || 'Imagem',value:img.getAttribute('src')!})),
  ];
}
/** Keep native section keys tied to the original document, not current order. */
export function getSiteSections(html:string):SiteSection[] {
  const doc=parseSource(html);
  const sections=Array.from(doc.querySelectorAll('body section')).filter(el=>!el.parentElement?.closest('section'));
  const parents=Array.from(new Set(sections.map(el=>el.parentElement)));
  return sections.map((el,i)=>({key:'s'+i,label:(el.querySelector('h1,h2,h3')?.textContent?.trim()||el.getAttribute('aria-label')||el.id||'Seção '+(i+1)).slice(0,100),group:String(parents.indexOf(el.parentElement))}));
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
    {label:'WhatsApp',href: number.length>=10 && number.length<=15 ? 'https://wa.me/'+number : ''},
    {label:'Instagram',href:socialLink(draft.instagram,'instagram.com')},
    {label:'Facebook',href:socialLink(draft.facebook,'facebook.com')},
  ].filter(c=>c.href);
}

/** Standalone: the same trusted DOM mutation runs in the interactive editor and on published model pages.
 * Keep every dependency local or passed explicitly: the public renderer serializes this function.
 */
export function applyImportedSiteContent(doc: Document, templateName: string, page: string, draft: SiteDraft, markEditable: boolean, fonts: readonly string[], contactsForDraft: (draft: SiteDraft) => Array<{label:string;href:string}>) {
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
  if(draft.translatedPages?.includes(page))doc.documentElement.lang='pt-BR';
  textNodes.forEach((node,i) => {
    const key = 't'+i;
    if (typeof edits[key] === 'string') {
      const original = node.textContent || '';
      node.textContent = (original.match(/^\s*/)?.[0] || '') + edits[key] + (original.match(/\s*$/)?.[0] || '');
    }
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
    if (markEditable) img.setAttribute('data-cl-edit',key);
  });
  // Reorder only sibling top-level sections; never move a nested widget or header/footer.
  const sections=Array.from(doc.querySelectorAll<HTMLElement>('body section')).filter(el=>!el.parentElement?.closest('section'));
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
  const css: string[] = [];
  if (colorPattern.test(draft.color)) {
    const channels=[1,3,5].map(i=>parseInt(draft.color.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
    const luminance=.2126*channels[0]+.7152*channels[1]+.0722*channels[2];
    css.push(`:root,[data-bs-theme]{
    --brand:${draft.color};--bs-primary:${draft.color};--primary:${draft.color};--accent:${draft.color};--custom-button-ink:${luminance>.179?'#000000':'#ffffff'};--bs-primary-base:var(--brand);--bs-primary-bg:var(--brand);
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
    for(const b of blocks.filter(b=>b.enabled)){
      const section=doc.createElement('section');section.className='cl-custom-section';section.id='cl-section-'+b.id;
      const inner=doc.createElement('div');inner.className='cl-custom-inner';section.append(inner);
      appendText(inner,'h2',b.title);appendText(inner,'p',b.body);
      const items=(b.items??[]).filter(i=>i.title.trim()||i.description.trim());
      if(items.length){const grid=doc.createElement('div');grid.className='cl-custom-grid';for(const i of items){const card=doc.createElement('article');appendText(card,'h3',i.title);appendText(card,'p',i.description);grid.append(card);}inner.append(grid);}
      for(const f of (b.faqs??[]).filter(f=>f.question.trim()&&f.answer.trim())){const details=doc.createElement('details');appendText(details,'summary',f.question);appendText(details,'p',f.answer);inner.append(details);}
      extra.append(section);
    }
    const footer=doc.querySelector('body > footer, body > * > footer');
    if(footer)footer.before(extra);else (doc.querySelector('main')??doc.body).append(extra);
    css.push('.cl-custom-section{padding:clamp(2.5rem,6vw,5rem) 1.25rem;border-top:1px solid currentColor;background:var(--bs-body-bg,inherit);color:inherit;overflow-wrap:anywhere}.cl-custom-inner{max-width:1120px;margin:auto}.cl-custom-section h2{font-size:clamp(1.5rem,3.5vw,2.5rem);margin:0 0 1rem}.cl-custom-section p{white-space:pre-wrap;line-height:1.65}.cl-custom-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:1rem;margin-top:1.5rem}.cl-custom-grid article,.cl-custom-section details{padding:1.25rem;border:1px solid currentColor;border-radius:12px}.cl-custom-section details{margin-top:.75rem}.cl-custom-section summary{cursor:pointer;font-weight:600}');
  }
  if (draft.font !== 'Original' && fonts.includes(draft.font)) css.push('body,h1,h2,h3,h4,h5,h6,button,input,select,textarea{font-family:"'+draft.font+'",sans-serif!important;}');
  if (css.length) {const style = doc.createElement('style');style.textContent=css.join('\n');doc.head.append(style);}
  if (!markEditable) doc.querySelectorAll('[data-cl-preview-only]').forEach(el=>el.remove());
  const contacts = contactsForDraft(draft);
  if (contacts.length) {
    const footer = doc.createElement('nav');
    footer.setAttribute('aria-label','Contatos');
    footer.style.cssText='display:flex;flex-wrap:wrap;justify-content:center;gap:1rem;padding:1rem;background:#171717;color:#fff;position:relative;z-index:5';
    for (const c of contacts) {
      const a=doc.createElement('a');a.href=c.href;a.textContent=c.label;a.style.color='inherit';a.target='_blank';a.rel='noopener noreferrer';footer.append(a);
    }
    doc.body.append(footer);
  }
}

/** All changes operate on text nodes, constrained CSS values, and image URLs — not HTML interpolation. */
export function renderImportedSite(html: string, template: ImportedSiteTemplate, page: string, draft: SiteDraft, previewOrigin?: string) {
  const doc = parseSource(html);
  applyImportedSiteContent(doc,template.name,page,draft,!!previewOrigin,SITE_FONTS,siteContactLinks);
  if (previewOrigin) {
    const origin = new URL(previewOrigin).origin;
    const base = origin + '/site-models/' + template.id + '/' + page;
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
    const selectionStyle=doc.createElement('style');selectionStyle.textContent='html:not([data-cl-navigation]) [data-cl-edit]{cursor:pointer}html:not([data-cl-navigation]) [data-cl-edit]:hover{outline:2px solid #2563eb;outline-offset:2px}html:not([data-cl-navigation]) [data-cl-selected]{outline:3px solid #2563eb!important;outline-offset:3px}';
    doc.head.append(selectionStyle);
    const script = doc.createElement('script');
    script.textContent = `document.addEventListener('click',function(e){
      var target=e.target.closest && e.target.closest('[data-cl-edit]');
      var anchor=e.target.closest && e.target.closest('a[href]');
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
  const shared = SITE_MODEL_FILES._vendor.map(p=>({id:'_vendor',path:p,name:'_vendor/'+p}));
  const own = SITE_MODEL_FILES[template.id].map(p=>({id:template.id,path:p,name:p}));
  const assets = [...own,...shared];
  const entries: ZipEntry[] = [];
  const enc = new TextEncoder();
  for (let i=0;i<assets.length;i+=5) {
    const batch = await Promise.all(assets.slice(i,i+5).map(async asset=>{
      const response=await fetchModelFile(asset.id,asset.path);
      const data=asset.path.endsWith('.html') ? enc.encode(renderImportedSite(await response.text(),template,asset.path,draft)) : new Uint8Array(await response.arrayBuffer());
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
