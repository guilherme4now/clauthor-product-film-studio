import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { TOKENS_PER_ALBUM_PHOTO } from '@/lib/billing/pricing-catalog';

const ensureProfileInputSchema = z
  .object({
    fullName: z.string().trim().max(120).optional(),
  })
  .optional();

export interface EnsuredCompanyProfile {
  full_name: string;
  company_name: string;
  company_segment: string;
  company_size: string;
  role: string;
  plan: string;
  tokens_used: number;
  tokens_limit: number;
  credits: number;
}

/**
 * Guarantees that every authenticated user has a valid `company_profiles` row
 * with at least 1 free preview photo allowance (`TOKENS_PER_ALBUM_PHOTO`)
 * so new `/estudio` signups can NEVER be trapped on "Cadastro incompleto" or
 * hit `quota_exceeded` before seeing their 1st free watermarked preview.
 */
export const ensureUserProfile = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ensureProfileInputSchema.parse(input))
  .handler(async ({ data, context }): Promise<EnsuredCompanyProfile> => {
    const admin = createServiceClient();
    const userId = context.userId;

    const selectCols =
      'full_name, company_name, company_segment, company_size, role, plan, tokens_used, tokens_limit, credits';

    const { data: existing } = await admin
      .from('company_profiles')
      .select(selectCols)
      .eq('id', userId)
      .maybeSingle();

    if (existing) {
      const row = existing as EnsuredCompanyProfile;
      const used = Number(row.tokens_used ?? 0);
      const limit = Number(row.tokens_limit ?? 0);
      // Ensure new accounts that haven't generated their 1st free preview yet (even if they sent a couple chat messages)
      // always have at least TOKENS_PER_ALBUM_PHOTO available for their 1st watermarked preview.
      if (used < 10_000 && limit - used < TOKENS_PER_ALBUM_PHOTO) {
        const nextLimit = used + TOKENS_PER_ALBUM_PHOTO;
        const { data: toppedUp } = await admin
          .from('company_profiles')
          .update({ tokens_limit: nextLimit })
          .eq('id', userId)
          .select(selectCols)
          .maybeSingle();
        if (toppedUp) return toppedUp as EnsuredCompanyProfile;
        return { ...row, tokens_limit: nextLimit };
      }
      return row;
    }

    const fallbackName =
      data?.fullName?.trim() ||
      (typeof context.claims?.email === 'string'
        ? context.claims.email.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || ''
        : '');

    const { data: created, error } = await admin
      .from('company_profiles')
      .upsert(
        {
          id: userId,
          full_name: fallbackName,
          company_name: fallbackName || 'Meu Espaço Clauthor',
          company_segment: 'Outro',
          company_size: 'Só eu',
          onboarding_completed: true,
          tokens_limit: TOKENS_PER_ALBUM_PHOTO,
        },
        { onConflict: 'id' },
      )
      .select(selectCols)
      .maybeSingle();

    if (!error && created) {
      return created as EnsuredCompanyProfile;
    }

    // Safe non-blocking fallback object if DB read lags momentarily
    return {
      full_name: fallbackName,
      company_name: fallbackName || 'Meu Espaço Clauthor',
      company_segment: 'Outro',
      company_size: 'Só eu',
      role: 'member',
      plan: 'free',
      tokens_used: 0,
      tokens_limit: TOKENS_PER_ALBUM_PHOTO,
      credits: 0,
    };
  });
