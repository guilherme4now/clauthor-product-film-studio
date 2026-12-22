import type { StudioAlbum } from './albums-catalog';

type PublicCatalog = { ok: boolean; albums: StudioAlbum[] };

/** Share only concurrent browser requests. Never keep resolved catalogs after
 * completion: admin changes and failed retries must be visible immediately. */
export function createPublicCatalogRequestPool<T>() {
  const inFlight = new Map<string, Promise<T>>();
  return (albumSlug: string | undefined, load: () => Promise<T>): Promise<T> => {
    const key = albumSlug?.trim() || '';
    const existing = inFlight.get(key);
    if (existing) return existing;
    const pending = Promise.resolve().then(load);
    inFlight.set(key, pending);
    const clear = () => { if (inFlight.get(key) === pending) inFlight.delete(key); };
    void pending.then(clear, clear);
    return pending;
  };
}

// Called only in client-side effects, never inside a server request.
export function createResilientPublicCatalogRequest(wait = () => new Promise<void>(resolve => setTimeout(resolve, 450))) {
  const pool = createPublicCatalogRequestPool<PublicCatalog>();
  return (albumSlug: string | undefined, load: () => Promise<PublicCatalog>) => pool(albumSlug, async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await load();
        if (!result.ok || !Array.isArray(result.albums)) throw new Error('Catálogo indisponível.');
        return result;
      } catch (error) {
        if (attempt === 1) throw error;
        await wait();
      }
    }
    throw new Error('Catálogo indisponível.');
  });
}
export const requestPublicStudioCatalog = createResilientPublicCatalogRequest();
