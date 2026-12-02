import { useEffect, useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowUpRight, Maximize2, PawPrint, Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import Link from '@/lib/next-compat/link';
import {
  BUILTIN_STUDIO_ALBUMS,
  filterPublishedAlbums,
  type StudioAlbum,
  type StudioAlbumScene,
} from '@/lib/studio/albums-catalog';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';

type DisplayScene = StudioAlbumScene & {
  albumId: string;
  albumTitle: string;
  albumTheme: string;
};

export function StudioGallery() {
  const fetchPublished = useServerFn(getPublishedStudioAlbums);
  const [albums, setAlbums] = useState<StudioAlbum[]>(() =>
    filterPublishedAlbums(BUILTIN_STUDIO_ALBUMS, 'estudio'),
  );
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>('all');
  const [selected, setSelected] = useState<DisplayScene | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublished({ data: { surface: 'estudio' } })
      .then((res) => {
        if (active && res.ok && res.albums.length > 0) {
          setAlbums(res.albums);
        }
      })
      .catch(() => {
        // Keep built-in fallback albums if server call fails offline
      });
    return () => {
      active = false;
    };
  }, [fetchPublished]);

  const allScenes: DisplayScene[] = useMemo(() => {
    const seen = new Set<string>();
    const list: DisplayScene[] = [];
    for (const album of albums) {
      for (const scene of album.scenes) {
        const key = scene.storagePath || scene.src;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          ...scene,
          albumId: album.id,
          albumTitle: album.title,
          albumTheme: album.theme,
        });
      }
    }
    return list;
  }, [albums]);

  const visibleItems = useMemo(() => {
    if (selectedAlbumId === 'all') return allScenes;
    return allScenes.filter((scene) => scene.albumId === selectedAlbumId);
  }, [allScenes, selectedAlbumId]);

  const activeAlbum = albums.find((a) => a.id === selectedAlbumId) ?? null;

  return (
    <section id="galeria" className="scroll-mt-20 px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto max-w-7xl">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E5484D]">
          Álbuns prontos · Pets, produtos e campanhas
        </p>
        <h2 className="mt-4 max-w-3xl font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl lg:text-5xl">
          Coloque sua ideia. Os agentes criam a imagem.
        </h2>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-300">
          Seu gato, seu cachorro, seu produto ou sua família: escolha um álbum pronto abaixo e substitua com 1 clique
          preservando cada detalhe real, iluminação e acabamento de estúdio.
        </p>

        {/* Album Tabs — synced live with Admin */}
        <div role="tablist" aria-label="Filtrar galeria por álbum" className="mt-10 flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={selectedAlbumId === 'all'}
            onClick={() => setSelectedAlbumId('all')}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-all duration-300 ${
              selectedAlbumId === 'all'
                ? 'border-transparent bg-white text-[#0A0A0B] shadow-[0_0_24px_-6px_rgba(255,255,255,0.6)]'
                : 'border-white/15 bg-white/[0.03] text-zinc-300 hover:border-white/35 hover:text-white'
            }`}
          >
            Todos ({allScenes.length})
          </button>
          {albums.map((album) => {
            const active = album.id === selectedAlbumId;
            return (
              <button
                key={album.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedAlbumId(album.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-all duration-300 ${
                  active
                    ? 'border-transparent bg-white text-[#0A0A0B] shadow-[0_0_24px_-6px_rgba(255,255,255,0.6)]'
                    : 'border-white/15 bg-white/[0.03] text-zinc-300 hover:border-white/35 hover:text-white'
                }`}
              >
                {album.subjectType === 'pet' ? (
                  <PawPrint className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{album.title}</span>
                <span className="text-xs opacity-70">{album.scenes.length}</span>
              </button>
            );
          })}
        </div>

        {/* Active album highlight banner */}
        {activeAlbum && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4">
            <div>
              <div className="flex items-center gap-2">
                <strong className="text-sm font-semibold text-white">{activeAlbum.title}</strong>
                {activeAlbum.badge && (
                  <span className="rounded-full border border-[#E5484D]/35 bg-[#E5484D]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FCA5A5]">
                    {activeAlbum.badge}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-zinc-400">{activeAlbum.subtitle}</p>
            </div>
            <Link
              href={`/space?view=studio&album=${activeAlbum.id}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0B] transition-opacity hover:opacity-90"
            >
              {activeAlbum.subjectType === 'pet' ? 'Usar com meu gato ou cachorro' : 'Usar este álbum no Chat'}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}

        {visibleItems.length > 0 ? (
          <div className="mt-10 columns-1 gap-5 sm:columns-2 lg:columns-3">
            {visibleItems.map((item) => (
              <button
                key={`${item.albumId}-${item.id}`}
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
                <span className="absolute left-3.5 top-3.5 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-200 backdrop-blur-md">
                  {item.subjectType === 'pet' ? 'Gato & Cachorro' : item.albumTheme}
                </span>
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/85 via-black/30 to-transparent p-5 pt-16 opacity-100 transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100">
                  <span className="text-sm font-medium text-white">{item.title}</span>
                  <Maximize2 className="h-4 w-4 text-white" aria-hidden="true" />
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-10 rounded-3xl border border-dashed border-white/15 bg-white/[0.02] p-10 text-center">
            <p className="text-base text-zinc-300">Ainda não temos referências neste álbum.</p>
            <p className="mt-2 text-sm text-zinc-500">Novas referências podem ser publicadas pelo painel Admin.</p>
          </div>
        )}
      </div>

      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-4xl border-white/10 bg-[#0B0B0D] p-4 text-white sm:p-6">
          {selected ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
                <div>
                  <DialogTitle className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                    {selected.title}
                  </DialogTitle>
                  <p className="mt-1 text-xs text-zinc-400">
                    {selected.albumTitle}
                    {selected.subjectType === 'pet' ? ' · Prompt pronto para substituir por gato ou cachorro' : ''}
                  </p>
                </div>
                <Link
                  href={`/space?view=studio&album=${selected.albumId}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E5484D] to-[#DC2626] px-4 py-2 text-xs font-semibold text-white"
                >
                  {selected.subjectType === 'pet' ? 'Criar com meu pet' : 'Criar neste cenário'}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              <img
                src={selected.src}
                alt={selected.alt}
                className="mx-auto mt-4 max-h-[70vh] w-auto rounded-2xl object-contain"
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
