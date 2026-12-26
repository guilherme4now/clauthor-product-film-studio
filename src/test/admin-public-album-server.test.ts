import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioAlbum, StudioAlbumsStore } from '@/lib/studio/albums-catalog';

const mocks = vi.hoisted(() => ({
  isAdmin: true,
  read: vi.fn(),
  write: vi.fn(),
  signed: vi.fn(),
}));
vi.mock('@/lib/backend/clients.server', () => ({
  createServiceClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: mocks.isAdmin ? { role: 'admin' } : null, error: null }) }) }) }) }) }),
}));
vi.mock('@/lib/ai/providers.server', () => ({ storageProvider: { readJson: mocks.read, writeJson: mocks.write, createSignedUrl: mocks.signed }, visionAIProvider: {} }));
import { clearStudioAlbumsCache, listAdminAlbumsServer, listPublishedAlbumsServer, upsertStudioAlbumServer } from '@/lib/studio/albums-catalog.server';

const input = { title: 'Pets Natal', theme: 'Verão', subjectType: 'pet' as const, showInEstudio: true, showInChat: false, isPublished: false };
let store: StudioAlbumsStore;
const makeScenes = (count: number): StudioAlbum['scenes'] => Array.from({ length: count }, (_, i) => ({
  id: `sample-${i}`, title: 'Referência', alt: 'Referência', src: `/sample-${i}.webp`,
  swapPrompt: 'Keep identity', subjectType: 'pet', categories: ['Verão'],
}));

describe('Admin public album server safeguards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearStudioAlbumsCache({ includeSignedUrls: true });
    store = { version: 1, albums: [], deletedAlbumIds: [], deletedSceneIds: [] };
    mocks.isAdmin = true;
    mocks.read.mockImplementation(async () => structuredClone(store));
    mocks.write.mockImplementation(async (_path, value) => { store = structuredClone(value); });
  });

  it('creates unique slugs, preserves them when renaming, and keeps draft pages private', async () => {
    const first = await upsertStudioAlbumServer('admin', input);
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error(first.error);
    expect(first.album.slug).toBe('pets-natal-2');
    const second = await upsertStudioAlbumServer('admin', input);
    expect(second.ok && second.album.slug).toBe('pets-natal-3');
    const updated = await upsertStudioAlbumServer('admin', {...input, id: first.album.id, title: 'Outro nome'});
    expect(updated.ok && updated.album.slug).toBe(first.album.slug);
    expect(await listPublishedAlbumsServer('estudio', { albumSlug: first.album.slug })).toEqual([]);
  });

  it('validates publication through the server before exposing the page, and hides it again on unpublish', async () => {
    const created = await upsertStudioAlbumServer('admin', input);
    if (!created.ok) throw new Error(created.error);
    const id = created.album.id;
    store.albums[0].scenes = makeScenes(14);
    const attempted = await upsertStudioAlbumServer('admin', {...input, id, isPublished: true, publishPublicPage: true});
    expect(attempted.ok).toBe(false);
    expect(mocks.write).toHaveBeenCalledTimes(1);
    store.albums[0].scenes = makeScenes(15);
    const published = await upsertStudioAlbumServer('admin', {...input, id, isPublished: true, publishPublicPage: true});
    expect(published.ok).toBe(true);
    const publicAlbums = await listPublishedAlbumsServer('estudio', { albumSlug: created.album.slug });
    expect(publicAlbums.map(album => album.id)).toEqual([id]);
    expect(publicAlbums[0].scenes).toHaveLength(15);
    await upsertStudioAlbumServer('admin', {...input, id, isPublished: false});
    expect(await listPublishedAlbumsServer('estudio', { albumSlug: created.album.slug })).toEqual([]);
  });

  it('denies non-admins, stale IDs and unavailable storage instead of overwriting the catalog', async () => {
    mocks.isAdmin = false;
    expect((await upsertStudioAlbumServer('user', input)).ok).toBe(false);
    mocks.isAdmin = true;
    expect((await upsertStudioAlbumServer('admin', {...input, id: 'missing'})).ok).toBe(false);
    mocks.read.mockRejectedValue(new Error('offline'));
    expect((await listAdminAlbumsServer('admin')).ok).toBe(false);
    expect((await upsertStudioAlbumServer('admin', input)).ok).toBe(false);
    expect(mocks.write).not.toHaveBeenCalled();
  });
});
