import { describe, expect, it } from 'vitest';
import { buildMpStoreReference, isMpPaymentValidFor, parseMpStoreReference, pickMpReturnOrigin, resolveMpStoreItem } from '@/lib/billing/mp-store-catalog';

describe('Mercado Pago store', () => {
  it('prices token packs from the catalog', () => {
    expect(resolveMpStoreItem({ kind: 'token_pack', packId: 'pack-5m' })).toMatchObject({ amountBrl: 249, tokens: 5_000_000 });
    expect(resolveMpStoreItem({ kind: 'token_pack', packId: 'free' })).toBeNull();
  });
  it('charges yearly plans for 12 months at the annual monthly price', () => {
    expect(resolveMpStoreItem({ kind: 'plan', planId: 'essential', interval: 'year' })?.amountBrl).toBe(78 * 12);
    expect(resolveMpStoreItem({ kind: 'plan', planId: 'essential', interval: 'month' })?.amountBrl).toBe(97);
  });
  it('round-trips the payment reference', () => {
    const g = resolveMpStoreItem({ kind: 'plan', planId: 'scale', interval: 'month' })!;
    expect(parseMpStoreReference(buildMpStoreReference('u1', g))).toEqual({ userId: 'u1', item: { kind: 'plan', planId: 'scale', interval: 'month' } });
    expect(parseMpStoreReference('u1:album')).toBeNull();
  });
  it('unlocks only an approved payment of the exact price', () => {
    const g = resolveMpStoreItem({ kind: 'credit_pack', packId: 'credits-5' })!;
    expect(isMpPaymentValidFor({ status: 'approved', currency_id: 'BRL', transaction_amount: 59 }, g)).toBe(true);
    expect(isMpPaymentValidFor({ status: 'approved', currency_id: 'BRL', transaction_amount: 1 }, g)).toBe(false);
    expect(isMpPaymentValidFor({ status: 'pending', currency_id: 'BRL', transaction_amount: 59 }, g)).toBe(false);
  });
  it('never returns to a preview host', () => {
    expect(pickMpReturnOrigin('https://id-preview--abc.lovable.app')).toBe('https://clauthor.com');
    expect(pickMpReturnOrigin('https://www.clauthor.com')).toBe('https://www.clauthor.com');
  });
});
