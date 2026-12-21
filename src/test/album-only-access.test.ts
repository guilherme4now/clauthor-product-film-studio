import { describe, expect, it } from 'vitest';
import { canStartAlbumOnlyPurchase, constrainAlbumOnlyView, isAlbumOnlyAccount, isAlbumOnlyQuotaKindAllowed } from '@/lib/billing/album-only-access';
const albumOnly = {hasAlbumPurchase:true,hasSeparateGrant:false,hasActiveRecurringPlan:false,hasActiveTeam:false};
describe('verified album-only access', () => {
  it('restricts a customer whose only verified purchase is the album, even after they use the balance', () => {
    expect(isAlbumOnlyAccount(albumOnly)).toBe(true);
  });
  it('does not reclassify customers without a verified album purchase', () => {
    expect(isAlbumOnlyAccount({...albumOnly,hasAlbumPurchase:false})).toBe(false);
  });
  it('preserves independently purchased products and administrator access', () => {
    for (const privilege of ['hasSeparateGrant','hasActiveRecurringPlan','hasActiveTeam','isPrivileged'] as const) {
      expect(isAlbumOnlyAccount({...albumOnly,[privilege]:true})).toBe(false);
    }
  });
  it('allows album repurchases and plan upgrades, not other store products', () => {
    for (const kind of ['album','plan']) expect(canStartAlbumOnlyPurchase(true, kind)).toBe(true);
    for (const kind of ['token_pack','credit_pack','ecosystem_addon','unknown']) {
      expect(canStartAlbumOnlyPurchase(true, kind)).toBe(false);
      expect(canStartAlbumOnlyPurchase(false, kind)).toBe(true);
    }
  });
  it('allows only the photo quota kinds', () => {
    for (const kind of ['scene_swap','album_image']) expect(isAlbumOnlyQuotaKindAllowed(kind)).toBe(true);
    for (const kind of ['editorial_visual','carousel_copy','general_chat','album_concept','reels_ai','influencer_plan','brand_launch','unknown']) expect(isAlbumOnlyQuotaKindAllowed(kind)).toBe(false);
  });
  it('blocks private feature deep links but preserves normal home, account and studio', () => {
    for (const view of ['library','integrations','reels','ad-video','crm-erp','brand-launch','creatives','influencer','propostas']) {
      expect(constrainAlbumOnlyView(view,true)).toBe('studio');
      expect(constrainAlbumOnlyView(view,false)).toBe(view);
    }
    expect(constrainAlbumOnlyView('home',true)).toBe('home');
    expect(constrainAlbumOnlyView('studio',true)).toBe('studio');
    expect(constrainAlbumOnlyView('account',true)).toBe('account');
    expect(constrainAlbumOnlyView('projects',true)).toBe('projects');
    expect(constrainAlbumOnlyView('history',true)).toBe('history');
  });
});
