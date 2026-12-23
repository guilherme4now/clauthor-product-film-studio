import { describe,it,expect } from 'vitest';
import { safeAlbumImagePath,safeAdminScenePath,protectedAssetState } from '@/lib/studio/album-asset-security';
import { renderProtectedPreview } from '@/lib/studio/preview-raster';
describe('album asset security',()=>{
 it('allows only owned image objects',()=>{
  expect(safeAlbumImagePath('a','users/a/studio-albums/album/photo.jpg')).toBe(true);
  for(const path of ['users/a/studio-albums/index.json','users/b/studio-albums/album/photo.jpg','users/a/studio-albums/../index.jpg','users/a/studio-albums/album/photo.svg','users/a/studio-albums/album/nested/photo.png','users/a/studio-albums/album/photo.jpg?x=1'])expect(safeAlbumImagePath('a',path)).toBe(false);
  expect(safeAdminScenePath('system/studio-albums/images/pet/scene.png')).toBe(true);
  expect(safeAdminScenePath('users/b/studio-albums/album/photo.jpg')).toBe(false);
 });
 it('cannot promote an unpaid asset from a client flag',()=>{
  expect(protectedAssetState({newBytes:true,existingWatermark:false})).toBe(true);
  expect(protectedAssetState({newBytes:true,generationProof:{clean:false}})).toBe(true);
  expect(protectedAssetState({newBytes:true,generationProof:{clean:true}})).toBe(false);
  expect(protectedAssetState({newBytes:false,existingWatermark:false})).toBe(false);
  expect(protectedAssetState({newBytes:false,existingWatermark:true})).toBe(true);
 });
 it('downscales and changes actual raster pixels',()=>{
  const raw=new Uint8Array(1024*1024*4).fill(100);for(let i=3;i<raw.length;i+=4)raw[i]=255;
  const result=renderProtectedPreview({width:1024,height:1024,data:raw});
  expect(result.width).toBe(768);expect(result.height).toBe(768);
  expect(result.data.some((value,index)=>index%4!==3&&value!==100)).toBe(true);
  expect(raw[0]).toBe(100);
  expect(()=>renderProtectedPreview({width:5000,height:5000,data:new Uint8Array(1)})).toThrow();
 });
});
