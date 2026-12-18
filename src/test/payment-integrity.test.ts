import { describe, expect, it } from 'vitest';
import {
  hasExactPaidAmount, isAllowedMercadoPagoMethod, isBillingCutoverConfigured,
  isPaymentAfterCutover, mercadoPagoPaymentKey, verifiedAlbumPayment, stagingBillingOrigin,
} from '@/lib/billing/payment-integrity';

const expected = {userId:'u1',albumId:'a1',paymentId:'42',reference:'u1:a1:request'};
const payment = {
  id:42,status:'approved',currency_id:'BRL',transaction_amount:50,payment_method_id:'pix',
  external_reference:expected.reference,date_approved:'2026-12-18T15:00:00Z',
  metadata:{user_id:'u1',album_id:'a1',offer_id:'album',posts_count:15,amount_brl:50},
};
describe('Mercado Pago credit integrity', () => {
  it('accepts an approved Pix with exact server price, owner and reference', () => {
    expect(verifiedAlbumPayment(payment,expected)).toBe(true);
  });
  it('accepts an approved credit card but not other checkout methods', () => {
    expect(verifiedAlbumPayment({...payment,payment_method_id:'visa',payment_type_id:'credit_card'},expected)).toBe(true);
    expect(isAllowedMercadoPagoMethod({...payment,payment_method_id:'boleto',payment_type_id:'ticket'})).toBe(false);
    expect(verifiedAlbumPayment({...payment,payment_method_id:'visa',payment_type_id:'debit_card'},expected)).toBe(false);
  });
  it('rejects wrong amount, missing frozen price or invalid count', () => {
    expect(verifiedAlbumPayment({...payment,transaction_amount:49.99},expected)).toBe(false);
    expect(verifiedAlbumPayment({...payment,metadata:{...payment.metadata,amount_brl:undefined}},expected)).toBe(false);
    for(const posts_count of [0,1001,1.5]) expect(verifiedAlbumPayment({...payment,metadata:{...payment.metadata,posts_count}},expected)).toBe(false);
  });
  it('rejects pending, authorization, cancelled and refunded charges', () => {
    for(const status of ['pending','authorized','in_process','cancelled','refunded','charged_back']) expect(verifiedAlbumPayment({...payment,status},expected)).toBe(false);
    expect(hasExactPaidAmount({...payment,transaction_amount_refunded:10},50)).toBe(false);
    expect(hasExactPaidAmount({...payment,currency_id:'USD'},50)).toBe(false);
  });
  it('rejects a different payment, owner, album or checkout reference', () => {
    for (const wrong of [{paymentId:'43'},{userId:'u2'},{albumId:'a2'},{reference:'other'}]) {
      expect(verifiedAlbumPayment(payment,{...expected,...wrong})).toBe(false);
    }
  });
  it('does not replay historical or undated payments and fails closed without a cutover', () => {
    expect(isPaymentAfterCutover(payment.date_approved,'2026-12-18T16:00:00Z')).toBe(false);
    expect(isPaymentAfterCutover(payment.date_approved,'2026-12-18T14:00:00Z')).toBe(true);
    expect(isPaymentAfterCutover('2026-12-18T12:00:00-03:00',payment.date_approved)).toBe(true);
    for(const bad of [undefined,'invalid','2026-12-18T14:00:00']) {
      expect(isPaymentAfterCutover(payment.date_approved,bad)).toBe(false);
      expect(isPaymentAfterCutover(bad,payment.date_approved)).toBe(false);
    }
    expect(isBillingCutoverConfigured('2026-12-18T16:00:00Z',Date.parse(payment.date_approved))).toBe(false);
  });
  it('forces an isolated callback origin in staging', () => {
    expect(stagingBillingOrigin('staging','https://clauthor-staging.example.com')).toBe('https://clauthor-staging.example.com');
    for(const origin of [undefined,'https://clauthor.com','http://stage.example.com','https://stage.example.com/path']) {
      expect(() => stagingBillingOrigin('staging',origin)).toThrow();
    }
    expect(stagingBillingOrigin('production',undefined)).toBeUndefined();
  });
  it('uses the same captured payment identity for recurring and one-off grants', () => {
    expect(mercadoPagoPaymentKey('42')).toBe('mp:42');
    expect(() => mercadoPagoPaymentKey('sub-invoice')).toThrow();
  });
});
