import { describe, it, expect } from 'vitest';
import { albumPrimaryAction, decideAlbumCreditPreflight } from '@/lib/studio/album-primary-action';

describe('Natal returning customer credit sync', () => {
  const decide = (photosRemaining: number, selected = 15) => decideAlbumCreditPreflight({ photosRemaining, isAdmin: false }, selected, false);
  it('uses existing balance rather than checkout', () => { expect(decide(15)).toBe('generate'); expect(decide(30)).toBe('generate'); });
  it('lets a returning customer use a partial balance rather than forcing another purchase', () => { expect(decide(6)).toBe('reduce_selection'); expect(decide(6, 6)).toBe('generate'); });
  it('only offers payment for zero confirmed balance', () => { expect(decide(0)).toBe('checkout'); expect(albumPrimaryAction({hasPhoto:true,hasPreview:true,photosRemaining:null,busy:false})).toBe('generate'); });
  it('does not pay again when a preview exists and fresh credits arrive', () => { expect(decideAlbumCreditPreflight({photosRemaining:15,isAdmin:false},15,true)).toBe('generate'); });
  it('keeps free preview and admin generation available', () => { expect(decideAlbumCreditPreflight({photosRemaining:0,isAdmin:false,freePreviewAvailable:true},15,false)).toBe('generate'); expect(decideAlbumCreditPreflight({photosRemaining:0,isAdmin:true},15,true)).toBe('generate'); });
  it('stress checks balances for repeated albums', () => { for(let i=0;i<100;i++) { expect(decide(15)).toBe('generate'); expect(decide(3)).toBe('reduce_selection'); expect(decide(0)).toBe('checkout'); } });
});
