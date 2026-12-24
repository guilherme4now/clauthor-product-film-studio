import type { StudioAlbum } from './albums-catalog';

type CatalogResponse = { ok: boolean; albums: StudioAlbum[] };
let pending: Promise<CatalogResponse> | undefined;

// Only coalesce simultaneous browser requests; do not retain stale published data.
export function sharePublicCatalogRequest(fetcher: () => Promise<CatalogResponse>): Promise<CatalogResponse> {
  if (typeof window === 'undefined') return fetcher();
  if (!pending) {
    pending = Promise.resolve().then(fetcher).finally(() => { pending = undefined; });
  }
  return pending;
}
