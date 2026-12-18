import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createMemoryAdminBrandingAdapter, setAdminBrandingAdapterForTests, upsertBrandingCollectionServer, uploadBrandingAssetServer, listPublishedBrandingCatalogServer, listAdminBrandingCatalogServer } from '@/lib/branding/admin-branding-catalog.server';
import { resolveStrictReferenceSegment, detectBrandRasterMime } from '@/lib/branding/admin-branding-upload-rules';
import type { BrandingSegmentId } from '@/lib/branding/segment-intelligence';
const admin = 'admin-1';
const setup = async (segment: BrandingSegmentId) => {
  const res = await upsertBrandingCollectionServer(admin,{ title:'Coleção '+segment, segment, category:'artes_visuais', showInBranding:true, showInSocial:true, showInWebsite:false, isPublished:true });
  if (!res.ok) throw new Error(res.error);
  return res.collection.id;
};
const jpg = 'data:image/jpeg;base64,/9j/4A==';
const upload = (collectionId:string,segment:BrandingSegmentId,title='Referência teste') => ({collectionId,segment,title,kind:'visual_art' as const,format:'feed' as const,fileDataUrl:jpg});
describe('admin Branding reference upload isolation',()=>{
  beforeEach(()=>setAdminBrandingAdapterForTests(createMemoryAdminBrandingAdapter()));
  afterEach(()=>setAdminBrandingAdapterForTests(null));
  it('rejects segment and category mismatch at the server',async()=>{
    const pet = await setup('pet');
    expect((await uploadBrandingAssetServer(admin,upload(pet,'cafeteria'))).ok).toBe(false);
    expect((await uploadBrandingAssetServer(admin,{...upload(pet,'pet'),kind:'logo'})).ok).toBe(false);
    expect((await uploadBrandingAssetServer(admin,{...upload(pet,'pet'),fileDataUrl:'data:image/jpeg;base64,AAAA'})).ok).toBe(false);
    expect((await uploadBrandingAssetServer('visitor',upload(pet,'pet'))).ok).toBe(false);
  });
  it('isolates published items and cover by segment',async()=>{
    const pet = await setup('pet'), cafe = await setup('cafeteria');
    expect((await uploadBrandingAssetServer(admin,upload(pet,'pet'))).ok).toBe(true);
    expect((await uploadBrandingAssetServer(admin,upload(cafe,'cafeteria'))).ok).toBe(true);
    const items = await listPublishedBrandingCatalogServer({segment:'pet',surface:'social'});
    expect(items.flatMap(c=>c.items).every(a=>a.segment==='pet')).toBe(true);
    expect(items.some(c=>c.id===pet)).toBe(true);
    expect(items.some(c=>c.id===cafe)).toBe(false);
    const salon = await listPublishedBrandingCatalogServer({segment:'salao'});
    expect(salon.every(c=>c.items.every(a=>a.segment==='salao'))).toBe(true);
  });
  it('does not overwrite uploads during 30 simultaneous writes',async()=>{
    const ids=await Promise.all([setup('pet'),setup('academia'),setup('cafeteria')]);
    const segments=['pet','academia','cafeteria'] as const;
    const results=await Promise.all(Array.from({length:30},(_,i)=>uploadBrandingAssetServer(admin,upload(ids[i%3],segments[i%3],'Arte '+i))));
    expect(results.every(x=>x.ok)).toBe(true);
    const catalog=await listAdminBrandingCatalogServer(admin);
    if(!catalog.ok) throw new Error(catalog.error);
    for(const id of ids) expect(catalog.collections.find(c=>c.id===id)?.items).toHaveLength(10);
  });
  it('strict detection avoids a default unrelated industry and checks actual JPEG bytes',()=>{
    expect(resolveStrictReferenceSegment('Pet shop')).toBe('pet');
    expect(resolveStrictReferenceSegment('cafeteria')).toBe('cafeteria');
    expect(resolveStrictReferenceSegment('nome desconhecido xyz')).toBeNull();
    expect(detectBrandRasterMime(Uint8Array.of(255,216,255,224))).toBe('image/jpeg');
    expect(detectBrandRasterMime(Uint8Array.of(0,1,2,3))).toBeNull();
  });
});
