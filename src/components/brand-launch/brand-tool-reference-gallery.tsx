import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { listPublishedBrandingCatalogFn } from '@/lib/branding/admin-branding-catalog.functions';
import { BRAND_IDENTITY_BOARD_COLLECTIONS, BUILTIN_BRANDING_COLLECTIONS } from '@/lib/branding/admin-branding-catalog';
import { selectBrandToolReferences } from '@/lib/branding/brand-tool-references';
import { BRAND_MOCKUP_BOARDS } from '@/lib/brand-launch/mockup-boards';

export function BrandToolReferenceGallery({ tool, compact = true, customOnly = false }: {
  tool: 'logo' | 'mockups'; compact?: boolean; customOnly?: boolean;
}) {
  const load = useServerFn(listPublishedBrandingCatalogFn);
  const [attempt, setAttempt] = useState(0);
  const [catalog, setCatalog] = useState<typeof BUILTIN_BRANDING_COLLECTIONS | null>(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    void load({ data: { surface: 'branding' } }).then(result => {
      if (active) setCatalog(result);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [load, attempt]);
  const entries = selectBrandToolReferences(catalog ?? (tool === 'logo' ? BUILTIN_BRANDING_COLLECTIONS : BRAND_IDENTITY_BOARD_COLLECTIONS), tool);
  const items = customOnly ? entries.filter(item => item.custom) : [
    ...entries,
    ...(tool === 'mockups' ? BRAND_MOCKUP_BOARDS.map(board => ({ id: board.id, title: board.title, src: board.templateSrc, custom: false, identityBoard: true })) : []),
  ];
  const visible = compact && !expanded ? items.slice(0, 4) : items;
  if (customOnly && !items.length && catalog && !failed) return null;
  return <section aria-label={tool === 'logo' ? 'Galeria de logos' : 'Referências de mockups'} className="w-full min-w-0 space-y-3 text-left">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-white">{customOnly ? 'Referências publicadas no acervo' : tool === 'logo' ? 'Referências de logos e identidades' : 'Referências de mockups'}</h3>
      {compact && items.length > 4 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(v => !v)} className="min-h-11 rounded-lg px-2 text-xs font-medium text-white/80 hover:text-white">{expanded ? 'Mostrar menos' : `Ver todas (${items.length})`}</button>}
    </div>
    {!catalog && !failed && <p role="status" className="text-xs text-white/60">Carregando acervo publicado…</p>}
    {failed && <p role="status" className="text-xs text-white/75">Acervo publicado indisponível. {customOnly ? '' : 'Mostrando exemplos locais. '}<button type="button" className="min-h-11 underline" onClick={() => setAttempt(v => v + 1)}>Recarregar</button></p>}
    {!!visible.length && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {visible.map(item => <figure key={item.id} className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.035]">
        <img src={item.src} alt={item.title} loading="lazy" decoding="async" className="aspect-square w-full bg-black/25 object-contain" />
        <figcaption className="p-2 text-xs leading-snug text-white/85">{item.title}{item.custom && <span className="mt-1 block text-[11px] text-white/60">Acervo publicado</span>}</figcaption>
      </figure>)}
    </div>}
  </section>;
}
