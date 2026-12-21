import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { runMastraPilot } from './mastra-pilot.server';

export const askMastraPilot = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ message: z.string().trim().min(1).max(2000) }).strict().parse(input))
  .handler(async ({ context, data }) => {
    // Retrieve the canonical verified identity, not a browser-supplied email or role.
    const { data: auth, error } = await context.supabase.auth.getUser();
    if (error || !auth.user || auth.user.id !== context.userId) return { ok: false as const, error: 'Sessão inválida.' };
    return runMastraPilot(data.message, auth.user);
  });
