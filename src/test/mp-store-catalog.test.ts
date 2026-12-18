import { describe, expect, it } from 'vitest';
import { buildMpStoreReference, isMpPaymentValidFor, parseMpStoreReference, pickMpReturnOrigin, resolveMpStoreItem } from '@/lib/billing/mp-store-catalog';

describe('Mercado Pago store', () => {
  it('prices token packs from the catalog', () => {
    expect(resolveMpStoreItem({ kind: 'token_pack', packId: 'pack-5m' })).toMatchObject({ amountBrl: 299, tokens: 5_000_000 });
    expect(resolveMpStoreItem({ kind: 'token_pack', packId: 'free' })).toBeNull();
  });
  it('charges yearly plans for 12 months at the annual monthly price', () => {
    expect(resolveMpStoreItem({ kind: 'plan', planId: 'essential', interval: 'year' })?.amountBrl).toBe(94 * 12);
    expect(resolveMpStoreItem({ kind: 'plan', planId: 'essential', interval: 'month' })?.amountBrl).toBe(117);
  });
  it('round-trips the payment reference', () => {
    const g = resolveMpStoreItem({ kind: 'plan', planId: 'scale', interval: 'month' })!;
    expect(parseMpStoreReference(buildMpStoreReference('u1', g))).toEqual({ userId: 'u1', item: { kind: 'plan', planId: 'scale', interval: 'month' } });
    expect(parseMpStoreReference('u1:album')).toBeNull();
  });
  it('unlocks only an approved payment of the exact price', () => {
    const g = resolveMpStoreItem({ kind: 'credit_pack', packId: 'credits-5' })!;
    expect(isMpPaymentValidFor({ status: 'approved', currency_id: 'BRL', payment_method_id: 'pix', transaction_amount: 59 }, g)).toBe(true);
    expect(isMpPaymentValidFor({ status: 'approved', currency_id: 'BRL', payment_method_id: 'pix', transaction_amount: 1 }, g)).toBe(false);
    expect(isMpPaymentValidFor({ status: 'pending', currency_id: 'BRL', payment_method_id: 'pix', transaction_amount: 59 }, g)).toBe(false);
  });
  it('never returns to a preview host', () => {
    expect(pickMpReturnOrigin('https://id-preview--abc.lovable.app')).toBe('https://clauthor.com');
    expect(pickMpReturnOrigin('https://www.clauthor.com')).toBe('https://www.clauthor.com');
  });
  it('resolves and round-trips affordable ecosystem upgrades (CRM, Prospecting, ERP, Combo)', () => {
    const crm = resolveMpStoreItem({ kind: 'ecosystem_addon', packId: 'crm-funnel' })!;
    const combo = resolveMpStoreItem({ kind: 'ecosystem_addon', packId: 'ecosystem-combo' })!;
    expect(crm.amountBrl).toBe(79);
    expect(combo.amountBrl).toBe(179);
    expect(parseMpStoreReference(buildMpStoreReference('u1', combo))).toEqual({
      userId: 'u1',
      item: { kind: 'ecosystem_addon', packId: 'ecosystem-combo' },
    });
  });
});

