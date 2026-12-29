import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { SiteEditorBrand } from '@/lib/templates/imported-site-editor';
const ImportedSiteEditor = lazy(() => import('./imported-site-editor').then(m => ({ default: m.ImportedSiteEditor })));
import type { SiteChatEditRequest } from '@/lib/templates/site-chat-edit';
import { ArrowLeft, ArrowRight, ArrowUpRight, Monitor, Pencil, RotateCcw, Smartphone, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { matchSiteCatalog } from '@/lib/templates/site-catalog-match';
import { siteDraftKey } from '@/lib/templates/imported-site-editor';
import { IMPORTED_SITE_TEMPLATES, VISIBLE_IMPORTED_SITE_TEMPLATES, importedSiteUrl, importedSiteSourceUrl, type ImportedSiteTemplate } from '@/lib/templates/imported-site-templates';

type SiteGalleryProps = {
  segmentContext?: string;
  pageHeading?: boolean;
  editorBrand?: SiteEditorBrand;
  /** In-chat mode renders the very same preview/editor inline rather than a modal. */
  inChat?: boolean;
  searchRequest?: { id: number; query: string };
  editRequest?: SiteChatEditRequest;
  onEditReply?: (id: number, message: string) => void;
  onSelectedName?: (name: string) => void;
};
const CHAT_BATCH = 6;
export function ImportedSiteGallery({ segmentContext, pageHeading = false, editorBrand, inChat = false, searchRequest, editRequest, onEditReply, onSelectedName }: SiteGalleryProps) {
  const [selected, setSelected] = useState<ImportedSiteTemplate | null>(null);
  const [mobile, setMobile] = useState(false);
  const [editing, setEditing] = useState(false);
  const [startPublish,setStartPublish]=useState(false);
  useEffect(()=>{if(!pageHeading)return;const id=new URLSearchParams(window.location.search).get('modelo');const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===id);if(model){setSelected(model);setEditing(true);setStartPublish(true);}},[pageHeading]);
  const [revision, setRevision] = useState(0);
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(CHAT_BATCH);
  const inlineHeading = useRef<HTMLHeadingElement>(null);
  const inlinePanel = useRef<HTMLElement>(null);
  const catalogHeading = useRef<HTMLHeadingElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const previousSelection = useRef<ImportedSiteTemplate | null>(null);
  useEffect(() => { onSelectedName?.(selected?.name ?? ''); }, [selected, onSelectedName]);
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
    setSelected(null);
    setEditing(false);
    setCategory('');
    setQuery(searchRequest.query);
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
      ? catalogMatch.templates
      : [...VISIBLE_IMPORTED_SITE_TEMPLATES].sort((a, b) => {
        if (segmentContext && contextualMatch.kind !== 'none') {
          return Number(contextualMatch.templates.includes(b)) - Number(contextualMatch.templates.includes(a));
        }
        return Number("premium" in b) - Number("premium" in a) || Number("collection" in b) - Number("collection" in a);
      });
    return ranked.filter(template => !category || template.id === category || template.segment === category);
  }, [segmentContext, category, query, catalogMatch, contextualMatch]);
  const activeMatch = query.trim() ? catalogMatch : contextualMatch;
  const adaptationTarget = selected && activeMatch.kind === 'adaptation' && activeMatch.templates.includes(selected)
    ? activeMatch.target ?? undefined : undefined;
  const sourceUrl = selected ? importedSiteSourceUrl(selected.id) : null;
  const open = (template: ImportedSiteTemplate, startEditing = false) => {
    setMobile(false);
    setEditing(startEditing);
    setStartPublish(false);
    setRevision(0);
    setSelected(template);
  };
  const closeModel = () => {
    if (editRequest) onEditReply?.(editRequest.id, 'Edição interrompida ao voltar aos modelos.');
    setSelected(null);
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
            <h2 ref={inlineHeading} tabIndex={-1} className="text-lg font-semibold text-white outline-none">{selected.name}</h2>
            <p className="site-chat-panel-description text-xs text-zinc-400">{selected.label} · {editing ? 'Personalize e salve seu site' : 'Prévia interativa'}</p>
          </div>
        ) : (
          <div>
            <DialogTitle className="text-sm font-semibold">{selected.name} · {selected.label}</DialogTitle>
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
      {editing ? <Suspense fallback={<p className="m-auto text-sm text-zinc-400">Carregando editor…</p>}><ImportedSiteEditor key={selected.id} template={selected} brand={editorBrand} adaptationTarget={adaptationTarget} startPublish={startPublish} autoSave={inChat} editRequest={editRequest} onEditReply={onEditReply}/></Suspense> : <div className="flex min-h-0 flex-1 justify-center overflow-hidden bg-[#060608] p-2 sm:p-3">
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
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {pageHeading ? (
            <h1 className="font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-tight text-white sm:text-5xl">Sites com efeitos</h1>
          ) : (
            <h2 ref={catalogHeading} tabIndex={inChat ? -1 : undefined} className="text-xl font-semibold tracking-tight text-white outline-none sm:text-2xl">{inChat ? 'Escolha um modelo de site' : 'Explore sites completos'}</h2>
          )}
          <p className="mt-1 text-sm text-zinc-400">{inChat ? <>{VISIBLE_IMPORTED_SITE_TEMPLATES.length} modelos gratuitos · Hospedagem R$ 10/30 dias</> : <>{VISIBLE_IMPORTED_SITE_TEMPLATES.length} modelos HTML gratuitos para personalizar. Hospede um site por R$ 10,00 a cada 30 dias.</>}</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <input ref={searchInput} type="search" aria-label="Buscar sites por nome ou segmento" placeholder="Ex.: escola, restaurante árabe…" value={query} onChange={e=>{setCategory('');setQuery(e.target.value);}}
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-[#131315] px-3 py-2 text-sm text-white placeholder:text-zinc-500 sm:max-w-64" />
        <label className="sr-only" htmlFor="imported-site-segment">Filtrar segmento</label>
        <select id="imported-site-segment" className="min-h-11 max-w-full rounded-xl border border-white/15 bg-[#131315] px-3 py-2 text-xs text-white" value={category} onChange={(e) => {setQuery('');setCategory(e.target.value);}}>
          <option value="">Todos os segmentos</option>
          <option value="barbearia">Todas as barbearias</option>
          <option value="pet">Todos os negócios pet</option>
          {VISIBLE_IMPORTED_SITE_TEMPLATES.map((template) => <option key={template.id} value={template.id}>{template.label}</option>)}
        </select>
        </div>
      </header>
      {inChat && savedModel && <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3 text-left text-sm font-semibold text-white hover:border-red-400" onClick={() => { open(savedModel); setEditing(true); }}>Retomar rascunho · {savedModel.name}<Pencil size={16} className="shrink-0 text-red-300"/></button>}
      {activeMatch.kind==='adaptation' && ordered.some(template => activeMatch.templates.includes(template)) && <p role="status" className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-zinc-300"><strong className="text-white">Bases para {activeMatch.target?.toLowerCase()}</strong> · Use a estrutura dos modelos compatíveis e personalize o conteúdo do seu negócio.</p>}
      {ordered.length===0 && <p className="rounded-xl border border-white/10 p-5 text-sm text-zinc-400">Nenhum site encontrado{catalogMatch.target ? ' para '+ catalogMatch.target.toLowerCase() : ''}. Ajuste a busca ou o segmento.</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(inChat ? ordered.slice(0, visibleCount) : ordered).map((template) => (
          <article key={template.id} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">
            <button type="button" onClick={() => open(template)} aria-label={`Abrir site ${template.name}`} className="group block w-full overflow-hidden bg-white">
              <div className="relative aspect-[16/11] overflow-hidden">
                <iframe title={`Miniatura de ${template.name}`} src={importedSiteUrl(template.id)} sandbox="allow-scripts" loading="lazy" tabIndex={-1} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 block origin-top-left border-0" style={{width:'312.5%',height:'312.5%',transform:'scale(.32)'}}/>
              </div>
            </button>
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{template.name}</p>
                <p className="mt-1 text-xs text-zinc-400">{template.label} · {template.pages} {template.pages===1?'página':'páginas'}</p>
              </div>
              <button type="button" aria-label={`Usar modelo ${template.name}`} onClick={() => open(template, true)} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400">Usar modelo <ArrowRight size={13}/></button>
            </div>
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
