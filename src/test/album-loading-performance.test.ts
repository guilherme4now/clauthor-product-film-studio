import { describe, expect, it, vi } from 'vitest';
import { createPublicCatalogRequestPool, createResilientPublicCatalogRequest } from '../lib/studio/public-catalog-request';
import { resolveAlbumImageUrls } from '../lib/studio/album-image-signing';

describe('public album catalog requests', () => {
  it('shares the same in-flight request across hero, gallery and identity', async () => {
    const request = createPublicCatalogRequestPool<string>();
    const load = vi.fn(async () => 'pet');
    const hero = request('pet', load);
    const gallery = request('pet', load);
    const identity = request('pet', load);
    expect(hero).toBe(gallery);
    expect(gallery).toBe(identity);
    expect(await Promise.all([hero, gallery, identity])).toEqual(['pet', 'pet', 'pet']);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('does not share different albums or the general catalog', async () => {
    const request = createPublicCatalogRequestPool<string>();
    const load = vi.fn(async () => 'catalog');
    await Promise.all([request('pet', load), request('casal', load), request(undefined, load)]);
    expect(load).toHaveBeenCalledTimes(3);
  });
  it('fetches again after completion so admin changes stay visible', async () => {
    const request = createPublicCatalogRequestPool<string>();
    expect(await request('pet', async () => 'old')).toBe('old');
    expect(await request('pet', async () => 'new')).toBe('new');
  });
  it('releases failed requests so the retry button works', async () => {
    const request = createPublicCatalogRequestPool<string>();
    await expect(request('pet', async () => { throw new Error('offline'); })).rejects.toThrow('offline');
    expect(await request('pet', async () => 'recovered')).toBe('recovered');
  });
});

describe('album image storage signing', () => {
  const makePaths = (count: number) => Array.from({ length: count }, (_, i) => `scene-${i}`);
  it('signs 95 uncached unique images in two batches, not 95 individual calls', async () => {
    const paths = makePaths(95);
    const signBatch = vi.fn(async (batch: string[]) => new Map(batch.map(path => [path, `signed:${path}`])));
    const signOne = vi.fn(async (path: string) => `single:${path}`);
    const remember = vi.fn();
    const result = await resolveAlbumImageUrls(paths, { cached: () => null, remember, signBatch, signOne });
    expect(signBatch.mock.calls.map(([batch]) => batch.length)).toEqual([50, 45]);
    expect(signOne).not.toHaveBeenCalled();
    expect(result.size).toBe(95);
    expect(remember).toHaveBeenCalledTimes(95);
  });
  it('deduplicates paths and does not re-sign valid cached links', async () => {
    const signBatch = vi.fn(async (batch: string[]) => new Map(batch.map(path => [path, 'new'])));
    const result = await resolveAlbumImageUrls(['a', 'a', 'b'], {
      cached: path => path === 'a' ? 'cached-a' : null,
      remember: vi.fn(), signBatch, signOne: vi.fn(),
    });
    expect(signBatch).toHaveBeenCalledExactlyOnceWith(['b']);
    expect([...result]).toEqual([['a', 'cached-a'], ['b', 'new']]);
  });
  it('retries only missing paths when storage returns a partial batch', async () => {
    const signOne = vi.fn(async (path: string) => `single:${path}`);
    const result = await resolveAlbumImageUrls(['a', 'b'], {
      cached: () => null, remember: vi.fn(),
      signBatch: async () => new Map([['a', 'batch:a'], ['unknown', 'ignore']]), signOne,
    });
    expect(signOne).toHaveBeenCalledExactlyOnceWith('b');
    expect([...result]).toEqual([['a', 'batch:a'], ['b', 'single:b']]);
  });
  it('falls back when batch signing is unavailable and does not invent failed URLs', async () => {
    const remember = vi.fn();
    const result = await resolveAlbumImageUrls(['a', 'b'], {
      cached: () => null, remember,
      signBatch: async () => { throw new Error('unavailable'); },
      signOne: async path => path === 'a' ? 'signed:a' : null,
    });
    expect([...result]).toEqual([['a', 'signed:a']]);
    expect(remember).toHaveBeenCalledExactlyOnceWith('a', 'signed:a');
  });
});


describe('resilient published catalog', () => {
  it('recovers a failed initial request with one shared retry for all three consumers', async () => {
    const wait = vi.fn(async () => {});
    const request = createResilientPublicCatalogRequest(wait);
    const result = { ok: true, albums: [] };
    const load = vi.fn<() => Promise<typeof result>>()
      .mockRejectedValueOnce(new Error('temporary network failure'))
      .mockResolvedValueOnce(result);
    const hero = request('pet', load);
    const gallery = request('pet', load);
    const identity = request('pet', load);
    expect(hero).toBe(gallery);
    expect(gallery).toBe(identity);
    expect(await Promise.all([hero, gallery, identity])).toEqual([result, result, result]);
    expect(load).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledTimes(1);
  });
  it('fails after two unsuccessful responses and supports a later manual retry', async () => {
    const request = createResilientPublicCatalogRequest(async () => {});
    const unavailable = vi.fn(async () => ({ ok: false, albums: [] }));
    await expect(request('pet', unavailable)).rejects.toThrow('Catálogo indisponível');
    expect(unavailable).toHaveBeenCalledTimes(2);
    const available = vi.fn(async () => ({ ok: true, albums: [] }));
    expect(await request('pet', available)).toEqual({ ok: true, albums: [] });
    expect(available).toHaveBeenCalledTimes(1);
  });
});
