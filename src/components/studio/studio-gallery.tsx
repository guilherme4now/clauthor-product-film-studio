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

const INITIAL_VISIBLE_SCENES = 12;
const DEFAULT_ESTUDIO_ALBUMS = filterPublishedAlbums(BUILTIN_STUDIO_ALBUMS, 'estudio');

function buildScenesByAlbum(albums: StudioAlbum[]): Map<string, DisplayScene[]> {
  const map = new Map<string, DisplayScene[]>();
  for (const album of albums) {
    const seenInAlbum = new Set<string>();
    const list: DisplayScene[] = [];
    for (const scene of album.scenes) {
      const key = scene.storagePath || scene.src;
      if (seenInAlbum.has(key)) continue;
      seenInAlbum.add(key);
      list.push({
        ...scene,
        albumId: album.id,
        albumTitle: album.title,
        albumTheme: album.theme,
      });
    }
    map.set(album.id, list);
  }
  return map;
}

function buildAllScenes(
  albums: StudioAlbum[],
  scenesByAlbumId: Map<string, DisplayScene[]>,
): DisplayScene[] {
  const seen = new Set<string>();
  const customList: DisplayScene[] = [];
  const builtInList: DisplayScene[] = [];
  for (const album of albums) {
    for (const scene of scenesByAlbumId.get(album.id) ?? []) {
      const key = scene.storagePath || scene.src;
      if (seen.has(key)) continue;
      seen.add(key);
      if (scene.isBuiltIn === false || Boolean(scene.storagePath)) {
        customList.push(scene);
      } else {
        builtInList.push(scene);
      }
    }
  }
  return [...customList, ...builtInList];
}

const DEFAULT_SCENES_BY_ALBUM = buildScenesByAlbum(DEFAULT_ESTUDIO_ALBUMS);
const DEFAULT_ALL_SCENES = buildAllScenes(DEFAULT_ESTUDIO_ALBUMS, DEFAULT_SCENES_BY_ALBUM);

export function StudioGallery() {
  const fetchPublished = useServerFn(getPublishedStudioAlbums);
  const [albums, setAlbums] = useState<StudioAlbum[]>(DEFAULT_ESTUDIO_ALBUMS);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>('all');
  const [selected, setSelected] = useState<DisplayScene | null>(null);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_SCENES);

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

  const scenesByAlbumId = useMemo(
    () => (albums === DEFAULT_ESTUDIO_ALBUMS ? DEFAULT_SCENES_BY_ALBUM : buildScenesByAlbum(albums)),
    [albums],
  );

  const allScenes: DisplayScene[] = useMemo(
    () =>
      albums === DEFAULT_ESTUDIO_ALBUMS
        ? DEFAULT_ALL_SCENES
        : buildAllScenes(albums, scenesByAlbumId),
    [albums, scenesByAlbumId],
  );

  const visibleItems = useMemo(() => {
    if (selectedAlbumId === 'all') return allScenes;
    return scenesByAlbumId.get(selectedAlbumId) ?? [];
  }, [allScenes, scenesByAlbumId, selectedAlbumId]);

  const displayedItems = useMemo(
    () => visibleItems.slice(0, visibleCount),
    [visibleItems, visibleCount],
  );

  const activeAlbum = albums.find((a) => a.id === selectedAlbumId) ?? null;

  return (
    <section id="galeria" className="scroll-mt-20 border-t border-[#E7E5DF] bg-white px-4 py-20 text-[#111111] sm:px-8 lg:py-28">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#71717A]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
              Galeria editorial 2K
            </p>
            <h2 className="mt-3 font-[family-name:var(--font-sora)] text-2xl font-semibold leading-[1.1] tracking-[-0.035em] text-[#111111] sm:text-4xl lg:text-[2.75rem]">
              Toque nas fotos para montar seu álbum personalizado.
            </h2>
          </div>
          <p className="max-w-md text-[14px] leading-relaxed text-[#52525B] sm:text-[15px]">
            Escolha até <strong className="font-semibold text-[#111111]">15 cenários</strong> direto aqui — cada toque seleciona na hora.
            Clique no ícone de ampliar para ver qualquer foto em tela cheia.
          </p>
        </div>

        {/* Album filter tabs — synced live with Admin */}
        <div
          role="tablist"
          aria-label="Filtrar galeria por álbum"
          className="mt-8 flex flex-wrap items-center gap-2 border-b border-[#E7E5DF] pb-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedAlbumId === 'all'}
            onClick={() => {
              setSelectedAlbumId('all');
              setVisibleCount(INITIAL_VISIBLE_SCENES);
            }}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-semibold transition-all duration-200 ${
              selectedAlbumId === 'all'
                ? 'border-[#111111] bg-[#111111] text-white'
                : 'border-[#E7E5DF] bg-[#FAF9F6] text-[#52525B] hover:border-[#111111] hover:text-[#111111]'
            }`}
          >
            <span>Todos</span>
            <span className="text-[11px] opacity-65">{allScenes.length}</span>
          </button>
          {albums.map((album) => {
            const active = album.id === selectedAlbumId;
            const visibleAlbumCount = (scenesByAlbumId.get(album.id) ?? []).length;
            return (
              <button
                key={album.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedAlbumId(album.id);
                  setVisibleCount(INITIAL_VISIBLE_SCENES);
                }}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-semibold transition-all duration-200 ${
                  active
                    ? 'border-[#111111] bg-[#111111] text-white'
                    : 'border-[#E7E5DF] bg-[#FAF9F6] text-[#52525B] hover:border-[#111111] hover:text-[#111111]'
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
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] px-5 py-4">
            <div>
              <div className="flex items-center gap-2.5">
                <strong className="text-sm font-semibold text-[#111111]">{activeAlbum.title}</strong>
                {activeAlbum.badge && (
                  <span className="rounded-full border border-[#E7E5DF] bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                    {activeAlbum.badge}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[#52525B]">{activeAlbum.subtitle}</p>
            </div>
            <Link
              href={`/space?view=studio&album=${activeAlbum.id}`}
              onClick={persistPickedScenes}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-black"
            >
              {activeAlbum.subjectType === 'pet' ? 'Usar com meu gato ou cachorro' : 'Usar este álbum no chat'}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}

        {displayedItems.length > 0 ? (
          <>
            <div className="mt-8 grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
              {displayedItems.map((item) => {
                const pickIndex = pickedIds.indexOf(item.id);
                const isPicked = pickIndex !== -1;
                return (
                  <div
                    key={`${item.albumId}-${item.id}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isPicked}
                    onClick={() => togglePick(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        togglePick(item.id);
                      }
                    }}
                    className={`group relative cursor-pointer overflow-hidden rounded-[22px] border bg-[#FAF9F6] text-left transition-all duration-300 select-none hover:-translate-y-1 ${
                      isPicked
                        ? 'border-[#E5484D] ring-2 ring-[#E5484D]/55 shadow-lg shadow-[#E5484D]/15'
                        : 'border-[#E7E5DF] hover:border-[#111111]/40 hover:shadow-xl hover:shadow-black/10'
                    }`}
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden">
                      <img
                        src={item.src}
                        alt={item.alt}
                        width={400}
                        height={500}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full bg-zinc-900 object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                      {/* Subtle dark vignette at bottom for crisp legibility */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
                    </div>

                    {/* Top-left badge: Selected number OR category */}
                    {isPicked ? (
                      <span className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[#E5484D] px-2.5 py-1 text-[10.5px] font-bold text-white shadow-md">
                        <Check className="h-3 w-3" strokeWidth={2.5} /> #{pickIndex + 1}
                      </span>
                    ) : (
                      <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full border border-white/15 bg-[#070708]/75 px-2.5 py-1 text-[9.5px] font-medium uppercase tracking-[0.1em] text-zinc-200 backdrop-blur-md">
                        {item.subjectType === 'pet' ? 'Pet' : item.albumTheme}
                      </span>
                    )}

                    {/* Top-right dedicated Zoom button (only opens lightbox when explicitly clicked) */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(item);
                      }}
                      aria-label={`Ampliar ${item.title}`}
                      title="Ver foto ampliada"
                      className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-[#070708]/80 text-zinc-200 backdrop-blur-md transition-all hover:scale-105 hover:border-white/50 hover:bg-black hover:text-white"
                    >
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    {/* Always-visible prominent bottom Select bar */}
                    <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-2.5 sm:p-3">
                      <span className="line-clamp-1 text-[11.5px] font-medium text-white/95 sm:text-xs">
                        {item.title}
                      </span>
                      <div
                        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-bold transition-all sm:text-xs ${
                          isPicked
                            ? 'bg-[#E5484D] text-white shadow-md shadow-[#E5484D]/35'
                            : 'bg-white text-[#070708] group-hover:bg-zinc-100'
                        }`}
                      >
                        {isPicked ? (
                          <>
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                            Selecionada
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                            Selecionar
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {visibleCount < visibleItems.length && (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 24)}
                  className="inline-flex items-center gap-2 rounded-full border border-[#D6D3CB] bg-[#FAF9F6] px-6 py-3 text-sm font-semibold text-[#111111] transition-all hover:border-[#111111] hover:bg-[#111111] hover:text-white"
                >
                  Ver mais cenários ({visibleItems.length - visibleCount} restantes)
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="mt-10 rounded-2xl border border-dashed border-[#D6D3CB] bg-[#FAF9F6] p-10 text-center">
            <p className="text-sm font-medium text-[#111111]">Ainda não temos referências neste álbum.</p>
            <p className="mt-1.5 text-xs text-[#52525B]">Novas referências podem ser publicadas pelo painel Admin.</p>
          </div>
        )}

        {/* Sticky selection bar — cleared from floating Chat IA widget on desktop & mobile */}
        {pickedIds.length > 0 && (() => {
          const resolvedTargetAlbumId =
            activeAlbum?.id ?? allScenes.find((s) => s.id === pickedIds[0])?.albumId;
          return (
            <div className="sticky bottom-20 sm:bottom-6 z-30 mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5484D]/40 bg-[#0A0A0E]/95 px-4 py-3.5 sm:pr-56 shadow-2xl backdrop-blur-xl">
              <div className="text-xs sm:text-sm text-zinc-200">
                <strong className="text-white">{pickedIds.length}/15</strong>{' '}
                {pickedIds.length === 1 ? 'cenário selecionado' : 'cenários selecionados'} para o seu álbum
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
                  href={`/space?view=studio${resolvedTargetAlbumId ? `&album=${resolvedTargetAlbumId}` : ''}`}
                  onClick={persistPickedScenes}
                  className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-full bg-[#E5484D] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#d13b40]"
                >
                  Criar álbum com {pickedIds.length} {pickedIds.length === 1 ? 'cena' : 'cenas'}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          );
        })()}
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
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => togglePick(selected.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                      pickedIds.includes(selected.id)
                        ? 'bg-[#E5484D] text-white'
                        : 'bg-white text-[#070708] hover:bg-zinc-200'
                    }`}
                  >
                    {pickedIds.includes(selected.id) ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Selecionada
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" /> Selecionar esta cena
                      </>
                    )}
                  </button>
                  <Link
                    href={`/space?view=studio&album=${selected.albumId}`}
                    onClick={persistPickedScenes}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12]"
                  >
                    Ir para o Estúdio
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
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
