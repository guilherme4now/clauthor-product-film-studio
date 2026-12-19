import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  areStudioCategoriesCompatible,
  evaluatePhotoCategoryCompatibility,
} from '@/lib/studio/photo-validation';
import { creditApprovedMercadoPagoPaymentOnce } from '@/lib/billing/mercadopago-credit.server';
import { TOKENS_PER_ALBUM_PHOTO } from '@/lib/billing/pricing-catalog';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/backend/clients.server', () => ({
  createServiceClient: () => ({ rpc }),
}));
vi.mock('@/lib/billing/payments-ledger.server', () => ({
  upsertPaymentLedgerRecord: vi.fn().mockResolvedValue(null),
  normalizeMercadoPagoStatus: vi.fn().mockReturnValue('approved'),
}));

vi.mock('@/lib/ai/usage-guard.server', () => ({
  invalidateSubscriptionStatusCache: vi.fn(),
}));

describe('Visual Photo-Category Validation Rules', () => {
  it('approves matching categories', () => {
    expect(
      evaluatePhotoCategoryCompatibility({ detected: 'homem', targetCategory: 'homem', confidence: 0.96 }).status,
    ).toBe('approved');
    expect(
      evaluatePhotoCategoryCompatibility({ detected: 'mulher', targetCategory: 'mulher', confidence: 0.94 }).status,
    ).toBe('approved');
    expect(
      evaluatePhotoCategoryCompatibility({ detected: 'bebe', targetCategory: 'bebe', confidence: 0.95 }).status,
    ).toBe('approved');
    expect(
      evaluatePhotoCategoryCompatibility({ detected: 'produto', targetCategory: 'produto', confidence: 0.92 }).status,
    ).toBe('approved');
    expect(
      evaluatePhotoCategoryCompatibility({ detected: 'pet', targetCategory: 'pet', confidence: 0.98 }).status,
    ).toBe('approved');
  });

  it('blocks incompatible cross-category photos before consuming credits', () => {
    // Man in baby flow
    const manInBaby = evaluatePhotoCategoryCompatibility({
      detected: 'homem',
      targetCategory: 'bebe',
      confidence: 0.95,
    });
    expect(manInBaby.status).toBe('blocked');
    expect(manInBaby.canConfirmOverride).toBe(false);

    // Baby in male or female flow
    expect(
      evaluatePhotoCategoryCompatibility({ detected: 'bebe', targetCategory: 'homem', confidence: 0.93 }).status,
    ).toBe('blocked');
    expect(
      evaluatePhotoCategoryCompatibility({ detected: 'bebe', targetCategory: 'mulher', confidence: 0.93 }).status,
    ).toBe('blocked');

    // Person in product flow
    expect(
      evaluatePhotoCategoryCompatibility({ detected: 'mulher', targetCategory: 'produto', confidence: 0.91 }).status,
    ).toBe('blocked');

    // Product in people album
    expect(
      evaluatePhotoCategoryCompatibility({ detected: 'produto', targetCategory: 'homem', confidence: 0.94 }).status,
    ).toBe('blocked');
    expect(
      evaluatePhotoCategoryCompatibility({ detected: 'produto', targetCategory: 'bebe', confidence: 0.94 }).status,
    ).toBe('blocked');
  });

  it('asks for user confirmation instead of hard-blocking when uncertain or low confidence', () => {
    const uncertain = evaluatePhotoCategoryCompatibility({
      detected: 'uncertain',
      targetCategory: 'mulher',
      confidence: 0.4,
    });
    expect(uncertain.status).toBe('needs_confirmation');
    expect(uncertain.canConfirmOverride).toBe(true);

    const lowConfidence = evaluatePhotoCategoryCompatibility({
      detected: 'homem',
      targetCategory: 'mulher',
      confidence: 0.55,
    });
    expect(lowConfidence.status).toBe('needs_confirmation');
    expect(lowConfidence.canConfirmOverride).toBe(true);
  });

  it('prevents incompatible photo reuse across category switches', () => {
    expect(areStudioCategoriesCompatible('homem', 'bebe')).toBe(false);
    expect(areStudioCategoriesCompatible('produto', 'mulher')).toBe(false);
    expect(areStudioCategoriesCompatible('bebe', 'homem')).toBe(false);
    expect(areStudioCategoriesCompatible('homem', 'homem')).toBe(true);
    expect(areStudioCategoriesCompatible('homem', 'familia')).toBe(true);
  });
});

describe('Idempotent Mercado Pago Pix Crediting — atomic RPC contract', () => {
  const admin = { from: vi.fn(() => ({ insert: vi.fn().mockResolvedValue({ error: null }) })) };
  const payment = {
    admin: admin as never,
    userId: 'user-1',
    albumId: 'album-natal-pet',
    paymentId: '99887766',
    amountBrl: 50,
    postsCountRaw: 15,
    paidAt: '2026-12-18T15:00:00Z',
    source: 'webhook' as const,
  };
  beforeEach(() => {
    vi.stubEnv('BILLING_CREDIT_CUTOVER_AT', '2026-12-18T14:00:00Z');
    rpc.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it('delegates exactly 15 photo credits to the atomic RPC and recognizes a verified duplicate', async () => {
    const limit = 50_000 + 15 * TOKENS_PER_ALBUM_PHOTO;
    rpc.mockResolvedValueOnce({ data: { duplicate: false, verified: true, tokensLimit: limit, credits: 0 }, error: null });
    rpc.mockResolvedValueOnce({ data: { duplicate: true, verified: true, tokensLimit: limit, credits: 0 }, error: null });
    const first = await creditApprovedMercadoPagoPaymentOnce(payment);
    expect(first).toMatchObject({ credited: true, duplicate: false, postsCount: 15, tokensCredited: 15 * TOKENS_PER_ALBUM_PHOTO, nextTokensLimit: limit });
    expect(rpc).toHaveBeenCalledWith('billing_apply_delta', expect.objectContaining({
      p_user: payment.userId, p_event: 'mercadopago_pix_album_paid', p_detail: 'mp:99887766', p_tokens: 15 * TOKENS_PER_ALBUM_PHOTO,
    }));
    const second = await creditApprovedMercadoPagoPaymentOnce({ ...payment, source: 'active_check' });
    expect(second).toMatchObject({ credited: false, duplicate: true, tokensCredited: 0, nextTokensLimit: limit });
  });

  it('does not clear or compensate unverified reserved credits during a purchase', async () => {
    // SQL integration tests cover row locks and precise reservations; this test
    // verifies the caller sends a grant only, not a stale balance adjustment.
    rpc.mockResolvedValue({ data: { duplicate: false, verified: true, tokensLimit: 800_000, credits: 0 }, error: null });
    await creditApprovedMercadoPagoPaymentOnce(payment);
    expect(rpc).toHaveBeenCalledTimes(1);
    const args = rpc.mock.calls[0][1];
    expect(args.p_tokens).toBe(15 * TOKENS_PER_ALBUM_PHOTO);
    expect(args).not.toHaveProperty('tokens_reserved');
    expect(admin.from).not.toHaveBeenCalledWith('company_profiles');
  });

  it('fails closed for pre-cutover or unverified legacy grants', async () => {
    await expect(creditApprovedMercadoPagoPaymentOnce({ ...payment, paidAt: '2026-12-18T13:00:00Z' })).rejects.toThrow('payment_requires_manual_reconciliation');
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValue({ data: { duplicate: true, verified: false, tokensLimit: 50_000, credits: 0 }, error: null });
    await expect(creditApprovedMercadoPagoPaymentOnce(payment)).rejects.toThrow('legacy_credit_requires_reconciliation');
  });

  it('does not acknowledge an atomic RPC failure as a confirmed purchase', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'transaction failed' } });
    await expect(creditApprovedMercadoPagoPaymentOnce(payment)).rejects.toThrow('Atomic billing operation failed');
  });
});
