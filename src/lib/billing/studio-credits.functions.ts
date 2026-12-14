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
  totalAddedPhotos: number;
  totalUsedPhotos: number;
  isAdmin: boolean;
  subscriptionStatus: string;
  history: StudioCreditHistoryItem[];
}

const CREDIT_HISTORY_EVENTS = [
  'mercadopago_pix_album_paid',
  'stripe_tokens_pack_paid',
  'mp_token_purchase',
  'mp_plan_pix',
  'mp_plan_subscription',
  'mp_addon_purchase',
  'studio_photo_generated',
  'studio_photo_refunded',
] as const;

const PURCHASE_EVENTS = new Set<string>([
  'mercadopago_pix_album_paid',
  'stripe_tokens_pack_paid',
  'mp_token_purchase',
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
        .select('tokens_limit, tokens_used, subscription_status')
        .eq('id', userId)
        .maybeSingle(),
      admin
        .from('audit_logs')
        .select('id, event, detail, created_at')
        .eq('profile_id', userId)
        .in('event', [...CREDIT_HISTORY_EVENTS])
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    const isAdmin = Boolean(access?.isAdmin);
    const tokensLimit = Math.max(0, Number(profileRes.data?.tokens_limit ?? 0));
    const tokensUsed = Math.max(0, Number(profileRes.data?.tokens_used ?? 0));
    const remainingTokens = Math.max(0, tokensLimit - tokensUsed);
    const photosRemaining = Math.floor(remainingTokens / TOKENS_PER_ALBUM_PHOTO);
    const subscriptionStatus = String(profileRes.data?.subscription_status ?? '').toLowerCase();

    const rows = Array.isArray(logsRes.data) ? logsRes.data : [];
    const history: StudioCreditHistoryItem[] = rows.map((row) => {
      const ev = String((row as { event?: string }).event ?? '');
      const detail = String((row as { detail?: string }).detail ?? '');
      const isPurchase = PURCHASE_EVENTS.has(ev);
      const isRefund = ev === 'studio_photo_refunded';
      const photosMatch = /\+(\d+)\s*fotos?/i.exec(detail);
      const deltaPhotos = isPurchase
        ? (photosMatch ? Number(photosMatch[1]) : 15)
        : isRefund
          ? 1
          : -1;
      const cleanLabel = isPurchase
        ? detail.split(':')[0] || 'Recarga de créditos'
        : isRefund
          ? detail || 'Estorno automático (falha na geração)'
          : detail || 'Foto gerada no Estúdio';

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
      totalAddedPhotos,
      totalUsedPhotos,
      isAdmin,
      subscriptionStatus,
      history,
    };
  });
