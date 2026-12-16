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

    const [access, profileRes, logsRes] = await Promise.all([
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
    ]);

    const isAdmin = Boolean(access?.isAdmin);
    let tokensLimit = Math.max(0, Number(profileRes.data?.tokens_limit ?? 0));
    const tokensUsed = Math.max(0, Number(profileRes.data?.tokens_used ?? 0));
    const tokensReserved = Math.max(0, Number(profileRes.data?.tokens_reserved ?? 0));
    const subscriptionStatus = String(profileRes.data?.subscription_status ?? '').toLowerCase();
    const isDelinquent =
      subscriptionStatus === 'past_due' ||
      subscriptionStatus === 'unpaid' ||
      subscriptionStatus === 'canceled';

    // Self-heal brand-new accounts before their 1st free preview so the UI never shows 0 credits
    // and never blocks the free preview with the checkout modal before the user sees 1 real photo.
    if (
      !isAdmin &&
      !isDelinquent &&
      tokensUsed < 10_000 &&
      tokensLimit - tokensUsed < TOKENS_PER_ALBUM_PHOTO
    ) {
      const nextLimit = tokensUsed + TOKENS_PER_ALBUM_PHOTO;
      try {
        if (profileRes.data) {
          await admin
            .from('company_profiles')
            .update({ tokens_limit: nextLimit })
            .eq('id', userId);
        }
      } catch {
        // non-blocking self-heal; acquireAiQuota also self-heals on generation
      }
      tokensLimit = nextLimit;
    }

    const remainingTokens = Math.max(0, tokensLimit - tokensUsed - tokensReserved);
    const photosRemaining = Math.floor(remainingTokens / TOKENS_PER_ALBUM_PHOTO);
    const freePreviewAvailable =
      !isAdmin &&
      !isDelinquent &&
      tokensUsed < 10_000 &&
      tokensLimit < 100_000 &&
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
                : 15)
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
