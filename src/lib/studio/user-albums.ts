import type { StudioOutputFormat } from '@/lib/studio/format-export';
import {
  MAX_IMAGE_VARIATIONS,
  type AlbumVisualContext,
} from '@/lib/studio/album-visual-context';

export const ALBUM_RETENTION_DAYS = 30;
export const ALBUM_RETENTION_MS = ALBUM_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const MAX_USER_ALBUMS = 100;

export type UserAlbumStatus =
  | 'creating'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'partial'
  | 'preview'
  | 'failed'
  | 'cancelled';

export interface AlbumImageVersion {
  id: string;
  /** 0 = original generated image, 1 = Variação 1 de 2, 2 = Variação 2 de 2 */
  versionNumber: number;
  label: string;
  storagePath: string;
  /** Hydrated signed URL or data URL at read time (never persisted as huge base64 in index.json). */
  imageUrl?: string;
  originalPrompt: string;
  editedPrompt?: string;
  feedback?: string;
  finalPrompt: string;
  createdAt: string;
  creditsCharged: number;
}

export interface StoredUserAlbumImage {
  id: string;
  sceneId: string;
  sceneTitle: string;
  sceneSrc: string;
  /** Optional storage path of the template scene image (for admin-uploaded scenes whose signed URL expires after 24h). */
  sceneStoragePath?: string;
  seasonTag: string;
  category: 'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet';
  format: StudioOutputFormat;
  watermarked: boolean;
  storagePath: string;
  /** Signed or data URL hydrated at read time (never persisted as huge base64 in index.json). */
  imageUrl?: string;
  /** Persisted count of successful variations generated for this image (0..2). Never decremented on version switch. */
  variationCount?: number;
  /** Currently accepted/displayed version id. */
  activeVersionId?: string;
  /** Full version history (Original + up to 2 successful variations). */
  versions?: AlbumImageVersion[];
  /** Original prompt used for this image. */
  originalPrompt?: string;
  /** Latest prompt associated with this image. */
  currentPrompt?: string;
}

export interface UserAlbumRecord {
  /** Frozen references for a server-confirmed paid session, including unfinished positions. */
  deliveryScenes?: Array<{id:string;title:string;src:string;storagePath?:string}>;
  id: string;
  ownerUserId: string;
  title: string;
  productName: string;
  catalogAlbumId: string;
  category: 'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet';
  format: StudioOutputFormat;
  status: UserAlbumStatus;
  /** Explicitly marks paid albums so reopening or editing prompts never asks for album repurchase. */
  isPaid?: boolean;
  /** Global visual bible shared across every image and regeneration in this album. */
  visualContext?: AlbumVisualContext;
  imageCount: number;
  expectedCount: number;
  creditsUsed: number;
  thumbnailPath?: string;
  thumbnailUrl?: string;
  referencePath?: string;
  referenceUrl?: string;
  images: StoredUserAlbumImage[];
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface UserAlbumsIndex {
  version: 1;
  updatedAt: string;
  albums: UserAlbumRecord[];
}

export function createAlbumSessionId(now = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `alb_${now}_${rand}`;
}

export function computeAlbumExpiresAt(createdAtIso: string): string {
  const parsed = Date.parse(createdAtIso);
  const base = Number.isFinite(parsed) ? parsed : Date.now();
  return new Date(base + ALBUM_RETENTION_MS).toISOString();
}

export function isAlbumExpired(album: Pick<UserAlbumRecord, 'createdAt' | 'expiresAt'>, nowMs = Date.now()): boolean {
  const expMs = Date.parse(album.expiresAt || computeAlbumExpiresAt(album.createdAt));
  if (!Number.isFinite(expMs)) return false;
  return expMs <= nowMs;
}

export function getAlbumDaysRemaining(album: Pick<UserAlbumRecord, 'createdAt' | 'expiresAt'>, nowMs = Date.now()): number {
  const expMs = Date.parse(album.expiresAt || computeAlbumExpiresAt(album.createdAt));
  if (!Number.isFinite(expMs)) return ALBUM_RETENTION_DAYS;
  const diff = expMs - nowMs;
  if (diff <= 0) return 0;
  return Math.max(1, Math.ceil(diff / (24 * 60 * 60 * 1000)));
}

/**
 * Splits a list of albums into active (within 30-day retention) and expired (>30 days).
 * Pure function so retention policy is deterministically testable.
 */
export function partitionExpiredAlbums(
  albums: UserAlbumRecord[],
  nowMs = Date.now(),
): { active: UserAlbumRecord[]; expired: UserAlbumRecord[] } {
  const active: UserAlbumRecord[] = [];
  const expired: UserAlbumRecord[] = [];
  for (const album of albums) {
    if (isAlbumExpired(album, nowMs)) {
      expired.push(album);
    } else {
      active.push(album);
    }
  }
  active.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { active, expired };
}

export function clampVariationCount(count: number | undefined): number {
  if (typeof count !== 'number' || !Number.isFinite(count)) return 0;
  return Math.max(0, Math.min(MAX_IMAGE_VARIATIONS, Math.floor(count)));
}

export function ensureImageVersions(img: StoredUserAlbumImage, fallbackCreatedAt?: string): AlbumImageVersion[] {
  if (Array.isArray(img.versions) && img.versions.length > 0) {
    return img.versions;
  }
  const basePrompt = img.originalPrompt || img.currentPrompt || img.sceneTitle;
  return [
    {
      id: `${img.id}_v0`,
      versionNumber: 0,
      label: 'Original',
      storagePath: img.storagePath,
      imageUrl: img.imageUrl,
      originalPrompt: basePrompt,
      finalPrompt: basePrompt,
      createdAt: fallbackCreatedAt || new Date().toISOString(),
      creditsCharged: 1,
    },
  ];
}

export function collectAlbumStoragePaths(album: UserAlbumRecord): string[] {
  const paths: string[] = [];
  if (album.thumbnailPath) paths.push(album.thumbnailPath);
  if (album.referencePath) paths.push(album.referencePath);
  for (const img of album.images) {
    if (img.storagePath) paths.push(img.storagePath);
    if (Array.isArray(img.versions)) {
      for (const ver of img.versions) {
        if (ver.storagePath) paths.push(ver.storagePath);
      }
    }
  }
  return Array.from(new Set(paths));
}

export function formatAlbumProductName(fileName: string | undefined, fallbackTitle: string): string {
  const clean = (fileName || '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length >= 2) {
    return clean.slice(0, 80);
  }
  return fallbackTitle.slice(0, 80) || 'Álbum do Estúdio';
}

export function getAlbumStatusLabel(status: UserAlbumStatus): string {
  switch (status) {
    case 'creating':
      return 'Em criação';
    case 'queued':
      return 'Na fila';
    case 'processing':
      return 'Processando';
    case 'completed':
      return 'Concluído';
    case 'partial':
      return 'Parcial';
    case 'preview':
      return 'Prévia';
    case 'failed':
      return 'Com erro';
    case 'cancelled':
      return 'Cancelado';
  }
}

export function getAlbumProgressPercent(album: Pick<UserAlbumRecord, 'imageCount' | 'expectedCount' | 'status'>): number {
  if (album.status === 'completed') return 100;
  if (album.expectedCount <= 0) return album.imageCount > 0 ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round((album.imageCount / album.expectedCount) * 100)));
}
