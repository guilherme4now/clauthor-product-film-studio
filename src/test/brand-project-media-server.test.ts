import { beforeEach, describe, expect, it, vi } from 'vitest';
const state=vi.hoisted(() => ({
  records: new Map<string, unknown>(),
  binaries: new Map<string, {bytes:Uint8Array;contentType:string}>(),
  error: false,
}));
vi.mock('@/lib/backend/clients.server', () => ({
  createServiceClient: () => ({ storage: { from: () => ({ download: async (path: string) => {
    if(state.error) return { data:null,error:{statusCode:'503',message:'unavailable'} };
    if(!state.records.has(path)) return { data:null,error:{statusCode:'404',message:'Object not found'} };
    return { data:{text:async()=>JSON.stringify(state.records.get(path))},error:null };
  } }) } }),
}));
vi.mock('@/lib/ai/providers.server', () => ({
  storageProvider: {
    uploadBinary: async (path:string,bytes:Uint8Array,contentType:string) => {state.binaries.set(path,{bytes,contentType});},
    writeJson: async (path:string,value:unknown) => {state.records.set(path,value);},
    downloadBinary: async (path:string) => state.binaries.get(path) ?? null,
    createSignedUrl: async (path:string) => 'https://example.test/'+path,
  },
}));
import { loadBrandProjectMediaData, loadBrandProjectMediaServer, saveBrandProjectMediaServer } from '@/lib/branding/brand-project-media.server';
const image = 'data:image/png;base64,iVBORw0KGgo=';
beforeEach(() => {state.records.clear();state.binaries.clear();state.error=false;});
describe('Private storage profile', () => {
  it('keeps previous photo versions for saved drafts while resolving only the active slot in the same project', async () => {
    const a = await saveBrandProjectMediaServer('owner','brand','product',image);
    const b = await saveBrandProjectMediaServer('owner','brand','product',image);
    expect(a.product?.storagePath).not.toEqual(b.product?.storagePath);
    expect(state.binaries.has(a.product!.storagePath)).toBe(true);
    expect(await loadBrandProjectMediaData('owner','brand',['product'])).toEqual({product:image});
    expect(await loadBrandProjectMediaData('owner','other',['product'])).toEqual({});
    expect(await loadBrandProjectMediaServer('other','brand')).toEqual({});
  });
  it('rejects invalid raster data and treats storage outages as errors, never as absent photos', async () => {
    await expect(saveBrandProjectMediaServer('owner','brand','logo','data:image/png;base64,aGVsbG8=')).rejects.toThrow(/inválida/);
    expect(state.binaries.size).toBe(0);
    state.error=true;
    await expect(loadBrandProjectMediaData('owner','brand',['logo'])).rejects.toThrow(/consultar/);
  });
});
