import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { resolveServerWorkspaceAccess } from './tester-access.server';

export const getWorkspaceAccess = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const claimsEmail =
      typeof context.claims?.email === 'string' ? context.claims.email : null;
    return resolveServerWorkspaceAccess(context.userId, claimsEmail);
  });
