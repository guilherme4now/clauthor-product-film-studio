import type { StudioOutputFormat } from '@/lib/studio/format-export';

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
}

export interface UserAlbumRecord {
  id: string;
  ownerUserId: string;
  title: string;
  productName: string;
  catalogAlbumId: string;
  category: 'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet';
  format: StudioOutputFormat;
  status: UserAlbumStatus;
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

export function collectAlbumStoragePaths(album: UserAlbumRecord): string[] {
  const paths: string[] = [];
  if (album.thumbnailPath) paths.push(album.thumbnailPath);
  if (album.referencePath) paths.push(album.referencePath);
  for (const img of album.images) {
    if (img.storagePath) paths.push(img.storagePath);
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
