import { storageProvider, type StorageProvider } from '@/lib/ai/providers.server';
import { safeAlbumImagePath, safeAdminScenePath, protectedAssetState } from './album-asset-security';
import { getStudioGenerationProof } from './album-generation-proof.server';
import type { StudioOutputFormat } from '@/lib/studio/format-export';
import {
  MAX_IMAGE_VARIATIONS,
  VARIATION_LIMIT_MESSAGE,
  buildAlbumVisualContext,
  isAlbumPaidRecord,
  type AlbumVisualContext,
} from '@/lib/studio/album-visual-context';
import {
  MAX_USER_ALBUMS,
  clampVariationCount,
  collectAlbumStoragePaths,
  computeAlbumExpiresAt,
  createAlbumSessionId,
  ensureImageVersions,
  partitionExpiredAlbums,
  type AlbumImageVersion,
  type StoredUserAlbumImage,
  type UserAlbumRecord,
  type UserAlbumStatus,
  type UserAlbumsIndex,
} from './user-albums';

const SIGNED_URL_TTL_SECONDS = 60 * 15; // 15 minutes

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'item';
}

export function userAlbumsIndexPath(userId: string): string {
  return `users/${sanitizeSegment(userId)}/studio-albums/index.json`;
}

export function isOwnedUserAlbumPath(userId: string, path: string | undefined): path is string {
  return safeAlbumImagePath(userId, path);
}

function userAlbumImagePath(userId: string, albumId: string, imageId: string, ext: string): string {
  return `users/${sanitizeSegment(userId)}/studio-albums/${sanitizeSegment(albumId)}/${sanitizeSegment(imageId)}.${ext}`;
}

function parseDataUrl(dataUrl: string): { bytes: Uint8Array; mime: string; ext: string } | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const base64 = match[2];
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const png = bytes.length > 8 && [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  const jpg = bytes.length > 3 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  const webp = bytes.length > 12 && String.fromCharCode(...bytes.slice(0,4))==='RIFF' && String.fromCharCode(...bytes.slice(8,12))==='WEBP';
  if (!(mime==='image/png'?png:mime==='image/webp'?webp:jpg)) return null;
  return { bytes, mime, ext };
}

function emptyIndex(): UserAlbumsIndex {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    albums: [],
  };
}

async function readIndex(userId: string, storage: StorageProvider): Promise<UserAlbumsIndex> {
  const raw = await storage.readJson<Partial<UserAlbumsIndex>>(userAlbumsIndexPath(userId), emptyIndex());
  const albums = Array.isArray(raw?.albums) ? raw.albums.filter(a => a.ownerUserId === userId) : [];
  return {
    version: 1,
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    albums,
  };
}

async function writeIndex(userId: string, albums: UserAlbumRecord[], storage: StorageProvider): Promise<void> {
  const next: UserAlbumsIndex = {
    version: 1,
    updatedAt: new Date().toISOString(),
    albums: albums.slice(0, MAX_USER_ALBUMS),
  };
  await storage.writeJson(userAlbumsIndexPath(userId), next);
}

async function hydrateAlbumUrls(album: UserAlbumRecord, storage: StorageProvider): Promise<UserAlbumRecord> {
  const [thumbnailUrl, referenceUrl, hydratedImages] = await Promise.all([
    safeAlbumImagePath(album.ownerUserId, album.thumbnailPath)
      ? storage.createSignedUrl(album.thumbnailPath, SIGNED_URL_TTL_SECONDS).catch(() => null)
      : Promise.resolve(null),
    safeAlbumImagePath(album.ownerUserId, album.referencePath)
      ? storage.createSignedUrl(album.referencePath, SIGNED_URL_TTL_SECONDS).catch(() => null)
      : Promise.resolve(null),
    Promise.all(
      album.images.map(async (img) => {
        const [signed, signedScene, hydratedVersions] = await Promise.all([
          safeAlbumImagePath(album.ownerUserId, img.storagePath)
            ? storage.createSignedUrl(img.storagePath, SIGNED_URL_TTL_SECONDS).catch(() => null)
            : Promise.resolve(null),
          safeAdminScenePath(img.sceneStoragePath)
            ? storage.createSignedUrl(img.sceneStoragePath, SIGNED_URL_TTL_SECONDS).catch(() => null)
            : Promise.resolve(null),
          Array.isArray(img.versions) && img.versions.length > 0
            ? Promise.all(
                img.versions.map(async (ver) => {
                  const verSigned = safeAlbumImagePath(album.ownerUserId, ver.storagePath)
                    ? await storage.createSignedUrl(ver.storagePath, SIGNED_URL_TTL_SECONDS).catch(() => null)
                    : null;
                  return {
                    ...ver,
                    imageUrl: verSigned ?? ver.imageUrl,
                  };
                }),
              )
            : Promise.resolve(undefined),
        ]);
        const sceneSrc = signedScene ?? img.sceneSrc;
        const resolvedActiveVersion =
          hydratedVersions?.find((v) => v.id === img.activeVersionId) ??
          hydratedVersions?.[hydratedVersions.length - 1];
        const imageUrl = resolvedActiveVersion?.imageUrl ?? signed ?? img.imageUrl ?? sceneSrc;
        const normalizedVersions: AlbumImageVersion[] =
          hydratedVersions ??
          ensureImageVersions(
            {
              ...img,
              sceneSrc,
              imageUrl,
            },
            album.createdAt,
          );
        const derivedVariationCount = Math.max(
          clampVariationCount(img.variationCount),
          clampVariationCount(normalizedVersions.filter((v) => v.versionNumber > 0).length),
        );
        return {
          ...img,
          sceneSrc,
          imageUrl,
          variationCount: derivedVariationCount,
          activeVersionId: img.activeVersionId || resolvedActiveVersion?.id || normalizedVersions[0]?.id,
          versions: normalizedVersions,
        };
      }),
    ),
  ]);

  const visualContext =
    album.visualContext ??
    buildAlbumVisualContext({
      albumId: album.id,
      albumTitle: album.title,
      theme: album.images[0]?.seasonTag || album.title,
      category: album.category,
      productName: album.productName,
      outputFormat: album.format,
    });

  return {
    ...album,
    isPaid: isAlbumPaidRecord(album),
    visualContext,
    thumbnailUrl: thumbnailUrl ?? hydratedImages[0]?.imageUrl ?? album.thumbnailUrl,
    referenceUrl: referenceUrl ?? album.referenceUrl,
    images: hydratedImages,
  };
}

function filterUnreferencedStoragePaths(
  candidatePaths: string[],
  remainingAlbums: UserAlbumRecord[],
): string[] {
  if (candidatePaths.length === 0) return [];
  const stillReferenced = new Set(
    remainingAlbums.flatMap((album) => collectAlbumStoragePaths(album)),
  );
  return candidatePaths.filter((path) => path && !stillReferenced.has(path));
}

export interface SaveUserAlbumImageVersionInput {
  id: string;
  versionNumber: number;
  label: string;
  storagePath?: string;
  imageUrl?: string;
  originalPrompt: string;
  editedPrompt?: string;
  feedback?: string;
  finalPrompt: string;
  createdAt: string;
  creditsCharged: number;
}

export interface SaveUserAlbumInput {
  albumId?: string;
  title: string;
  productName: string;
  catalogAlbumId: string;
  category: 'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet';
  format: StudioOutputFormat;
  status: UserAlbumStatus;
  isPaid?: boolean;
  visualContext?: AlbumVisualContext;
  expectedCount: number;
  creditsUsed: number;
  referenceDataUrl?: string;
  images: Array<{
    id: string;
    sceneId: string;
    sceneTitle: string;
    sceneSrc: string;
    sceneStoragePath?: string;
    seasonTag: string;
    category: 'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet';
    format: StudioOutputFormat;
    watermarked: boolean;
    imageUrl: string;
    storagePath?: string;
    variationCount?: number;
    activeVersionId?: string;
    originalPrompt?: string;
    currentPrompt?: string;
    versions?: SaveUserAlbumImageVersionInput[];
  }>;
}

/**
 * Lists all albums for the signed-in user, automatically pruning albums older than 30 days.
 */
export async function listUserAlbumsServer(
  userId: string,
  opts?: { storage?: StorageProvider; nowMs?: number },
): Promise<{ albums: UserAlbumRecord[]; prunedCount: number }> {
  const storage = opts?.storage ?? storageProvider;
  const nowMs = opts?.nowMs ?? Date.now();
  const idx = await readIndex(userId, storage);
  const { active, expired } = partitionExpiredAlbums(idx.albums, nowMs);

  if (expired.length > 0) {
    const expiredPaths = filterUnreferencedStoragePaths(
      expired.flatMap((a) => collectAlbumStoragePaths(a)),
      active,
    );
    if (expiredPaths.length > 0) {
      await storage.removeFiles(expiredPaths.filter(path => safeAlbumImagePath(userId,path))).catch(() => undefined);
    }
    await writeIndex(userId, active, storage).catch(() => undefined);
  }

  const hydrated = await Promise.all(active.map((album) => hydrateAlbumUrls(album, storage)));
  return { albums: hydrated, prunedCount: expired.length };
}

/**
 * Saves or updates a user album record (each new generation uses a unique albumId,
 * so a new album NEVER overwrites an earlier album).
 */
export async function saveUserAlbumServer(
  userId: string,
  input: SaveUserAlbumInput,
  opts?: { storage?: StorageProvider; nowMs?: number },
): Promise<UserAlbumRecord> {
  const storage = opts?.storage ?? storageProvider;
  const nowMs = opts?.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const albumId = input.albumId?.trim() || createAlbumSessionId(nowMs);

  const idx = await readIndex(userId, storage);
  const { active, expired } = partitionExpiredAlbums(idx.albums, nowMs);
  if (expired.length > 0) {
    const expiredPaths = filterUnreferencedStoragePaths(
      expired.flatMap((a) => collectAlbumStoragePaths(a)),
      active,
    );
    if (expiredPaths.length > 0) {
      await storage.removeFiles(expiredPaths.filter(path => safeAlbumImagePath(userId,path))).catch(() => undefined);
    }
  }

  const existing = active.find((a) => a.id === albumId) ?? null;

  // Upload reference thumbnail if provided as dataUrl and not yet uploaded
  let referencePath = safeAlbumImagePath(userId, existing?.referencePath) ? existing.referencePath : undefined;
  if (!referencePath && input.referenceDataUrl?.startsWith('data:image/')) {
    const parsedRef = parseDataUrl(input.referenceDataUrl);
    if (parsedRef && parsedRef.bytes.byteLength <= 6 * 1024 * 1024) {
      const refPath = userAlbumImagePath(userId, albumId, 'ref', parsedRef.ext);
      await storage.uploadBinary(refPath, parsedRef.bytes, parsedRef.mime);
      referencePath = refPath;
    }
  }

  // Upload any newly generated data URLs to Supabase Storage, preserving previous versions
  const storedImages: StoredUserAlbumImage[] = [];
  for (const img of input.images) {
    const existingImg = existing?.images.find((e) => e.id === img.id || e.sceneId === img.sceneId);
    // Never trust paths supplied by the client. Only reuse an existing image bound to this album.
    let storagePath = safeAlbumImagePath(userId, existingImg?.storagePath) ? existingImg.storagePath : '';
    const newBytes = img.imageUrl.startsWith('data:image/');
    const proof = newBytes ? await getStudioGenerationProof(userId,img.imageUrl,storage) : null;
    const replaceWithVerifiedClean = Boolean(existingImg?.watermarked && proof?.clean);
    const writingNewImage = newBytes && (!existingImg || !storagePath || replaceWithVerifiedClean);
    const watermarked = protectedAssetState({existingWatermark:existingImg?.watermarked,newBytes:writingNewImage,generationProof:proof});
    if (writingNewImage) {
      const parsed = parseDataUrl(img.imageUrl);
      if (!parsed || parsed.bytes.byteLength > 10 * 1024 * 1024) throw new Error('Imagem inválida para o álbum.');
      {
        const path = userAlbumImagePath(userId, albumId, `${img.id.slice(0,40)}_${crypto.randomUUID()}`, parsed.ext);
        await storage.uploadBinary(path, parsed.bytes, parsed.mime);
        storagePath = path;
      }
    }

    // Merge and upload version binaries cleanly without ever overwriting prior version files
    const existingVersions = replaceWithVerifiedClean ? [] : existingImg?.versions ?? [];
    // Versions are created by recordAlbumImageVariationServer; client metadata cannot create or overwrite them.
    const mergedVersionMap = new Map<string, AlbumImageVersion>();
    for (const ev of existingVersions) {
      mergedVersionMap.set(ev.id, { ...ev, imageUrl: undefined });
    }

    if (mergedVersionMap.size === 0) {
      const basePrompt = img.originalPrompt || img.currentPrompt || existingImg?.originalPrompt || img.sceneTitle;
      mergedVersionMap.set(`${img.id}_v0`, {
        id: `${img.id}_v0`,
        versionNumber: 0,
        label: 'Original',
        storagePath,
        originalPrompt: basePrompt,
        finalPrompt: basePrompt,
        createdAt: existing?.createdAt ?? nowIso,
        creditsCharged: 1,
      });
    }

    const versions = Array.from(mergedVersionMap.values()).sort(
      (a, b) => a.versionNumber - b.versionNumber,
    );
    const activeVersionId =
      (replaceWithVerifiedClean ? undefined : img.activeVersionId) ||
      existingImg?.activeVersionId ||
      versions[versions.length - 1]?.id;
    const activeVer = versions.find((v) => v.id === activeVersionId) ?? versions[versions.length - 1];
    if (activeVer?.storagePath) {
      storagePath = activeVer.storagePath;
    }

    // Variation count is strictly monotonic on the server so clients can never reset the 2-variation limit
    const persistedVariationCount = Math.max(
      clampVariationCount(existingImg?.variationCount),
      clampVariationCount(img.variationCount),
      clampVariationCount(versions.filter((v) => v.versionNumber > 0).length),
    );

    storedImages.push({
      id: img.id,
      sceneId: img.sceneId,
      sceneTitle: img.sceneTitle,
      sceneSrc: img.sceneSrc,
      sceneStoragePath: safeAdminScenePath(img.sceneStoragePath) ? img.sceneStoragePath : safeAdminScenePath(existingImg?.sceneStoragePath) ? existingImg.sceneStoragePath : undefined,
      seasonTag: img.seasonTag,
      category: img.category,
      format: img.format,
      watermarked,
      storagePath,
      variationCount: persistedVariationCount,
      activeVersionId,
      versions,
      originalPrompt: img.originalPrompt || existingImg?.originalPrompt,
      currentPrompt: img.currentPrompt || activeVer?.finalPrompt || existingImg?.currentPrompt,
    });
  }

  const createdAt = existing?.createdAt ?? nowIso;
  const resolvedVisualContext =
    input.visualContext ??
    existing?.visualContext ??
    buildAlbumVisualContext({
      albumId,
      albumTitle: input.title,
      theme: storedImages[0]?.seasonTag || input.title,
      category: input.category,
      productName: input.productName,
      outputFormat: input.format,
    });
  const isPaid =
    storedImages.length > 0 && storedImages.every((i) => !i.watermarked);

  const record: UserAlbumRecord = {
    id: albumId,
    ownerUserId: userId,
    title: input.title.trim().slice(0, 120) || 'Álbum do Estúdio',
    productName: input.productName.trim().slice(0, 120) || 'Produto',
    catalogAlbumId: input.catalogAlbumId,
    category: input.category,
    format: input.format,
    status: storedImages.some(i => i.watermarked) ? 'preview' : input.status,
    isPaid,
    visualContext: resolvedVisualContext,
    imageCount: storedImages.length,
    expectedCount: Math.max(storedImages.length, input.expectedCount),
    creditsUsed: Math.max(existing?.creditsUsed ?? 0, Math.max(0, input.creditsUsed)),
    thumbnailPath: storedImages[0]?.storagePath || existing?.thumbnailPath,
    referencePath,
    images: storedImages,
    createdAt,
    updatedAt: nowIso,
    expiresAt: existing?.expiresAt ?? computeAlbumExpiresAt(createdAt),
  };

  const nextAlbums = [record, ...active.filter((a) => a.id !== albumId)];
  await writeIndex(userId, nextAlbums, storage);
  return hydrateAlbumUrls(record, storage);
}

/**
 * Checks on the backend whether an album image is still allowed to generate a new variation.
 * Returns the persisted album, target image, current variation count, and referencePath.
 */
export async function checkImageVariationAllowanceServer(
  userId: string,
  albumId: string,
  imageIdOrSceneId: string,
  opts?: { storage?: StorageProvider },
): Promise<
  | {
      allowed: true;
      album: UserAlbumRecord | null;
      image: StoredUserAlbumImage | null;
      variationCount: number;
      nextVariationNumber: number;
    }
  | {
      allowed: false;
      code: 'variation_limit_reached';
      message: string;
      variationCount: number;
    }
> {
  const storage = opts?.storage ?? storageProvider;
  const idx = await readIndex(userId, storage);
  const album = idx.albums.find((a) => a.id === albumId && a.ownerUserId === userId) ?? null;
  if (!album) {
    return {
      allowed: true,
      album: null,
      image: null,
      variationCount: 0,
      nextVariationNumber: 1,
    };
  }
  const image =
    album.images.find((img) => img.id === imageIdOrSceneId || img.sceneId === imageIdOrSceneId) ?? null;
  if (!image) {
    return {
      allowed: true,
      album,
      image: null,
      variationCount: 0,
      nextVariationNumber: 1,
    };
  }
  const existingVersionsCount = Array.isArray(image.versions)
    ? image.versions.filter((v) => v.versionNumber > 0).length
    : 0;
  const variationCount = Math.max(
    clampVariationCount(image.variationCount),
    clampVariationCount(existingVersionsCount),
  );
  if (variationCount >= MAX_IMAGE_VARIATIONS) {
    return {
      allowed: false,
      code: 'variation_limit_reached',
      message: VARIATION_LIMIT_MESSAGE,
      variationCount: MAX_IMAGE_VARIATIONS,
    };
  }
  return {
    allowed: true,
    album,
    image,
    variationCount,
    nextVariationNumber: variationCount + 1,
  };
}

export interface RecordAlbumImageVariationInput {
  albumId: string;
  imageId: string;
  sceneId?: string;
  newImageDataUrl: string;
  originalPrompt: string;
  editedPrompt?: string;
  feedback?: string;
  finalPrompt: string;
  /** If false, keeps the previous version active until the user clicks "Aceitar nova versão". */
  activateImmediately?: boolean;
  creditsCharged?: number;
}

/**
 * Atomically records a single successful image variation on a saved album:
 * - Validates owner scope and the strict max-2 variation limit on the backend.
 * - Stores the new image under a brand-new versioned path so the previous image is preserved.
 * - Never modifies any other image in the album.
 * - Increments `variationCount` (+1) and `album.creditsUsed` (+1).
 */
export async function recordAlbumImageVariationServer(
  userId: string,
  input: RecordAlbumImageVariationInput,
  opts?: { storage?: StorageProvider; nowMs?: number },
): Promise<
  | {
      ok: true;
      album: UserAlbumRecord;
      image: StoredUserAlbumImage;
      newVersion: AlbumImageVersion;
      variationCount: number;
    }
  | {
      ok: false;
      code: 'album_not_found' | 'image_not_found' | 'variation_limit_reached' | 'invalid_image';
      message: string;
      variationCount?: number;
    }
> {
  const storage = opts?.storage ?? storageProvider;
  const nowMs = opts?.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const idx = await readIndex(userId, storage);
  const albumIdx = idx.albums.findIndex((a) => a.id === input.albumId && a.ownerUserId === userId);
  if (albumIdx < 0) {
    return { ok: false, code: 'album_not_found', message: 'Álbum não encontrado.' };
  }
  const album = idx.albums[albumIdx];
  const imgIdx = album.images.findIndex(
    (img) => img.id === input.imageId || (input.sceneId && img.sceneId === input.sceneId),
  );
  if (imgIdx < 0) {
    return { ok: false, code: 'image_not_found', message: 'Imagem não encontrada neste álbum.' };
  }

  const target = album.images[imgIdx];
  const existingVersions = ensureImageVersions(target, album.createdAt).map((v) => ({
    ...v,
    imageUrl: undefined,
  }));
  const currentVariationCount = Math.max(
    clampVariationCount(target.variationCount),
    clampVariationCount(existingVersions.filter((v) => v.versionNumber > 0).length),
  );

  if (currentVariationCount >= MAX_IMAGE_VARIATIONS) {
    return {
      ok: false,
      code: 'variation_limit_reached',
      message: VARIATION_LIMIT_MESSAGE,
      variationCount: MAX_IMAGE_VARIATIONS,
    };
  }

  const parsed = parseDataUrl(input.newImageDataUrl);
  if (!parsed || parsed.bytes.byteLength > 10 * 1024 * 1024) {
    return { ok: false, code: 'invalid_image', message: 'Imagem gerada inválida para salvamento.' };
  }

  const nextVariationNumber = currentVariationCount + 1;
  const newVersionId = `${target.id}_v${nextVariationNumber}_${nowMs}`;
  const versionStoragePath = userAlbumImagePath(userId, album.id, `${target.id.slice(0,40)}_${crypto.randomUUID()}`, parsed.ext);
  await storage.uploadBinary(versionStoragePath, parsed.bytes, parsed.mime);

  const newVersion: AlbumImageVersion = {
    id: newVersionId,
    versionNumber: nextVariationNumber,
    label: `Variação ${nextVariationNumber} de ${MAX_IMAGE_VARIATIONS}`,
    storagePath: versionStoragePath,
    originalPrompt: input.originalPrompt,
    editedPrompt: input.editedPrompt,
    feedback: input.feedback,
    finalPrompt: input.finalPrompt,
    createdAt: nowIso,
    creditsCharged: input.creditsCharged ?? 1,
  };

  const nextVersions = [...existingVersions, newVersion];
  const activate = Boolean(input.activateImmediately);
  const nextActiveVersionId = activate
    ? newVersion.id
    : target.activeVersionId || existingVersions[0]?.id || newVersion.id;
  const activeVersionObj = nextVersions.find((v) => v.id === nextActiveVersionId) ?? newVersion;

  const updatedImage: StoredUserAlbumImage = {
    ...target,
    storagePath: activeVersionObj.storagePath || target.storagePath,
    variationCount: nextVariationNumber,
    activeVersionId: nextActiveVersionId,
    versions: nextVersions,
    originalPrompt: target.originalPrompt || input.originalPrompt,
    currentPrompt: activate ? input.finalPrompt : target.currentPrompt || input.originalPrompt,
  };

  const nextImages = album.images.map((item, i) => (i === imgIdx ? updatedImage : item));
  const updatedAlbum: UserAlbumRecord = {
    ...album,
    images: nextImages,
    creditsUsed: Math.max(0, album.creditsUsed) + Math.max(0, input.creditsCharged ?? 1),
    thumbnailPath: imgIdx === 0 && activate ? updatedImage.storagePath : album.thumbnailPath,
    updatedAt: nowIso,
  };

  const nextAlbums = idx.albums.map((a, i) => (i === albumIdx ? updatedAlbum : a));
  await writeIndex(userId, nextAlbums, storage);

  const hydratedAlbum = await hydrateAlbumUrls(updatedAlbum, storage);
  const hydratedImage = hydratedAlbum.images[imgIdx];
  const hydratedNewVersion =
    hydratedImage.versions?.find((v) => v.id === newVersion.id) ?? newVersion;

  return {
    ok: true,
    album: hydratedAlbum,
    image: hydratedImage,
    newVersion: hydratedNewVersion,
    variationCount: nextVariationNumber,
  };
}

/**
 * Selects which persisted version of an album image is active (accept new version / revert to previous).
 * Strictly NEVER consumes credits and NEVER decrements `variationCount`.
 */
export async function selectAlbumImageVersionServer(
  userId: string,
  input: { albumId: string; imageId: string; versionId: string },
  opts?: { storage?: StorageProvider; nowMs?: number },
): Promise<
  | { ok: true; album: UserAlbumRecord; image: StoredUserAlbumImage }
  | { ok: false; code: 'album_not_found' | 'image_not_found' | 'version_not_found'; message: string }
> {
  const storage = opts?.storage ?? storageProvider;
  const nowIso = new Date(opts?.nowMs ?? Date.now()).toISOString();

  const idx = await readIndex(userId, storage);
  const albumIdx = idx.albums.findIndex((a) => a.id === input.albumId && a.ownerUserId === userId);
  if (albumIdx < 0) {
    return { ok: false, code: 'album_not_found', message: 'Álbum não encontrado.' };
  }
  const album = idx.albums[albumIdx];
  const imgIdx = album.images.findIndex((img) => img.id === input.imageId);
  if (imgIdx < 0) {
    return { ok: false, code: 'image_not_found', message: 'Imagem não encontrada neste álbum.' };
  }

  const target = album.images[imgIdx];
  const versions = ensureImageVersions(target, album.createdAt);
  const chosen = versions.find((v) => v.id === input.versionId);
  if (!chosen) {
    return { ok: false, code: 'version_not_found', message: 'Versão não encontrada no histórico.' };
  }

  const updatedImage: StoredUserAlbumImage = {
    ...target,
    storagePath: chosen.storagePath || target.storagePath,
    activeVersionId: chosen.id,
    currentPrompt: chosen.finalPrompt || target.currentPrompt,
    versions: versions.map((v) => ({ ...v, imageUrl: undefined })),
  };

  const nextImages = album.images.map((item, i) => (i === imgIdx ? updatedImage : item));
  const updatedAlbum: UserAlbumRecord = {
    ...album,
    images: nextImages,
    thumbnailPath: imgIdx === 0 ? updatedImage.storagePath : album.thumbnailPath,
    updatedAt: nowIso,
  };

  const nextAlbums = idx.albums.map((a, i) => (i === albumIdx ? updatedAlbum : a));
  await writeIndex(userId, nextAlbums, storage);
  const hydratedAlbum = await hydrateAlbumUrls(updatedAlbum, storage);
  return {
    ok: true,
    album: hydratedAlbum,
    image: hydratedAlbum.images[imgIdx],
  };
}

/**
 * Deletes a single user album and its stored image files (only removing paths
 * not shared with any remaining duplicated album).
 * Strictly NEVER modifies user credits or token balances.
 */
export async function deleteUserAlbumServer(
  userId: string,
  albumId: string,
  opts?: { storage?: StorageProvider },
): Promise<{ ok: true; deleted: boolean }> {
  const storage = opts?.storage ?? storageProvider;
  const idx = await readIndex(userId, storage);
  const target = idx.albums.find((a) => a.id === albumId);
  if (!target) {
    return { ok: true, deleted: false };
  }

  const remaining = idx.albums.filter((a) => a.id !== albumId);
  const paths = filterUnreferencedStoragePaths(collectAlbumStoragePaths(target), remaining);
  if (paths.length > 0) {
    await storage.removeFiles(paths.filter(path => safeAlbumImagePath(userId,path))).catch(() => undefined);
  }

  await writeIndex(userId, remaining, storage);
  return { ok: true, deleted: true };
}

/**
 * Retrieves a single album strictly scoped to its owner.
 * Returns null if the album does not exist or belongs to another user.
 */
export async function getUserAlbumServer(
  userId: string,
  albumId: string,
  opts?: { storage?: StorageProvider },
): Promise<UserAlbumRecord | null> {
  const storage = opts?.storage ?? storageProvider;
  const idx = await readIndex(userId, storage);
  const found = idx.albums.find((a) => a.id === albumId && a.ownerUserId === userId);
  if (!found) return null;
  return hydrateAlbumUrls(found, storage);
}

/**
 * Duplicates an existing user album into a new independent record (never overwrites original).
 * Shared storage paths are protected by reference counting on delete/expiration, and creditsUsed
 * is set to 0 on the copy so KPIs never double-count credits spent.
 */
export async function duplicateUserAlbumServer(
  userId: string,
  albumId: string,
  opts?: { storage?: StorageProvider; nowMs?: number },
): Promise<UserAlbumRecord | null> {
  const storage = opts?.storage ?? storageProvider;
  const nowMs = opts?.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const idx = await readIndex(userId, storage);
  const source = idx.albums.find((a) => a.id === albumId && a.ownerUserId === userId);
  if (!source) return null;

  const newId = createAlbumSessionId(nowMs);
  const copyTitle = source.title.includes('(Cópia)') ? source.title : `${source.title} (Cópia)`.slice(0, 120);
  const copy: UserAlbumRecord = {
    ...source,
    id: newId,
    ownerUserId: userId,
    title: copyTitle,
    creditsUsed: 0,
    images: source.images.map((img) => ({
      ...img,
      versions: img.versions?.map((v) => ({ ...v })),
    })),
    createdAt: nowIso,
    updatedAt: nowIso,
    expiresAt: computeAlbumExpiresAt(nowIso),
  };

  const nextAlbums = [copy, ...idx.albums];
  await writeIndex(userId, nextAlbums, storage);
  return hydrateAlbumUrls(copy, storage);
}
