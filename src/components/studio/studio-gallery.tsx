import { useEffect, useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowUpRight, Check, Maximize2, Plus } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { IconContactSheet, IconPetMark } from '@/components/studio/studio-icons';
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
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState<number>(12);

  const togglePick = (sceneId: string) => {
    setPickedIds((prev) => {
      if (prev.includes(sceneId)) return prev.filter((id) => id !== sceneId);
      if (prev.length >= 15) return prev;
      return [...prev, sceneId];
    });
  };

  const persistPickedScenes = () => {
    if (typeof window === 'undefined' || pickedIds.length === 0) return;
    try {
      window.sessionStorage.setItem('clauthor_preselected_scenes', JSON.stringify(pickedIds));
    } catch {
      // ignore storage errors
    }
  };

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
        if (scene.subjectType === 'familia') continue;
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

  const displayedItems = useMemo(
    () => visibleItems.slice(0, visibleCount),
    [visibleItems, visibleCount],
  );

  const activeAlbum = albums.find((a) => a.id === selectedAlbumId) ?? null;

  return (
    <section id="galeria" className="scroll-mt-20 px-5 py-20 sm:px-8 lg:py-28">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
              Cenários de Natal prontos
            </p>
            <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-[#F5F5F7] sm:text-4xl lg:text-[2.75rem]">
              Escolha os cenários que quiser. Substitua sua foto em minutos.
            </h2>
          </div>
          <p className="max-w-md text-[15px] leading-relaxed text-zinc-400">
            Toque em <strong>Selecionar</strong> nos seus cenários favoritos (até 15) para já levar sua seleção pronta
            para o Estúdio — preservando rótulo, textura, iluminação e identidade real.
          </p>
        </div>

        {/* Album filter tabs — synced live with Admin */}
        <div
          role="tablist"
          aria-label="Filtrar galeria por álbum"
          className="mt-10 flex flex-wrap items-center gap-2 border-b border-white/[0.08] pb-6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedAlbumId === 'all'}
            onClick={() => {
              setSelectedAlbumId('all');
              setVisibleCount(12);
            }}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-medium transition-all duration-200 ${
              selectedAlbumId === 'all'
                ? 'border-white bg-white text-[#070708]'
                : 'border-white/10 bg-transparent text-zinc-400 hover:border-white/25 hover:text-white'
            }`}
          >
            <span>Todos</span>
            <span className="text-[11px] opacity-65">{allScenes.length}</span>
          </button>
          {albums.map((album) => {
            const active = album.id === selectedAlbumId;
            const visibleAlbumCount = allScenes.filter((s) => s.albumId === album.id).length;
            return (
              <button
                key={album.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedAlbumId(album.id);
                  setVisibleCount(12);
                }}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-medium transition-all duration-200 ${
                  active
                    ? 'border-white bg-white text-[#070708]'
                    : 'border-white/10 bg-transparent text-zinc-400 hover:border-white/25 hover:text-white'
                }`}
              >
                {album.subjectType === 'pet' ? (
                  <IconPetMark size={14} strokeWidth={1.5} />
                ) : (
                  <IconContactSheet size={13} strokeWidth={1.5} />
                )}
                <span>{album.title}</span>
                <span className="text-[11px] opacity-65">{visibleAlbumCount}</span>
              </button>
            );
          })}
        </div>

        {/* Active album action bar */}
        {activeAlbum && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0D0D10] px-5 py-4">
            <div>
              <div className="flex items-center gap-2.5">
                <strong className="text-sm font-semibold text-white">{activeAlbum.title}</strong>
                {activeAlbum.badge && (
                  <span className="rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-300">
                    {activeAlbum.badge}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-zinc-400">{activeAlbum.subtitle}</p>
            </div>
            <Link
              href={`/space?view=studio&album=${activeAlbum.id}`}
              onClick={persistPickedScenes}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#070708] transition-colors hover:bg-zinc-200"
            >
              {activeAlbum.subjectType === 'pet' ? 'Usar com meu gato ou cachorro' : 'Usar este álbum no chat'}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}

        {displayedItems.length > 0 ? (
          <>
            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {displayedItems.map((item) => {
                const isPicked = pickedIds.includes(item.id);
                return (
                  <div
                    key={`${item.albumId}-${item.id}`}
                    className={`group relative overflow-hidden rounded-2xl border bg-[#0E0E10] transition-all duration-300 ${
                      isPicked ? 'border-[#E5484D] ring-2 ring-[#E5484D]/40' : 'border-white/[0.08] hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelected(item)}
                      className="block aspect-[4/5] w-full text-left"
                    >
                      <img
                        src={item.src}
                        alt={item.alt}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full bg-zinc-900 object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                      />
                    </button>
                    <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/12 bg-[#070708]/75 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-200 backdrop-blur-md">
                      {item.subjectType === 'pet' ? 'Gato & Cachorro' : item.albumTheme}
                    </span>
                    <button
                      type="button"
                      onClick={() => togglePick(item.id)}
                      aria-pressed={isPicked}
                      className={`absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur-md transition-all ${
                        isPicked
                          ? 'border-[#E5484D] bg-[#E5484D] text-white shadow-lg'
                          : 'border-white/20 bg-[#070708]/80 text-white hover:border-white/50'
                      }`}
                    >
                      {isPicked ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                      {isPicked ? 'Escolhida' : 'Selecionar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelected(item)}
                      className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/85 via-black/35 to-transparent p-5 pt-16 text-left opacity-100 transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <span className="text-sm font-medium text-white">{item.title}</span>
                      <Maximize2 className="h-4 w-4 text-zinc-200" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>

            {visibleCount < visibleItems.length && (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 12)}
                  className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.04] px-6 py-3 text-sm font-semibold text-white transition-all hover:border-white/40 hover:bg-white/[0.08]"
                >
                  Ver mais cenários ({visibleItems.length - visibleCount} restantes)
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="mt-10 rounded-2xl border border-dashed border-white/12 bg-white/[0.02] p-10 text-center">
            <p className="text-sm text-zinc-300">Ainda não temos referências neste álbum.</p>
            <p className="mt-1.5 text-xs text-zinc-500">Novas referências podem ser publicadas pelo painel Admin.</p>
          </div>
        )}

        {/* Sticky selection bar — cleared from floating Chat IA widget on desktop & mobile */}
        {pickedIds.length > 0 && (
          <div className="sticky bottom-20 sm:bottom-6 z-30 mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#0A0A0E]/95 px-4 py-3.5 sm:pr-56 shadow-2xl backdrop-blur-xl">
            <div className="text-xs sm:text-sm text-zinc-200">
              <strong className="text-white">{pickedIds.length}/15</strong>{' '}
              {pickedIds.length === 1 ? 'cenário escolhido' : 'cenários escolhidos'} para o seu álbum
            </div>
            <div className="flex w-full sm:w-auto items-center gap-2">
              <button
                type="button"
                onClick={() => setPickedIds([])}
                className="rounded-full border border-white/15 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-white/35 hover:text-white"
              >
                Limpar
              </button>
              <Link
                href={`/space?view=studio${activeAlbum ? `&album=${activeAlbum.id}` : ''}`}
                onClick={persistPickedScenes}
                className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-full bg-[#E5484D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#d13b40]"
              >
                Criar álbum com {pickedIds.length} {pickedIds.length === 1 ? 'cena' : 'cenas'}
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </div>

      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-4xl border-white/10 bg-[#0A0A0C] p-4 text-white sm:p-6">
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
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#070708] transition-colors hover:bg-zinc-200"
                >
                  {selected.subjectType === 'pet' ? 'Criar com meu pet' : 'Criar neste cenário'}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              <img
                src={selected.src}
                alt={selected.alt}
                className="mx-auto mt-4 max-h-[70vh] w-auto rounded-xl border border-white/[0.08] object-contain"
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
