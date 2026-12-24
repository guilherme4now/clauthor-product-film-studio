import type { StudioAlbum } from './albums-catalog';

type CatalogResponse = { ok: boolean; albums: StudioAlbum[] };
const pending = new Map<string, Promise<CatalogResponse>>();

// Only coalesce simultaneous browser requests; do not retain stale published data.
export function sharePublicCatalogRequest(key: string, fetcher: () => Promise<CatalogResponse>): Promise<CatalogResponse> {
  if (typeof window === 'undefined') return fetcher();
  const existing = pending.get(key);
  if (existing) return existing;
  const request = Promise.resolve().then(fetcher).finally(() => { pending.delete(key); });
  pending.set(key, request);
  return request;
}
