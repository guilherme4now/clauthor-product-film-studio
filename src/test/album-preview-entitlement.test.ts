import { describe, expect, it } from 'vitest';
import { canExportCleanAlbumImage, isFreeAlbumPreviewBatch } from '@/lib/studio/album-primary-action';

describe('free preview versus paid album', () => {
  const blank = { privileged: false, temporaryPreviewAllowance: 0, activeSubscription: false, subscriptionStatus: 'none', tokensLimit: 50000 };
  it('does not treat a new default-plan account as paid', () => expect(canExportCleanAlbumImage(blank)).toBe(false));
  it('uses the actual reservation even if payment arrives while generating the preview', () => expect(canExportCleanAlbumImage({...blank, temporaryPreviewAllowance: 50000, tokensLimit: 800000, subscriptionStatus: 'paid'})).toBe(false));
  it('keeps clean output for verified existing paid entitlements', () => {
    expect(canExportCleanAlbumImage({...blank, tokensLimit: 750000})).toBe(true);
    expect(canExportCleanAlbumImage({...blank, subscriptionStatus: 'active'})).toBe(true);
  });
  it('limits unpaid zero-credit and promotional single-credit previews to one scene', () => {
    expect(isFreeAlbumPreviewBatch({photosRemaining:0,isAdmin:false,freePreviewAvailable:true},false)).toBe(true);
    expect(isFreeAlbumPreviewBatch({photosRemaining:1,isAdmin:false,freePreviewAvailable:true},false)).toBe(true);
  });
  it('does not restrict a paid batch or a privileged tester', () => {
    expect(isFreeAlbumPreviewBatch({photosRemaining:15,isAdmin:false,freePreviewAvailable:false},false)).toBe(false);
    expect(isFreeAlbumPreviewBatch({photosRemaining:0,isAdmin:true,freePreviewAvailable:true},false)).toBe(false);
  });
});
