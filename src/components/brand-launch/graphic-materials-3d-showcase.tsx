import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Eye, Loader2, Sparkles, Wand2, X } from 'lucide-react';
import {
  GRAPHIC_MATERIALS_3D_SHOWCASE,
  GRAPHIC_MATERIAL_CATEGORY_LABELS,
  LOGO_REFERENCE_SHOWCASE,
  type GraphicMaterialCategory,
  type GraphicMaterialShowcaseItem,
  type LogoReferenceShowcaseItem,
} from '@/lib/brand-launch/graphic-materials-showcase';

export function GraphicMaterials3DShowcase({
  brandName,
  generatedByItemId = {},
  generatingItemId = null,
  onGenerateWithBrand,
  compact = false,
}: {
  brandName?: string;
  generatedByItemId?: Record<string, string>;
  generatingItemId?: string | null;
  onGenerateWithBrand?: (item: GraphicMaterialShowcaseItem) => void;
  compact?: boolean;
}) {
  const [category, setCategory] = useState<'all' | GraphicMaterialCategory>('all');
  const [showRefByItem, setShowRefByItem] = useState<Record<string, boolean>>({});
  const [lightbox, setLightbox] = useState<{ title: string; subtitle: string; url: string } | null>(null);

  const items = compact
    ? GRAPHIC_MATERIALS_3D_SHOWCASE.slice(0, 6)
    : category === 'all'
      ? GRAPHIC_MATERIALS_3D_SHOWCASE
      : GRAPHIC_MATERIALS_3D_SHOWCASE.filter((i) => i.category === category);

  return (
    <div className="space-y-4 rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/[0.08]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium tracking-wide text-emerald-300/90">
            Referências 3D de Estúdio · Biblioteca Oficial Clauthor
          </p>
          <h3 className="mt-0.5 text-[15.5px] font-semibold tracking-[-0.015em] text-white">
            {compact
              ? 'Materiais Gráficos 3D de Referência (Cartão, Copo Stanley, Caneca, Mochila, Boné e mais)'
              : `Galeria 3D de Materiais Gráficos (${GRAPHIC_MATERIALS_3D_SHOWCASE.length} referências)`}
          </h3>
          <p className="mt-0.5 text-[11.5px] text-white/55">
            {brandName && onGenerateWithBrand
              ? `Exemplos em 3D de alta qualidade prontos como referência visual. Clique em qualquer material para gerar com a logo e as cores de ${brandName} via Nano Banana.`
              : 'Cartão de visita, copo térmico estilo Stanley, caneca, mochila, boné, embalagem, papelaria e fachada — prontos como referência visual para a sua marca.'}
          </p>
        </div>
        {!compact && (
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'brindes', 'papelaria', 'vestuario', 'embalagem'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  category === cat
                    ? 'bg-white text-[#0A0A0C] font-semibold'
                    : 'bg-white/[0.05] text-white/70 ring-1 ring-white/[0.08] hover:bg-white/[0.1] hover:text-white'
                }`}
              >
                {GRAPHIC_MATERIAL_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={`grid gap-3 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
        {items.map((item) => {
          const customUrl = generatedByItemId[item.id];
          const showingRef = Boolean(showRefByItem[item.id]);
          const activeUrl = customUrl && !showingRef ? customUrl : item.imageUrl;
          const isGenerating = generatingItemId === item.id;

          return (
            <div
              key={item.id}
              className="group flex flex-col justify-between overflow-hidden rounded-[20px] bg-black/35 ring-1 ring-white/[0.08] transition hover:ring-white/[0.18]"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0E0F13]">
                <span
                  className={`absolute left-2.5 top-2.5 z-10 rounded-full px-2.5 py-0.5 text-[10px] font-medium backdrop-blur-md ${
                    customUrl && !showingRef
                      ? 'bg-emerald-500/85 text-white'
                      : 'bg-black/65 text-white/90 ring-1 ring-white/15'
                  }`}
                >
                  {customUrl && !showingRef ? `Sua marca · Nano Banana` : item.badge}
                </span>
                <button
                  type="button"
                  onClick={() => setLightbox({ title: item.title, subtitle: item.subtitle, url: activeUrl })}
                  aria-label={`Ampliar ${item.title}`}
                  className="absolute right-2.5 top-2.5 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white/80 opacity-85 backdrop-blur-md transition hover:bg-black/85 hover:text-white"
                >
                  <Eye size={13} />
                </button>
                <img
                  src={activeUrl}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                />
                {isGenerating && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-black/70 px-4 text-center backdrop-blur-sm">
                    <Loader2 size={20} className="animate-spin text-emerald-400" />
                    <span className="text-[11px] font-medium text-white">
                      Aplicando {brandName ?? 'sua marca'} em 3D via Nano Banana…
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
                <div>
                  <strong className="block text-[12.5px] font-semibold text-white">{item.title}</strong>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-white/55">{item.subtitle}</p>
                </div>

                {onGenerateWithBrand && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      disabled={generatingItemId !== null}
                      onClick={() => onGenerateWithBrand(item)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-[#0A0A0C] transition hover:bg-white/90 disabled:opacity-45"
                    >
                      {isGenerating ? <Loader2 size={11} className="animate-spin" /> : <Wand2 size={11} />}
                      {customUrl ? 'Regerar 3D' : 'Personalizar com minha marca'}
                    </button>
                    {customUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowRefByItem((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                          className="rounded-full bg-white/[0.08] px-2.5 py-1.5 text-[10.5px] font-medium text-white/80 hover:bg-white/[0.15]"
                        >
                          {showingRef ? 'Ver minha marca' : 'Ver ref.'}
                        </button>
                        <a
                          href={customUrl}
                          download={`${item.id}-${(brandName ?? 'marca').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`}
                          aria-label={`Baixar ${item.title}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.08] text-white/85 hover:bg-white/[0.15]"
                        >
                          <Download size={12} />
                        </a>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {lightbox && typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label={lightbox.title}
            onClick={() => setLightbox(null)}
          >
            <div
              className="relative w-full max-w-3xl overflow-hidden rounded-[26px] bg-[#101016] text-white shadow-2xl ring-1 ring-white/15"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
                <div>
                  <h4 className="text-sm font-semibold text-white">{lightbox.title}</h4>
                  <p className="text-[11px] text-white/55">{lightbox.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  aria-label="Fechar pré-visualização"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-white/80 hover:bg-white/15"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="flex max-h-[75dvh] items-center justify-center bg-black/60 p-4">
                <img
                  src={lightbox.url}
                  alt={lightbox.title}
                  className="max-h-[70dvh] w-auto rounded-2xl object-contain"
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export function LogoReferencesShowcase({
  onSelectDirection,
  compact = false,
}: {
  onSelectDirection?: (item: LogoReferenceShowcaseItem) => void;
  compact?: boolean;
}) {
  return (
    <div className="space-y-3 rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/[0.08]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium tracking-wide text-emerald-300/90">
            Referências de Logos · Qualidade de Estúdio
          </p>
          <h3 className="mt-0.5 text-[15px] font-semibold tracking-[-0.015em] text-white">
            Exemplos de Direção Visual para Logos (3D, Editorial & Minimalista)
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[10.5px] font-medium text-white/75 ring-1 ring-white/10">
          <Sparkles size={11} className="text-emerald-300" />
          Referência oficial Clauthor
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {LOGO_REFERENCE_SHOWCASE.map((item) => (
          <div
            key={item.id}
            className="group flex flex-col justify-between overflow-hidden rounded-[20px] bg-black/35 ring-1 ring-white/[0.08] transition hover:ring-white/[0.18]"
          >
            <div className={`relative w-full overflow-hidden bg-[#0E0F13] ${compact ? 'aspect-[4/3]' : 'aspect-square'}`}>
              <span className="absolute left-2.5 top-2.5 z-10 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-md ring-1 ring-white/15">
                {item.styleTag}
              </span>
              <img
                src={item.imageUrl}
                alt={item.title}
                loading="lazy"
                className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
              />
            </div>
            <div className="flex flex-1 flex-col justify-between gap-2 p-3.5">
              <div>
                <strong className="block text-[12.5px] font-semibold text-white">{item.title}</strong>
                <p className="mt-0.5 text-[11px] leading-relaxed text-white/55">{item.subtitle}</p>
                {!compact && <p className="mt-1.5 text-[10.5px] text-white/45">{item.notes}</p>}
              </div>
              {onSelectDirection && (
                <button
                  type="button"
                  onClick={() => onSelectDirection(item)}
                  className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-white/90 ring-1 ring-white/12 transition hover:bg-white/[0.15]"
                >
                  <Sparkles size={11} />
                  Explorar este estilo (Logo 2 Fases)
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
