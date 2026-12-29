import { useCallback, useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { listBrandArtworksFn, refreshBrandArtworkFn, retrySaveBrandArtworkFn } from '@/lib/branding/brand-artwork-history.functions';
import { mergeBrandArtworks, type BrandArtwork } from '@/lib/branding/brand-artwork-history';

type HistoryState = { items: BrandArtwork[]; nextOffset: number | null; loading: boolean; error: string; actionId: string | null };
const empty: HistoryState = { items: [], nextOffset: null, loading: false, error: '', actionId: null };

export function useBrandArtworkLibrary(ownerId: string | undefined, projectId: string | undefined, enabled: boolean) {
  const key = projectId ? JSON.stringify([ownerId ?? 'session', projectId]) : null;
  const [cache, setCache] = useState<Record<string, HistoryState>>({});
  // Keep server function identities out of the fetch effect.
  const list = useServerFn(listBrandArtworksFn);
  const refresh = useServerFn(refreshBrandArtworkFn);
  const save = useServerFn(retrySaveBrandArtworkFn);
  const api = useRef({ list, refresh, save });
  api.current = { list, refresh, save };
  const requests = useRef<Record<string, number>>({});
  const actions = useRef(new Set<string>());
  const update = useCallback((scope: string, change: (previous: HistoryState) => HistoryState) => {
    setCache(previous => ({ ...previous, [scope]: change(previous[scope] ?? empty) }));
  }, []);

  const read = useCallback(async (scope: string, project: string, offset: number) => {
    const token = (requests.current[scope] ?? 0) + 1;
    requests.current[scope] = token;
    update(scope, previous => ({ ...previous, loading: true, error: '' }));
    try {
      const response = await api.current.list({ data: { projectId: project, offset } });
      if (requests.current[scope] !== token) return;
      update(scope, previous => ({
        ...previous, items: mergeBrandArtworks(previous.items, response.items), nextOffset: response.nextOffset, loading: false,
      }));
    } catch {
      if (requests.current[scope] === token) update(scope, previous => ({
        ...previous, loading: false, error: 'Não foi possível carregar as criações salvas. Tente novamente.',
      }));
    }
  }, [update]);

  useEffect(() => {
    if (!enabled || !key || !projectId) return;
    void read(key, projectId, 0);
  }, [enabled, key, projectId, read]);

  const hasUnsavedArtwork = Object.entries(cache).some(([scope, value]) => {
    const [owner] = JSON.parse(scope) as [string, string];
    return owner === (ownerId ?? 'session') && value.items.some(item => !item.saved);
  });
  useEffect(() => {
    if (!hasUnsavedArtwork) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedArtwork]);

  const state = key ? cache[key] ?? empty : empty;
  // These callbacks retain their original project key even if the user changes brands during an operation.
  const add = (artwork: BrandArtwork) => {
    if (key) update(key, previous => ({ ...previous, items: mergeBrandArtworks(previous.items, [artwork]) }));
  };

  const operate = async (art: BrandArtwork, operation: 'save' | 'refresh') => {
    if (!key || !projectId || actions.current.has(key)) return;
    actions.current.add(key);
    update(key, previous => ({ ...previous, actionId: art.id, error: '' }));
    try {
      let next: BrandArtwork;
      if (operation === 'save') {
        const { url, saved: _saved, ...metadata } = art;
        if (!url?.startsWith('data:image/')) throw new Error('A imagem original não está mais disponível nesta sessão.');
        next = await api.current.save({ data: { projectId, metadata, dataUrl: url } });
        if (!next.url && next.saved) next = { ...next, url };
      } else {
        next = await api.current.refresh({ data: { projectId, id: art.id } });
      }
      add(next);
      if (!next.url) update(key, previous => ({ ...previous, error: 'A imagem está salva, mas a prévia está temporariamente indisponível.' }));
    } catch (err) {
      update(key, previous => ({ ...previous, error: err instanceof Error ? err.message : 'Não foi possível recuperar esta criação.' }));
    } finally {
      actions.current.delete(key);
      update(key, previous => ({ ...previous, actionId: null }));
    }
  };

  return {
    ...state, add, retrySave: (art: BrandArtwork) => operate(art, 'save'), refreshOne: (art: BrandArtwork) => operate(art, 'refresh'),
    reload: () => { if (key && projectId && !state.loading) void read(key, projectId, 0); },
    loadMore: () => { if (key && projectId && !state.loading && state.nextOffset !== null) void read(key, projectId, state.nextOffset); },
  };
}
