import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { ensureCompanyProfileRow } from './ensure-profile.server';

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

    const email = typeof context.claims?.email === 'string' ? context.claims.email : null;
    return await ensureCompanyProfileRow(admin, userId, email, selectCols, data?.fullName) as unknown as EnsuredCompanyProfile;
  });
