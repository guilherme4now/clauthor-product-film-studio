import { describe, expect, it, beforeEach } from 'vitest';
import { loadSharedAlbumSelection, saveSharedAlbumSelection, toggleSharedAlbumScene, clearSharedAlbumSelection, type SelectedAlbumSceneRef } from '@/lib/studio/album-selection-store';
const scene = (albumId: string, subjectType: SelectedAlbumSceneRef['subjectType'], i: number): SelectedAlbumSceneRef => ({ id: albumId+'-'+i, albumId, subjectType, title:'Cena '+i, src:'/scene.jpg' });
describe('shared album selection regression', () => {
  beforeEach(() => { window.localStorage.clear(); window.sessionStorage.clear(); });
  it('removes stale references on 100 repeated category switches and never exceeds 15', () => {
    const categories = [['pets','pet'], ['babies','bebe'], ['products','produto']] as const;
    for (let cycle=0; cycle<100; cycle++) {
      const [albumId,subjectType] = categories[cycle % categories.length];
      for (let i=0; i<20; i++) toggleSharedAlbumScene(scene(albumId,subjectType,i));
      const selected = loadSharedAlbumSelection();
      expect(selected.selectedSceneIds).toHaveLength(15);
      expect(selected.selectedScenes.every(ref => ref.albumId===albumId && ref.subjectType===subjectType)).toBe(true);
      expect(new Set(selected.selectedSceneIds).size).toBe(15);
    }
    clearSharedAlbumSelection();
    expect(loadSharedAlbumSelection().selectedSceneIds).toHaveLength(0);
  });
  it('sanitizes a deliberately mixed order when saving', () => {
    const pet=scene('pets','pet',1), product=scene('products','produto',1);
    const selected=saveSharedAlbumSelection({ albumId:'products', selectedSceneIds:[pet.id,product.id], selectedScenes:[pet,product] });
    expect(selected.selectedSceneIds).toEqual([product.id]);
    expect(loadSharedAlbumSelection().selectedScenes).toEqual([product]);
  });
});
