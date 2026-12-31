import { IMPORTED_SITE_TEMPLATES } from './imported-site-templates';
import { applyImportedSiteContent, modelPages, sitePageSource, SITE_FONTS, siteContactLinks } from './imported-site-editor';
import { importedSiteHref, type ImportedSitePublication } from './imported-site-publication';

// Bundled local, allowlisted template HTML. No user-provided HTML or arbitrary fetches.
const sources = import.meta.glob<string>('/public/site-models/*/*.html',{eager:true,query:'?raw',import:'default'});
const escapeHtml = (s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const safeJson = (value:unknown)=>JSON.stringify(value).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');

export function renderPublishedImportedSite(publication:ImportedSitePublication,slug:string,page:string,origin:string) {
  const template=IMPORTED_SITE_TEMPLATES.find(t=>t.id===publication.templateId);
  if(!template)return null;
  const source=sitePageSource(template.id,page,publication.draft);
  if(!source)return null;
  const original=sources['/public/site-models/'+template.id+'/'+source];
  if(!original)return null;
  const base=new URL('/site-models/'+template.id+'/'+source,origin);
  const assetRoot=new URL('/site-models/',origin).href;
  const csp="default-src 'none'; script-src "+assetRoot+" 'unsafe-inline'; style-src "+assetRoot+" 'unsafe-inline'; img-src "+assetRoot+" data:; font-src "+assetRoot+" data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox";
  const assetCsp=csp.split('; frame-ancestors')[0];
  // Transform only immutable bundled source attributes. No source is accepted from the customer.
  let html=original.replace(/\b(src|href)="([^"]+)"/g,(match,attr:string,value:string)=>{
    if(attr==='href'){
      const [path,hash]=value.split('#');
      if(modelPages(template.id,publication.draft).includes(path))return 'href="'+escapeHtml(importedSiteHref(slug,path)+(hash?'#'+hash:''))+'"';
      if(!/^(?:\.\.\/_vendor\/|assets\/|img\/)/.test(value))return match;
    }
    if(value.startsWith('data:'))return match;
    const target=new URL(value,base).href;
    return target.startsWith(assetRoot)?attr+'="'+escapeHtml(target)+'"':match;
  }).replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*">/i,'<meta http-equiv="Content-Security-Policy" content="'+escapeHtml(assetCsp)+'">')
    .replace(/<title>[^<]*<\/title>/i,()=>'<title>'+escapeHtml(publication.draft.seo?.[page]?.title?.trim()||publication.draft.name||template.name)+'</title>')
    .replace(/<meta name="robots" content="noindex,nofollow">/i,'');
  const description=publication.draft.seo?.[page]?.description?.trim();
  if(description){const tag='<meta name="description" content="'+escapeHtml(description)+'">';html=html.replace(/<meta\b[^>]*name=["']description["'][^>]*>/i,'');html=html.replace(/<\/head>/i,()=>tag+'</head>');}
  const prefix=safeJson(importedSiteHref(slug));
  const payload=safeJson([template.name,page,publication.draft,false,SITE_FONTS]);
  // Functions are self-contained and serialized from our own trusted code, never customer input.
  const runtime='(' + applyImportedSiteContent.toString() + ')(document,...'+payload+',('+siteContactLinks.toString()+'),'+prefix+');';
  html=html.replace(/<\/body>/i,()=>'<script>'+runtime+'</script></body>');
  return {html,csp};
}
