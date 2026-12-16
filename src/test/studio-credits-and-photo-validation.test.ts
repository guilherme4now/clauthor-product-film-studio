import { describe, expect, it, vi } from 'vitest';
import {
  areStudioCategoriesCompatible,
  evaluatePhotoCategoryCompatibility,
} from '@/lib/studio/photo-validation';
import { creditApprovedMercadoPagoPaymentOnce } from '@/lib/billing/mercadopago-credit.server';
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
  it('credits 15 photos once and rejects duplicate processing of the same paymentId', async () => {
    const events = new Set<string>();
    let tokensLimit = 50_000;
    const tokensUsed = 50_000;

    const fakeAdmin = {
      from: (table: string) => {
        if (table === 'subscription_events') {
          return {
            select: () => ({
              eq: () => ({
                eq: (_col: string, val: string) => ({
                  maybeSingle: async () => ({ data: events.has(val) ? { id: 'evt-1' } : null }),
                }),
              }),
            }),
            insert: async (row: { detail: string }) => {
              if (events.has(row.detail)) {
                return { error: { message: 'duplicate' } };
              }
              events.add(row.detail);
              return { error: null };
            },
          };
        }
        if (table === 'company_profiles') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { full_name: 'Cliente Teste', tokens_limit: tokensLimit, tokens_used: tokensUsed },
                }),
              }),
            }),
            update: (patch: { tokens_limit: number }) => ({
              eq: async () => {
                tokensLimit = patch.tokens_limit;
                return { error: null };
              },
            }),
          };
        }
        return {
          insert: async () => ({ error: null }),
        };
      },
    };

    const first = await creditApprovedMercadoPagoPaymentOnce({
      admin: fakeAdmin as never,
      userId: 'user-1',
      paymentId: '99887766',
      postsCountRaw: 15,
      source: 'webhook',
    });

    expect(first.credited).toBe(true);
    expect(first.duplicate).toBe(false);
    expect(first.postsCount).toBe(15);
    expect(tokensLimit).toBe(50_000 + 15 * TOKENS_PER_ALBUM_PHOTO);

    // Second call with exact same paymentId must be ignored as duplicate
    const second = await creditApprovedMercadoPagoPaymentOnce({
      admin: fakeAdmin as never,
      userId: 'user-1',
      paymentId: '99887766',
      postsCountRaw: 15,
      source: 'active_check',
    });

    expect(second.credited).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(tokensLimit).toBe(50_000 + 15 * TOKENS_PER_ALBUM_PHOTO);
  });

  it('preserves 100% of newly paid photos even if stale tokens_reserved remained from an interrupted generation', async () => {
    const insertedEvents = new Set<string>();
    let tokensLimit = 50_000;
    const tokensUsed = 50_000;
    const tokensReserved = 50_000; // stale reservation from a crashed tab

    const fakeAdmin = {
      from: (table: string) => {
        if (table === 'subscription_events') {
          return {
            select: () => ({
              eq: () => ({
                eq: (_col: string, val: string) => ({
                  maybeSingle: async () => ({ data: insertedEvents.has(val) ? { id: 'ev-1' } : null }),
                }),
              }),
            }),
            insert: async (row: { detail: string }) => {
              if (insertedEvents.has(row.detail)) return { error: { message: 'duplicate' } };
              insertedEvents.add(row.detail);
              return { error: null };
            },
            delete: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }),
          };
        }
        if (table === 'company_profiles') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    full_name: 'Cliente Pago',
                    tokens_limit: tokensLimit,
                    tokens_used: tokensUsed,
                    tokens_reserved: tokensReserved,
                  },
                }),
              }),
            }),
            update: (patch: { tokens_limit: number }) => ({
              eq: async () => {
                tokensLimit = patch.tokens_limit;
                return { error: null };
              },
            }),
          };
        }
        return { insert: async () => ({ error: null }) };
      },
    };

    const res = await creditApprovedMercadoPagoPaymentOnce({
      admin: fakeAdmin as never,
      userId: 'user-stuck-reserve',
      paymentId: '77665544',
      postsCountRaw: 15,
      source: 'webhook',
    });

    expect(res.credited).toBe(true);
    // Available balance = tokensLimit - tokensUsed - tokensReserved MUST equal all 15 paid photos
    const availableTokens = tokensLimit - tokensUsed - tokensReserved;
    expect(Math.floor(availableTokens / TOKENS_PER_ALBUM_PHOTO)).toBe(15);
  });
});
