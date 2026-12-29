import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeBrandArtworks, latestBrandMaterialUrls, type BrandArtworkMetadata } from '@/lib/branding/brand-artwork-history';

const state = vi.hoisted(() => ({
  records: new Map<string, unknown>(), binaries: new Map<string, Uint8Array>(),
  upload: vi.fn(), write: vi.fn(), sign: vi.fn(), listError: false, downloadError: false,
}));
vi.mock('@/lib/backend/clients.server', () => ({
  createServiceClient: () => ({ storage: { from: (bucket: string) => {
    if (bucket !== 'squad-attachments') throw new Error('Wrong bucket');
    return {
      download: async (path: string) => {
        if (state.downloadError) return { data: null, error: { statusCode: '503', message: 'offline' } };
        if (!state.records.has(path)) return { data: null, error: { statusCode: '404', message: 'Object not found' } };
        return { data: { text: async () => JSON.stringify(state.records.get(path)) }, error: null };
      },
      list: async (folder: string, { limit, offset }: {limit: number; offset: number}) => {
        if (state.listError) return { data: null, error: { message: 'offline' } };
        return { error: null, data: [...state.records.keys()].filter(path => path.startsWith(folder + '/')).reverse()
          .slice(offset, offset + limit).map(path => ({ name: path.slice(folder.length + 1) })) };
      },
    };
  } } }),
}));
vi.mock('@/lib/ai/providers.server', () => ({ storageProvider: {
  uploadBinary: (...args: unknown[]) => state.upload(...args),
  writeJson: (...args: unknown[]) => state.write(...args),
  createSignedUrl: (...args: unknown[]) => state.sign(...args),
} }));

import { editBrandArtworkServer, listBrandArtworksServer, loadBrandArtworkServer, saveBrandArtworkServer } from '@/lib/branding/brand-artwork-history.server';

const raster = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const mk = (instruction: string, extra: Partial<BrandArtworkMetadata> = {}): BrandArtworkMetadata => ({
  id: crypto.randomUUID(), format: 'instagram_post', instruction, engine: 'Nano Banana · mock', createdAt: new Date().toISOString(), ...extra,
});

beforeEach(() => {
  state.records.clear(); state.binaries.clear(); state.listError = false; state.downloadError = false;
  state.upload.mockReset().mockImplementation(async (path: string, bytes: Uint8Array) => { state.binaries.set(path, bytes); });
  state.write.mockReset().mockImplementation(async (path: string, record: unknown) => { state.records.set(path, record); });
  state.sign.mockReset().mockImplementation(async (path: string) => 'https://private.example.test/' + path + '?signed=temporary');
});

describe('Company-scoped private artwork archive', () => {
  it('persists each independent creation and isolates accounts and projects across reloads', async () => {
    const a = mk('Arte do restaurante árabe');
    const b = mk('Material 3D da cafeteria', { materialId: 'mat-mug-3d' });
    const sameBrand = await Promise.all([saveBrandArtworkServer('owner-a','brand-a',a,raster),saveBrandArtworkServer('owner-a','brand-a',b,raster)]);
    expect(sameBrand.every(art => art.saved && art.url?.includes('/owner-a/brand-artworks/brand-a/'))).toBe(true);
    expect(state.records.size).toBe(2);
    expect(state.binaries.size).toBe(2);
    expect((await listBrandArtworksServer('owner-a','brand-a')).items.map(item => item.id)).toEqual(expect.arrayContaining([a.id,b.id]));
    expect(await listBrandArtworksServer('owner-a','brand-b')).toEqual({items:[],nextOffset:null});
    expect(await listBrandArtworksServer('owner-b','brand-a')).toEqual({items:[],nextOffset:null});
    await expect(loadBrandArtworkServer('owner-b','brand-a',a.id)).rejects.toThrow(/não encontrada/);
    await expect(saveBrandArtworkServer('owner-a','../brand-b',a,raster)).rejects.toThrow(/inválido/);
    expect(JSON.stringify([...state.records.values()])).not.toContain('signed=temporary');
  });

  it('makes recovery idempotent and refreshes temporary links without uploading or generating a second image', async () => {
    const art = mk('Arte que já foi criada');
    await saveBrandArtworkServer('owner','brand',art,raster);
    state.sign.mockResolvedValueOnce('https://private.example.test/renewed');
    const restored = await saveBrandArtworkServer('owner','brand',art,raster);
    expect(restored.url).toBe('https://private.example.test/renewed');
    expect(state.upload).toHaveBeenCalledTimes(1);
    expect(state.write).toHaveBeenCalledTimes(1);
  });

  it('allows retry after a metadata failure and never stores an invalid raster or treats an outage as an empty brand', async () => {
    const art = mk('Arte gerada');
    state.write.mockRejectedValueOnce(new Error('temporarily unavailable'));
    await expect(saveBrandArtworkServer('owner','brand',art,raster)).rejects.toThrow(/unavailable/);
    expect(state.records.size).toBe(0);
    expect((await saveBrandArtworkServer('owner','brand',art,raster)).saved).toBe(true);
    await expect(saveBrandArtworkServer('owner','brand',mk('Arquivo inválido'),'data:image/png;base64,aGVsbG8=')).rejects.toThrow(/inválida/);
    state.listError = true;
    await expect(listBrandArtworksServer('owner','brand')).rejects.toThrow(/consultar/);
    state.downloadError = true;
    await expect(saveBrandArtworkServer('owner','brand',mk('Outra criação'),raster)).rejects.toThrow(/consultar/);
  });

  it('preserves original and edited versions in the same project, with no editing across tenants', async () => {
    const original = await saveBrandArtworkServer('owner','brand',mk('Anúncio de lançamento'),raster);
    const edit = await editBrandArtworkServer('owner','brand',original.id,raster);
    expect(edit.id).not.toBe(original.id);
    expect(edit.sourceId).toBe(original.id);
    expect(edit.engine).toBe('Canvas · Edição salva');
    expect((await listBrandArtworksServer('owner','brand')).items.map(a => a.id)).toEqual(expect.arrayContaining([original.id,edit.id]));
    await expect(editBrandArtworkServer('other','brand',original.id,raster)).rejects.toThrow(/não pertence/);
  });

  it('paginates history and keeps the item recoverable even when URL signing fails', async () => {
    for (let i = 0; i < 20; i++) await saveBrandArtworkServer('owner','brand',mk('Arte número '+i),raster);
    state.sign.mockResolvedValueOnce(null);
    const first = await listBrandArtworksServer('owner','brand');
    const second = await listBrandArtworksServer('owner','brand',first.nextOffset!);
    expect(first.items).toHaveLength(18);
    expect(first.items.some(item => item.saved && item.url === null)).toBe(true);
    expect(second.items).toHaveLength(2);
    expect(second.nextOffset).toBeNull();
    expect(new Set([...first.items,...second.items].map(a=>a.id)).size).toBe(20);
  });

  it('retains a generated but unsaved local result when merging pages and uses the newest material', () => {
    const local = {...mk('Resultado pendente',{materialId:'mat-mug-3d',createdAt:'2026-12-29T10:00:00.000Z'}), url:raster, saved:false};
    const earlier = {...mk('Material anterior',{materialId:'mat-mug-3d',createdAt:'2026-12-28T10:00:00.000Z'}),url:'old-url',saved:true};
    const merged = mergeBrandArtworks([local],[earlier]);
    expect(latestBrandMaterialUrls(merged)['mat-mug-3d']).toBe(raster);
    const confirmed = mergeBrandArtworks(merged,[{...local,url:'new-url',saved:true}]);
    expect(confirmed).toHaveLength(2);
    expect(latestBrandMaterialUrls(confirmed)['mat-mug-3d']).toBe('new-url');
  });
});
