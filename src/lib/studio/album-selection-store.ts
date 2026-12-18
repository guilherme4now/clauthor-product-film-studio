import { patchOnboardingSession } from '@/lib/onboarding/unified-session';
import { sanitizeStudioSceneRefs, scopeStudioScenes, STUDIO_SELECTION_LIMIT } from '@/lib/studio/studio-selection-rules';
import type { AlbumSubjectType } from '@/lib/studio/albums-catalog';

export const SHARED_ALBUM_SELECTION_KEY = 'clauthor_shared_album_selection_v1';
export const SHARED_ALBUM_SELECTION_EVENT = 'clauthor:album-selection-changed';
export const MAX_SELECTED_ALBUM_SCENES = STUDIO_SELECTION_LIMIT;

export interface SelectedAlbumSceneRef {
  id: string;
  albumId: string;
  title: string;
  src: string;
  storagePath?: string;
  subjectType: AlbumSubjectType;
}

export interface SharedAlbumSelectionState {
  albumId: string | null;
  selectedSceneIds: string[];
  selectedScenes: SelectedAlbumSceneRef[];
  updatedAt: string;
}

function emptySelection(): SharedAlbumSelectionState {
  return {
    albumId: null,
    selectedSceneIds: [],
    selectedScenes: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadSharedAlbumSelection(): SharedAlbumSelectionState {
  if (typeof window === 'undefined') return emptySelection();
  try {
    const raw = window.localStorage.getItem(SHARED_ALBUM_SELECTION_KEY);
    if (!raw) return emptySelection();
    const parsed = JSON.parse(raw) as Partial<SharedAlbumSelectionState>;
    const rawScenes = Array.isArray(parsed.selectedScenes)
      ? parsed.selectedScenes
          .filter(
            (item): item is SelectedAlbumSceneRef =>
              Boolean(item && typeof item.id === 'string' && typeof item.albumId === 'string'),
          )
      : [];
    const albumId = typeof parsed.albumId === 'string' && parsed.albumId.trim() ? parsed.albumId : rawScenes[0]?.albumId ?? null;
    const scenes = sanitizeStudioSceneRefs(rawScenes, albumId);
    const idsFromScenes = scenes.map((s) => s.id);
    const ids = rawScenes.length > 0 ? idsFromScenes : Array.isArray(parsed.selectedSceneIds)
      ? Array.from(
          new Set([
            ...parsed.selectedSceneIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
            ...idsFromScenes,
          ]),
        ).slice(0, MAX_SELECTED_ALBUM_SCENES)
      : idsFromScenes;

    return {
      albumId,
      selectedSceneIds: ids,
      selectedScenes: scenes,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return emptySelection();
  }
}

function emitSelectionChange(next: SharedAlbumSelectionState): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent<SharedAlbumSelectionState>(SHARED_ALBUM_SELECTION_EVENT, { detail: next }));
  } catch {
    // ignore event errors
  }
}

export function saveSharedAlbumSelection(
  input: Omit<SharedAlbumSelectionState, 'updatedAt'>,
): SharedAlbumSelectionState {
  const albumId = input.albumId || input.selectedScenes[0]?.albumId || null;
  const dedupScenes = sanitizeStudioSceneRefs(input.selectedScenes, albumId);
  // Legacy callers can supply IDs without references; once references are present,
  // only IDs from the verified album/subject may survive.
  const dedupIds = input.selectedScenes.length > 0 ? dedupScenes.map(scene => scene.id) :
    Array.from(new Set(input.selectedSceneIds.filter(Boolean))).slice(0, MAX_SELECTED_ALBUM_SCENES);

  const next: SharedAlbumSelectionState = {
    albumId,
    selectedSceneIds: dedupIds,
    selectedScenes: dedupScenes,
    updatedAt: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SHARED_ALBUM_SELECTION_KEY, JSON.stringify(next));
      // Mirror into legacy key as well so older readers stay in sync
      if (next.selectedSceneIds.length > 0) {
        window.sessionStorage.setItem('clauthor_preselected_scenes', JSON.stringify(next.selectedSceneIds));
      } else {
        window.sessionStorage.removeItem('clauthor_preselected_scenes');
      }
    } catch {
      // ignore quota errors
    }

    if (next.albumId) {
      patchOnboardingSession((current) => ({
        entrySource: current.entrySource ?? 'album',
        albumDraft: {
          ...current.albumDraft,
          albumId: next.albumId!,
          imageCount: Math.max(1, next.selectedSceneIds.length || 15),
          updatedAt: next.updatedAt,
        },
      }));
    }
  }

  emitSelectionChange(next);
  return next;
}

export function toggleSharedAlbumScene(scene: SelectedAlbumSceneRef): SharedAlbumSelectionState {
  const saved = loadSharedAlbumSelection();
  const scoped = scopeStudioScenes(saved.selectedScenes, scene);
  const current = { ...saved, selectedScenes: scoped, selectedSceneIds: saved.selectedScenes.length > 0 ? scoped.map(s => s.id) : saved.albumId === scene.albumId ? saved.selectedSceneIds : [] };
  const exists = current.selectedSceneIds.includes(scene.id);
  if (exists) {
    const nextIds = current.selectedSceneIds.filter((id) => id !== scene.id);
    const nextScenes = current.selectedScenes.filter((s) => s.id !== scene.id);
    return saveSharedAlbumSelection({
      albumId: nextScenes[0]?.albumId ?? (nextIds.length > 0 ? current.albumId : null),
      selectedSceneIds: nextIds,
      selectedScenes: nextScenes,
    });
  }
  if (current.selectedSceneIds.length >= MAX_SELECTED_ALBUM_SCENES) {
    return current;
  }
  return saveSharedAlbumSelection({
    albumId: scene.albumId,
    selectedSceneIds: [...current.selectedSceneIds, scene.id],
    selectedScenes: [...current.selectedScenes.filter((s) => s.id !== scene.id), scene],
  });
}

export function removeSharedAlbumScene(sceneId: string): SharedAlbumSelectionState {
  const current = loadSharedAlbumSelection();
  const nextIds = current.selectedSceneIds.filter((id) => id !== sceneId);
  const nextScenes = current.selectedScenes.filter((s) => s.id !== sceneId);
  return saveSharedAlbumSelection({
    albumId: nextScenes[0]?.albumId ?? (nextIds.length > 0 ? current.albumId : null),
    selectedSceneIds: nextIds,
    selectedScenes: nextScenes,
  });
}

export function clearSharedAlbumSelection(): SharedAlbumSelectionState {
  return saveSharedAlbumSelection({
    albumId: null,
    selectedSceneIds: [],
    selectedScenes: [],
  });
}

export function subscribeSharedAlbumSelection(
  listener: (state: SharedAlbumSelectionState) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = (event: Event) => {
    const detail = (event as CustomEvent<SharedAlbumSelectionState>).detail;
    listener(detail ?? loadSharedAlbumSelection());
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === SHARED_ALBUM_SELECTION_KEY) {
      listener(loadSharedAlbumSelection());
    }
  };
  window.addEventListener(SHARED_ALBUM_SELECTION_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SHARED_ALBUM_SELECTION_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
