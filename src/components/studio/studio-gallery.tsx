
import { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { GALLERY_CATEGORIES, GALLERY_ITEMS, type GalleryCategory, type GalleryItem } from '@/lib/studio-content';

export function StudioGallery() {
  const [category, setCategory] = useState<GalleryCategory>('Todos');
  const [selected, setSelected] = useState<GalleryItem | null>(null);

  const visibleItems =
    category === 'Todos' ? GALLERY_ITEMS : GALLERY_ITEMS.filter((item) => item.categories.includes(category));

  return (
    <section id="galeria" className="scroll-mt-20 px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto max-w-7xl">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E5484D]">Produtos, pessoas e pets</p>
        <h2 className="mt-4 max-w-3xl font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl lg:text-5xl">
          Coloque sua ideia. Os agentes criam a imagem.
        </h2>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-300">
          Seu produto, seu filho ou seu cachorro: com um clique, nossos agentes criam campanhas, retratos e cenas
          memoráveis com direção de arte, cenário e acabamento profissional.
        </p>

        <div role="tablist" aria-label="Filtrar galeria por categoria" className="mt-10 flex flex-wrap gap-2">
          {GALLERY_CATEGORIES.map((item) => {
            const active = item === category;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(item)}
                className={`rounded-full border px-4 py-2 text-sm font-medium transition-all duration-300 ${
                  active
                    ? 'border-transparent bg-white text-[#0A0A0B] shadow-[0_0_24px_-6px_rgba(255,255,255,0.6)]'
                    : 'border-white/15 bg-white/[0.03] text-zinc-300 hover:border-white/35 hover:text-white'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>

        {visibleItems.length > 0 ? (
          <div className="mt-10 columns-1 gap-5 sm:columns-2 lg:columns-3">
            {visibleItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item)}
                className="group relative mb-5 block w-full break-inside-avoid overflow-hidden rounded-3xl border border-white/10 bg-[#111] text-left shadow-[0_24px_50px_-24px_rgba(0,0,0,0.9)] transition-all duration-500 hover:-translate-y-1 hover:border-[#E5484D]/40 hover:shadow-[0_0_60px_-12px_rgba(229,72,77,0.5)]"
              >
                <img
                  src={item.src}
                  alt={item.alt}
                  loading="lazy"
                  className="h-auto w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/85 via-black/30 to-transparent p-5 pt-16 opacity-100 transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100">
                  <span className="text-sm font-medium text-white">{item.title}</span>
                  <Maximize2 className="h-4 w-4 text-white" aria-hidden="true" />
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-10 rounded-3xl border border-dashed border-white/15 bg-white/[0.02] p-10 text-center">
            <p className="text-base text-zinc-300">Ainda não temos referências nesta categoria.</p>
            <p className="mt-2 text-sm text-zinc-500">Novas referências serão adicionadas em breve.</p>
          </div>
        )}
      </div>

      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-4xl border-white/10 bg-[#0B0B0D] p-4 text-white sm:p-6">
          {selected ? (
            <>
              <DialogTitle className="pr-8 font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                {selected.title}
              </DialogTitle>
              <img
                src={selected.src}
                alt={selected.alt}
                className="mx-auto mt-4 max-h-[75vh] w-auto rounded-2xl object-contain"
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
