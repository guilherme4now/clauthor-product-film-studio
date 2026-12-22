import { describe, expect, it } from 'vitest';
import { selectAlbumPrice, matchesDisplayedAlbumPrice, DEFAULT_ALBUM_TEST_PRICING } from '@/lib/billing/album-test-pricing';

describe('verified dedicated album test price', () => {
  const offer = { priceBrl: 50, installmentsCount: 5, posts: 15 };
  const confirmed = (email: string) => ({ email, email_confirmed_at: '2026-12-20T00:00:00Z' });
  it('keeps exactly 15 posts and limits the R$1 offer to the verified demo identity', () => {
    for(const email of ['demo1@clauthor.com', 'demo2@clauthor.com', 'demo3@clauthor.com']) {
      expect(selectAlbumPrice(offer, DEFAULT_ALBUM_TEST_PRICING, confirmed(email))).toEqual({ priceBrl: 1, installmentsCount: 1, posts: 15 });
    }
  });
  it('keeps the normal price for unverified or unrelated identities', () => {
    expect(selectAlbumPrice(offer, DEFAULT_ALBUM_TEST_PRICING, { email: 'demo1@clauthor.com' })).toEqual(offer);
    expect(selectAlbumPrice(offer, DEFAULT_ALBUM_TEST_PRICING, confirmed('other@clauthor.com'))).toEqual(offer);
  });
  it('does not discount when administrative test mode is disabled', () => {
    expect(selectAlbumPrice(offer, { enabled: false, priceBrl: 1 }, confirmed('demo1@clauthor.com'))).toEqual(offer);
  });
  it('rejects stale displayed price or post count', () => {
    expect(matchesDisplayedAlbumPrice(1, 15, 100, 15)).toBe(true);
    expect(matchesDisplayedAlbumPrice(1, 15, 5000, 15)).toBe(false);
    expect(matchesDisplayedAlbumPrice(1, 15, 100, 16)).toBe(false);
  });
});
