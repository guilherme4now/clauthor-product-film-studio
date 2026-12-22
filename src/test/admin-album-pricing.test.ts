import { describe, expect, it } from 'vitest';
import { ALBUM_TEST_EMAILS, STANDARD_ALBUM_TEST_EMAILS, isStandardAlbumTestEmail, isAlbumTestCustomer, matchesDisplayedAlbumPrice, normalizeAlbumTestPricing, selectAlbumPrice } from '../lib/billing/album-test-pricing';
import { verifiedAlbumPayment } from '../lib/billing/payment-integrity';

const publicOffer = { priceBrl: 50, installmentsCount: 5, postsCount: 15 };
const demo = { email: 'demo@clauthor.com', email_confirmed_at: '2026-12-01T12:00:00Z' };
const settings = normalizeAlbumTestPricing();
describe('admin-controlled album test price', () => {
  it('isolates the one-real test from the normal R$50 price', () => {
    expect(selectAlbumPrice(publicOffer, settings, demo)).toEqual({priceBrl:1, installmentsCount:1, postsCount:15});
    expect(selectAlbumPrice(publicOffer, settings, {email:'client@example.com',email_confirmed_at:demo.email_confirmed_at})).toBe(publicOffer);
    expect(selectAlbumPrice(publicOffer, settings, {email:demo.email})).toBe(publicOffer);
    expect(isAlbumTestCustomer({ ...demo, email: 'demo@clauthor.com.attacker.example' })).toBe(false);
    expect(selectAlbumPrice(publicOffer, settings, null)).toBe(publicOffer);
  });
  it('offers the exact three new test identities the public album price test only after confirmation', () => {
    expect(STANDARD_ALBUM_TEST_EMAILS).toEqual(['demo1@clauthor.com', 'demo2@clauthor.com', 'demo3@clauthor.com']);
    for (const email of STANDARD_ALBUM_TEST_EMAILS) {
      expect(isStandardAlbumTestEmail(email)).toBe(true);
      expect(selectAlbumPrice(publicOffer, settings, { email, email_confirmed_at: demo.email_confirmed_at })).toEqual({ priceBrl: 1, installmentsCount: 1, postsCount: 15 });
      expect(selectAlbumPrice(publicOffer, settings, { email })).toBe(publicOffer);
      expect(selectAlbumPrice(publicOffer, { enabled: false, priceBrl: 1 }, { email, email_confirmed_at: demo.email_confirmed_at })).toBe(publicOffer);
    }
    expect(isStandardAlbumTestEmail('demo@clauthor.com')).toBe(false);
    expect(ALBUM_TEST_EMAILS).toHaveLength(4);
    for (const email of ['demo4@clauthor.com', 'demo1@clauthor.com.evil.example', 'demo1+extra@clauthor.com']) {
      expect(isAlbumTestCustomer({ email, email_confirmed_at: demo.email_confirmed_at })).toBe(false);
    }
  });
  it('uses the price set by admin or the public offer when disabled', () => {
    expect(selectAlbumPrice(publicOffer, normalizeAlbumTestPricing({enabled:true,priceBrl:2.55}), demo).priceBrl).toBe(2.55);
    expect(selectAlbumPrice(publicOffer, normalizeAlbumTestPricing({enabled:false,priceBrl:1}), demo)).toBe(publicOffer);
  });
  it('blocks a stale checkout quote before charging', () => {
    expect(matchesDisplayedAlbumPrice(1,15,100,15)).toBe(true);
    expect(matchesDisplayedAlbumPrice(50,15,100,15)).toBe(false);
    expect(matchesDisplayedAlbumPrice(1,15,100,10)).toBe(false);
    expect(matchesDisplayedAlbumPrice(1,15,NaN,15)).toBe(false);
  });
  it('requires verified, exact authorized Pix amount and keeps the captured offer after a price change', () => {
    const receipt = {id:123,status:'approved',currency_id:'BRL',payment_type_id:'bank_transfer',payment_method_id:'pix',transaction_amount:1,metadata:{user_id:'user',album_id:'pet',offer_id:'album',amount_brl:1,posts_count:15}};
    const expected = {userId:'user',albumId:'pet',paymentId:'123'};
    expect(verifiedAlbumPayment(receipt,expected)).toBe(true);
    expect(verifiedAlbumPayment({...receipt,transaction_amount:0.99},expected)).toBe(false);
    expect(verifiedAlbumPayment({...receipt,status:'pending'},expected)).toBe(false);
    expect(verifiedAlbumPayment({...receipt,metadata:{...receipt.metadata,user_id:'other'}},expected)).toBe(false);
  });
});
