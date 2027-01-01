import { SiteDraftVaultPanel } from './site-draft-vault-panel';
import type { SiteDraftVaultRecord } from '@/lib/templates/site-draft-vault';
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { SiteDraft,SiteEditorBrand } from '@/lib/templates/imported-site-editor';
const ImportedSiteEditor = lazy(() => import('./imported-site-editor').then(m => ({ default: m.ImportedSiteEditor })));
import type { SiteChatEditRequest } from '@/lib/templates/site-chat-edit';
import { ArrowLeft, ArrowRight, ArrowUpRight, Building2, Globe2, LayoutTemplate, Loader2, Monitor, Pencil, RotateCcw, Search, Smartphone, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { siteModelCover } from '@/lib/templates/site-model-covers';
import { matchSiteCatalog } from '@/lib/templates/site-catalog-match';
import { cleanSiteBrief } from '@/lib/templates/site-brief';
import { prepareSiteImage } from "@/lib/templates/site-image-upload";
import { createFreeSiteProject, createCustomSiteProject, customDraftScope, customSiteTemplate, listCustomSiteProjects, readCustomSiteProject, restoreCloudCustomSiteProject, type CustomSiteProject } from '@/lib/templates/custom-site-project';
import { readSiteDraft,siteDraftKey } from '@/lib/templates/imported-site-editor';
import { IMPORTED_SITE_TEMPLATES, VISIBLE_IMPORTED_SITE_TEMPLATES, importedSiteUrl, importedSiteSourceUrl, rankSiteModels, type ImportedSiteTemplate } from '@/lib/templates/imported-site-templates';

type SiteGalleryProps = {
  segmentContext?: string;
  pageHeading?: boolean;
  editorBrand?: SiteEditorBrand;
  ownerId?:string;
  cloudScope?:string;
  /** In-chat mode renders the very same preview/editor inline rather than a modal. */
  inChat?: boolean;
  searchRequest?: { id: number; query: string };
  editRequest?: SiteChatEditRequest;
  onEditReply?: (id: number, message: string) => void;
  onSelectedName?: (name: string) => void;
  onUseSavedBrand?: () => void;
};
const CHAT_BATCH = 6;
const SITE_DISCOVERY_GROUPS = {
  'grupo:gastronomia': {label:'Gastronomia',segments:['restaurante','restaurante-arabe','restaurante-mexicano','sushi','hamburgueria','pizzaria','cafeteria','acai','padaria','bebidas']},
  'grupo:beleza': {label:'Beleza e bem-estar',segments:['estetica','clinica','salao','spa','cosmeticos','barbearia']},
  'grupo:tecnologia': {label:'Tecnologia e SaaS',segments:['saas','startup','tech','audio']},
  'grupo:automotivo': {label:'Automotivo',segments:['loja-veiculos','autopecas','locadora']},
  'grupo:criativo': {label:'Design e marketing',segments:['design-digital','marketing','infoprodutor']},
  'grupo:imoveis': {label:'Arquitetura e imóveis',segments:['arquitetura','imobiliaria','construtora','engenharia']},
  'grupo:vendas': {label:'Produtos e lojas',segments:['produtos','moda','joalheria','calcados','loja-esportiva']},
} as const;
function ModelCover({ template }: { template: ImportedSiteTemplate }) {
  const [failed,setFailed]=useState(false);
  const image=siteModelCover(template.id);
  return <div title={`Miniatura de ${template.name}`} className="relative aspect-[16/10] overflow-hidden bg-[#202025]">
    {image&&!failed?<img src={image} alt="" loading="lazy" decoding="async" onError={()=>setFailed(true)} className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]"/>:
      <div className="absolute inset-0 grid place-items-center text-zinc-400"><LayoutTemplate size={36} aria-hidden="true"/></div>}
    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/85 to-transparent px-4 pb-3 pt-12 text-white">
      <span className="text-left text-lg font-semibold tracking-tight">{template.name}</span>
      <span className="flex shrink-0 items-center gap-1 text-xs font-medium">Ver prévia <ArrowUpRight size={14}/></span>
    </div>
  </div>;
}
function inDiscoveryGroup(template: ImportedSiteTemplate, category: string) {
  const group=SITE_DISCOVERY_GROUPS[category as keyof typeof SITE_DISCOVERY_GROUPS];
  return group && (group.segments as readonly string[]).includes(template.segment);
}
export function ImportedSiteGallery({ segmentContext, pageHeading = false, editorBrand: providedBrand, ownerId, cloudScope='account', inChat = false, searchRequest, editRequest, onEditReply, onSelectedName, onUseSavedBrand }: SiteGalleryProps) {
  const editorBrand=providedBrand??(ownerId?{scope:'account:'+ownerId,name:''}:undefined);
  const [cloudDraft,setCloudDraft]=useState<SiteDraft|undefined>();
  const [showLegacy,setShowLegacy]=useState(false);
  const [selected, setSelected] = useState<ImportedSiteTemplate | null>(null);
  const [mobile, setMobile] = useState(false);
  const [editing, setEditing] = useState(false);
  const [startPublish,setStartPublish]=useState(false);
  const [customProject,setCustomProject]=useState<CustomSiteProject|null>(null);
  const [customProjects,setCustomProjects]=useState<CustomSiteProject[]>([]);
  const [customBusy,setCustomBusy]=useState(false);
  const [customExpanded,setCustomExpanded]=useState(false);
  const [customBrief,setCustomBrief]=useState('');
  const briefInput=useRef<HTMLTextAreaElement>(null);
  const [customError,setCustomError]=useState('');
  const [freeExpanded,setFreeExpanded]=useState(false);
  const [freeBrief,setFreeBrief]=useState('');
  const [referenceUrl,setReferenceUrl]=useState('');
  const [referenceFile,setReferenceFile]=useState<File|null>(null);
  const referenceInput=useRef<HTMLInputElement>(null);
  const [freeError,setFreeError]=useState('');
  const freeBriefInput=useRef<HTMLTextAreaElement>(null);
  const freeCreateId=useId();
  useEffect(()=>{if(freeExpanded)freeBriefInput.current?.focus();},[freeExpanded]);
  const freeScope=useRef(editorBrand?.scope);
  freeScope.current=editorBrand?.scope;

  const [startAi,setStartAi]=useState(false);
  const [resumeAiBrief,setResumeAiBrief]=useState('');
  const customLock=useRef(false);
  const customNavigation=useRef(0);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>{setCustomProjects(listCustomSiteProjects(editorBrand?.scope));},[editorBrand?.scope,selected]);
  useEffect(()=>{
    if(!pageHeading)return;
    const params=new URLSearchParams(window.location.search),id=params.get('modelo');
    const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===id);
    if(!model)return;
    if('custom' in model){
      const project=readCustomSiteProject(params.get('projeto')||'');
      if(!project||project.templateId!==model.id||(project.ownerScope!=='public'&&project.ownerScope!==editorBrand?.scope)){setCustomError('Não encontrei o projeto salvo neste navegador. Crie outro site ou abra um rascunho existente.');return;}
      if(ownerId&&project.ownerScope==='public'){
        // An explicit URL resume may reference an older guest draft. Copy it only with consent.
        if(!window.confirm('Importar este rascunho antigo do navegador para sua conta?'))return;
        const prior=readSiteDraft(model.id,{scope:customDraftScope(project.id),name:project.name});
        setCustomProject(restoreCloudCustomSiteProject({id:project.id,brief:project.brief},model.id,prior,editorBrand!.scope));setCloudDraft(prior);
      }else setCustomProject(project);
    }
    try{if(ownerId&&!('custom' in model)&&!localStorage.getItem(siteDraftKey(model.id,editorBrand?.scope))&&localStorage.getItem(siteDraftKey(model.id))&&window.confirm('Importar seu rascunho antigo deste navegador para esta conta?'))setCloudDraft(readSiteDraft(model.id));}catch{/* Storage unavailable; the template can still open. */}
    const resumeAi=params.get('etapa')==='ia';
    if(resumeAi){setStartAi(true);try{setResumeAiBrief(sessionStorage.getItem('clauthor:site-ai-brief:'+model.id)||'');sessionStorage.removeItem('clauthor:site-ai-brief:'+model.id);}catch{/* use template label */}}
    setSelected(model);setEditing(true);setStartPublish(!resumeAi);
  },[pageHeading]);
  const [revision, setRevision] = useState(0);
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(CHAT_BATCH);
  const inlineHeading = useRef<HTMLHeadingElement>(null);
  const inlinePanel = useRef<HTMLElement>(null);
  const catalogHeading = useRef<HTMLHeadingElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const modelSection=useRef<HTMLDivElement>(null);
  const chooseCategory=(value:string)=>{customNavigation.current++;setQuery('');setCustomBrief('');setCustomExpanded(false);setCategory(value);};
  const browseModels=()=>{customNavigation.current++;setFreeExpanded(false);setCustomExpanded(false);modelSection.current?.scrollIntoView?.({block:'start',behavior:'auto'});searchInput.current?.focus({preventScroll:true});};
  const previousSelection = useRef<ImportedSiteTemplate | null>(null);
  useEffect(() => { onSelectedName?.(customProject?.name ?? selected?.name ?? ''); }, [selected, customProject, onSelectedName]);
  const handledRequest = useRef(0);
  useEffect(() => {
    if (!inChat || !editRequest || handledRequest.current === editRequest.id) return;
    handledRequest.current = editRequest.id;
    if (!selected) { onEditReply?.(editRequest.id, 'Escolha um modelo antes de editar. Depois você poderá alterar o site pelo chat.'); return; }
    if (editRequest.command.kind === 'undo' && !editing) { onEditReply?.(editRequest.id, 'Não há uma alteração para desfazer nesta sessão.'); return; }
    setEditing(true);
  }, [inChat, editRequest, selected, editing, onEditReply]);
  useEffect(() => {
    if (!inChat || !searchRequest) return;
    customNavigation.current++;
    setSelected(null);
    setCloudDraft(undefined);
    setCustomProject(null);
    setStartAi(false);
    setEditing(false);
    setCategory('');
    setQuery(searchRequest.query);
    setCustomBrief('');
    setCustomExpanded(false);
    setVisibleCount(CHAT_BATCH);
  }, [inChat, searchRequest]);
  useEffect(() => {
    setVisibleCount(CHAT_BATCH);
  }, [category, query]);
  useEffect(() => {
    if (!inChat) return;
    if (selected) {
      inlineHeading.current?.focus({ preventScroll: true });
      const card=inlinePanel.current;
      const thread=card?.closest<HTMLElement>('.ms-conversation-thread');
      if (card&&thread) thread.scrollTop+=card.getBoundingClientRect().top-thread.getBoundingClientRect().top-4;
    } else if (previousSelection.current) {
      catalogHeading.current?.focus({ preventScroll: true });
      const heading=catalogHeading.current;
      const thread=heading?.closest<HTMLElement>('.ms-conversation-thread');
      if (heading&&thread) thread.scrollTop+=heading.getBoundingClientRect().top-thread.getBoundingClientRect().top-12;
    }
    previousSelection.current = selected;
  }, [inChat, selected]);
  const catalogMatch = useMemo(() => matchSiteCatalog(query), [query]);
  const contextualMatch = useMemo(() => matchSiteCatalog(segmentContext || ''), [segmentContext]);
  const ordered = useMemo(() => {
    const ranked = query.trim()
      ? rankSiteModels(catalogMatch.templates)
      : rankSiteModels(VISIBLE_IMPORTED_SITE_TEMPLATES, segmentContext && contextualMatch.kind !== 'none' ? contextualMatch.templates : []);
    return ranked.filter(template => !category || template.id === category || template.segment === category || inDiscoveryGroup(template,category));
  }, [segmentContext, category, query, catalogMatch, contextualMatch]);
  const activeMatch = query.trim() ? catalogMatch : contextualMatch;
  const adaptationTarget = selected && !customProject && activeMatch.kind === 'adaptation' && activeMatch.templates.includes(selected)
    ? activeMatch.target ?? undefined : undefined;
  const sourceUrl = selected ? importedSiteSourceUrl(selected.id) : null;
  const brief=cleanSiteBrief(query.trim()||segmentContext||'');
  const open = (template: ImportedSiteTemplate, startEditing = false, withAi=false) => {
    customNavigation.current++;
    setCloudDraft(undefined);
    setCustomProject(null);
    setStartAi(withAi);
    setResumeAiBrief('');
    setMobile(false);
    setEditing(startEditing);
    setStartPublish(false);
    setRevision(0);
    setSelected(template);
  };
  const openCustom=(project:CustomSiteProject)=>{
    customNavigation.current++;
    setCloudDraft(undefined);
    const model=customSiteTemplate(project.templateId);
    if(!model)return;
    setMobile(false);setStartAi(false);setStartPublish(false);setRevision(0);
    setCustomProject(project);setSelected(model);setEditing(true);
  };
  const restoreVersion=(record:SiteDraftVaultRecord)=>{
    if(!mounted.current)return;
    const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===record.templateId);
    if(!model)return;
    if(!window.confirm('Retomar esta versão? Ela substituirá o rascunho local do mesmo site, mas não apagará versões na nuvem.'))return;
    if(record.customProject){
      const project=restoreCloudCustomSiteProject(record.customProject,model.id,record.draft,editorBrand?.scope||'public');
      openCustom(project);
    }else open(model,true);
    setCloudDraft(record.draft);
  };
  const createCustom=async()=>{
    if(customLock.current)return;
    const description=cleanSiteBrief(customBrief.trim()||brief);
    if(!description){setCustomExpanded(true);setCustomError('');return;}
    const navigation=++customNavigation.current;
    customLock.current=true;setCustomBusy(true);setCustomError('');
    try {
      const project=await createCustomSiteProject(description,editorBrand);
      if(mounted.current){setCustomProjects(listCustomSiteProjects(editorBrand?.scope));if(customNavigation.current===navigation)openCustom(project);}
    } catch(e){if(mounted.current)setCustomError(e instanceof Error?e.message:'Não foi possível criar o site. Tente novamente.');}
    finally{customLock.current=false;if(mounted.current)setCustomBusy(false);}
  };
  const createFree=async()=>{
    if(customLock.current||!ownerId)return;
    const description=cleanSiteBrief(freeBrief||brief);
    if(!description){setFreeError('Descreva seu negócio.');return;}
    const navigation=++customNavigation.current, scope=editorBrand?.scope;
    customLock.current=true;setCustomBusy(true);setFreeError('');
    try{
      const referenceImage=referenceFile?await prepareSiteImage(referenceFile,350_000):undefined;
      const {generateFreeSitePlan}=await import('@/lib/templates/free-site-plan.functions');
      const result=await generateFreeSitePlan({data:{brief:description,brand:editorBrand?.name?.slice(0,120)||'',...(editorBrand?.color&&/^#[a-f0-9]{6}$/i.test(editorBrand.color)?{color:editorBrand.color}:{}),...(referenceUrl.trim()?{referenceUrl:referenceUrl.trim()}:{}),...(referenceImage?{referenceImage}:{})}});
      if(!mounted.current||freeScope.current!==scope)return;
      if(!result.ok){setFreeError(result.error);return;}
      const project=createFreeSiteProject(description,result.plan,editorBrand);
      setCustomProjects(listCustomSiteProjects(scope));
      if(customNavigation.current===navigation){setFreeExpanded(false);setReferenceFile(null);setReferenceUrl('');setFreeBrief('');openCustom(project);}
    }catch(e){if(mounted.current&&freeScope.current===scope)setFreeError(e instanceof Error?e.message:'Não foi possível criar o site. Tente novamente.');}
    finally{customLock.current=false;if(mounted.current)setCustomBusy(false);}
  };
  useEffect(()=>{if(customExpanded)briefInput.current?.focus();},[customExpanded]);
  const selectedBrand=customProject?{...editorBrand,scope:customDraftScope(customProject.id),name:customProject.name}:editorBrand;
  const selectedName=customProject?customProject.name:selected?.name;
  const closeModel = () => {
    customNavigation.current++;
    if (editRequest) onEditReply?.(editRequest.id, 'Edição interrompida ao voltar aos modelos.');
    setSelected(null);
    setCloudDraft(undefined);
    setCustomProject(null);
    setStartAi(false);
    setEditing(false);
  };
  const savedModel = inChat ? ordered.find(template => {
    try { return Boolean(localStorage.getItem(siteDraftKey(template.id, editorBrand?.scope))); } catch { return false; }
  }) : undefined;
  const panel = selected && (
    <>
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 ${inChat?'site-chat-panel-header':''}`}>
        {inChat ? (
          <div className="site-chat-panel-heading min-w-0">
            <button type="button" onClick={closeModel} className="mb-1 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-zinc-300 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-red-400"><ArrowLeft size={16}/> Modelos</button>
            <h2 ref={inlineHeading} tabIndex={-1} className="text-lg font-semibold text-white outline-none">{selectedName}</h2>
            <p className="site-chat-panel-description text-xs text-zinc-400">{selected.label} · {editing ? 'Personalize e salve seu site' : 'Prévia interativa'}</p>
          </div>
        ) : (
          <div>
            <DialogTitle className="text-sm font-semibold">{selectedName} · {selected.label}</DialogTitle>
            <DialogDescription className="mt-0.5 text-[11px] text-zinc-400">HTML gratuito · licença MIT · {editing ? "Personalize o modelo e baixe os arquivos." : "Demonstração com dados ilustrativos."}</DialogDescription>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {!editing && <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#b91f36] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a31c31] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"><Pencil size={15}/> Personalizar este site</button>}
          {!editing && <>
            <div className="flex rounded-xl bg-white/[0.07] p-0.5">
              <button type="button" aria-label="Desktop" aria-pressed={!mobile} onClick={() => setMobile(false)} className={`min-h-11 min-w-11 rounded-lg px-3 py-2 ${!mobile?'bg-white text-black':'text-white/70'}`}><Monitor size={15}/></button>
              <button type="button" aria-label="Celular" aria-pressed={mobile} onClick={() => setMobile(true)} className={`min-h-11 min-w-11 rounded-lg px-3 py-2 ${mobile?'bg-white text-black':'text-white/70'}`}><Smartphone size={15}/></button>
            </div>
            {sourceUrl && <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs hover:bg-white/10">Código HTML <ArrowUpRight size={13}/></a>}
            <button type="button" aria-label="Voltar ao início do site" onClick={() => setRevision((r) => r + 1)} className="min-h-11 min-w-11 rounded-xl border border-white/15 p-2"><RotateCcw size={15} className="mx-auto"/></button>
          </>}
          {!inChat && <button type="button" onClick={closeModel} aria-label="Fechar prévia" className="rounded-full bg-white/10 p-2 hover:bg-white/20"><X size={15}/></button>}
        </div>
      </div>
      {adaptationTarget && <p role="note" className="border-b border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-zinc-300">Base para {adaptationTarget.toLowerCase()}. Personalize os textos, imagens, ofertas e contatos antes de publicar.</p>}
      {editing ? <Suspense fallback={<p className="m-auto text-sm text-zinc-400">Carregando editor…</p>}><ImportedSiteEditor key={customProject?.id||selected.id} template={selected} brand={selectedBrand} ownerId={ownerId} cloudScope={cloudScope} initialCloudDraft={cloudDraft} adaptationTarget={adaptationTarget} personalizationBrief={customProject?.brief||(startAi?(resumeAiBrief||brief||selected.label):undefined)} startAi={startAi} customProjectId={customProject?.id} startPublish={startPublish} autoSave={inChat} editRequest={editRequest} onEditReply={onEditReply}/></Suspense> : <div className="flex min-h-0 flex-1 justify-center overflow-hidden bg-[#060608] p-2 sm:p-3">
        <iframe key={`${selected.id}-${revision}`} title={`Site original ${selected.name}`} src={importedSiteUrl(selected.id)} sandbox="allow-scripts" referrerPolicy="no-referrer" className="h-full max-w-full rounded-xl border-0 bg-white" style={{width:mobile?'390px':'100%'}}/>
      </div>}
    </>
  );
  if (inChat && selected) return (
    <section ref={inlinePanel} aria-label="Editor de site no chat" className="site-chat-panel flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#101012] text-white" data-editing={editing}>
      {panel}
    </section>
  );
  return (
    <section aria-label="Sites importados" className={inChat ? "site-chat-gallery space-y-3 rounded-2xl bg-[#0a0a0c] p-3 text-white sm:p-5" : "space-y-5"}>
      <header className="mx-auto max-w-5xl">
        {pageHeading ? <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">Crie seu site</h1> :
          <h2 ref={catalogHeading} tabIndex={inChat?-1:undefined} className="text-2xl font-semibold tracking-tight text-white outline-none sm:text-3xl">Crie seu site</h2>}
        <p className="mt-2 text-sm text-zinc-400">Criação gratuita · Hospedagem R$ 10/30 dias · Domínio à parte</p>
      </header>
      <div className={`mx-auto grid max-w-5xl grid-cols-2 gap-2 sm:gap-3 ${onUseSavedBrand?'sm:grid-cols-3':'sm:grid-cols-2'}`}>
        <button type="button" disabled={customBusy} aria-label="Criar com IA" aria-expanded={freeExpanded} aria-controls={freeCreateId} onClick={()=>{setFreeExpanded(!freeExpanded);setCustomExpanded(false);if(!freeBrief)setFreeBrief(brief);}} className="group flex min-h-28 flex-col items-start gap-2 rounded-2xl border border-[#e3475d]/40 bg-[#241418] p-4 text-left hover:border-[#e3475d] focus-visible:outline-2 focus-visible:outline-red-400 disabled:opacity-50">
          <span className="flex w-full items-center justify-between"><Globe2 size={23} className="text-red-300"/><ArrowRight size={17} className="text-red-200"/></span>
          <span className="text-base font-semibold text-white">Criar com IA</span><span className="text-sm text-zinc-300">Descreva sua empresa. A IA cria a estrutura para você.</span>
        </button>
        <button type="button" aria-label="Escolher modelo" onClick={browseModels} className="group flex min-h-28 flex-col items-start gap-2 rounded-2xl border border-white/15 bg-[#151519] p-4 text-left hover:border-white/40 focus-visible:outline-2 focus-visible:outline-white">
          <span className="flex w-full items-center justify-between"><LayoutTemplate size={23} className="text-zinc-300"/><ArrowRight size={17} className="text-zinc-400"/></span>
          <span className="text-base font-semibold text-white">Escolher modelo</span><span className="text-sm text-zinc-400">{VISIBLE_IMPORTED_SITE_TEMPLATES.length} modelos HTML gratuitos para personalizar.</span>
        </button>
        {onUseSavedBrand&&<button type="button" aria-label="Usar marca existente" onClick={onUseSavedBrand} className="group col-span-2 flex sm:col-span-1 min-h-28 flex-col items-start gap-2 rounded-2xl border border-white/15 bg-[#151519] p-4 text-left hover:border-white/40 focus-visible:outline-2 focus-visible:outline-white">
          <span className="flex w-full items-center justify-between"><Building2 size={23} className="text-zinc-300"/><ArrowRight size={17} className="text-zinc-400"/></span>
          <span className="text-base font-semibold text-white">Usar marca existente</span><span className="text-sm text-zinc-400">Aproveite o nome, logo e identidade de sua empresa.</span>
        </button>}
      </div>
      {customBusy&&!freeExpanded&&<p role="status" className="mx-auto max-w-5xl rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300"><Loader2 size={16} className="mr-2 inline animate-spin motion-reduce:animate-none"/>Preparando seu rascunho. Ele ficará disponível após a conclusão.</p>}
      <section id={freeCreateId} aria-label="Criação livre com IA" hidden={!freeExpanded} className="mx-auto max-w-5xl rounded-2xl border border-white/15 bg-[#111113] p-4 sm:p-5">
        <h3 className="text-base font-semibold text-white">Crie um site do zero com IA</h3>
        <p className="mt-1 text-sm text-zinc-400">A IA escolhe páginas, cores e composição de blocos editáveis.</p>
        {freeExpanded&&<div className="mt-4 grid gap-3">
          <label className="grid gap-1 text-sm font-medium text-white">Descreva o site<textarea ref={freeBriefInput} rows={3} maxLength={300} value={freeBrief} disabled={customBusy} onChange={e=>setFreeBrief(e.target.value)} className="rounded-lg border border-white/15 bg-[#17171a] p-3 text-sm" placeholder="Ex.: site minimalista para cafeteria, cardápio, sobre e contato."/></label>
          <details className="space-y-3 rounded-lg border border-white/10 p-3" open={referenceFile?true:undefined}><summary className="min-h-9 cursor-pointer text-sm text-zinc-200">Adicionar referências (opcional)</summary><label className="grid gap-1 text-sm font-medium text-white">URL de inspiração (opcional)<input type="url" maxLength={2048} value={referenceUrl} disabled={customBusy} onChange={e=>setReferenceUrl(e.target.value)} className="min-h-11 rounded-lg border border-white/15 bg-[#17171a] px-3 text-sm" placeholder="https://exemplo.com"/></label>
          <label className="grid gap-1 text-sm font-medium text-white">Imagem de referência (opcional)<input ref={referenceInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" disabled={customBusy} onChange={e=>setReferenceFile(e.target.files?.[0]??null)} className="min-h-11 w-full rounded-lg border border-white/15 p-2 text-xs"/></label>
          {referenceFile&&<button type="button" disabled={customBusy} onClick={()=>{setReferenceFile(null);if(referenceInput.current)referenceInput.current.value="";}} className="w-fit text-xs text-zinc-300 underline">Remover referência · {referenceFile.name}</button>}
          <p className="text-xs text-zinc-400">O link serve como inspiração quando a leitura estiver disponível. A imagem não será publicada. Criamos um design original, sem copiar outro site.</p></details>
          <p className="text-xs text-zinc-400">A geração usa sua cota de chat. Você poderá revisar e editar antes de publicar.</p>
          {!ownerId?<p className="text-sm text-amber-200">Entre na sua conta para gerar com IA. Você ainda pode usar os modelos editáveis sem gerar. <a href="/login" className="text-white underline">Entrar</a></p>:<button type="button" disabled={customBusy||!freeBrief.trim()} onClick={()=>void createFree()} className="min-h-11 rounded-lg bg-[#dc2846] px-4 text-sm font-semibold text-white disabled:opacity-50">{customBusy?<><Loader2 className="mr-2 inline animate-spin motion-reduce:animate-none" size={16}/>Criando seu site…</>:'Gerar site com IA'}</button>}
          {customBusy&&<p role="status" className="text-sm text-zinc-300">Preparando páginas, textos e estilo. Aguarde a conclusão; nenhuma publicação é iniciada.</p>}
          {freeError&&<p role="alert" className="rounded-lg bg-red-500/10 p-3 text-xs text-red-200">{freeError}</p>}
        </div>}
      </section>
      <section aria-label="Criar site personalizado" className="mx-auto max-w-5xl rounded-xl border border-white/10 p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-semibold text-white">{ordered.length===0?'Não encontrou um modelo?':'Comece com uma estrutura pronta'}</p>
            <p className="mt-1 text-xs text-zinc-400">{ordered.length===0?'Não há um modelo compatível. Descreva seu negócio para criar um site personalizado.':'Monte manualmente, sem usar a IA.'}</p>
          </div>
          <button type="button" disabled={customBusy} onClick={()=>{setFreeExpanded(false);void createCustom();}} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-white/20 px-4 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-50">{customBusy?'Criando site…':'Criar site personalizado'}</button>
        </div>
        {customExpanded&&<div className="mt-4 space-y-2">
          <label htmlFor="custom-site-brief" className="text-sm font-medium">Como é o site que você quer?</label>
          <textarea id="custom-site-brief" ref={briefInput} maxLength={300} rows={3} value={customBrief} onChange={e=>setCustomBrief(e.target.value)} className="w-full rounded-xl border border-white/15 bg-[#131315] p-3 text-sm text-white" placeholder="Ex.: Barbearia premium, cores preto e dourado, serviços e agendamento pelo WhatsApp."/>
          <p className="text-xs text-zinc-400">Você pode descrever um estilo de referência, sem copiar o site de outra marca.</p>
          <button type="button" onClick={()=>void createCustom()} disabled={!customBrief.trim()||customBusy} className="min-h-11 rounded-lg bg-white px-4 text-sm font-semibold text-black disabled:opacity-50">Continuar para o editor <span aria-hidden="true">→</span></button>
        </div>}
      </section>
      {customError&&<p role="alert" className="rounded-lg bg-red-500/10 p-3 text-xs text-red-200">{customError}</p>}
      {ownerId&&cloudScope==='account'&&<div className="mx-auto max-w-5xl">
        <button type="button" className="text-xs font-medium text-zinc-400 underline underline-offset-4" onClick={()=>{if(showLegacy){setShowLegacy(false);return;}if(window.confirm('Mostrar rascunhos locais antigos deste navegador? Confirme que pertencem a você antes de importar.'))setShowLegacy(true);}}>{showLegacy?'Ocultar rascunhos antigos':'Importar rascunhos antigos deste navegador'}</button>
        {showLegacy&&<div className="mt-2 space-y-1">
          {VISIBLE_IMPORTED_SITE_TEMPLATES.filter(t=>{try{return Boolean(localStorage.getItem(siteDraftKey(t.id)));}catch{return false;}}).map(t=><button type="button" key={t.id} className="block min-h-10 w-full rounded-md px-2 text-left text-xs text-white hover:bg-white/10" onClick={()=>restoreVersion({templateId:t.id,draft:readSiteDraft(t.id) as SiteDraftVaultRecord['draft']})}>Importar · {t.name}</button>)}
          {listCustomSiteProjects().map(p=><button type="button" key={p.id} className="block min-h-10 w-full rounded-md px-2 text-left text-xs text-white hover:bg-white/10" onClick={()=>restoreVersion({templateId:p.templateId,draft:readSiteDraft(p.templateId,{scope:customDraftScope(p.id),name:p.name}) as SiteDraftVaultRecord['draft'],customProject:{id:p.id,brief:p.brief}})}>Importar · {p.name}</button>)}
          <p className="text-xs text-zinc-400">A importação não apaga o original. Depois, use Salvar na nuvem.</p>
        </div>}
      </div>}
      {ownerId&&<SiteDraftVaultPanel key={ownerId+':'+cloudScope} owner={ownerId} scope={cloudScope} onRestore={restoreVersion}/>}
      {!!customProjects.length&&<details className="rounded-xl border border-white/10 p-3"><summary className="min-h-9 cursor-pointer text-sm font-semibold text-white">Meus rascunhos personalizados ({customProjects.length})</summary><div className="space-y-1">{customProjects.map(project=><button type="button" key={project.id} onClick={()=>openCustom(project)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm text-zinc-200 hover:bg-white/10"><span className="min-w-0"><span className="block truncate font-semibold">{project.name}</span><span className="block truncate text-xs text-zinc-400">{project.brief}</span></span><ArrowRight size={15} className="shrink-0"/></button>)}</div></details>}
      {inChat && savedModel && <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3 text-left text-sm font-semibold text-white hover:border-red-400" onClick={() => { open(savedModel); setEditing(true); }}>Retomar rascunho · {savedModel.name}<Pencil size={16} className="shrink-0 text-red-300"/></button>}
      {activeMatch.kind==='adaptation' && ordered.some(template => activeMatch.templates.includes(template)) && <p role="status" className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-zinc-300"><strong className="text-white">Bases para {activeMatch.target?.toLowerCase()}</strong> · Use a estrutura dos modelos compatíveis e personalize o conteúdo do seu negócio.</p>}

      <div ref={modelSection} className="scroll-mt-3 space-y-3 border-t border-white/10 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="text-xl font-semibold tracking-tight text-white">{segmentContext?"Modelos recomendados":"Escolha um modelo"}</h3><p className="mt-1 text-xs text-zinc-400" role="status">{ordered.length} {ordered.length===1?'modelo encontrado':'modelos encontrados'}</p></div>
          <div className="relative w-full sm:max-w-xs"><Search size={16} className="pointer-events-none absolute left-3 top-3.5 text-zinc-400"/>
          <input ref={searchInput} type="search" aria-label="Buscar sites por nome ou segmento" placeholder="Ex.: restaurante, clínica…" value={query} onChange={e=>{customNavigation.current++;setCategory('');setQuery(e.target.value);setCustomBrief('');setCustomExpanded(false);setCustomError('');}} className="min-h-11 w-full rounded-xl border border-white/15 bg-[#17171a] py-2 pl-9 pr-3 text-sm text-white placeholder:text-zinc-500"/></div>
        </div>
        <div role="group" aria-label="Segmentos populares" className="flex flex-wrap gap-2">
          {[['','Todos'],...Object.entries(SITE_DISCOVERY_GROUPS).map(([id,group])=>[id,group.label]),['barbearia','Barbearias'],['pet','Pets']].map(([value,label])=><button type="button" key={value} aria-pressed={!query&&category===value} onClick={()=>chooseCategory(value)} className={`min-h-10 rounded-full border px-3 text-xs font-medium ${!query&&category===value?'border-white bg-white text-black':'border-white/15 bg-[#17171a] text-zinc-200 hover:border-white/40'}`}>{label}</button>)}
        </div>
        <details className="text-xs text-zinc-400"><summary className="min-h-9 cursor-pointer">Mais filtros</summary>
          <label className="sr-only" htmlFor="imported-site-segment">Filtrar segmento</label>
          <select id="imported-site-segment" className="min-h-11 max-w-full rounded-xl border border-white/15 bg-[#131315] px-3 py-2 text-sm text-white" value={category} onChange={e=>chooseCategory(e.target.value)}>
            <option value="">Todos os segmentos</option><option value="barbearia">Todas as barbearias</option><option value="pet">Todos os negócios pet</option>
            <optgroup label="Segmentos populares">{Object.entries(SITE_DISCOVERY_GROUPS).map(([id,group])=><option key={id} value={id}>{group.label}</option>)}</optgroup>
            <optgroup label="Todos os modelos">{rankSiteModels(VISIBLE_IMPORTED_SITE_TEMPLATES).map(template=><option key={template.id} value={template.id}>{template.name} · {template.label}</option>)}</optgroup>
          </select>
        </details>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(inChat ? ordered.slice(0, visibleCount) : ordered).map((template) => (
          <article key={template.id} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">
            <button type="button" onClick={() => open(template)} aria-label={`Abrir site ${template.name}`} className="group block w-full overflow-hidden bg-white">
              <ModelCover template={template}/>
            </button>
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="sr-only">{template.name}</p>
                <p className="mt-1 text-xs text-zinc-400">{template.label} · {template.pages} {template.pages===1?'página':'páginas'}</p>
              </div>
              <button type="button" aria-label={`Usar modelo ${template.name}`} onClick={() => open(template, true)} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400">Usar modelo <ArrowRight size={13}/></button>
            </div>
            {brief&&<button type="button" aria-label={'Personalizar com IA '+template.name} onClick={()=>open(template,true,true)} className="mx-4 mb-3 flex min-h-11 w-[calc(100%-2rem)] items-center justify-center gap-2 rounded-lg border border-white/15 px-3 text-sm text-zinc-200 hover:bg-white/10"> Personalizar com IA</button>}
          </article>
        ))}
      </div>
      {inChat && ordered.length > visibleCount && <div className="flex justify-center"><button type="button" onClick={() => setVisibleCount(n => n + CHAT_BATCH)} className="min-h-11 rounded-xl border border-white/20 px-5 text-sm font-semibold text-white hover:bg-white/10">Mostrar mais modelos ({ordered.length - visibleCount})</button></div>}
      {!inChat && <Dialog open={!!selected} onOpenChange={(isOpen) => { if (!isOpen) closeModel(); }}>
        {selected && <DialogContent className="z-[150] flex h-[94dvh] w-[96vw] max-w-[1450px] flex-col gap-0 overflow-hidden rounded-2xl border-white/15 bg-[#101012] p-0 text-white [&>button:last-child]:hidden">
          {panel}
        </DialogContent>}
      </Dialog>}
    </section>
  );
}
