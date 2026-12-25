import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowUpRight, Check, Maximize2, Plus, Sparkles, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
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
import { sharePublicCatalogRequest } from '@/lib/studio/public-catalog-request';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import {
  clearSharedAlbumSelection,
  hasCompleteAlbumSelection,
  loadSharedAlbumSelection,
  MAX_SELECTED_ALBUM_SCENES,
  removeSharedAlbumScene,
  saveSharedAlbumSelection,
  subscribeSharedAlbumSelection,
  toggleSharedAlbumScene,
  type SelectedAlbumSceneRef,
} from '@/lib/studio/album-selection-store';
import { getPublicAlbumCampaign, matchesPublicAlbumDraft } from '@/lib/studio/public-album-route';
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
const PUBLIC_INITIAL_VISIBLE_SCENES = 18;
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

export function StudioGallery({ scope = 'general', albumSlug, savedPhotoAlbumId }: { scope?: StudioSurfaceScope; albumSlug?: string; savedPhotoAlbumId?: string | null }) {
  const fetchPublished = useServerFn(getPublishedStudioAlbums);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [albums, setAlbums] = useState<StudioAlbum[]>(() => albumSlug ? [] : scopeStudioAlbums(filterPublishedAlbums(BUILTIN_STUDIO_ALBUMS, 'estudio'), scope));
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>('all');
  const [selected, setSelected] = useState<DisplayScene | null>(null);
  const [replacement, setReplacement] = useState<DisplayScene | null>(null);
  const [, setPickedIds] = useState<string[]>(() => loadSharedAlbumSelection().selectedSceneIds);
  const [storedPicks, setPickedScenes] = useState<SelectedAlbumSceneRef[]>(
    () => loadSharedAlbumSelection().selectedScenes,
  );
  const pickedScenes = storedPicks.filter(pick => albums.some(album => album.id === pick.albumId && album.scenes.some(scene => scene.id === pick.id)));
  const pickedIds = pickedScenes.map(scene => scene.id);
  const publicCampaign = Boolean(albumSlug);
  const selectionComplete = publicCampaign
    ? hasCompleteAlbumSelection(pickedScenes, pickedScenes[0]?.albumId)
    : pickedIds.length > 0;
  const missing = Math.max(0, MAX_SELECTED_ALBUM_SCENES - pickedIds.length);
  const missingLabel = missing === 1 ? 'Falta 1 referência' : `Faltam ${missing} referências`;
  const [visibleCount, setVisibleCount] = useState<number>(albumSlug ? PUBLIC_INITIAL_VISIBLE_SCENES : INITIAL_VISIBLE_SCENES);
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
    // Replacing a photo in a full public album is explicit, never silent.
    if (publicCampaign && selectionComplete && !pickedIds.includes(item.id) && item.albumId === pickedScenes[0]?.albumId) {
      setSelected(null);
      setReplacement(item);
      return;
    }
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

  const handleReplacePick = (sceneId: string) => {
    if (!replacement) return;
    const current = loadSharedAlbumSelection();
    if (!hasCompleteAlbumSelection(current.selectedScenes, replacement.albumId)
      || !current.selectedSceneIds.includes(sceneId) || current.selectedSceneIds.includes(replacement.id)) {
      setReplacement(null);
      return;
    }
    const nextScenes = current.selectedScenes.map(scene => scene.id === sceneId ? {
      id: replacement.id,
      albumId: replacement.albumId,
      title: replacement.title,
      src: replacement.src,
      storagePath: replacement.storagePath,
      subjectType: replacement.subjectType,
    } : scene);
    const next = saveSharedAlbumSelection({
      albumId: replacement.albumId,
      selectedSceneIds: nextScenes.map(scene => scene.id),
      selectedScenes: nextScenes,
    });
    setPickedIds(next.selectedSceneIds);
    setPickedScenes(next.selectedScenes);
    setReplacement(null);
  };

  const handleRemoveSinglePick = (sceneId: string) => {
    if (publicCampaign) setAutoSelectNotice(null);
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
    if (publicCampaign) {
      if (!hasCompleteAlbumSelection(matchingPicks, resolvedAlbumId)) return;
      document.getElementById('etapa-sua-foto')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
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
    void sharePublicCatalogRequest(JSON.stringify([scope, albumSlug]), () => fetchPublished({ data: { surface: 'estudio', scope, albumSlug } }))
      .then((res) => {
        if (active) setCatalogStatus(res.ok ? 'ready' : 'error');
        if (active && res.ok) {
          setAlbums(res.albums);
        }
      })
      .catch(() => {
        if (active) setCatalogStatus('error');
      });
    return () => {
      active = false;
    };
  }, [fetchPublished, scope, albumSlug]);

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
      return matched;
    }
    return base;
  }, [allScenes, scenesByAlbumId, selectedAlbumId, guidedSubjectFilter]);

  const displayedItems = useMemo(
    () => visibleItems.slice(0, visibleCount),
    [visibleItems, visibleCount],
  );

  const activeAlbum = albums.find((a) => a.id === selectedAlbumId) ?? null;
  const publicTargetAlbumId = activeAlbum?.id
    ?? (pickedScenes.length ? pickedScenes[0].albumId : undefined)
    ?? albums.find(album => (scenesByAlbumId.get(album.id)?.length ?? 0) >= MAX_SELECTED_ALBUM_SCENES)?.id
    ?? visibleItems[0]?.albumId;
  const availableInTargetAlbum = publicTargetAlbumId ? scenesByAlbumId.get(publicTargetAlbumId)?.length ?? 0 : 0;
  const canAutoComplete = !publicCampaign || availableInTargetAlbum >= MAX_SELECTED_ALBUM_SCENES;
  const sceneLabel = (scene: { id: string; albumId: string; title: string }) => {
    if (!publicCampaign) return scene.title;
    const index = allScenes.findIndex(item => item.id === scene.id && item.albumId === scene.albumId);
    return index >= 0 ? `Cenário ${index + 1}` : 'Cenário selecionado';
  };

  /**
   * OPÇÃO B — Explicit user-consented automatic selection of up to 15 unique valid images
   * from the currently selected album/category. Never invents images when fewer than 15 exist.
   */
  const handleAutoSelect15 = () => {
    if (!canAutoComplete) return;
    const target = publicCampaign
      ? visibleItems.find(scene => scene.albumId === publicTargetAlbumId)
      : visibleItems[0];
    const pool = target ? visibleItems.filter(scene => scene.albumId === target.albumId && scene.subjectType === target.subjectType) : [];
    const unique: DisplayScene[] = [];
    const seenKeys = new Set<string>();
    const existing = publicCampaign && target
      ? pickedScenes.flatMap(pick => {
          const scene = pool.find(item => item.id === pick.id && item.albumId === pick.albumId);
          return scene ? [scene] : [];
        }) : [];
    for (const scene of [...existing, ...pool]) {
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
    const targetAlbumId = publicCampaign ? unique[0]?.albumId ?? null : activeAlbum?.id ?? unique[0]?.albumId ?? null;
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

  const draft = loadOnboardingSession().albumDraft;
  const hasSavedPhoto = savedPhotoAlbumId !== undefined
    ? Boolean(savedPhotoAlbumId && savedPhotoAlbumId === pickedScenes[0]?.albumId)
    : Boolean(draft?.uploadedImageDataUrl && (!albumSlug || matchesPublicAlbumDraft(draft, albumSlug, pickedScenes[0]?.albumId)));
  const selectionProgressPct = Math.min(100, Math.round((pickedIds.length / MAX_SELECTED_ALBUM_SCENES) * 100));

  const handleGoToPhotoStep = () => {
    if (publicCampaign && !selectionComplete) return;
    const uploadAnchor = document.getElementById('etapa-sua-foto') ?? document.getElementById('topo');
    if (uploadAnchor) {
      uploadAnchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <section id="galeria" className={publicCampaign ? "scroll-mt-20 border-t border-white/[0.08] bg-[#0A0A0E] px-3 py-6 text-[#F5F5F7] sm:px-8 sm:py-10" : "scroll-mt-20 border-t border-white/[0.08] bg-[#0A0A0E] px-4 py-16 text-[#F5F5F7] sm:px-8 lg:py-24"}>
      <div className="mx-auto max-w-7xl">
        {/* Guided Progress Indicator */}
        <div className="mb-6 rounded-2xl border border-white/10 bg-[#0E0E13] px-4 py-3">
          <GuidedStepper
            variant="dark"
            currentStep={selectionComplete ? (publicCampaign && hasSavedPhoto ? 'login' : 'photo') : 'images'}
            completedSteps={selectionComplete ? (publicCampaign && hasSavedPhoto ? ['album', 'images', 'photo'] : ['album', 'images']) : ['album']}
            compact
            mobileSummary={publicCampaign}
          />
        </div>

        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
              Etapa 2 · Seleção das imagens {guidedAlbumLabel ? `· ${guidedAlbumLabel}` : ''}
            </p>
            <h2 className="mt-3 font-[family-name:var(--font-sora)] text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.03em] text-white sm:text-3xl lg:text-[2.35rem]">
              {publicCampaign ? 'Escolha suas 15 fotos favoritas' : 'Agora é só escolher suas imagens favoritas!'}
            </h2>
            {albumSlug && getPublicAlbumCampaign(albumSlug)?.subject === "pet" && !getPublicAlbumCampaign(albumSlug)?.species && <p className="mt-3 text-sm leading-relaxed text-zinc-300">Todos os cenários funcionam para cães e gatos, independentemente do pet da foto de exemplo. Escolha seu favorito e envie uma foto do seu próprio pet.</p>}
          </div>
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0E0E13] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-white">
              <span>
                {pickedIds.length} de {MAX_SELECTED_ALBUM_SCENES} imagens selecionadas
              </span>
              <span className="text-[#E5484D]">{selectionProgressPct}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#E5484D] transition-all duration-300"
                style={{ width: `${selectionProgressPct}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-zinc-400">
              {publicCampaign && !selectionComplete
                ? `${missingLabel}. Selecione manualmente ou complete automaticamente.`
                : pickedIds.length === 0
                ? 'Toque nas imagens abaixo para selecionar ou desmarcar. Você está cada vez mais perto de gerar suas fotos!'
                : hasSavedPhoto
                  ? 'Tudo pronto! Suas imagens e sua foto estão salvas — confira o resumo acima para gerar.'
                  : 'Ótimo! Suas imagens estão selecionadas. Agora falta apenas sua foto!'}
            </p>
          </div>
        </div>

        {publicCampaign && catalogStatus === 'ready' && visibleItems.length > 0 && !canAutoComplete && (
          <p role="status" className="mt-4 rounded-xl border border-white/10 bg-[#0E0E13] p-3 text-sm text-zinc-300">
            Este álbum tem {availableInTargetAlbum} referências disponíveis. A compra será liberada quando houver 15.
          </p>
        )}

        {/* 1-Click Automatic Selection Bar (hidden once 15/15 scenes are already selected) */}
        {visibleItems.length > 0 && canAutoComplete && pickedIds.length < MAX_SELECTED_ALBUM_SCENES && (
          <div className="mt-6 flex flex-col justify-between gap-4 rounded-[20px] border border-white/10 bg-[#0E0E13] px-5 py-4 sm:flex-row sm:items-center sm:px-6">
            <div className="flex items-start gap-3.5">
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#07070A]">
                <Sparkles className="h-4 w-4 text-[#E5484D]" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-white sm:text-[15px]">
                    {publicCampaign && pickedIds.length > 0 ? 'Complete sua seleção' : 'Prefere mais rapidez? Selecionamos 15 cenas para você'}
                  </h3>
                  {!publicCampaign && <span className="rounded-full bg-[#E5484D]/15 px-2 py-0.5 text-[11px] font-semibold text-[#FF6B70]">
                    1 clique
                  </span>}
                </div>
                <p className="mt-0.5 text-xs text-zinc-400 sm:text-[13px]">
                  Você pode visualizar, remover ou trocar qualquer imagem depois.
                </p>
                {autoSelectNotice && (
                  <p className="mt-1.5 text-xs font-semibold text-emerald-400" role="status">
                    {autoSelectNotice}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleAutoSelect15}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-semibold text-[#07070A] transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-200 sm:text-[13px]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#E5484D]" />
              {publicCampaign && pickedIds.length > 0 ? "Completar 15 referências" : "Selecionar 15 cenas automaticamente"}
            </button>
          </div>
        )}

        {/* Selected images preview strip — user can inspect, remove or replace any auto/manual pick */}
        {pickedScenes.length > 0 && (
          <div className={publicCampaign && !selectionComplete ? "mt-5 rounded-2xl border border-white/10 bg-[#0E0E13] p-3" : "mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4"}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-emerald-200">
                  {publicCampaign && !selectionComplete ? missingLabel : `Ótimo! Suas imagens estão selecionadas. ${hasSavedPhoto ? 'Confira seu resumo.' : 'Agora falta apenas sua foto!'}`}
                </p>
                <p className="mt-0.5 text-xs text-emerald-100/80">
                  {publicCampaign ? (selectionComplete ? 'Toque em outra referência para escolher qual substituir.' : 'Toque no × para remover uma referência.') : `${pickedScenes.length} ${pickedScenes.length === 1 ? 'imagem escolhida' : 'imagens escolhidas'} · Clique no × de qualquer miniatura para remover ou toque na galeria para trocar.`}
                </p>
              </div>
              {!publicCampaign && <button
                type="button"
                onClick={handleGoToPhotoStep}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-5 py-2.5 text-xs font-bold text-[#07070A] transition-colors hover:bg-emerald-400"
              >
                {hasSavedPhoto ? 'Ir para o resumo do pedido' : 'Avançar para enviar minha foto'}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>}
            </div>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {pickedScenes.map((scene, idx) => (
                <div
                  key={scene.id}
                  className="relative h-16 w-14 shrink-0 overflow-hidden rounded-xl border border-emerald-400/40 bg-[#07070A]"
                >
                  <img
                    src={scene.src}
                    alt={sceneLabel(scene)}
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
                    aria-label={`Remover ${sceneLabel(scene)}`}
                    className={`absolute right-0.5 top-0.5 inline-flex ${publicCampaign ? "h-7 w-7" : "h-4 w-4"} items-center justify-center rounded-full bg-black/80 text-white hover:bg-[#E5484D]`}
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Album filter tabs — synced live with Admin */}
        {(!publicCampaign || albums.length > 1) && <div
          role="tablist"
          aria-label="Filtrar galeria por álbum"
          className="mt-8 flex flex-wrap items-center gap-2 border-b border-white/10 pb-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedAlbumId === 'all'}
            onClick={() => {
              setSelectedAlbumId('all');
              setVisibleCount(publicCampaign ? PUBLIC_INITIAL_VISIBLE_SCENES : INITIAL_VISIBLE_SCENES);
            }}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-semibold transition-all duration-200 ${
              selectedAlbumId === 'all'
                ? 'border-white bg-white text-[#07070A]'
                : 'border-white/12 bg-white/[0.04] text-zinc-300 hover:border-white/35 hover:text-white'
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
                  setVisibleCount(publicCampaign ? PUBLIC_INITIAL_VISIBLE_SCENES : INITIAL_VISIBLE_SCENES);
                }}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-semibold transition-all duration-200 ${
                  active
                    ? 'border-white bg-white text-[#07070A]'
                    : 'border-white/12 bg-white/[0.04] text-zinc-300 hover:border-white/35 hover:text-white'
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
        </div>}

        {/* Active album action bar */}
        {!publicCampaign && activeAlbum && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0E0E13] px-5 py-4">
            <div>
              <div className="flex items-center gap-2.5">
                <strong className="text-sm font-semibold text-white">{activeAlbum.title}</strong>
                {activeAlbum.badge && (
                  <span className="rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
                    {activeAlbum.badge}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-zinc-400">{activeAlbum.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleContinueToStudio(activeAlbum.id, activeAlbum.title)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-[#07070A] transition-colors hover:bg-zinc-200"
            >
              {activeAlbum.subjectType === 'pet' ? 'Usar com meu gato ou cachorro' : 'Usar este álbum no chat'}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {displayedItems.length > 0 ? (
          <>
            <div className={publicCampaign ? "mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4" : "mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}>
              {displayedItems.map((item) => {
                const pickIndex = pickedIds.indexOf(item.id);
                const isPicked = pickIndex !== -1;
                return (
                  <div
                    key={`${item.albumId}-${item.id}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isPicked}
                    aria-label={publicCampaign ? sceneLabel(item) : undefined}
                    onClick={() => togglePick(item)}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        togglePick(item);
                      }
                    }}
                    className={`group relative cursor-pointer overflow-hidden rounded-[24px] border bg-[#0E0E13] text-left transition-all duration-300 select-none hover:-translate-y-1 ${
                      isPicked
                        ? 'border-[#E5484D] ring-2 ring-[#E5484D]/60 shadow-lg shadow-[#E5484D]/15'
                        : 'border-white/10 hover:border-white/30 hover:shadow-xl hover:shadow-black/50'
                    }`}
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden">
                      <img
                        src={item.src}
                        alt={publicCampaign ? sceneLabel(item) : item.alt}
                        width={480}
                        height={600}
                        loading="lazy"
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
                      aria-label={`Ampliar ${sceneLabel(item)}`}
                      title="Ver foto ampliada"
                      className={`absolute inline-flex ${publicCampaign ? "right-2 top-2 h-11 w-11" : "right-3 top-3 h-9 w-9"} items-center justify-center rounded-full border border-white/20 bg-[#070708]/80 text-zinc-200 backdrop-blur-md transition-all hover:scale-105 hover:border-white/50 hover:bg-black hover:text-white`}
                    >
                      <Maximize2 className="h-4 w-4" aria-hidden="true" />
                    </button>

                    {/* Always-visible prominent bottom Select bar */}
                    <div className={`absolute inset-x-0 bottom-0 flex flex-col gap-2.5 ${publicCampaign ? "p-2" : "p-3.5"} sm:p-4`}>
                      {!publicCampaign && <span className="line-clamp-1 text-sm font-semibold text-white sm:text-[13px]">
                        {item.title}
                      </span>}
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
                            {publicCampaign && selectionComplete && item.albumId === pickedScenes[0]?.albumId ? 'Trocar' : 'Selecionar'}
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
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-semibold text-white transition-all hover:border-white hover:bg-white hover:text-[#07070A]"
                >
                  Ver mais cenários ({visibleItems.length - visibleCount} restantes)
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="mt-10 rounded-2xl border border-dashed border-white/15 bg-[#0E0E13] p-10 text-center">
            <p className="text-sm font-medium text-white">{catalogStatus === 'loading' ? 'Carregando referências…' : catalogStatus === 'error' ? 'Não foi possível carregar as referências.' : 'Ainda não temos referências neste álbum.'}</p>
            <p className="mt-1.5 text-xs text-zinc-400">{catalogStatus === 'loading' ? 'Aguarde enquanto buscamos as fotos.' : catalogStatus === 'error' ? 'Atualize a página para tentar novamente.' : 'Escolha outra coleção publicada para continuar.'}</p>
            {!albumSlug && scope === 'general' && <a href="/estudio?colecao=natal#galeria" className="mt-4 inline-block rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-white/35">Coleção especial de Natal</a>}
          </div>
        )}

        {/* Sticky selection bar — shows selected thumbnails and opens QuickAccountModal if logged out */}
        {pickedIds.length > 0 && (() => {
          const resolvedTargetAlbumId =
            pickedScenes[0]?.albumId ??
            activeAlbum?.id ??
            allScenes.find((s) => s.id === pickedIds[0])?.albumId;
          return (
            <div className={publicCampaign ? "sticky bottom-2 z-30 mt-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5484D]/40 bg-[#0A0A0E]/95 px-3 py-3 shadow-2xl backdrop-blur-xl sm:bottom-6" : "sticky bottom-20 sm:bottom-6 z-30 mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5484D]/40 bg-[#0A0A0E]/95 px-4 py-3.5 sm:pr-56 shadow-2xl backdrop-blur-xl"}>
              <div className="flex items-center gap-3">
                {pickedScenes.length > 0 && (
                  <div className="flex -space-x-2">
                    {pickedScenes.slice(0, 4).map((s) => (
                      <img
                        key={s.id}
                        src={s.src}
                        alt={sceneLabel(s)}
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
                  disabled={publicCampaign && !selectionComplete}
                  onClick={() => {
                    // Explicit album links follow the public photo-first journey.
                    void handleContinueToStudio(resolvedTargetAlbumId);
                  }}
                  className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-full bg-[#E5484D] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#d13b40] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {publicCampaign ? (selectionComplete ? (hasSavedPhoto ? 'Revisar pedido' : 'Enviar minha foto') : missingLabel) : `Continuar com ${pickedIds.length} ${pickedIds.length === 1 ? 'foto' : 'fotos'}`}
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
                    {sceneLabel(selected)}
                  </DialogTitle>
                  <p className="mt-1 text-xs text-zinc-400">
                    {selected.albumTitle}
                    {selected.subjectType === 'pet' ? ' · Prompt pronto para substituir por gato ou cachorro' : ''}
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
                        <Plus className="h-3.5 w-3.5" /> {publicCampaign && selectionComplete && selected.albumId === pickedScenes[0]?.albumId ? 'Trocar referência' : 'Selecionar esta foto'}
                      </>
                    )}
                  </button>
                  {!publicCampaign && <button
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
                  </button>}
                </div>
              </div>
              <img
                src={selected.src}
                alt={publicCampaign ? sceneLabel(selected) : selected.alt}
                className="mx-auto mt-4 max-h-[70vh] w-auto rounded-xl border border-white/[0.08] object-contain"
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={replacement !== null} onOpenChange={open => { if (!open) setReplacement(null); }}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto border-white/10 bg-[#0A0A0C] p-4 text-white sm:p-6">
          <DialogTitle>Qual referência deseja substituir?</DialogTitle>
          <DialogDescription className="text-zinc-400">Escolha uma das 15 referências atuais. As demais escolhas serão mantidas.</DialogDescription>
          <div className="grid grid-cols-3 gap-2">
            {pickedScenes.map(scene => (
              <button key={scene.id} type="button" aria-label={`Substituir ${sceneLabel(scene)}`} onClick={() => handleReplacePick(scene.id)} className="overflow-hidden rounded-xl border border-white/15 text-sm font-medium hover:border-white">
                <img src={scene.src} alt={sceneLabel(scene)} className="aspect-square w-full object-cover" />
                <span className="block py-2">{sceneLabel(scene)}</span>
              </button>
            ))}
          </div>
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
