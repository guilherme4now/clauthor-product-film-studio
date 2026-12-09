import { createServiceClient } from '@/lib/backend/clients.server';
import { storageProvider, visionAIProvider } from '@/lib/ai/providers.server';
import {
  BUILTIN_STUDIO_ALBUMS,
  EMPTY_STUDIO_ALBUMS_STORE,
  buildDefaultSwapPrompt,
  filterPublishedAlbums,
  mergeStudioAlbums,
  slugifyAlbumTitle,
  type AlbumSubjectType,
  type PetSpeciesTag,
  type StudioAlbum,
  type StudioAlbumScene,
  type StudioAlbumsStore,
} from './albums-catalog';

const CATALOG_STORE_PATH = 'system/studio-albums/catalog.json';
const SCENE_IMAGE_PREFIX = 'system/studio-albums/images/';
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24; // 24h
const SIGNED_URL_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12h (half of signed URL lifetime)
const MAX_SIGNED_URL_CACHE = 500;
const CATALOG_CACHE_TTL_MS = 60_000; // 60s TTL for public album listings
const ADMIN_ROLE_CACHE_TTL_MS = 60_000;

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();
const signedUrlInFlight = new Map<string, Promise<string | null>>();
let rawStoreCache: { store: StudioAlbumsStore; expiresAt: number } | null = null;
let rawStoreInFlight: Promise<StudioAlbumsStore> | null = null;
const publishedAlbumsCache = new Map<string, { albums: StudioAlbum[]; expiresAt: number }>();
const publishedAlbumsInFlight = new Map<string, Promise<StudioAlbum[]>>();
const adminRoleCache = new Map<string, { isAdmin: boolean; expiresAt: number }>();

/** Clears in-memory catalog & signed URL caches (called on Admin writes and tests). */
export function clearStudioAlbumsCache(opts?: { includeSignedUrls?: boolean }): void {
  rawStoreCache = null;
  rawStoreInFlight = null;
  publishedAlbumsCache.clear();
  publishedAlbumsInFlight.clear();
  if (opts?.includeSignedUrls) {
    signedUrlCache.clear();
    signedUrlInFlight.clear();
  }
}

async function getCachedSignedUrl(storagePath: string): Promise<string | null> {
  const now = Date.now();
  const cached = signedUrlCache.get(storagePath);
  if (cached && now < cached.expiresAt) {
    return cached.url;
  }

  const inflight = signedUrlInFlight.get(storagePath);
  if (inflight) return inflight;

  const task = storageProvider
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS)
    .then((signed) => {
      if (signed) {
        if (signedUrlCache.size >= MAX_SIGNED_URL_CACHE && !signedUrlCache.has(storagePath)) {
          const oldest = signedUrlCache.keys().next().value;
          if (oldest) signedUrlCache.delete(oldest);
        }
        signedUrlCache.set(storagePath, { url: signed, expiresAt: Date.now() + SIGNED_URL_CACHE_TTL_MS });
      }
      return signed;
    })
    .catch(() => null)
    .finally(() => {
      signedUrlInFlight.delete(storagePath);
    });

  signedUrlInFlight.set(storagePath, task);
  return task;
}

async function requireAdminRole(userId: string): Promise<boolean> {
  const cached = adminRoleCache.get(userId);
  if (cached && Date.now() < cached.expiresAt) return cached.isAdmin;
  try {
    const admin = createServiceClient();
    const { data, error } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .eq('role', 'admin')
      .maybeSingle();
    const isAdmin = !error && Boolean(data);
    if (adminRoleCache.size >= 256 && !adminRoleCache.has(userId)) {
      const oldest = adminRoleCache.keys().next().value;
      if (oldest) adminRoleCache.delete(oldest);
    }
    adminRoleCache.set(userId, { isAdmin, expiresAt: Date.now() + ADMIN_ROLE_CACHE_TTL_MS });
    return isAdmin;
  } catch {
    return false;
  }
}

function extensionForMime(mime: string): string {
  const clean = mime.split(';')[0]?.trim().toLowerCase();
  if (clean === 'image/png') return 'png';
  if (clean === 'image/webp') return 'webp';
  return 'jpg';
}

function decodeBase64ToBytes(rawBase64: string): Uint8Array {
  const stripped = rawBase64.includes(',') ? rawBase64.split(',')[1] ?? '' : rawBase64;
  const bin = atob(stripped);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function readRawStore(opts?: { bypassCache?: boolean }): Promise<StudioAlbumsStore> {
  if (!opts?.bypassCache && rawStoreCache && Date.now() < rawStoreCache.expiresAt) {
    return rawStoreCache.store;
  }
  if (!opts?.bypassCache && rawStoreInFlight) {
    return rawStoreInFlight;
  }

  const task = storageProvider
    .readJson<StudioAlbumsStore>(CATALOG_STORE_PATH, EMPTY_STUDIO_ALBUMS_STORE)
    .then((raw) => {
      const normalized: StudioAlbumsStore = {
        version: raw.version ?? 1,
        albums: Array.isArray(raw.albums) ? raw.albums : [],
        deletedAlbumIds: Array.isArray(raw.deletedAlbumIds) ? raw.deletedAlbumIds : [],
        deletedSceneIds: Array.isArray(raw.deletedSceneIds) ? raw.deletedSceneIds : [],
      };
      rawStoreCache = { store: normalized, expiresAt: Date.now() + CATALOG_CACHE_TTL_MS };
      return normalized;
    })
    .catch(() => EMPTY_STUDIO_ALBUMS_STORE)
    .finally(() => {
      rawStoreInFlight = null;
    });

  if (!opts?.bypassCache) {
    rawStoreInFlight = task;
  }
  return task;
}

async function writeRawStore(store: StudioAlbumsStore): Promise<void> {
  await storageProvider.writeJson(CATALOG_STORE_PATH, store);
  clearStudioAlbumsCache();
  rawStoreCache = { store, expiresAt: Date.now() + CATALOG_CACHE_TTL_MS };
}

/** Hydrates any admin-uploaded storage paths into cached signed URLs (deduplicated per path) so images render across /estudio, /space and /admin without N+1 storage calls. */
async function hydrateAlbums(albums: StudioAlbum[]): Promise<StudioAlbum[]> {
  const uniquePaths = new Set<string>();
  for (const album of albums) {
    for (const scene of album.scenes) {
      if (scene.storagePath) uniquePaths.add(scene.storagePath);
    }
  }

  const signedMap = new Map<string, string>();
  if (uniquePaths.size > 0) {
    await Promise.all(
      Array.from(uniquePaths).map(async (path) => {
        const url = await getCachedSignedUrl(path);
        if (url) signedMap.set(path, url);
      }),
    );
  }

  return albums.map((album) => {
    const hydratedScenes = album.scenes.map((scene) => {
      if (!scene.storagePath) return scene;
      const signed = signedMap.get(scene.storagePath);
      return signed ? { ...scene, src: signed } : scene;
    });
    const cover =
      album.coverSrc && !album.coverSrc.startsWith('storage:')
        ? hydratedScenes.find((s) => s.storagePath && album.coverSrc.includes(s.storagePath))?.src ||
          album.coverSrc
        : hydratedScenes[0]?.src || album.coverSrc;
    return {
      ...album,
      coverSrc: cover || hydratedScenes[0]?.src || '',
      scenes: hydratedScenes,
    };
  });
}

export async function listPublishedAlbumsServer(
  surface?: 'estudio' | 'chat',
): Promise<StudioAlbum[]> {
  const cacheKey = surface ?? 'all';
  const cached = publishedAlbumsCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.albums;
  }

  const inflight = publishedAlbumsInFlight.get(cacheKey);
  if (inflight) return inflight;

  const task = (async () => {
    const store = await readRawStore();
    const merged = mergeStudioAlbums(store, BUILTIN_STUDIO_ALBUMS);
    const filtered = surface
      ? filterPublishedAlbums(merged, surface)
      : merged.filter((a) => a.isPublished && a.scenes.length > 0);
    const hydrated = await hydrateAlbums(filtered);
    publishedAlbumsCache.set(cacheKey, {
      albums: hydrated,
      expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
    });
    return hydrated;
  })().finally(() => {
    publishedAlbumsInFlight.delete(cacheKey);
  });

  publishedAlbumsInFlight.set(cacheKey, task);
  return task;
}

export async function listAdminAlbumsServer(
  callerUserId: string,
): Promise<{ ok: true; albums: StudioAlbum[] } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }
  const store = await readRawStore();
  const merged = mergeStudioAlbums(store, BUILTIN_STUDIO_ALBUMS);
  const hydrated = await hydrateAlbums(merged);
  return { ok: true, albums: hydrated };
}

export type UpsertAlbumInput = {
  id?: string;
  title: string;
  subtitle?: string;
  theme: string;
  badge?: string;
  subjectType: AlbumSubjectType;
  showInEstudio: boolean;
  showInChat: boolean;
  isPublished: boolean;
};

export async function upsertStudioAlbumServer(
  callerUserId: string,
  input: UpsertAlbumInput,
): Promise<{ ok: true; album: StudioAlbum; albums: StudioAlbum[] } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }

  const store = await readRawStore();
  const merged = mergeStudioAlbums(store, BUILTIN_STUDIO_ALBUMS);
  const existing = input.id ? merged.find((a) => a.id === input.id) : undefined;
  const albumId = existing?.id ?? `album-${slugifyAlbumTitle(input.title)}-${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  const updatedAlbum: StudioAlbum = {
    id: albumId,
    slug: existing?.slug ?? slugifyAlbumTitle(input.title),
    title: input.title.trim(),
    subtitle: input.subtitle?.trim() || `Cenários prontos de ${input.theme.trim()}`,
    theme: input.theme.trim(),
    badge: input.badge?.trim() || undefined,
    subjectType: input.subjectType,
    coverSrc: existing?.coverSrc ?? '',
    showInEstudio: input.showInEstudio,
    showInChat: input.showInChat,
    isPublished: input.isPublished,
    isBuiltIn: existing?.isBuiltIn ?? false,
    scenes: existing?.scenes ?? [],
    updatedAt: now,
  };

  // Strip transient signed URLs before persisting scenes with storagePath
  const persistedAlbum: StudioAlbum = {
    ...updatedAlbum,
    scenes: updatedAlbum.scenes.map((s) => (s.storagePath ? { ...s, src: '' } : s)),
  };

  const nextAlbums = store.albums.filter((a) => a.id !== albumId);
  nextAlbums.unshift(persistedAlbum);
  const nextStore: StudioAlbumsStore = {
    ...store,
    albums: nextAlbums,
    deletedAlbumIds: store.deletedAlbumIds.filter((id) => id !== albumId),
  };

  await writeRawStore(nextStore);
  const hydrated = await hydrateAlbums(mergeStudioAlbums(nextStore, BUILTIN_STUDIO_ALBUMS));
  const resolved = hydrated.find((a) => a.id === albumId) ?? updatedAlbum;
  return { ok: true, album: resolved, albums: hydrated };
}

export async function deleteStudioAlbumServer(
  callerUserId: string,
  albumId: string,
): Promise<{ ok: true; albums: StudioAlbum[] } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }

  const store = await readRawStore();
  const target = store.albums.find((a) => a.id === albumId);
  if (target) {
    const pathsToRemove = target.scenes
      .map((s) => s.storagePath)
      .filter((p): p is string => Boolean(p && p.startsWith(SCENE_IMAGE_PREFIX)));
    if (pathsToRemove.length > 0) {
      await storageProvider.removeFiles(pathsToRemove).catch(() => {});
    }
  }

  const nextStore: StudioAlbumsStore = {
    ...store,
    albums: store.albums.filter((a) => a.id !== albumId),
    deletedAlbumIds: Array.from(new Set([...store.deletedAlbumIds, albumId])),
  };

  await writeRawStore(nextStore);
  const hydrated = await hydrateAlbums(mergeStudioAlbums(nextStore, BUILTIN_STUDIO_ALBUMS));
  return { ok: true, albums: hydrated };
}

export type UploadSceneInput = {
  albumId: string;
  title: string;
  alt?: string;
  swapPrompt?: string;
  subjectType?: AlbumSubjectType;
  petSpecies?: PetSpeciesTag;
  referenceSpecies?: 'dog' | 'cat';
  imageBase64: string;
  mimeType: string;
  width?: number;
  height?: number;
};

export async function uploadStudioAlbumSceneServer(
  callerUserId: string,
  input: UploadSceneInput,
): Promise<{ ok: true; scene: StudioAlbumScene; albums: StudioAlbum[] } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }

  const bytes = decodeBase64ToBytes(input.imageBase64);
  if (bytes.byteLength === 0 || bytes.byteLength > 8 * 1024 * 1024) {
    return { ok: false, error: 'A imagem deve ter entre 1 KB e 8 MB.' };
  }

  const store = await readRawStore();
  const merged = mergeStudioAlbums(store, BUILTIN_STUDIO_ALBUMS);
  const album = merged.find((a) => a.id === input.albumId);
  if (!album) {
    return { ok: false, error: 'Álbum não encontrado.' };
  }

  const sceneId = `scene-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}`;
  const ext = extensionForMime(input.mimeType);
  const storagePath = `${SCENE_IMAGE_PREFIX}${album.id}/${sceneId}.${ext}`;
  const cleanMime = input.mimeType.split(';')[0]?.trim().toLowerCase() || 'image/jpeg';

  await storageProvider.uploadBinary(storagePath, bytes, cleanMime);

  const subjectType = input.subjectType ?? album.subjectType;
  const petSpecies = subjectType === 'pet' ? input.petSpecies ?? 'both' : undefined;
  const alt = input.alt?.trim() || `${input.title.trim()} — cenário do álbum ${album.title}`;
  const swapPrompt =
    input.swapPrompt?.trim() ||
    buildDefaultSwapPrompt({
      title: input.title,
      alt,
      subjectType,
      theme: album.theme,
      petSpecies,
    });

  const newScene: StudioAlbumScene = {
    id: sceneId,
    title: input.title.trim(),
    alt,
    src: '',
    storagePath,
    swapPrompt,
    subjectType,
    petSpecies,
    referenceSpecies: input.referenceSpecies,
    categories: Array.from(new Set([album.theme, subjectType === 'pet' ? 'Pets' : 'Campanha'])),
    width: input.width,
    height: input.height,
    isBuiltIn: false,
    createdAt: new Date().toISOString(),
  };

  const existingStored = store.albums.find((a) => a.id === album.id);
  const updatedStoredAlbum: StudioAlbum = existingStored
    ? {
        ...existingStored,
        scenes: [newScene, ...existingStored.scenes],
        updatedAt: new Date().toISOString(),
      }
    : {
        ...album,
        scenes: [newScene, ...album.scenes.map((s) => (s.storagePath ? { ...s, src: '' } : s))],
        updatedAt: new Date().toISOString(),
      };

  const nextStore: StudioAlbumsStore = {
    ...store,
    albums: [updatedStoredAlbum, ...store.albums.filter((a) => a.id !== album.id)],
    deletedSceneIds: store.deletedSceneIds.filter((id) => id !== sceneId),
  };

  await writeRawStore(nextStore);
  const hydrated = await hydrateAlbums(mergeStudioAlbums(nextStore, BUILTIN_STUDIO_ALBUMS));
  const hydratedScene =
    hydrated.find((a) => a.id === album.id)?.scenes.find((s) => s.id === sceneId) ?? newScene;

  return { ok: true, scene: hydratedScene, albums: hydrated };
}

export type UpdateSceneInput = {
  albumId: string;
  sceneId: string;
  title?: string;
  alt?: string;
  swapPrompt?: string;
  petSpecies?: PetSpeciesTag;
  referenceSpecies?: 'dog' | 'cat';
};

export async function updateStudioAlbumSceneServer(
  callerUserId: string,
  input: UpdateSceneInput,
): Promise<{ ok: true; albums: StudioAlbum[] } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }

  const store = await readRawStore();
  const merged = mergeStudioAlbums(store, BUILTIN_STUDIO_ALBUMS);
  const album = merged.find((a) => a.id === input.albumId);
  if (!album) {
    return { ok: false, error: 'Álbum não encontrado.' };
  }

  const targetScene = album.scenes.find((s) => s.id === input.sceneId);
  if (!targetScene) {
    return { ok: false, error: 'Imagem do álbum não encontrada.' };
  }

  const patchedScene: StudioAlbumScene = {
    ...targetScene,
    src: targetScene.storagePath ? '' : targetScene.src,
    title: input.title?.trim() || targetScene.title,
    alt: input.alt?.trim() || targetScene.alt,
    swapPrompt: input.swapPrompt?.trim() || targetScene.swapPrompt,
    petSpecies: input.petSpecies ?? targetScene.petSpecies,
    referenceSpecies: input.referenceSpecies ?? targetScene.referenceSpecies,
  };

  const existingStored = store.albums.find((a) => a.id === album.id);
  const baseScenes = existingStored
    ? existingStored.scenes
    : album.scenes.map((s) => (s.storagePath ? { ...s, src: '' } : s));

  const hasSceneInStored = baseScenes.some((s) => s.id === input.sceneId);
  const nextScenes = hasSceneInStored
    ? baseScenes.map((s) => (s.id === input.sceneId ? patchedScene : s))
    : [patchedScene, ...baseScenes];

  const updatedStoredAlbum: StudioAlbum = {
    ...(existingStored ?? album),
    scenes: nextScenes,
    updatedAt: new Date().toISOString(),
  };

  const nextStore: StudioAlbumsStore = {
    ...store,
    albums: [updatedStoredAlbum, ...store.albums.filter((a) => a.id !== album.id)],
  };

  await writeRawStore(nextStore);
  const hydrated = await hydrateAlbums(mergeStudioAlbums(nextStore, BUILTIN_STUDIO_ALBUMS));
  return { ok: true, albums: hydrated };
}

export async function deleteStudioAlbumSceneServer(
  callerUserId: string,
  albumId: string,
  sceneId: string,
): Promise<{ ok: true; albums: StudioAlbum[] } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }

  const store = await readRawStore();
  const existingStored = store.albums.find((a) => a.id === albumId);
  const sceneToDelete = existingStored?.scenes.find((s) => s.id === sceneId);
  if (sceneToDelete?.storagePath && sceneToDelete.storagePath.startsWith(SCENE_IMAGE_PREFIX)) {
    await storageProvider.removeFiles([sceneToDelete.storagePath]).catch(() => {});
  }

  const nextAlbums = store.albums.map((a) =>
    a.id === albumId
      ? {
          ...a,
          scenes: a.scenes.filter((s) => s.id !== sceneId),
          updatedAt: new Date().toISOString(),
        }
      : a,
  );

  const nextStore: StudioAlbumsStore = {
    ...store,
    albums: nextAlbums,
    deletedSceneIds: Array.from(new Set([...store.deletedSceneIds, sceneId])),
  };

  await writeRawStore(nextStore);
  const hydrated = await hydrateAlbums(mergeStudioAlbums(nextStore, BUILTIN_STUDIO_ALBUMS));
  return { ok: true, albums: hydrated };
}

export async function suggestStudioScenePromptServer(
  callerUserId: string,
  input: {
    imageBase64: string;
    mimeType: string;
    subjectType: AlbumSubjectType;
    theme: string;
    title?: string;
  },
): Promise<{ ok: true; swapPrompt: string; alt: string; title: string } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }

  const cleanMime = input.mimeType.split(';')[0]?.trim().toLowerCase() || 'image/jpeg';
  const dataUrl = input.imageBase64.startsWith('data:image/')
    ? input.imageBase64
    : `data:${cleanMime};base64,${input.imageBase64}`;

  const subjectRule =
    input.subjectType === 'pet'
      ? 'This scene is for a Pet Album. The prompt MUST instruct replacing ONLY the pet in Image 1 with the exact uploaded pet ("dog or cat") from Image 2, preserving exact coat color, markings, eye color, ear shape, snout/whiskers, body size/build and expression, while harmonizing fur and eyes into the exact color temperature and lighting of Image 1 in 8K quality.'
      : input.subjectType === 'produto'
        ? 'This scene is for a Product Album. The prompt MUST instruct replacing ONLY the featured product in Image 1 with the exact uploaded product from Image 2, removing unrelated placeholder props, preserving label typography, logo, shape and packaging 100%, and matching directional lighting, contact shadows and color grading in 8K commercial quality.'
        : 'The prompt MUST instruct completely erasing the placeholder person/family/baby in Image 1 and re-photographing the exact real customer from Image 2 — preserving 100% of their exact face, facial traits, nose, mouth, lips, natural smile/teeth, eye color, natural eyebrows, natural eyelashes, hair/beard, hands/fingers, real body weight (peso), real height (altura), and full body silhouette with ZERO AI beautification or slimming, refitting the wardrobe naturally around their real body, and harmonizing their face/hands/skin color temperature, key light, shadows and rim light 1:1 with Image 1 in 8K editorial quality.';

  const res = await visionAIProvider.analyzeMedia({
    systemPrompt:
      'You are a Master Art Director & Studio Lighting Specialist creating precision 8K AI image-swap prompts for Clauthor Studio. Reply ONLY with valid JSON: {"title":"Short Portuguese title (max 50 chars)","alt":"Portuguese visual description (max 180 chars)","swapPrompt":"Detailed English 8K image-editing prompt (max 750 chars)"}.',
    userPrompt: `Album theme: ${input.theme}. Suggested title: ${input.title || '(create one)'}.\n${subjectRule}\nIn swapPrompt, explicitly describe: (1) exact key light direction & color temperature (warm firelight, cool snowy daylight, studio strobe, rim light), (2) camera distance/framing (close-up, medium, full-body), (3) wardrobe/props/background colors so the customer's face and skin match the exact color and lighting of this uploaded scene seamlessly.`,
    images: [{ dataUrl, label: 'Reference scene' }],
    maxTokens: 780,
  });

  if (!res.ok) {
    const fallbackTitle = input.title?.trim() || `Cenário ${input.theme}`;
    return {
      ok: true,
      title: fallbackTitle,
      alt: `${fallbackTitle} — cenário de estúdio temático de ${input.theme}.`,
      swapPrompt: buildDefaultSwapPrompt({
        title: fallbackTitle,
        subjectType: input.subjectType,
        theme: input.theme,
      }),
    };
  }

  try {
    const match = res.text.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : res.text) as {
      title?: string;
      alt?: string;
      swapPrompt?: string;
    };
    const finalTitle = parsed.title?.trim() || input.title?.trim() || `Cenário ${input.theme}`;
    const finalAlt = parsed.alt?.trim() || `${finalTitle} — cenário temático de ${input.theme}.`;
    const finalPrompt =
      parsed.swapPrompt?.trim() ||
      buildDefaultSwapPrompt({
        title: finalTitle,
        alt: finalAlt,
        subjectType: input.subjectType,
        theme: input.theme,
      });
    return { ok: true, title: finalTitle, alt: finalAlt, swapPrompt: finalPrompt };
  } catch {
    const fallbackTitle = input.title?.trim() || `Cenário ${input.theme}`;
    return {
      ok: true,
      title: fallbackTitle,
      alt: `${fallbackTitle} — cenário temático de ${input.theme}.`,
      swapPrompt: buildDefaultSwapPrompt({
        title: fallbackTitle,
        subjectType: input.subjectType,
        theme: input.theme,
      }),
    };
  }
}
