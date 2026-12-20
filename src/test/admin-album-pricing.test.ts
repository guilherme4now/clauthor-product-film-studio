import { describe, expect, it } from 'vitest';
import { isAlbumTestCustomer, matchesDisplayedAlbumPrice, normalizeAlbumTestPricing, selectAlbumPrice } from '../lib/billing/album-test-pricing';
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
