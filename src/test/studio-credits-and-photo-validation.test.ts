import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  areStudioCategoriesCompatible,
  evaluatePhotoCategoryCompatibility,
} from '@/lib/studio/photo-validation';
import { creditApprovedMercadoPagoPaymentOnce } from '@/lib/billing/mercadopago-credit.server';
import * as clients from '@/lib/backend/clients.server';
import { TOKENS_PER_ALBUM_PHOTO } from '@/lib/billing/pricing-catalog';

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

describe('Idempotent Mercado Pago Pix Crediting', () => {
  const paidAt = '2026-12-01T12:00:00Z';
  const base = { userId: 'user-1', paymentId: '99887766', albumId: 'album-qa',
    postsCountRaw: 15, amountBrl: 49.90, paidAt, source: 'webhook' as const };

  // Mock the database RPC boundary, not the production billing service. The
  // separate PostgreSQL integration suite exercises the actual SQL transaction.
  function fakeDatabase(initialReserved = 0) {
    const state = { tokensLimit: 50_000, tokensUsed: 50_000, tokensReserved: initialReserved };
    const events = new Map<string, { user: string; tokens: number; verified: boolean }>();
    const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
      if (name !== 'billing_apply_delta') throw new Error('unexpected RPC: ' + name);
      const id = String(args.p_detail), user = String(args.p_user), tokens = Number(args.p_tokens);
      const old = events.get(id);
      if (old) {
        if (old.user !== user || old.tokens !== tokens)
          return { data: null, error: { message: 'billing_grant_payload_conflict' } };
        return { data: { duplicate: true, verified: old.verified, tokensLimit: state.tokensLimit, credits: 0 }, error: null };
      }
      events.set(id, { user, tokens, verified: true });
      state.tokensLimit += tokens; // add paid credits; do NOT touch used/reserved
      return { data: { duplicate: false, verified: true, tokensLimit: state.tokensLimit, credits: 0 }, error: null };
    });
    const audit = vi.fn(async () => ({ error: null }));
    const admin = { rpc, from: (table: string) => {
      if (table !== 'audit_logs') throw new Error('Non-atomic update attempted: ' + table);
      return { insert: audit };
    } };
    vi.spyOn(clients, 'createServiceClient').mockReturnValue(admin as never);
    return { state, events, rpc, audit };
  }

  beforeEach(() => { vi.stubEnv('BILLING_CREDIT_CUTOVER_AT', '2026-11-01T00:00:00Z'); });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

  it('credits 15 photos once, returning duplicate for simultaneous webhook and active check', async () => {
    const db = fakeDatabase();
    const [first, second] = await Promise.all([
      creditApprovedMercadoPagoPaymentOnce(base),
      creditApprovedMercadoPagoPaymentOnce({ ...base, source: 'active_check' }),
    ]);
    expect(first).toMatchObject({ credited: true, duplicate: false, postsCount: 15, tokensCredited: 15 * TOKENS_PER_ALBUM_PHOTO });
    expect(second).toMatchObject({ credited: false, duplicate: true, tokensCredited: 0 });
    expect(db.state.tokensLimit).toBe(50_000 + 15 * TOKENS_PER_ALBUM_PHOTO);
    expect(db.rpc).toHaveBeenCalledTimes(2);
    expect(db.rpc).toHaveBeenCalledWith('billing_apply_delta', expect.objectContaining({
      p_user: 'user-1', p_detail: 'mp:99887766', p_event: 'mercadopago_pix_album_paid',
      p_tokens: 15 * TOKENS_PER_ALBUM_PHOTO,
    }));
    expect(db.audit).toHaveBeenCalledTimes(1);
    const duplicate = await creditApprovedMercadoPagoPaymentOnce(base);
    expect(duplicate.duplicate).toBe(true);
    expect(db.state.tokensLimit).toBe(50_000 + 15 * TOKENS_PER_ALBUM_PHOTO);
  });

  it('preserves all purchased credits without erasing an existing reservation', async () => {
    const db = fakeDatabase(TOKENS_PER_ALBUM_PHOTO);
    const original = { ...db.state };
    expect((await creditApprovedMercadoPagoPaymentOnce(base)).credited).toBe(true);
    expect(db.state.tokensLimit - original.tokensLimit).toBe(15 * TOKENS_PER_ALBUM_PHOTO);
    expect(db.state.tokensReserved).toBe(original.tokensReserved);
    expect(db.state.tokensUsed).toBe(original.tokensUsed);
    // Only the reservation's verified release may restore availability; the
    // purchase must never fabricate extra balance or clear someone's active job.
    const availableBefore = original.tokensLimit - original.tokensUsed - original.tokensReserved;
    const availableAfter = db.state.tokensLimit - db.state.tokensUsed - db.state.tokensReserved;
    expect(availableAfter - availableBefore).toBe(15 * TOKENS_PER_ALBUM_PHOTO);
  });

  it('blocks missing album, invalid grants and receipts before cutover without touching the database', async () => {
    const db = fakeDatabase();
    await expect(creditApprovedMercadoPagoPaymentOnce({ ...base, albumId: undefined })).rejects.toThrow('invalid_album_payment_identity');
    await expect(creditApprovedMercadoPagoPaymentOnce({ ...base, amountBrl: 0 })).rejects.toThrow('invalid_album_payment_grant');
    await expect(creditApprovedMercadoPagoPaymentOnce({ ...base, postsCountRaw: 1.5 })).rejects.toThrow('invalid_album_payment_grant');
    await expect(creditApprovedMercadoPagoPaymentOnce({ ...base, paidAt: '2026-10-01T00:00:00Z' })).rejects.toThrow('payment_requires_manual_reconciliation');
    vi.stubEnv('BILLING_CREDIT_CUTOVER_AT', '');
    await expect(creditApprovedMercadoPagoPaymentOnce(base)).rejects.toThrow('payment_requires_manual_reconciliation');
    expect(db.rpc).not.toHaveBeenCalled();
    expect(db.audit).not.toHaveBeenCalled();
  });

  it('rejects a contradictory concurrent grant and an unverified historical duplicate', async () => {
    const db = fakeDatabase();
    const first = creditApprovedMercadoPagoPaymentOnce(base);
    const conflict = creditApprovedMercadoPagoPaymentOnce({ ...base, postsCountRaw: 30 });
    await expect(conflict).rejects.toThrow('billing_grant_payload_conflict');
    await expect(first).resolves.toMatchObject({ credited: true });
    await expect(creditApprovedMercadoPagoPaymentOnce({ ...base, userId: 'another-user' })).rejects.toThrow('billing_grant_payload_conflict');
    db.events.set('mp:77665544', { user: base.userId, tokens: 15 * TOKENS_PER_ALBUM_PHOTO, verified: false });
    await expect(creditApprovedMercadoPagoPaymentOnce({ ...base, paymentId: '77665544' })).rejects.toThrow('legacy_credit_requires_reconciliation');
    expect(db.state.tokensLimit).toBe(50_000 + 15 * TOKENS_PER_ALBUM_PHOTO);
  });
});
