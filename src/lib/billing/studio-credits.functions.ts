import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { TOKENS_PER_ALBUM_PHOTO } from '@/lib/billing/pricing-catalog';
import { resolveServerWorkspaceAccess } from '@/lib/auth/tester-access.server';

export interface StudioCreditHistoryItem {
  id: string;
  kind: 'purchase' | 'usage';
  label: string;
  deltaPhotos: number;
  createdAt: string;
}

export interface StudioCreditsSummary {
  ok: true;
  photosRemaining: number;
  tokensLimit: number;
  tokensUsed: number;
  isAdmin: boolean;
  subscriptionStatus: string;
  history: StudioCreditHistoryItem[];
}

/**
 * Returns the signed-in user's individual Studio photo-credit balance and recent
 * purchase + consumption history. Strictly scoped to `context.userId`.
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
        .in('event', [
          'mercadopago_pix_album_paid',
          'studio_photo_generated',
          'stripe_tokens_pack_paid',
        ])
        .order('created_at', { ascending: false })
        .limit(20),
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
      const isPurchase = ev === 'mercadopago_pix_album_paid' || ev === 'stripe_tokens_pack_paid';
      const photosMatch = /\+(\d+)\s*fotos?/i.exec(detail);
      const deltaPhotos = isPurchase ? (photosMatch ? Number(photosMatch[1]) : 15) : -1;
      const cleanLabel = isPurchase
        ? detail.split(':')[0] || 'Compra de créditos'
        : detail || 'Foto gerada no Estúdio';

      return {
        id: String((row as { id?: string }).id ?? `${ev}-${Math.random().toString(36).slice(2, 6)}`),
        kind: isPurchase ? 'purchase' : 'usage',
        label: cleanLabel,
        deltaPhotos,
        createdAt: String((row as { created_at?: string }).created_at ?? new Date().toISOString()),
      };
    });

    return {
      ok: true,
      photosRemaining,
      tokensLimit,
      tokensUsed,
      isAdmin,
      subscriptionStatus,
      history,
    };
  });
