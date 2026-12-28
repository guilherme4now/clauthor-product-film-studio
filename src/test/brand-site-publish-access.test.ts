import { describe, it, expect } from 'vitest';
import { evaluateBrandSitePublishAccess as evaluate, brandSitePaymentId, type BrandSiteAddonEvidence } from '@/lib/brand-launch/site-publish-access';
const addon: BrandSiteAddonEvidence = { user_id:'owner', addon_id:'site-publish-49', status:'active', payment_provider:'mercadopago', external_reference:'mp:123' };
const payment = { provider:'mercadopago', externalId:'123', userId:'owner', productId:'site-publish-49', status:'approved', providerConfirmed:true };
const valid = { ownerId:'owner', addon, payment, hasGrant:true };
describe('Brand publication payment evidence', () => {
  it('requires matching confirmed payment, journal event and add-on', () => {
    expect(evaluate(valid)).toBe('active');
    expect(evaluate({...valid, addon:null})).toBe('purchase_required');
    expect(evaluate({...valid, hasGrant:false})).toBe('review');
    expect(evaluate({...valid, payment:null})).toBe('review');
    expect(evaluate({...valid, payment:{...payment, providerConfirmed:false}})).toBe('review');
  });
  it('does not accept other users, products, pending payments or arbitrary references', () => {
    expect(evaluate({...valid, ownerId:'another'})).toBe('review');
    expect(evaluate({...valid, payment:{...payment,userId:'another'}})).toBe('review');
    expect(evaluate({...valid, payment:{...payment,externalId:'999'}})).toBe('review');
    expect(evaluate({...valid, payment:{...payment,productId:'site-hosting-10'}})).toBe('review');
    expect(evaluate({...valid, payment:{...payment,status:'pending'}})).toBe('review');
    expect(brandSitePaymentId('owner',{...addon,external_reference:'legacy'})).toBeNull();
  });
  it('denies refunded, cancelled and rejected payments', () => {
    for (const status of ['refunded','cancelled','rejected']) {
      expect(evaluate({...valid, payment:{...payment,status}})).toBe('purchase_required');
    }
  });
});
