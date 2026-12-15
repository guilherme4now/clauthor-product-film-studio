import { storageProvider, type StorageProvider } from '@/lib/ai/providers.server';
import type { StudioOutputFormat } from '@/lib/studio/format-export';
import {
  MAX_USER_ALBUMS,
  collectAlbumStoragePaths,
  computeAlbumExpiresAt,
  createAlbumSessionId,
  partitionExpiredAlbums,
  type StoredUserAlbumImage,
  type UserAlbumRecord,
  type UserAlbumStatus,
  type UserAlbumsIndex,
} from './user-albums';

const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24; // 24h

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'item';
}

export function userAlbumsIndexPath(userId: string): string {
  return `users/${sanitizeSegment(userId)}/studio-albums/index.json`;
}

function userAlbumImagePath(userId: string, albumId: string, imageId: string, ext: string): string {
  return `users/${sanitizeSegment(userId)}/studio-albums/${sanitizeSegment(albumId)}/${sanitizeSegment(imageId)}.${ext}`;
}

function parseDataUrl(dataUrl: string): { bytes: Uint8Array; mime: string; ext: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const base64 = match[2];
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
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
  const albums = Array.isArray(raw?.albums) ? raw.albums : [];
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
    album.thumbnailPath
      ? storage.createSignedUrl(album.thumbnailPath, SIGNED_URL_TTL_SECONDS).catch(() => null)
      : Promise.resolve(null),
    album.referencePath
      ? storage.createSignedUrl(album.referencePath, SIGNED_URL_TTL_SECONDS).catch(() => null)
      : Promise.resolve(null),
    Promise.all(
      album.images.map(async (img) => {
        const [signed, signedScene] = await Promise.all([
          img.storagePath
            ? storage.createSignedUrl(img.storagePath, SIGNED_URL_TTL_SECONDS).catch(() => null)
            : Promise.resolve(null),
          img.sceneStoragePath
            ? storage.createSignedUrl(img.sceneStoragePath, SIGNED_URL_TTL_SECONDS).catch(() => null)
            : Promise.resolve(null),
        ]);
        const sceneSrc = signedScene ?? img.sceneSrc;
        return {
          ...img,
          sceneSrc,
          imageUrl: signed ?? img.imageUrl ?? sceneSrc,
        };
      }),
    ),
  ]);

  return {
    ...album,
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

export interface SaveUserAlbumInput {
  albumId?: string;
  title: string;
  productName: string;
  catalogAlbumId: string;
  category: 'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet';
  format: StudioOutputFormat;
  status: UserAlbumStatus;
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
      await storage.removeFiles(expiredPaths).catch(() => undefined);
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
      await storage.removeFiles(expiredPaths).catch(() => undefined);
    }
  }

  const existing = active.find((a) => a.id === albumId) ?? null;

  // Upload reference thumbnail if provided as dataUrl and not yet uploaded
  let referencePath = existing?.referencePath;
  if (!referencePath && input.referenceDataUrl?.startsWith('data:image/')) {
    const parsedRef = parseDataUrl(input.referenceDataUrl);
    if (parsedRef && parsedRef.bytes.byteLength <= 6 * 1024 * 1024) {
      const refPath = userAlbumImagePath(userId, albumId, 'ref', parsedRef.ext);
      await storage.uploadBinary(refPath, parsedRef.bytes, parsedRef.mime);
      referencePath = refPath;
    }
  }

  // Upload any newly generated data URLs to Supabase Storage
  const storedImages: StoredUserAlbumImage[] = [];
  for (const img of input.images) {
    const existingImg = existing?.images.find((e) => e.id === img.id);
    let storagePath = img.storagePath || existingImg?.storagePath || '';
    if (img.imageUrl.startsWith('data:image/')) {
      const parsed = parseDataUrl(img.imageUrl);
      if (parsed && parsed.bytes.byteLength <= 10 * 1024 * 1024) {
        const path = storagePath || userAlbumImagePath(userId, albumId, img.id, parsed.ext);
        await storage.uploadBinary(path, parsed.bytes, parsed.mime);
        storagePath = path;
      }
    }
    storedImages.push({
      id: img.id,
      sceneId: img.sceneId,
      sceneTitle: img.sceneTitle,
      sceneSrc: img.sceneSrc,
      sceneStoragePath: img.sceneStoragePath || existingImg?.sceneStoragePath,
      seasonTag: img.seasonTag,
      category: img.category,
      format: img.format,
      watermarked: img.watermarked,
      storagePath,
    });
  }

  const createdAt = existing?.createdAt ?? nowIso;
  const record: UserAlbumRecord = {
    id: albumId,
    ownerUserId: userId,
    title: input.title.trim().slice(0, 120) || 'Álbum do Estúdio',
    productName: input.productName.trim().slice(0, 120) || 'Produto',
    catalogAlbumId: input.catalogAlbumId,
    category: input.category,
    format: input.format,
    status: input.status,
    imageCount: storedImages.length,
    expectedCount: Math.max(storedImages.length, input.expectedCount),
    creditsUsed: Math.max(0, input.creditsUsed),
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
    await storage.removeFiles(paths).catch(() => undefined);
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
    images: source.images.map((img) => ({ ...img })),
    createdAt: nowIso,
    updatedAt: nowIso,
    expiresAt: computeAlbumExpiresAt(nowIso),
  };

  const nextAlbums = [copy, ...idx.albums];
  await writeIndex(userId, nextAlbums, storage);
  return hydrateAlbumUrls(copy, storage);
}
