import { readAlbumLaunchRestricted } from '@/lib/auth/tester-access.server';
import { ALBUM_LAUNCH_MESSAGE } from '@/lib/billing/album-only-access';
import { createServiceClient } from '@/lib/backend/clients.server';
import { ALBUM_ONLY_MESSAGE, isAlbumOnlyQuotaKindAllowed } from '@/lib/billing/album-only-access';
import { readAlbumOnlyAccess } from '@/lib/billing/album-only-access.server';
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
  reservationId?: string;
  bypassed: boolean;
  settled?: boolean;
  released?: boolean;
  finishAction?: 'settle' | 'release';
}

export type AcquireQuotaResult =
  | { ok: true; reservation: QuotaReservation }
  | { ok: false; code: 'rate_limited' | 'quota_exceeded' | 'quota_unavailable' | 'billing_blocked'; message: string; retrySafe?: boolean };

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

// Subscription and balance are now checked inside the reservation transaction, not cached.
export function invalidateSubscriptionStatusCache(userId?: string): void {
  if (userId) adminRoleCache.delete(userId);
  else adminRoleCache.clear();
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
 * 2. Checks subscription state and available purchased credits inside the DB transaction.
 * 3. Atomic reservation via Supabase RPC `billing_reserve_ai`.
 */
export async function acquireAiQuota(userId: string, kind: AiQuotaKind): Promise<AcquireQuotaResult> {
  const cfg = AI_QUOTA_CONFIG[kind];

  if (await isAdminUser(userId)) {
    return {
      ok: true,
      reservation: { userId, kind, reservedTokens: 0, bypassed: true },
    };
  }

  if (!isAlbumOnlyQuotaKindAllowed(kind)) {
    try {
      if (await readAlbumLaunchRestricted(userId)) return { ok: false, code: 'billing_blocked', message: ALBUM_LAUNCH_MESSAGE };
      if (await readAlbumOnlyAccess(userId)) return { ok: false, code: 'billing_blocked', message: ALBUM_ONLY_MESSAGE };
    } catch {
      return { ok: false, code: 'quota_unavailable', message: 'Não foi possível verificar seu acesso. Tente novamente.' };
    }
  }

  const rate = checkSlidingRateLimit(`${userId}:${cfg.bucket}`, cfg.maxPerMinute);
  if (!rate.allowed) {
    return {
      ok: false,
      code: 'rate_limited',
      message: `Limite temporário de criações por minuto atingido. Aguarde ${rate.retryAfterSec}s e tente novamente.`,
    };
  }

  const reservationId = crypto.randomUUID();
  const admin = createServiceClient();
  try {
    // Repeat the same ID on network uncertainty; the DB must never reserve twice.
    const request = () => admin.rpc('billing_reserve_ai', { p_user: userId, p_reservation: reservationId, p_kind: kind, p_tokens: cfg.reserveTokens });
    let result = await request();
    if (result.error) result = await request();
    if (result.error) throw new Error(result.error.message);
    const status = (result.data as { status?: string } | null)?.status;
    if (status === 'billing_blocked') return {ok:false,code:'billing_blocked',message:'Assinatura pendente ou cancelada. Se você comprou créditos avulsos e não consegue usar, contate o suporte sem pagar novamente.'};
    if (status === 'busy') return {ok:false,code:'quota_unavailable',retrySafe:true,message:'Há créditos reservados por outra criação. Aguarde a sincronização e tente novamente, sem pagar.'};
    if (status === 'insufficient') return {ok:false,code:'quota_exceeded',message:'Saldo confirmado insuficiente. Selecione menos fotos ou recarregue apenas se desejar.'};
    if (status !== 'reserved') throw new Error('unexpected_reservation_state');
    return {ok:true,reservation:{userId,kind,reservedTokens:cfg.reserveTokens,reservationId,bypassed:false}};
  } catch (err) {
    console.error('[usage-guard] persistent reservation failed', reservationId, err);
    return {ok:false,code:'quota_unavailable',message:'Não foi possível sincronizar seus créditos. Atualize o saldo e tente novamente, sem pagar.'};
  }
}

async function finishPersistentReservation(reservation: QuotaReservation, action: 'settle'|'release', actualTokens: number): Promise<boolean> {
  if (!reservation.reservationId) return false;
  const admin = createServiceClient();
  try {
    const request = () => admin.rpc('billing_finish_ai', {p_user:reservation.userId,p_reservation:reservation.reservationId!,p_action:action,p_actual:actualTokens});
    let result = await request();
    if(result.error) result = await request();
    if(result.error) throw new Error(result.error.message);
    const status = (result.data as {status?:string}|null)?.status;
    if(status !== (action==='settle'?'settled':'released')) throw new Error('unexpected_reservation_finish_state');
    return true;
  } catch (error) {
    console.error('[usage-guard] reservation needs reconciliation',reservation.reservationId,error);
    try { await admin.from('audit_logs').insert({user_id:reservation.userId,event_type:'billing_reservation_reconciliation',metadata:{reservationId:reservation.reservationId,action,actualTokens,kind:reservation.kind}}); } catch { /* durable reservation remains available for audit */ }
    return false;
  }
}

/** Finalizes actual token consumption (clamped between minBillTokens and reservedTokens). */
export async function settleAiQuota(
  reservation: QuotaReservation,
  actualTokens?: number,
): Promise<void> {
  if (reservation.bypassed || reservation.reservedTokens <= 0 || reservation.settled || reservation.released) return;
  if (reservation.finishAction === 'release') return;
  reservation.finishAction = 'settle';
  const cfg = AI_QUOTA_CONFIG[reservation.kind];
  const billable = Math.max(
    cfg.minBillTokens,
    Math.min(
      reservation.reservedTokens,
      typeof actualTokens === 'number' && actualTokens > 0 ? Math.round(actualTokens) : cfg.minBillTokens,
    ),
  );
  reservation.settled = await finishPersistentReservation(reservation,'settle',billable);
}

/** Releases the precise reservation once; a failed sync is never reported as a refund. */
export async function releaseAiQuota(reservation: QuotaReservation): Promise<boolean> {
  if (reservation.bypassed || reservation.reservedTokens <= 0 || reservation.settled || reservation.released) return false;
  if (reservation.finishAction === 'settle') return false;
  reservation.finishAction = 'release';
  reservation.released = await finishPersistentReservation(reservation,'release',0);
  return reservation.released;
}

