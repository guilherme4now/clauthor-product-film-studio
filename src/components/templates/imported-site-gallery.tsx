import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { SiteEditorBrand } from '@/lib/templates/imported-site-editor';
const ImportedSiteEditor = lazy(() => import('./imported-site-editor').then(m => ({ default: m.ImportedSiteEditor })));
import { ArrowUpRight, Monitor, Pencil, RotateCcw, Smartphone, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { resolveBrandingSegmentProfile } from '@/lib/branding/segment-intelligence';
import { IMPORTED_SITE_TEMPLATES, VISIBLE_IMPORTED_SITE_TEMPLATES, importedSiteUrl, importedSiteSourceUrl, type ImportedSiteTemplate } from '@/lib/templates/imported-site-templates';

export function ImportedSiteGallery({ segmentContext, pageHeading = false, editorBrand }: { segmentContext?: string; pageHeading?: boolean; editorBrand?: SiteEditorBrand }) {
  const [selected, setSelected] = useState<ImportedSiteTemplate | null>(null);
  const [mobile, setMobile] = useState(false);
  const [editing, setEditing] = useState(false);
  const [startPublish,setStartPublish]=useState(false);
  useEffect(()=>{if(!pageHeading)return;const id=new URLSearchParams(window.location.search).get('modelo');const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===id);if(model){setSelected(model);setEditing(true);setStartPublish(true);}},[pageHeading]);
  const [revision, setRevision] = useState(0);
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const ordered = useMemo(() => {
    const segment = segmentContext ? resolveBrandingSegmentProfile(segmentContext).id : null;
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    const search = normalize(query);
    return [...VISIBLE_IMPORTED_SITE_TEMPLATES]
      .sort((a, b) => segment ? Number(b.segment === segment) - Number(a.segment === segment) : Number("collection" in b) - Number("collection" in a))
      .filter((template) => (!category || template.id === category || template.segment === category) && (!search || normalize(template.name+' '+template.label).includes(search)));
  }, [segmentContext, category, query]);
  const sourceUrl = selected ? importedSiteSourceUrl(selected.id) : null;
  const open = (template: ImportedSiteTemplate) => {
    setMobile(false);
    setEditing(false);
    setStartPublish(false);
    setRevision(0);
    setSelected(template);
  };
  return (
    <section aria-label="Sites importados" className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {pageHeading ? (
            <h1 className="font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-tight text-white sm:text-5xl">Sites com efeitos</h1>
          ) : (
            <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">Explore sites completos</h2>
          )}
          <p className="mt-2 text-sm text-zinc-400">{VISIBLE_IMPORTED_SITE_TEMPLATES.length} modelos HTML gratuitos para personalizar. Hospede um site por R$ 10,00 a cada 30 dias.</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <input type="search" aria-label="Buscar sites por nome ou segmento" placeholder="Buscar sites…" value={query} onChange={e=>setQuery(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#131315] px-3 py-2 text-sm text-white placeholder:text-zinc-500 sm:max-w-48" />
        <label className="sr-only" htmlFor="imported-site-segment">Filtrar segmento</label>
        <select id="imported-site-segment" className="max-w-full rounded-xl border border-white/15 bg-[#131315] px-3 py-2 text-xs text-white" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Todos os segmentos</option>
          <option value="barbearia">Todas as barbearias</option>
          <option value="pet">Todos os negócios pet</option>
          {VISIBLE_IMPORTED_SITE_TEMPLATES.map((template) => <option key={template.id} value={template.id}>{template.label}</option>)}
        </select>
        </div>
      </header>
      {ordered.length===0 && <p className="rounded-xl border border-white/10 p-5 text-sm text-zinc-400">Nenhum site encontrado. Ajuste a busca ou o segmento.</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {ordered.map((template) => (
          <article key={template.id} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">
            <button type="button" onClick={() => open(template)} aria-label={`Abrir site ${template.name}`} className="group block w-full overflow-hidden bg-white">
              <div className="relative aspect-[16/11] overflow-hidden">
                <iframe title={`Miniatura de ${template.name}`} src={importedSiteUrl(template.id)} sandbox="allow-scripts" loading="lazy" tabIndex={-1} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 block origin-top-left border-0" style={{width:'312.5%',height:'312.5%',transform:'scale(.32)'}}/>
              </div>
            </button>
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{template.name}</p>
                <p className="mt-1 text-xs text-zinc-400">{template.label} · {template.pages} páginas</p>
              </div>
              <button type="button" onClick={() => open(template)} className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3 py-2 text-xs text-white hover:bg-white/10">Ver site <ArrowUpRight size={13}/></button>
            </div>
          </article>
        ))}
      </div>
      <Dialog open={!!selected} onOpenChange={(isOpen) => { if (!isOpen) setSelected(null); }}>
        {selected && (
          <DialogContent className="z-[150] flex h-[94dvh] w-[96vw] max-w-[1450px] flex-col gap-0 overflow-hidden rounded-2xl border-white/15 bg-[#101012] p-0 text-white [&>button:last-child]:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
              <div>
                <DialogTitle className="text-sm font-semibold">{selected.name} · {selected.label}</DialogTitle>
                <DialogDescription className="mt-0.5 text-[11px] text-zinc-400">HTML gratuito · licença MIT · {editing ? "Personalize o modelo e baixe os arquivos." : "Demonstração com dados ilustrativos."}</DialogDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setEditing(true)} disabled={editing} className="inline-flex items-center gap-1.5 rounded-full bg-[#e5484d] px-3 py-2 text-xs font-semibold text-white disabled:opacity-70"><Pencil size={13}/> Personalizar este site</button>
                {!editing && <>
                <div className="flex rounded-full bg-white/[0.07] p-0.5">
                  <button type="button" aria-label="Desktop" aria-pressed={!mobile} onClick={() => setMobile(false)} className={`rounded-full px-3 py-2 ${!mobile?'bg-white text-black':'text-white/70'}`}><Monitor size={15}/></button>
                  <button type="button" aria-label="Celular" aria-pressed={mobile} onClick={() => setMobile(true)} className={`rounded-full px-3 py-2 ${mobile?'bg-white text-black':'text-white/70'}`}><Smartphone size={15}/></button>
                </div>
                {sourceUrl && <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-2 text-xs hover:bg-white/10">Código HTML <ArrowUpRight size={13}/></a>}
                <button type="button" aria-label="Voltar ao início do site" onClick={() => setRevision((r) => r + 1)} className="rounded-full border border-white/15 p-2"><RotateCcw size={15}/></button>
                </>}
                <button type="button" onClick={() => setSelected(null)} aria-label="Fechar prévia" className="rounded-full bg-white/10 p-2 hover:bg-white/20"><X size={15}/></button>
              </div>
            </div>
            {editing ? <Suspense fallback={<p className="m-auto text-sm text-zinc-400">Carregando editor…</p>}><ImportedSiteEditor key={selected.id} template={selected} brand={editorBrand} startPublish={startPublish}/></Suspense> : <div className="flex min-h-0 flex-1 justify-center overflow-hidden bg-[#060608] p-2 sm:p-3">
              <iframe key={`${selected.id}-${revision}`} title={`Site original ${selected.name}`} src={importedSiteUrl(selected.id)} sandbox="allow-scripts" referrerPolicy="no-referrer" className="h-full max-w-full rounded-xl border-0 bg-white" style={{width:mobile?'390px':'100%'}}/>
            </div>}
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
