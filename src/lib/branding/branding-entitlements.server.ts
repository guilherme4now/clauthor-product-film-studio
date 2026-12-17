/**
 * Server-side Branding Entitlements Service.
 *
 * Enforces:
 *  - Exact 2 free trial credits per new user (persisted per userId, idempotent across sessions).
 *  - Atomic reserve -> commit (ONLY on success) -> rollback (on failure, zero credit/variation loss).
 *  - In-flight duplicate-click protection + requestId idempotency.
 *  - Server-side 2-variation limit per individual image/art.
 *  - Server-side download/export authorization lock for unpaid trial users (403).
 */
import { createServiceClient } from '@/lib/backend/clients.server';
import { storageProvider } from '@/lib/ai/providers.server';
import {
  MAX_IMAGE_VARIATIONS,
  TRIAL_CREDITS_EXHAUSTED_MESSAGE,
  TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE,
  VARIATION_LIMIT_REACHED_MESSAGE,
  buildVariationStorageKey,
  computeBrandingEntitlementState,
  createInitialBrandingEntitlementRecord,
  evaluateBrandingDownloadAccess,
  getBrandingVariationStatus,
  normalizeBrandingEntitlementRecord,
  type BrandingDownloadDecision,
  type BrandingEntitlementRecord,
  type BrandingEntitlementState,
} from './branding-entitlements';

const INFLIGHT_LOCK_TTL_MS = 30_000;
const inFlightLocks = new Map<string, number>();

export type BillingProfileSnapshot = {
  plan: string;
  subscriptionStatus: string;
  isAdmin: boolean;
  paidCreditsRemaining: number;
};

export interface BrandingEntitlementStoreAdapter {
  readRecord(userId: string): Promise<BrandingEntitlementRecord | null>;
  writeRecord(userId: string, record: BrandingEntitlementRecord): Promise<void>;
  readBillingProfile(userId: string): Promise<BillingProfileSnapshot>;
}

function recordStoragePath(userId: string): string {
  return `users/${userId}/branding-entitlements.json`;
}

const defaultAdapter: BrandingEntitlementStoreAdapter = {
  async readRecord(userId) {
    try {
      const raw = await storageProvider.readJson<BrandingEntitlementRecord | null>(
        recordStoragePath(userId),
        null,
      );
      return raw ? normalizeBrandingEntitlementRecord(userId, raw) : null;
    } catch {
      return null;
    }
  },
  async writeRecord(userId, record) {
    await storageProvider.writeJson(recordStoragePath(userId), record);
  },
  async readBillingProfile(userId) {
    try {
      const admin = createServiceClient();
      const [{ data: profile }, { data: roleRow }] = await Promise.all([
        admin
          .from('company_profiles')
          .select('plan, subscription_status, tokens_used, tokens_limit')
          .eq('id', userId)
          .maybeSingle(),
        admin
          .from('user_roles')
          .select('role')
          .eq('user_id', userId)
          .eq('role', 'admin')
          .maybeSingle(),
      ]);
      const isAdmin = Boolean(roleRow);
      const tokensLimit = Number(profile?.tokens_limit ?? 0);
      const tokensUsed = Number(profile?.tokens_used ?? 0);
      const remainingTokens = Math.max(0, tokensLimit - tokensUsed);
      const paidCreditsRemaining = isAdmin
        ? 999
        : Math.max(10, Math.floor(remainingTokens / 1000));
      return {
        plan: String(profile?.plan ?? 'essential'),
        subscriptionStatus: String(profile?.subscription_status ?? 'none'),
        isAdmin,
        paidCreditsRemaining,
      };
    } catch {
      return {
        plan: 'essential',
        subscriptionStatus: 'none',
        isAdmin: false,
        paidCreditsRemaining: 0,
      };
    }
  },
};

let activeAdapter: BrandingEntitlementStoreAdapter = defaultAdapter;

/** Test hook to inject an in-memory storage + billing profile adapter without network I/O. */
export function setBrandingEntitlementAdapterForTests(
  adapter: BrandingEntitlementStoreAdapter | null,
): void {
  activeAdapter = adapter ?? defaultAdapter;
  inFlightLocks.clear();
}

export function createMemoryBrandingEntitlementAdapter(
  initialProfiles?: Record<string, Partial<BillingProfileSnapshot>>,
): BrandingEntitlementStoreAdapter & {
  setProfile: (userId: string, patch: Partial<BillingProfileSnapshot>) => void;
  getRawRecord: (userId: string) => BrandingEntitlementRecord | null;
} {
  const records = new Map<string, BrandingEntitlementRecord>();
  const profiles = new Map<string, BillingProfileSnapshot>();
  if (initialProfiles) {
    for (const [uid, p] of Object.entries(initialProfiles)) {
      profiles.set(uid, {
        plan: p.plan ?? 'essential',
        subscriptionStatus: p.subscriptionStatus ?? 'none',
        isAdmin: Boolean(p.isAdmin),
        paidCreditsRemaining: p.paidCreditsRemaining ?? 0,
      });
    }
  }
  return {
    async readRecord(userId) {
      const r = records.get(userId);
      return r ? structuredClone(r) : null;
    },
    async writeRecord(userId, record) {
      records.set(userId, structuredClone(record));
    },
    async readBillingProfile(userId) {
      return (
        profiles.get(userId) ?? {
          plan: 'essential',
          subscriptionStatus: 'none',
          isAdmin: false,
          paidCreditsRemaining: 0,
        }
      );
    },
    setProfile(userId, patch) {
      const prev = profiles.get(userId) ?? {
        plan: 'essential',
        subscriptionStatus: 'none',
        isAdmin: false,
        paidCreditsRemaining: 0,
      };
      profiles.set(userId, { ...prev, ...patch });
    },
    getRawRecord(userId) {
      return records.get(userId) ? structuredClone(records.get(userId)!) : null;
    },
  };
}

async function getOrInitializeRecord(userId: string): Promise<BrandingEntitlementRecord> {
  const existing = await activeAdapter.readRecord(userId);
  if (existing) return existing;
  const created = createInitialBrandingEntitlementRecord(userId);
  try {
    await activeAdapter.writeRecord(userId, created);
  } catch {
    // Non-fatal in read-only environments; returned initial record still enforces 2 credits
  }
  return created;
}

/** Read-only query of a user's branding trial/subscription state (consumes 0 credits). */
export async function getBrandingEntitlementStateServer(
  userId: string,
): Promise<BrandingEntitlementState> {
  const [record, profile] = await Promise.all([
    getOrInitializeRecord(userId),
    activeAdapter.readBillingProfile(userId),
  ]);
  return computeBrandingEntitlementState({
    record,
    plan: profile.plan,
    subscriptionStatus: profile.subscriptionStatus,
    isAdmin: profile.isAdmin,
    paidCreditsRemaining: profile.paidCreditsRemaining,
  });
}

export type BrandingGenerationReservation = {
  userId: string;
  projectId: string;
  assetKey: string;
  storageVariationKey: string;
  lockKey: string;
  requestId: string;
  cost: number;
  isVariation: boolean;
  isTrialMode: boolean;
  reservedAt: string;
};

export type ReserveBrandingGenerationResult =
  | {
      ok: true;
      reservation: BrandingGenerationReservation;
      state: BrandingEntitlementState;
    }
  | {
      ok: false;
      code: 'duplicate_in_flight' | 'variation_limit_reached' | 'insufficient_credits';
      message: string;
      requiresSubscription?: boolean;
      state: BrandingEntitlementState;
    };

function acquireInFlightLock(lockKey: string): boolean {
  const now = Date.now();
  const existing = inFlightLocks.get(lockKey);
  if (existing && now - existing < INFLIGHT_LOCK_TTL_MS) {
    return false;
  }
  inFlightLocks.set(lockKey, now);
  return true;
}

function releaseInFlightLock(lockKey: string): void {
  inFlightLocks.delete(lockKey);
}

/**
 * Reserves a generation slot BEFORE calling AI.
 * Does NOT deduct credits or increment variation count until `commitBrandingGenerationServer` is called!
 */
export async function reserveBrandingGenerationServer(input: {
  userId: string;
  projectId: string;
  assetKey: string;
  cost?: number;
  isVariation?: boolean;
  requestId?: string;
}): Promise<ReserveBrandingGenerationResult> {
  const cost = Math.max(0, Math.floor(input.cost ?? 1));
  const isVariation = Boolean(input.isVariation);
  const storageVariationKey = buildVariationStorageKey(input.projectId, input.assetKey);
  const lockKey = `${input.userId}:${storageVariationKey}`;
  const state = await getBrandingEntitlementStateServer(input.userId);

  if (!acquireInFlightLock(lockKey)) {
    return {
      ok: false,
      code: 'duplicate_in_flight',
      message: 'Já existe uma geração em andamento para este item. Aguarde a conclusão.',
      state,
    };
  }

  if (isVariation) {
    const varStatus = getBrandingVariationStatus(
      state.variationCounts,
      input.projectId,
      input.assetKey,
    );
    if (!varStatus.canRegenerate) {
      releaseInFlightLock(lockKey);
      return {
        ok: false,
        code: 'variation_limit_reached',
        message: VARIATION_LIMIT_REACHED_MESSAGE,
        state,
      };
    }
  }

  if (cost > 0 && state.availableCredits < cost) {
    releaseInFlightLock(lockKey);
    return {
      ok: false,
      code: 'insufficient_credits',
      message: state.isTrialMode
        ? TRIAL_CREDITS_EXHAUSTED_MESSAGE
        : 'Créditos insuficientes para concluir esta geração.',
      requiresSubscription: state.isTrialMode,
      state,
    };
  }

  const requestId =
    input.requestId?.trim() ||
    `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    ok: true,
    reservation: {
      userId: input.userId,
      projectId: input.projectId,
      assetKey: input.assetKey,
      storageVariationKey,
      lockKey,
      requestId,
      cost,
      isVariation,
      isTrialMode: state.isTrialMode,
      reservedAt: new Date().toISOString(),
    },
    state,
  };
}

/**
 * Commits credit deduction and variation increment ONLY after a generation succeeds.
 * Idempotent by `reservation.requestId`.
 */
export async function commitBrandingGenerationServer(
  reservation: BrandingGenerationReservation,
  detail = 'Geração concluída com sucesso.',
): Promise<BrandingEntitlementState> {
  try {
    const record = await getOrInitializeRecord(reservation.userId);
    const alreadyCommitted = record.committedRequestIds.includes(reservation.requestId);
    const now = new Date().toISOString();

    if (!alreadyCommitted) {
      if (reservation.isTrialMode && reservation.cost > 0) {
        record.trialCreditsUsed = Math.min(
          record.trialCreditsGranted,
          record.trialCreditsUsed + reservation.cost,
        );
      }
      if (reservation.isVariation) {
        const prev = record.variationCounts[reservation.storageVariationKey] ?? 0;
        record.variationCounts[reservation.storageVariationKey] = Math.min(
          MAX_IMAGE_VARIATIONS,
          prev + 1,
        );
      }
      record.committedRequestIds = [...record.committedRequestIds.slice(-199), reservation.requestId];
      const balanceAfter = Math.max(0, record.trialCreditsGranted - record.trialCreditsUsed);
      record.creditHistory = [
        ...record.creditHistory.slice(-99),
        {
          id: `evt-${Date.now().toString(36)}`,
          at: now,
          kind: 'generation_charge',
          delta: reservation.cost > 0 ? -reservation.cost : 0,
          balanceAfter,
          projectId: reservation.projectId,
          assetKey: reservation.assetKey,
          requestId: reservation.requestId,
          detail,
        },
      ];
      record.updatedAt = now;
      await activeAdapter.writeRecord(reservation.userId, record);
    }

    const profile = await activeAdapter.readBillingProfile(reservation.userId);
    return computeBrandingEntitlementState({
      record,
      plan: profile.plan,
      subscriptionStatus: profile.subscriptionStatus,
      isAdmin: profile.isAdmin,
      paidCreditsRemaining: profile.paidCreditsRemaining,
    });
  } finally {
    releaseInFlightLock(reservation.lockKey);
  }
}

/**
 * Releases an in-flight reservation after a technical error WITHOUT deducting credits
 * and WITHOUT incrementing variation counts.
 */
export async function rollbackBrandingGenerationServer(
  reservation: BrandingGenerationReservation,
  reason = 'Falha técnica na geração — crédito preservado.',
): Promise<BrandingEntitlementState> {
  try {
    const record = await getOrInitializeRecord(reservation.userId);
    const now = new Date().toISOString();
    const balanceAfter = Math.max(0, record.trialCreditsGranted - record.trialCreditsUsed);
    record.creditHistory = [
      ...record.creditHistory.slice(-99),
      {
        id: `evt-ref-${Date.now().toString(36)}`,
        at: now,
        kind: 'generation_refund',
        delta: 0,
        balanceAfter,
        projectId: reservation.projectId,
        assetKey: reservation.assetKey,
        requestId: reservation.requestId,
        detail: reason,
      },
    ];
    record.updatedAt = now;
    await activeAdapter.writeRecord(reservation.userId, record);
    const profile = await activeAdapter.readBillingProfile(reservation.userId);
    return computeBrandingEntitlementState({
      record,
      plan: profile.plan,
      subscriptionStatus: profile.subscriptionStatus,
      isAdmin: profile.isAdmin,
      paidCreditsRemaining: profile.paidCreditsRemaining,
    });
  } finally {
    releaseInFlightLock(reservation.lockKey);
  }
}

/**
 * Backend authorization check for downloading/exporting logos, arts, kits, or website HTML.
 * Blocks unpaid trial users with HTTP-equivalent 403 and exact required message.
 */
export async function authorizeBrandingDownloadServer(input: {
  userId: string;
  projectId?: string;
  assetType: 'logo_svg' | 'logo_png' | 'social_art' | 'canvas_export' | 'website_html' | 'brand_kit_zip';
  assetId?: string;
  filename?: string;
}): Promise<
  BrandingDownloadDecision & {
    state: BrandingEntitlementState;
    downloadToken?: string;
  }
> {
  const state = await getBrandingEntitlementStateServer(input.userId);
  const decision = evaluateBrandingDownloadAccess(state);

  const record = await getOrInitializeRecord(input.userId);
  const now = new Date().toISOString();
  record.creditHistory = [
    ...record.creditHistory.slice(-99),
    {
      id: `dl-${Date.now().toString(36)}`,
      at: now,
      kind: decision.allowed ? 'download_authorized' : 'download_blocked',
      delta: 0,
      balanceAfter: state.availableCredits,
      projectId: input.projectId,
      assetKey: `${input.assetType}:${input.assetId ?? input.filename ?? 'file'}`,
      detail: decision.allowed
        ? `Download autorizado (${input.assetType}).`
        : TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE,
    },
  ];
  record.updatedAt = now;
  try {
    await activeAdapter.writeRecord(input.userId, record);
  } catch {
    // Audit logging failure must not bypass decision
  }

  if (!decision.allowed) {
    return {
      ...decision,
      state,
    };
  }

  return {
    ...decision,
    state,
    downloadToken: `dl-${input.userId.slice(0, 8)}-${Date.now().toString(36)}`,
  };
}
