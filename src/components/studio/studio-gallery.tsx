import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowUpRight, Check, Maximize2, Plus, Sparkles, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { IconContactSheet, IconPetMark } from '@/components/studio/studio-icons';
import {
  GuidedStepper,
  GUIDED_ALBUM_SELECT_EVENT,
  type GuidedAlbumSelectionDetail,
} from '@/components/studio/guided-stepper';
import {
  BUILTIN_STUDIO_ALBUMS,
  filterPublishedAlbums,
  type StudioAlbum,
  type StudioAlbumScene,
} from '@/lib/studio/albums-catalog';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import { requestPublicStudioCatalog } from '@/lib/studio/public-catalog-request';
import {
  clearSharedAlbumSelection,
  loadSharedAlbumSelection,
  MAX_SELECTED_ALBUM_SCENES,
  removeSharedAlbumScene,
  saveSharedAlbumSelection,
  subscribeSharedAlbumSelection,
  toggleSharedAlbumScene,
  type SelectedAlbumSceneRef,
} from '@/lib/studio/album-selection-store';
import { albumSceneDisplayTitle, balancePetReferences, petCompatibilityLabel } from '@/lib/studio/album-presentation';
import { selectPublicAlbumRoute } from '@/lib/studio/public-album-route';
import { scopeStudioAlbums, type StudioSurfaceScope } from '@/lib/studio/studio-surface';
import { loadOnboardingSession } from '@/lib/onboarding/unified-session';

const LazyQuickAccountModal = lazy(() =>
  import('@/components/auth/quick-account-modal').then((m) => ({
    default: m.QuickAccountModal,
  })),
);

type DisplayScene = StudioAlbumScene & {
  albumId: string;
  albumTitle: string;
  albumTheme: string;
};

const INITIAL_VISIBLE_SCENES = 12;
const DEFAULT_ESTUDIO_ALBUMS = scopeStudioAlbums(filterPublishedAlbums(BUILTIN_STUDIO_ALBUMS, 'estudio'), 'general');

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

export function StudioGallery({ scope = 'general', albumSlug }: { scope?: StudioSurfaceScope; albumSlug?: string }) {
  const fetchPublished = useServerFn(getPublishedStudioAlbums);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [albums, setAlbums] = useState<StudioAlbum[]>(() => albumSlug ? [] : scopeStudioAlbums(filterPublishedAlbums(BUILTIN_STUDIO_ALBUMS, 'estudio'), scope));
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>('all');
  const [selected, setSelected] = useState<DisplayScene | null>(null);
  const [, setPickedIds] = useState<string[]>(() => loadSharedAlbumSelection().selectedSceneIds);
  const [storedPicks, setPickedScenes] = useState<SelectedAlbumSceneRef[]>(
    () => loadSharedAlbumSelection().selectedScenes,
  );
  const pickedScenes = storedPicks.flatMap(pick => {
    const scene = albums.find(album => album.id === pick.albumId)?.scenes.find(item => item.id === pick.id);
    return scene ? [{ ...pick, src: scene.src.startsWith('storage:') ? pick.src : scene.src }] : [];
  });
  const pickedIds = pickedScenes.map(scene => scene.id);
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_SCENES);
  const [directGalleryEntry, setDirectGalleryEntry] = useState(false);
  useEffect(() => { setDirectGalleryEntry(window.location.hash === '#galeria'); }, []);
  const [guidedSubjectFilter, setGuidedSubjectFilter] = useState<string | null>(null);
  const [guidedAlbumLabel, setGuidedAlbumLabel] = useState<string | null>(null);
  const [autoSelectNotice, setAutoSelectNotice] = useState<string | null>(null);
  const [authModalTargetUrl, setAuthModalTargetUrl] = useState<string | null>(null);
  const [authModalAlbumLabel, setAuthModalAlbumLabel] = useState<string>('Álbum de Estúdio · Clauthor');

  useEffect(() => {
    const sync = () => {
      const current = loadSharedAlbumSelection();
      setPickedIds(current.selectedSceneIds);
      setPickedScenes(current.selectedScenes);
    };
    sync();
    return subscribeSharedAlbumSelection((state) => {
      setPickedIds(state.selectedSceneIds);
      setPickedScenes(state.selectedScenes);
    });
  }, []);

  // Sync gallery filter automatically when user picks a category/album in Etapa 1 (StudioHero)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onAlbumSelected = (event: Event) => {
      const detail = (event as CustomEvent<GuidedAlbumSelectionDetail>).detail;
      if (!detail) return;
      setGuidedSubjectFilter(detail.subjectType || null);
      setGuidedAlbumLabel(detail.label || null);
      setAutoSelectNotice(null);
      if (detail.albumId && albums.some((a) => a.id === detail.albumId)) {
        setSelectedAlbumId(detail.albumId);
      } else {
        const matched = albums.find((a) => a.subjectType === detail.subjectType);
        setSelectedAlbumId(matched ? matched.id : 'all');
      }
      setVisibleCount(24);
    };
    window.addEventListener(GUIDED_ALBUM_SELECT_EVENT, onAlbumSelected);
    return () => window.removeEventListener(GUIDED_ALBUM_SELECT_EVENT, onAlbumSelected);
  }, [albums]);

  const togglePick = (item: DisplayScene) => {
    setAutoSelectNotice(null);
    if (storedPicks.some(scene => scene.albumId !== item.albumId || scene.subjectType !== item.subjectType)) clearSharedAlbumSelection();
    const next = toggleSharedAlbumScene({
      id: item.id,
      albumId: item.albumId,
      title: item.title,
      src: item.src,
      storagePath: item.storagePath,
      subjectType: item.subjectType,
    });
    setPickedIds(next.selectedSceneIds);
    setPickedScenes(next.selectedScenes);
  };

  const handleRemoveSinglePick = (sceneId: string) => {
    const next = removeSharedAlbumScene(sceneId);
    setPickedIds(next.selectedSceneIds);
    setPickedScenes(next.selectedScenes);
  };

  const handleClearPicks = () => {
    setAutoSelectNotice(null);
    const next = clearSharedAlbumSelection();
    setPickedIds(next.selectedSceneIds);
    setPickedScenes(next.selectedScenes);
  };

  const handleContinueToStudio = async (targetAlbumId?: string, label?: string) => {
    const resolvedAlbumId =
      targetAlbumId ||
      pickedScenes[0]?.albumId ||
      (selectedAlbumId !== 'all' ? selectedAlbumId : albums[0]?.id);
    const matchingPicks = pickedScenes.filter(scene => scene.albumId === resolvedAlbumId);
    if (matchingPicks.length > 0 && resolvedAlbumId) {
      saveSharedAlbumSelection({ albumId: resolvedAlbumId, selectedSceneIds: matchingPicks.map(scene => scene.id), selectedScenes: matchingPicks });
    } else if (pickedIds.length > 0) {
      clearSharedAlbumSelection();
    }
    const targetUrl = `/space?view=studio${resolvedAlbumId ? `&album=${encodeURIComponent(resolvedAlbumId)}` : ''}${scope === 'christmas' ? '&colecao=natal' : ''}`;
    try {
      const { supabase } = await import('@/lib/supabase');
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        window.location.assign(targetUrl);
        return;
      }
    } catch {
      // fall through to auth modal
    }
    setAuthModalAlbumLabel(
      label ||
        (pickedIds.length > 0
          ? `${pickedIds.length} ${pickedIds.length === 1 ? 'foto selecionada' : 'fotos selecionadas'} · Álbum de Estúdio`
          : 'Estúdio de Álbuns'),
    );
    setAuthModalTargetUrl(targetUrl);
  };

  useEffect(() => {
    let active = true;
    setCatalogStatus('loading');
    void requestPublicStudioCatalog(albumSlug, () => fetchPublished({ data: { surface: 'estudio', albumSlug } }))
      .then((res) => {
        if (active && res.ok) {
          setAlbums(albumSlug ? selectPublicAlbumRoute(res.albums, albumSlug) : scopeStudioAlbums(res.albums, scope));
          setCatalogStatus('ready');
        }
      })
      .catch(() => { if (active) setCatalogStatus('error'); });
    return () => {
      active = false;
    };
  }, [fetchPublished, scope, albumSlug, catalogRetry]);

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
    const base = selectedAlbumId === 'all' ? allScenes : (scenesByAlbumId.get(selectedAlbumId) ?? []);
    if (guidedSubjectFilter && selectedAlbumId === 'all') {
      const matched = base.filter((item) => item.subjectType === guidedSubjectFilter);
      return balancePetReferences(matched);
    }
    return balancePetReferences(base);
  }, [allScenes, scenesByAlbumId, selectedAlbumId, guidedSubjectFilter]);

  const displayedItems = useMemo(
    () => visibleItems.slice(0, visibleCount),
    [visibleItems, visibleCount],
  );

  const activeAlbum = albums.find((a) => a.id === selectedAlbumId) ?? null;

  /**
   * OPÇÃO B — Explicit user-consented automatic selection of up to 15 unique valid images
   * from the currently selected album/category. Never invents images when fewer than 15 exist.
   */
  const handleAutoSelect15 = () => {
    const target = visibleItems[0];
    const pool = target ? visibleItems.filter(scene => scene.albumId === target.albumId && scene.subjectType === target.subjectType) : [];
    const unique: DisplayScene[] = [];
    const seenKeys = new Set<string>();
    for (const scene of pool) {
      const key = scene.id || scene.storagePath || scene.src;
      if (!key || seenKeys.has(key)) continue;
      seenKeys.add(key);
      unique.push(scene);
      if (unique.length >= MAX_SELECTED_ALBUM_SCENES) break;
    }
    if (unique.length === 0) {
      setAutoSelectNotice('Nenhuma imagem disponível neste álbum no momento.');
      return;
    }
    const targetAlbumId = activeAlbum?.id ?? unique[0]?.albumId ?? null;
    const next = saveSharedAlbumSelection({
      albumId: targetAlbumId,
      selectedSceneIds: unique.map((s) => s.id),
      selectedScenes: unique.map((s) => ({
        id: s.id,
        albumId: s.albumId,
        title: s.title,
        src: s.src,
        storagePath: s.storagePath,
        subjectType: s.subjectType,
      })),
    });
    setPickedIds(next.selectedSceneIds);
    setPickedScenes(next.selectedScenes);
    if (unique.length < MAX_SELECTED_ALBUM_SCENES) {
      setAutoSelectNotice(
        `Selecionamos todas as ${unique.length} imagens disponíveis neste álbum (você pode remover ou trocar qualquer uma abaixo).`,
      );
    } else {
      setAutoSelectNotice(
        'Pronto! Selecionamos 15 imagens automaticamente para você. Você pode visualizar, remover ou trocar qualquer uma abaixo.',
      );
    }
  };

  const hasSavedPhoto = Boolean(loadOnboardingSession().albumDraft?.uploadedImageDataUrl);
  const selectionProgressPct = Math.min(100, Math.round((pickedIds.length / MAX_SELECTED_ALBUM_SCENES) * 100));

  const handleGoToPhotoStep = () => {
    const uploadAnchor = document.getElementById('etapa-sua-foto') ?? document.getElementById('topo');
    if (uploadAnchor) {
      uploadAnchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <section id="galeria" className="scroll-mt-20 border-t border-[#E7E5DF] bg-white px-4 py-16 text-[#111111] sm:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        {/* Guided Progress Indicator */}
        <div className="mb-6 rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] px-4 py-3">
          <GuidedStepper
            currentStep={pickedIds.length > 0 ? 'photo' : 'images'}
            completedSteps={pickedIds.length > 0 ? ['album', 'images'] : ['album']}
            compact
          />
        </div>

        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#71717A]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
              Etapa 2 · Seleção das imagens {guidedAlbumLabel ? `· ${guidedAlbumLabel}` : ''}
            </p>
            <h2 className="mt-3 font-[family-name:var(--font-sora)] text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.03em] text-[#111111] sm:text-3xl lg:text-[2.35rem]">
              Agora é só escolher suas imagens favoritas!
            </h2>
          </div>
          <div className="w-full max-w-md rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#111111]">
              <span>
                {pickedIds.length} de {MAX_SELECTED_ALBUM_SCENES} imagens selecionadas
              </span>
              <span className="text-[#E5484D]">{selectionProgressPct}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E7E5DF]">
              <div
                className="h-full rounded-full bg-[#E5484D] transition-all duration-300"
                style={{ width: `${selectionProgressPct}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-[#52525B]">
              {pickedIds.length === 0
                ? 'Toque nas imagens abaixo para selecionar ou desmarcar. Você está cada vez mais perto de gerar suas fotos!'
                : hasSavedPhoto
                  ? 'Tudo pronto! Suas imagens e sua foto estão salvas — confira o resumo acima para gerar.'
                  : 'Ótimo! Suas imagens estão selecionadas. Agora falta apenas sua foto!'}
            </p>
          </div>
        </div>

        {/* 1-Click Automatic Selection Bar (hidden once 15/15 scenes are already selected) */}
        {visibleItems.length > 0 && pickedIds.length < MAX_SELECTED_ALBUM_SCENES && (
          <div className="mt-6 flex flex-col justify-between gap-4 rounded-[20px] border border-[#E7E5DF] bg-[#FAF9F6] px-5 py-4 sm:flex-row sm:items-center sm:px-6">
            <div className="flex items-start gap-3.5">
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#111111] text-white">
                <Sparkles className="h-4 w-4 text-[#E5484D]" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#111111] sm:text-[15px]">
                    Prefere mais rapidez? Selecionamos 15 cenas para você
                  </h3>
                  <span className="rounded-full bg-[#FFF1F1] px-2 py-0.5 text-[11px] font-semibold text-[#E5484D]">
                    1 clique
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#52525B] sm:text-[13px]">
                  Você pode visualizar, remover ou trocar qualquer imagem depois.
                </p>
                {autoSelectNotice && (
                  <p className="mt-1.5 text-xs font-semibold text-emerald-700" role="status">
                    {autoSelectNotice}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleAutoSelect15}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#111111] px-5 py-3 text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-black sm:text-[13px]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#E5484D]" />
              Selecionar 15 cenas automaticamente
            </button>
          </div>
        )}

        {/* Selected images preview strip — user can inspect, remove or replace any auto/manual pick */}
        {pickedScenes.length > 0 && (
          <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-emerald-900">
                  Ótimo! Suas imagens estão selecionadas. {hasSavedPhoto ? 'Confira seu resumo para gerar!' : 'Agora falta apenas sua foto!'}
                </p>
                <p className="mt-0.5 text-xs text-emerald-800/80">
                  {pickedScenes.length} {pickedScenes.length === 1 ? 'imagem escolhida' : 'imagens escolhidas'} · Clique no × de qualquer miniatura para remover ou toque na galeria para trocar.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGoToPhotoStep}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-800"
              >
                {hasSavedPhoto ? 'Ir para o resumo do pedido' : 'Avançar para enviar minha foto'}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {pickedScenes.map((scene, idx) => (
                <div
                  key={scene.id}
                  className="relative h-16 w-14 shrink-0 overflow-hidden rounded-xl border border-emerald-300 bg-white"
                >
                  <img
                    src={scene.src}
                    alt={scene.title}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover object-top"
                  />
                  <span className="absolute bottom-0.5 left-0.5 rounded bg-black/75 px-1 text-[9px] font-bold text-white">
                    #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSinglePick(scene.id)}
                    aria-label={`Remover ${scene.title}`}
                    className="absolute right-0.5 top-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/80 text-white hover:bg-[#E5484D]"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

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
            <button
              type="button"
              onClick={() => void handleContinueToStudio(activeAlbum.id, activeAlbum.title)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-black"
            >
              {activeAlbum.subjectType === 'pet' ? 'Usar com meu gato ou cachorro' : 'Usar este álbum no chat'}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {displayedItems.length > 0 ? (
          <>
            <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {displayedItems.map((item, index) => {
                const pickIndex = pickedIds.indexOf(item.id);
                const isPicked = pickIndex !== -1;
                return (
                  <div
                    key={`${item.albumId}-${item.id}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isPicked}
                    onClick={() => togglePick(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        togglePick(item);
                      }
                    }}
                    className={`group relative cursor-pointer overflow-hidden rounded-[24px] border bg-[#FAF9F6] text-left transition-all duration-300 select-none hover:-translate-y-1 ${
                      isPicked
                        ? 'border-[#E5484D] ring-2 ring-[#E5484D]/60 shadow-lg shadow-[#E5484D]/15'
                        : 'border-[#E7E5DF] hover:border-[#111111]/40 hover:shadow-xl hover:shadow-black/10'
                    }`}
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden">
                      <img
                        src={item.src}
                        alt={item.alt}
                        width={480}
                        height={600}
                        loading={directGalleryEntry && index < 2 ? "eager" : "lazy"}
                        fetchPriority={directGalleryEntry && index < 2 ? "high" : "auto"}
                        decoding="async"
                        className="h-full w-full bg-zinc-900 object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                      {/* Subtle dark vignette at bottom for crisp legibility */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
                    </div>

                    {/* Top-left badge: Selected number OR category */}
                    {isPicked ? (
                      <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#E5484D] px-3 py-1 text-xs font-bold text-white shadow-md">
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> #{pickIndex + 1}
                      </span>
                    ) : (
                      <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/15 bg-[#070708]/75 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.1em] text-zinc-200 backdrop-blur-md">
                        {item.subjectType === 'pet' ? 'Pet' : item.albumTheme}
                      </span>
                    )}

                    {/* Top-right dedicated Zoom button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(item);
                      }}
                      aria-label={`Ampliar ${albumSceneDisplayTitle(item.title, index)}`}
                      title="Ver foto ampliada"
                      className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#070708]/80 text-zinc-200 backdrop-blur-md transition-all hover:scale-105 hover:border-white/50 hover:bg-black hover:text-white"
                    >
                      <Maximize2 className="h-4 w-4" aria-hidden="true" />
                    </button>

                    {/* Always-visible prominent bottom Select bar */}
                    <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2.5 p-3.5 sm:p-4">
                      <span className="line-clamp-1 text-sm font-semibold text-white sm:text-[13px]">
                        {albumSceneDisplayTitle(item.title, index)}
                      </span>
                      {item.subjectType === 'pet' && (
                        <span className="text-[11px] font-medium leading-snug text-white/95">{petCompatibilityLabel(item)}</span>
                      )}
                      <div
                        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-all sm:text-[13px] ${
                          isPicked
                            ? 'bg-[#E5484D] text-white shadow-md shadow-[#E5484D]/35'
                            : 'bg-white text-[#070708] group-hover:bg-zinc-100'
                        }`}
                      >
                        {isPicked ? (
                          <>
                            <Check className="h-4 w-4" strokeWidth={2.5} />
                            Selecionada
                          </>
                        ) : (
                          <>
                            <Plus className="h-4 w-4" strokeWidth={2.5} />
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
        ) : catalogStatus === 'loading' ? (
          <div className="mt-8" aria-busy="true">
            <p role="status" className="mb-4 text-sm font-medium text-[#52525B]">Carregando as imagens do álbum…</p>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-hidden="true">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="motion-safe:animate-pulse aspect-[4/5] rounded-[24px] border border-[#E7E5DF] bg-[#F0EDE7]" />
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-10 rounded-2xl border border-dashed border-[#D6D3CB] bg-[#FAF9F6] p-10 text-center">
            <p role="status" className="text-sm font-medium text-[#111111]">{catalogStatus === 'error' ? 'Não foi possível carregar as imagens agora.' : 'Ainda não temos referências neste álbum.'}</p>
            {catalogStatus === 'error' && <button type="button" onClick={() => setCatalogRetry(n => n + 1)} className="mt-3 rounded-full border border-[#D6D3CB] px-4 py-2 text-xs font-semibold">Tentar novamente</button>}
            {(albumSlug || scope === 'general') && <a href="/estudio?colecao=todos#galeria" className="mt-4 inline-block rounded-full border border-[#D6D3CB] px-4 py-2 text-xs font-semibold">Ver todos os álbuns publicados</a>}
          </div>
        )}

        {/* Sticky selection bar — shows selected thumbnails and opens QuickAccountModal if logged out */}
        {pickedIds.length > 0 && (() => {
          const resolvedTargetAlbumId =
            activeAlbum?.id ??
            pickedScenes[0]?.albumId ??
            allScenes.find((s) => s.id === pickedIds[0])?.albumId;
          return (
            <div className="sticky bottom-20 sm:bottom-6 z-30 mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5484D]/40 bg-[#0A0A0E]/95 px-4 py-3.5 sm:pr-56 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center gap-3">
                {pickedScenes.length > 0 && (
                  <div className="flex -space-x-2">
                    {pickedScenes.slice(0, 4).map((s) => (
                      <img
                        key={s.id}
                        src={s.src}
                        alt={s.title}
                        loading="lazy"
                        decoding="async"
                        className="h-9 w-9 rounded-lg border-2 border-[#0A0A0E] object-cover"
                      />
                    ))}
                    {pickedScenes.length > 4 && (
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#0A0A0E] bg-white/10 text-[11px] font-bold text-white">
                        +{pickedScenes.length - 4}
                      </span>
                    )}
                  </div>
                )}
                <div className="text-xs sm:text-sm text-zinc-200">
                  <strong className="text-white">{pickedIds.length}/15</strong>{' '}
                  {pickedIds.length === 1 ? 'foto selecionada' : 'fotos selecionadas'}
                </div>
              </div>
              <div className="flex w-full sm:w-auto items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearPicks}
                  className="rounded-full border border-white/15 px-3.5 py-2.5 text-xs font-medium text-zinc-300 hover:border-white/35 hover:text-white"
                >
                  Limpar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    // Explicit album links follow the public photo-first journey.
                    if (albumSlug && document.getElementById('etapa-sua-foto')) handleGoToPhotoStep();
                    else void handleContinueToStudio(resolvedTargetAlbumId);
                  }}
                  className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-full bg-[#E5484D] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#d13b40]"
                >
                  Continuar com {pickedIds.length} {pickedIds.length === 1 ? 'foto' : 'fotos'}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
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
                    {selected.subjectType === 'pet' ? ` · ${petCompatibilityLabel(selected)}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => togglePick(selected)}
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
                        <Plus className="h-3.5 w-3.5" /> Selecionar esta foto
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!pickedIds.includes(selected.id)) togglePick(selected);
                      setSelected(null);
                      void handleContinueToStudio(selected.albumId, selected.albumTitle);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12]"
                  >
                    Continuar no Estúdio
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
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

      {authModalTargetUrl && (
        <Suspense fallback={null}>
          <LazyQuickAccountModal
            open
            source="album"
            albumLabel={authModalAlbumLabel}
            onClose={() => setAuthModalTargetUrl(null)}
            onSuccess={() => {
              const dest = authModalTargetUrl;
              setAuthModalTargetUrl(null);
              window.location.assign(dest);
            }}
          />
        </Suspense>
      )}
    </section>
  );
}


