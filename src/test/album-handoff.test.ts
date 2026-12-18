import { describe, expect, it } from 'vitest';
import { mergeStudioHandoffCatalog, getHandoffScenes, matchHandoffSelection } from '@/lib/studio/album-handoff';
import type { StudioAlbum, StudioAlbumScene } from '@/lib/studio/albums-catalog';
const scene = (id: string): StudioAlbumScene => ({id,title:id,alt:id,src:'/'+id+'.jpg',subjectType:'pet',swapPrompt:'',categories:[]});
const album = (id: string, flags: Partial<StudioAlbum> = {}): StudioAlbum => ({id,slug:id,title:id,subtitle:'',theme:'',subjectType:'pet',coverSrc:'',showInEstudio:true,showInChat:false,isPublished:true,updatedAt:'',scenes:[scene(id+'-1'),scene(id+'-2')],...flags});
describe('public-to-dashboard album handoff', () => {
  it('preserves the requested published public album even when not listed in general chat', () => {
    const pet=album('pet'), other=album('other',{showInChat:true});
    expect(mergeStudioHandoffCatalog([other],[pet], 'pet')).toEqual([pet,other]);
    expect(mergeStudioHandoffCatalog([other],[pet], 'missing')).toEqual([other]);
    expect(mergeStudioHandoffCatalog([other],[album('pet',{isPublished:false})], 'pet')).toEqual([other]);
  });
  it('retains exact scenes across seasonal presentation filters and never invents missing selections', () => {
    const pet=album('pet');
    expect(getHandoffScenes(pet,'pet',null)).toEqual(pet.scenes);
    expect(matchHandoffSelection(['pet-2','missing','pet-2','pet-1'],pet.scenes)).toEqual(['pet-2','pet-1']);
    expect(matchHandoffSelection(['missing'],pet.scenes)).toEqual([]);
  });
});
