import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { TOKENS_PER_ALBUM_PHOTO } from '@/lib/billing/pricing-catalog';
import { resolveServerWorkspaceAccess } from '@/lib/auth/tester-access.server';

export interface StudioCreditHistoryItem {
  id: string;
  kind: 'purchase' | 'usage' | 'refund';
  label: string;
  deltaPhotos: number;
  createdAt: string;
}

export interface StudioCreditsSummary {
  ok: true;
  photosRemaining: number;
  tokensLimit: number;
  tokensUsed: number;
  tokensReserved?: number;
  freePreviewAvailable?: boolean;
  totalAddedPhotos: number;
  totalUsedPhotos: number;
  isAdmin: boolean;
  subscriptionStatus: string;
  history: StudioCreditHistoryItem[];
}

const CREDIT_HISTORY_EVENTS = [
  'mercadopago_pix_album_paid',
  'stripe_token_purchase',
  'stripe_tokens_pack_paid',
  'stripe_plan_upgrade',
  'stripe_plan_renewal',
  'mp_token_purchase',
  'mp_credit_purchase',
  'mp_plan_pix',
  'mp_plan_subscription',
  'mp_addon_purchase',
  'studio_photo_generated',
  'studio_photo_refunded',
] as const;

const PURCHASE_EVENTS = new Set<string>([
  'mercadopago_pix_album_paid',
  'stripe_token_purchase',
  'stripe_tokens_pack_paid',
  'stripe_plan_upgrade',
  'stripe_plan_renewal',
  'mp_token_purchase',
  'mp_credit_purchase',
  'mp_plan_pix',
  'mp_plan_subscription',
  'mp_addon_purchase',
]);

/**
 * Returns the signed-in user's individual Studio photo-credit balance and recent
 * purchase + consumption + refund history. Strictly scoped to `context.userId`.
 */
export const getStudioCreditsSummary = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StudioCreditsSummary> => {
    const userId = context.userId;
    const claimsEmail = typeof context.claims?.email === 'string' ? context.claims.email : null;
    const admin = createServiceClient();

    const [access, profileRes, logsRes, operationsRes, reservationsRes] = await Promise.all([
      resolveServerWorkspaceAccess(userId, claimsEmail).catch(() => null),
      admin
        .from('company_profiles')
        .select('tokens_limit, tokens_used, tokens_reserved, subscription_status')
        .eq('id', userId)
        .maybeSingle(),
      admin
        .from('audit_logs')
        .select('id, event_type, metadata, created_at')
        .eq('user_id', userId)
        .in('event_type', [...CREDIT_HISTORY_EVENTS])
        .order('created_at', { ascending: false })
        .limit(50),
      admin.from('billing_credit_operations').select('event,detail,tokens_delta,created_at').eq('profile_id',userId).gt('tokens_delta',0).order('created_at',{ascending:false}).limit(50),
      admin.from('billing_ai_reservations').select('id,kind,reserved_tokens,state,updated_at').eq('profile_id',userId).in('kind',['scene_swap','album_image']).eq('state','released').order('updated_at',{ascending:false}).limit(50),
    ]);

    const isAdmin = Boolean(access?.isAdmin);
    const tokensLimit = Math.max(0, Number(profileRes.data?.tokens_limit ?? 0));
    const tokensUsed = Math.max(0, Number(profileRes.data?.tokens_used ?? 0));
    const tokensReserved = Math.max(0, Number(profileRes.data?.tokens_reserved ?? 0));
    const subscriptionStatus = String(profileRes.data?.subscription_status ?? '').toLowerCase();
    const isDelinquent =
      subscriptionStatus === 'past_due' ||
      subscriptionStatus === 'unpaid' ||
      subscriptionStatus === 'canceled';

    // Reading a balance must not overwrite a payment that arrived concurrently.
    if (profileRes.error || !profileRes.data) throw new Error('Não foi possível sincronizar o saldo.');

    const remainingTokens = Math.max(0, tokensLimit - tokensUsed - tokensReserved);
    const photosRemaining = Math.floor(remainingTokens / TOKENS_PER_ALBUM_PHOTO);
    const freePreviewAvailable =
      !isAdmin &&
      !isDelinquent &&
      tokensUsed < 10_000 &&
      tokensLimit < 100_000 &&
      tokensReserved === 0 &&
      subscriptionStatus !== 'active' &&
      subscriptionStatus !== 'paid';

    const rows = Array.isArray(logsRes.data) ? logsRes.data : [];
    const history: StudioCreditHistoryItem[] = rows.map((row) => {
      const ev = String((row as { event_type?: string }).event_type ?? '');
      const meta =
        row && typeof (row as { metadata?: unknown }).metadata === 'object' && (row as { metadata?: unknown }).metadata !== null
          ? ((row as { metadata: Record<string, unknown> }).metadata)
          : {};
      const detail = typeof meta.detail === 'string' ? meta.detail : typeof meta.label === 'string' ? meta.label : '';
      const isPurchase = PURCHASE_EVENTS.has(ev);
      const isRefund = ev === 'studio_photo_refunded';
      const photosFromMeta = Number(meta.photosGranted ?? 0);
      const tokensFromMeta = Number(meta.tokensGranted ?? 0);
      const photosMatch = /\+(\d+)\s*fotos?/i.exec(detail);
      const deltaPhotos = isPurchase
        ? (photosFromMeta > 0
            ? Math.round(photosFromMeta)
            : tokensFromMeta > 0
              ? Math.max(1, Math.round(tokensFromMeta / TOKENS_PER_ALBUM_PHOTO))
              : photosMatch
                ? Number(photosMatch[1])
                : 0)
        : isRefund
          ? 1
          : -1;
      const cleanLabel = isPurchase
        ? (typeof meta.label === 'string' && meta.label.trim() ? meta.label : detail.split(':')[0] || 'Recarga de créditos')
        : isRefund
          ? (typeof meta.sceneTitle === 'string' ? `Estorno automático (${meta.sceneTitle})` : detail || 'Estorno automático (falha na geração)')
          : (typeof meta.sceneTitle === 'string' ? meta.sceneTitle : detail || 'Foto gerada no Estúdio');

      return {
        id: String((row as { id?: string }).id ?? `${ev}-${Math.random().toString(36).slice(2, 6)}`),
        kind: isPurchase ? 'purchase' : isRefund ? 'refund' : 'usage',
        label: cleanLabel,
        deltaPhotos,
        createdAt: String((row as { created_at?: string }).created_at ?? new Date().toISOString()),
      };
    });

    // Durable transaction journal is the canonical fallback when a secondary audit log was not written.
    if (operationsRes.error) throw new Error('Não foi possível sincronizar o extrato de créditos.');
    const references = new Set(rows.map(row => {
      const meta = row.metadata as Record<string,unknown> | null;
      return typeof meta?.referenceId === 'string' ? meta.referenceId : '';
    }));
    for (const op of operationsRes.data ?? []) {
      if (references.has(op.detail)) continue;
      const photos = Math.floor(Number(op.tokens_delta)/TOKENS_PER_ALBUM_PHOTO);
      history.push({id:op.event+':'+op.detail,kind:'purchase',label:op.event==='admin_token_grant'?'Crédito administrativo confirmado':'Recarga confirmada',deltaPhotos:photos,createdAt:op.created_at});
    }
    // Canonical release row survives a failed secondary audit-log insert.
    // Prefer exact reservation IDs; correlate legacy logs once by close timestamps.
    if (!reservationsRes.error) {
      const refunds = rows.filter(row => row.event_type === 'studio_photo_refunded');
      const usedLegacy = new Set<string>();
      for (const release of reservationsRes.data ?? []) {
        const exact = refunds.find(row => {
          const meta = row.metadata as Record<string,unknown> | null;
          return meta?.reservationId === release.id;
        });
        if (exact) continue;
        const legacy = refunds.find(row => {
          const meta = row.metadata as Record<string,unknown> | null;
          return !meta?.reservationId && !usedLegacy.has(String(row.id))
            && Math.abs(Date.parse(row.created_at)-Date.parse(release.updated_at)) < 10000;
        });
        if (legacy) { usedLegacy.add(String(legacy.id)); continue; }
        const photos = Math.floor(Number(release.reserved_tokens)/TOKENS_PER_ALBUM_PHOTO);
        if (photos > 0) history.push({id:'released:'+release.id,kind:'refund',label:'Reserva devolvida · falha na geração',deltaPhotos:photos,createdAt:release.updated_at});
      }
    } else {
      console.warn('[studio-credits] release journal unavailable',reservationsRes.error.message);
    }
    history.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    const totalAddedPhotos = Math.floor(tokensLimit / TOKENS_PER_ALBUM_PHOTO);
    const totalUsedPhotos = Math.floor(tokensUsed / TOKENS_PER_ALBUM_PHOTO);

    return {
      ok: true,
      photosRemaining,
      tokensLimit,
      tokensUsed,
      tokensReserved,
      freePreviewAvailable,
      totalAddedPhotos,
      totalUsedPhotos,
      isAdmin,
      subscriptionStatus,
      history,
    };
  });
