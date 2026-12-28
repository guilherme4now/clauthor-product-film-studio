import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
const ImportedSitePublishPanel=lazy(()=>import('./imported-site-publish-panel').then(m=>({default:m.ImportedSitePublishPanel})));
import { Download, ImagePlus, Loader2, Monitor, Save, Smartphone } from 'lucide-react';
import { buildImportedSiteZip, fetchModelFile, getEditFields, initialSiteDraft, modelPages, readSiteDraft, renderImportedSite, SITE_FONTS, siteContactLinks, siteDraftKey, type SiteDraft, type SiteEditorBrand } from '@/lib/templates/imported-site-editor';
import type { ImportedSiteTemplate } from '@/lib/templates/imported-site-templates';
import { downloadZipArchive } from '@/lib/studio/zip-export';

const field='w-full min-w-0 rounded-lg border border-white/15 bg-[#17171a] px-3 py-2 text-sm text-white placeholder:text-zinc-500';
const secondary='inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs text-white hover:bg-white/10 disabled:opacity-50';
const pageLabel=(page:string)=>page==='index.html'?'Início':page.replace('.html','').replace(/-/g,' ');
const tabs=[['brand','Identidade'],['text','Textos'],['image','Imagens'],['contact','Contato'],['publish','Publicar']] as const;
type Tab=typeof tabs[number][0];

export function ImportedSiteEditor({ template, brand, startPublish = false, autoSave = false }: { template: ImportedSiteTemplate; brand?: SiteEditorBrand; startPublish?: boolean; autoSave?: boolean }) {
  const [draft,setDraft]=useState(()=>readSiteDraft(template.id,brand));
  const persistedDraft = useRef(draft);
  const [page,setPage]=useState('index.html');
  const [html,setHtml]=useState('');
  const [preview,setPreview]=useState('');
  const [tab,setTab]=useState<Tab>(startPublish?'publish':'brand');
  const [publishOpened,setPublishOpened]=useState(startPublish);
  const [query,setQuery]=useState('');
  const [selected,setSelected]=useState('');
  const [mobile,setMobile]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [download,setDownload]=useState('');
  const [retry,setRetry]=useState(0);
  const iframe=useRef<HTMLIFrameElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const scroll=useRef<Record<string,number>>({});
  const visiblePage=useRef(page);
  const fields=useMemo(()=>{try{return html?getEditFields(html):[];}catch{return [];}},[html]);
  const pages=modelPages(template.id);
  const key=siteDraftKey(template.id,brand?.scope);

  useEffect(()=>{
    let active=true;
    setHtml('');setPreview('');setError('');setSelected('');
    fetchModelFile(template.id,page).then(r=>r.text()).then(raw=>{
      if(!active)return;
      getEditFields(raw);setHtml(raw);
    }).catch(e=>{if(active)setError(e instanceof Error?e.message:'Não foi possível carregar a página.');});
    return()=>{active=false;};
  },[template.id,page,retry]);
  useEffect(()=>{
    if(!html)return;
    const timer=window.setTimeout(()=>{
      try {setPreview(renderImportedSite(html,template,page,draft,window.location.origin));}
      catch {setError('Não foi possível atualizar a prévia.');}
    },250);
    return()=>window.clearTimeout(timer);
  },[html,template,page,draft]);

  useEffect(()=>{
    const onMessage=(event:MessageEvent)=>{
      if(event.source!==iframe.current?.contentWindow || event.origin!=='null')return;
      const message=event.data;
      if(message?.type==='cl-site-scroll' && typeof message.y==='number' && Number.isFinite(message.y)){scroll.current[visiblePage.current]=Math.max(0,message.y);return;}
      if(message?.type==='cl-site-page' && pages.includes(message.page)){setPage(message.page);return;}
      if(message?.type==='cl-site-edit'){
        const item=fields.find(f=>f.key===message.key);
        if(item){setTab(item.kind);setQuery('');setSelected(item.key);}
      }
    };
    window.addEventListener('message',onMessage);
    return()=>window.removeEventListener('message',onMessage);
  },[fields,pages]);
  useEffect(()=>{
    if(!selected)return;
    panel.current?.querySelector<HTMLElement>('[data-editor-field="'+selected+'"]')?.scrollIntoView?.({block:'nearest'});
  },[selected,tab,query]);
  const change=(k:Exclude<keyof SiteDraft,'pages'>,v:string)=>{
    setDraft(d=>({...d,[k]:v}));setNotice('');
  };
  const edit=(key:string,value:string)=>{
    setDraft(d=>({...d,pages:{...d.pages,[page]:{...d.pages[page],[key]:value}}}));setNotice('');
  };
  const resetField=(key:string)=>{
    setDraft(d=>{const entries={...d.pages[page]};delete entries[key];return {...d,pages:{...d.pages,[page]:entries}};});setNotice('');
  };
  const upload=(file:File|undefined,onData:(value:string)=>void)=>{
    if(!file)return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>1_000_000){setError('Escolha PNG, JPG ou WebP de até 1 MB.');return;}
    setError('');
    const reader=new FileReader();
    reader.onload=()=>{if(typeof reader.result==='string')onData(reader.result);};
    reader.onerror=()=>setError('Não foi possível ler a imagem.');
    reader.readAsDataURL(file);
  };
  const save=()=>{
    try{localStorage.setItem(key,JSON.stringify(draft));persistedDraft.current=draft;setNotice('Rascunho salvo neste navegador.');setError('');return true;}
    catch{setError('Não há espaço para salvar neste navegador. Baixe o ZIP para preservar o trabalho.');return false;}
  };
  // The chat can switch tools without warning; preserve actual edits, not untouched previews.
  useEffect(()=>{
    if (!autoSave || persistedDraft.current === draft) return;
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      persistedDraft.current = draft;
      setNotice('Rascunho salvo neste navegador.');
    } catch {
      setError('Não há espaço para salvar neste navegador. Baixe o ZIP para preservar o trabalho.');
    }
  }, [autoSave, draft, key]);
  const reset=()=>{
    setDraft(initialSiteDraft(brand));setNotice('Modelo restaurado. Salve para substituir o rascunho anterior.');setError('');
  };
  const exportSite=async()=>{
    setError('');setDownload('Preparando arquivos…');
    try{
      const entries=await buildImportedSiteZip(template,draft,(done,total)=>setDownload(`Preparando ${done}/${total} arquivos…`));
      downloadZipArchive(entries,template.id+'-personalizado.zip');
      setNotice('ZIP pronto. Extraia todos os arquivos na sua hospedagem.');
    }catch(e){setError(e instanceof Error?e.message:'Erro ao baixar o site. Tente novamente.');}
    finally{setDownload('');}
  };

  return <div className={autoSave ? "site-chat-editor flex min-h-0 flex-1 flex-col overflow-hidden" : "flex min-h-0 flex-1 flex-col overflow-hidden"}>
    <div className="flex flex-wrap items-center gap-2 border-b border-white/10 p-3">
      <select aria-label="Página do site" className={field+' max-w-[180px]'} value={page} onChange={e=>setPage(e.target.value)}>
        {pages.map(p=><option key={p} value={p}>{pageLabel(p)}</option>)}
      </select>
      <div className="flex gap-1">
        <button aria-label="Prévia desktop" aria-pressed={!mobile} className={secondary+(!mobile?' bg-white/15':'')} onClick={()=>setMobile(false)}><Monitor size={15}/></button>
        <button aria-label="Prévia celular" aria-pressed={mobile} className={secondary+(mobile?' bg-white/15':'')} onClick={()=>setMobile(true)}><Smartphone size={15}/></button>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <button type="button" className={secondary} onClick={save}><Save size={15}/> Salvar rascunho</button>
        <button type="button" disabled={!!download||!html} className="inline-flex items-center gap-2 rounded-lg bg-[#e5484d] px-3 py-2 text-xs font-semibold text-white hover:bg-[#cf3d42] disabled:opacity-50" onClick={exportSite}>{download?<Loader2 size={15} className="animate-spin"/>:<Download size={15}/>} {download||'Baixar site'}</button>
      </div>
    </div>
    {(notice||error)&&<div role={error?'alert':'status'} className={'px-4 py-2 text-xs '+(error?'bg-red-500/10 text-red-200':'bg-emerald-500/10 text-emerald-200')}>{error||notice}</div>}
    <div className="grid min-h-0 flex-1 grid-rows-[minmax(170px,1fr)_minmax(180px,1fr)] overflow-hidden md:grid-cols-[320px_minmax(0,1fr)] md:grid-rows-1">
      <div ref={panel} className="order-2 min-h-0 overflow-y-auto border-t border-white/10 p-3 md:order-1 md:border-r md:border-t-0">
        <div className="sticky -top-3 z-10 -mx-3 -mt-3 mb-3 flex flex-wrap gap-1 border-b border-white/10 bg-[#101012] p-3">
          {tabs.map(([id,label])=><button type="button" key={id} onClick={()=>{setTab(id);if(id==='publish')setPublishOpened(true);setSelected('');setQuery('');}} aria-pressed={tab===id} className={'rounded-md px-2.5 py-2 text-xs '+(tab===id?'bg-white text-black':'bg-white/5 text-zinc-300')}>{label}</button>)}
        </div>
        {tab==='brand'&&<div className="space-y-4">
          <label className="block space-y-1 text-xs text-zinc-300"><span>Nome da marca</span><input className={field} maxLength={120} value={draft.name} placeholder={template.name} onChange={e=>change('name',e.target.value)}/></label>
          <div className="space-y-1 text-xs text-zinc-300"><label className="flex items-center justify-between gap-2">Cor principal<input type="color" value={draft.color||'#e5484d'} onChange={e=>change('color',e.target.value)} className="h-9 w-16 cursor-pointer rounded-lg bg-transparent"/></label><button onClick={()=>change('color','')} className={secondary}>Cor original</button>{draft.color&&<span className="ml-2">{draft.color}</span>}</div>
          <label className="block space-y-1 text-xs text-zinc-300"><span>Tipografia</span><select className={field} value={draft.font} onChange={e=>change('font',e.target.value)}>{SITE_FONTS.map(f=><option key={f}>{f}</option>)}</select></label>
          <div className="space-y-2">
            <span className="block text-xs text-zinc-300">Logo</span>
            {draft.logo&&<img src={draft.logo} alt="Logo atual" className="h-14 max-w-full rounded-lg bg-zinc-700/50 object-contain p-2"/>}
            <label className={secondary+' cursor-pointer'}><ImagePlus size={14}/> Enviar logo<input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={e=>{upload(e.target.files?.[0],v=>change('logo',v));e.target.value='';}}/></label>
            {draft.logo&&<button className={secondary+' ml-2'} onClick={()=>change('logo','')}>Remover</button>}
          </div>
          <button className={secondary} onClick={reset}>Restaurar modelo</button>
        </div>}
        {(tab==='text'||tab==='image')&&<div className="space-y-3">
          <p className="text-xs text-zinc-400">Escolha um item na prévia ou procure abaixo. As alterações valem para esta página.</p>
          <input type="search" className={field} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tab==='text'?'Buscar texto…':'Buscar imagem…'} aria-label="Buscar elemento"/>
          {fields.filter(f=>f.kind===tab&&(f.label+' '+f.value+' '+(draft.pages[page]?.[f.key]||'')).toLowerCase().includes(query.toLowerCase())).map(f=>{
            const edited=draft.pages[page]?.[f.key];
            return <div key={f.key} data-editor-field={f.key} className={'rounded-xl border p-2 '+(selected===f.key?'border-[#e5484d]':'border-white/10')}>
              {f.kind==='text'?<label className="block space-y-1"><span className="block truncate text-[11px] text-zinc-400">{f.value}</span><textarea aria-label={'Editar '+f.value.slice(0,80)} rows={Math.min(4,Math.max(1,Math.ceil(f.value.length/35)))} maxLength={4000} className={field+' resize-y'} value={edited??f.value} onChange={e=>edit(f.key,e.target.value)}/></label>:
                <div className="flex items-center gap-2"><img src={edited||'/site-models/'+template.id+'/'+f.value} alt={f.label} className="h-14 w-20 rounded object-cover"/><label className="min-w-0 flex-1 cursor-pointer text-xs text-zinc-300"><span className="block truncate">{f.label}</span><span className="mt-1 inline-flex rounded-md border border-white/15 px-2 py-1">Trocar imagem</span><input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={e=>{upload(e.target.files?.[0],v=>edit(f.key,v));e.target.value='';}}/></label></div>}
              {edited!==undefined&&<button className="mt-1 text-[11px] text-zinc-400 underline" onClick={()=>resetField(f.key)}>Restaurar original</button>}
            </div>;
          })}
        </div>}
        {tab==='contact'&&<div className="space-y-3">
          <p className="text-xs text-zinc-400">Adiciona links de contato em todas as páginas do site. Use o número com código do país e URLs completas.</p>
          {([['whatsapp','WhatsApp','5511999999999'],['instagram','Instagram','https://instagram.com/suamarca'],['facebook','Facebook','https://facebook.com/suamarca']] as const).map(([k,label,placeholder])=><label key={k} className="block space-y-1 text-xs text-zinc-300"><span>{label}</span><input className={field} type={k==='whatsapp'?'tel':'url'} maxLength={k==='whatsapp'?25:200} value={draft[k]} placeholder={placeholder} onChange={e=>change(k,e.target.value)}/>{draft[k]&&!siteContactLinks(draft).some(c=>c.label===label)&&<span className="text-amber-300">Confira o contato.</span>}</label>)}
          <p className="text-xs text-zinc-400">Formulários, carrinho e pagamentos dos modelos são demonstrativos. Para funcionar, precisam de integração.</p>
        </div>}
        {publishOpened&&<div hidden={tab!=='publish'}><Suspense fallback={<p className="text-xs text-zinc-400">Carregando publicação…</p>}><ImportedSitePublishPanel template={template} draft={draft} onDraftChange={setDraft} onSaveDraft={save}/></Suspense></div>}
        <p className="mt-5 text-[11px] text-zinc-500">Rascunho local. O ZIP inclui todas as páginas, imagens, scripts e licenças.</p>
      </div>
      <div className="order-1 flex min-h-0 justify-center overflow-hidden bg-[#060608] p-2 md:order-2">
        {preview?<iframe ref={iframe} title={'Prévia personalizada '+template.name} srcDoc={preview} onLoad={()=>{visiblePage.current=page;iframe.current?.contentWindow?.postMessage({type:'cl-site-restore',y:scroll.current[page]||0},'*');}} sandbox="allow-scripts" referrerPolicy="no-referrer" className="h-full max-w-full rounded-lg border-0 bg-white" style={{width:mobile?'390px':'100%'}}/>:
          <div className="m-auto text-center text-sm text-zinc-400">{error?<button className={secondary} onClick={()=>setRetry(r=>r+1)}>Tentar novamente</button>:<><Loader2 className="mx-auto mb-2 animate-spin" size={18}/>Carregando página…</>}</div>}
      </div>
    </div>
  </div>;
}
