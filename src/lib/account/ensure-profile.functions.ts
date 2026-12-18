import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';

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
 * without modifying any existing credit balance. The atomic reservation RPC
 * provides the one free preview on demand; a new paid album must not inherit
 * an unused preview as an extra paid image.
 */
export const ensureUserProfile = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ensureProfileInputSchema.parse(input))
  .handler(async ({ data, context }): Promise<EnsuredCompanyProfile> => {
    const admin = createServiceClient();
    const userId = context.userId;

    const selectCols =
      'full_name, company_name, company_segment, company_size, role, plan, tokens_used, tokens_limit, credits';

    const { data: existing, error: readError } = await admin
      .from('company_profiles')
      .select(selectCols)
      .eq('id', userId)
      .maybeSingle();

    if (existing) return existing as EnsuredCompanyProfile;
    if (readError) throw new Error('Não foi possível localizar seu cadastro.');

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
          tokens_limit: 0,
        },
        { onConflict: 'id', ignoreDuplicates: true },
      )
      .select(selectCols)
      .maybeSingle();

    if (!error && created) {
      return created as EnsuredCompanyProfile;
    }

    if (error) throw new Error('Não foi possível criar seu cadastro.');
    // A concurrent signup may have created the profile. Never overwrite it.
    const concurrent = await admin.from('company_profiles').select(selectCols).eq('id', userId).maybeSingle();
    if (concurrent.error || !concurrent.data) throw new Error('Não foi possível sincronizar seu cadastro.');
    return concurrent.data as EnsuredCompanyProfile;
  });
