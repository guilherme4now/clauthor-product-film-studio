import { createServiceClient } from '@/lib/backend/clients.server';
import { TOKENS_PER_ALBUM_PHOTO } from '@/lib/billing/pricing-catalog';

export type AiQuotaKind =
  | 'scene_swap'
  | 'album_image'
  | 'editorial_visual'
  | 'carousel_copy'
  | 'general_chat'
  | 'album_concept'
  | 'reels_ai'
  | 'influencer_plan'
  | 'brand_launch';

export const AI_QUOTA_CONFIG: Record<
  AiQuotaKind,
  { reserveTokens: number; minBillTokens: number; maxPerMinute: number; bucket: 'image' | 'chat' }
> = {
  scene_swap: { reserveTokens: TOKENS_PER_ALBUM_PHOTO, minBillTokens: TOKENS_PER_ALBUM_PHOTO, maxPerMinute: 45, bucket: 'image' },
  album_image: { reserveTokens: TOKENS_PER_ALBUM_PHOTO, minBillTokens: TOKENS_PER_ALBUM_PHOTO, maxPerMinute: 45, bucket: 'image' },
  editorial_visual: { reserveTokens: TOKENS_PER_ALBUM_PHOTO, minBillTokens: TOKENS_PER_ALBUM_PHOTO, maxPerMinute: 24, bucket: 'image' },
  carousel_copy: { reserveTokens: 1400, minBillTokens: 500, maxPerMinute: 18, bucket: 'chat' },
  general_chat: { reserveTokens: 2400, minBillTokens: 350, maxPerMinute: 18, bucket: 'chat' },
  album_concept: { reserveTokens: 1600, minBillTokens: 500, maxPerMinute: 12, bucket: 'chat' },
  reels_ai: { reserveTokens: 3200, minBillTokens: 800, maxPerMinute: 10, bucket: 'chat' },
  influencer_plan: { reserveTokens: 2800, minBillTokens: 800, maxPerMinute: 8, bucket: 'chat' },
  brand_launch: { reserveTokens: 3000, minBillTokens: 900, maxPerMinute: 6, bucket: 'chat' },
};

export interface QuotaReservation {
  userId: string;
  kind: AiQuotaKind;
  reservedTokens: number;
  bypassed: boolean;
  settled?: boolean;
  released?: boolean;
}

export type AcquireQuotaResult =
  | { ok: true; reservation: QuotaReservation }
  | { ok: false; code: 'rate_limited' | 'quota_exceeded' | 'quota_unavailable' | 'billing_blocked'; message: string };

/** In-memory per-user sliding-window timestamps (60s window) to stop bursts before touching AI APIs. */
const rateWindows = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_TRACKED_KEYS = 2000;

export function checkSlidingRateLimit(
  key: string,
  maxPerMinute: number,
  now = Date.now(),
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const cutoff = now - WINDOW_MS;
  const existing = (rateWindows.get(key) ?? []).filter((ts) => ts > cutoff);

  if (existing.length >= maxPerMinute) {
    const oldest = existing[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
    rateWindows.set(key, existing);
    return { allowed: false, retryAfterSec };
  }

  existing.push(now);
  if (rateWindows.size >= MAX_TRACKED_KEYS && !rateWindows.has(key)) {
    const firstKey = rateWindows.keys().next().value;
    if (firstKey) rateWindows.delete(firstKey);
  }
  rateWindows.set(key, existing);
  return { allowed: true };
}

export function clearRateLimitWindows(): void {
  rateWindows.clear();
}

/** Short-lived cache of admin role lookups so 15-image albums don't re-query user_roles 15 times. */
const adminRoleCache = new Map<string, { isAdmin: boolean; expiresAt: number }>();

/** Short-lived cache of non-delinquent subscription statuses (30s) to halve sequential DB queries during album batches. */
const SUB_STATUS_CACHE_TTL_MS = 30_000;
const subscriptionStatusCache = new Map<string, { status: string; expiresAt: number }>();

export function invalidateSubscriptionStatusCache(userId?: string): void {
  if (userId) {
    subscriptionStatusCache.delete(userId);
    adminRoleCache.delete(userId);
    return;
  }
  subscriptionStatusCache.clear();
  adminRoleCache.clear();
}

async function getCachedSubscriptionStatus(userId: string): Promise<string> {
  const now = Date.now();
  const cached = subscriptionStatusCache.get(userId);
  if (cached && now < cached.expiresAt) {
    return cached.status;
  }

  const admin = createServiceClient();
  const { data: billingRow, error } = await admin
    .from('company_profiles')
    .select('subscription_status')
    .eq('id', userId)
    .maybeSingle();

  // Fail closed on transient DB errors: never cache empty/failed reads as non-delinquent
  if (error) {
    subscriptionStatusCache.delete(userId);
    throw new Error(`subscription_status lookup failed: ${error.message}`);
  }

  const subStatus = String(
    (billingRow as { subscription_status?: string | null } | null)?.subscription_status ?? '',
  ).toLowerCase();

  // Only cache verified non-delinquent profile rows so delinquency & payment regularization stay accurate
  if (
    billingRow &&
    subStatus !== 'past_due' &&
    subStatus !== 'unpaid' &&
    subStatus !== 'canceled'
  ) {
    if (subscriptionStatusCache.size >= MAX_TRACKED_KEYS && !subscriptionStatusCache.has(userId)) {
      const firstKey = subscriptionStatusCache.keys().next().value;
      if (firstKey) subscriptionStatusCache.delete(firstKey);
    }
    subscriptionStatusCache.set(userId, { status: subStatus, expiresAt: now + SUB_STATUS_CACHE_TTL_MS });
  } else {
    subscriptionStatusCache.delete(userId);
  }

  return subStatus;
}

async function isAdminUser(userId: string): Promise<boolean> {
  const cached = adminRoleCache.get(userId);
  if (cached && Date.now() < cached.expiresAt) return cached.isAdmin;

  try {
    const admin = createServiceClient();
    const { data, error } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .eq('role', 'admin')
      .limit(1);
    if (error) return false;
    const isAdmin = Array.isArray(data) && data.length > 0;
    if (adminRoleCache.size >= MAX_TRACKED_KEYS && !adminRoleCache.has(userId)) {
      const firstKey = adminRoleCache.keys().next().value;
      if (firstKey) adminRoleCache.delete(firstKey);
    }
    adminRoleCache.set(userId, { isAdmin, expiresAt: Date.now() + 60_000 });
    return isAdmin;
  } catch {
    return false;
  }
}

/**
 * Guards every signed-in AI server function against burst abuse, delinquency, and drains:
 * 1. Sliding-window rate limit per user per minute.
 * 2. Delinquency lock: blocks `past_due`, `unpaid`, or `canceled` accounts.
 * 3. Atomic token reservation via Supabase RPC `reserve_agent_tokens`.
 */
export async function acquireAiQuota(userId: string, kind: AiQuotaKind): Promise<AcquireQuotaResult> {
  const cfg = AI_QUOTA_CONFIG[kind];

  if (await isAdminUser(userId)) {
    return {
      ok: true,
      reservation: { userId, kind, reservedTokens: 0, bypassed: true },
    };
  }

  const rate = checkSlidingRateLimit(`${userId}:${cfg.bucket}`, cfg.maxPerMinute);
  if (!rate.allowed) {
    return {
      ok: false,
      code: 'rate_limited',
      message: `Limite temporário de criações por minuto atingido. Aguarde ${rate.retryAfterSec}s e tente novamente.`,
    };
  }

  try {
    const subStatus = await getCachedSubscriptionStatus(userId);
    if (subStatus === 'past_due' || subStatus === 'unpaid' || subStatus === 'canceled') {
      return {
        ok: false,
        code: 'billing_blocked',
        message:
          'Sua assinatura está pendente ou cancelada. Regularize o pagamento em Minha Conta → Assinatura para continuar criando.',
      };
    }

    const admin = createServiceClient();
    let { error } = await admin.rpc('reserve_agent_tokens', {
      p_user_id: userId,
      p_tokens: cfg.reserveTokens,
    });

    // Self-heal brand-new accounts that have not generated their 1st free preview yet
    // (e.g. Supabase trigger created company_profiles with tokens_limit = 0 or < TOKENS_PER_ALBUM_PHOTO)
    if (error && (kind === 'scene_swap' || kind === 'album_image')) {
      const { data: profileRow } = await admin
        .from('company_profiles')
        .select('tokens_used, tokens_limit, tokens_reserved, subscription_status')
        .eq('id', userId)
        .maybeSingle();
      const used = Number((profileRow as { tokens_used?: number | null } | null)?.tokens_used ?? 0);
      const limit = Number((profileRow as { tokens_limit?: number | null } | null)?.tokens_limit ?? 0);
      if (profileRow && used < 10_000 && limit - used < TOKENS_PER_ALBUM_PHOTO && Number(profileRow.tokens_reserved ?? 0) === 0 && !['active', 'paid'].includes(String(profileRow.subscription_status ?? '').toLowerCase())) {
        const nextLimit = used + TOKENS_PER_ALBUM_PHOTO;
        await admin
          .from('company_profiles')
          .update({ tokens_limit: nextLimit })
          .eq('id', userId)
          .eq('tokens_limit', limit)
          .eq('tokens_used', used)
          .eq('tokens_reserved', 0);
        const retry = await admin.rpc('reserve_agent_tokens', {
          p_user_id: userId,
          p_tokens: cfg.reserveTokens,
        });
        error = retry.error;
      }
    }

    if (error) {
      // Reservation errors are not proof of insufficient funds: verify the current balance first.
      const { data: profile, error: readError } = await admin.from('company_profiles')
        .select('tokens_limit, tokens_used, tokens_reserved').eq('id', userId).maybeSingle();
      const remaining = profile ? Number(profile.tokens_limit ?? 0) - Number(profile.tokens_used ?? 0) - Number(profile.tokens_reserved ?? 0) : null;
      if (readError || remaining === null || !Number.isFinite(remaining) || remaining >= cfg.reserveTokens || Number(profile?.tokens_reserved ?? 0) > 0) {
        return { ok: false, code: 'quota_unavailable', message: 'Não foi possível reservar seus créditos agora. Seu saldo não foi confirmado como insuficiente. Atualize o saldo e tente novamente, sem pagar de novo.' };
      }
      const { pushAdminNotification } = await import('@/lib/admin/admin-notifications.server');
      void pushAdminNotification({
        category: 'quota_exceeded',
        severity: 'warning',
        userId,
        feature: kind,
        message: `Usuário atingiu o limite interno de tokens ao tentar executar "${kind}" (necessário: ${cfg.reserveTokens.toLocaleString('pt-BR')} tokens).`,
        errorCode: 'quota_exceeded',
      });
      return {
        ok: false,
        code: 'quota_exceeded',
        message:
          'Seus tokens deste ciclo acabaram. Recarregue tokens ou libere seu álbum em Minha Conta → Tokens para continuar criando.',
      };
    }

    return {
      ok: true,
      reservation: {
        userId,
        kind,
        reservedTokens: cfg.reserveTokens,
        bypassed: false,
      },
    };
  } catch (err) {
    console.error('[usage-guard] reserve_agent_tokens failed', err);
    return {
      ok: false,
      code: 'quota_unavailable',
      message: 'Não foi possível validar sua cota de tokens agora. Tente novamente em instantes.',
    };
  }
}

/** Finalizes actual token consumption (clamped between minBillTokens and reservedTokens). */
export async function settleAiQuota(
  reservation: QuotaReservation,
  actualTokens?: number,
): Promise<void> {
  if (reservation.bypassed || reservation.reservedTokens <= 0 || reservation.settled || reservation.released) return;
  reservation.settled = true;
  const cfg = AI_QUOTA_CONFIG[reservation.kind];
  const billable = Math.max(
    cfg.minBillTokens,
    Math.min(
      reservation.reservedTokens,
      typeof actualTokens === 'number' && actualTokens > 0 ? Math.round(actualTokens) : cfg.minBillTokens,
    ),
  );
  try {
    const admin = createServiceClient();
    await admin.rpc('finalize_agent_tokens', {
      p_user_id: reservation.userId,
      p_reserved: reservation.reservedTokens,
      p_actual: billable,
    });
  } catch (err) {
    console.error('[usage-guard] finalize_agent_tokens failed', err);
  }
}

/** Releases 100% of reserved tokens if an AI request fails (idempotent per reservation). */
export async function releaseAiQuota(reservation: QuotaReservation): Promise<boolean> {
  if (reservation.bypassed || reservation.reservedTokens <= 0 || reservation.settled || reservation.released) {
    return false;
  }
  reservation.released = true;
  try {
    const admin = createServiceClient();
    await admin.rpc('release_agent_tokens', {
      p_user_id: reservation.userId,
      p_reserved: reservation.reservedTokens,
    });
    return true;
  } catch (err) {
    console.error('[usage-guard] release_agent_tokens failed', err);
    return false;
  }
}
