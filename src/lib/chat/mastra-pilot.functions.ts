import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { runMastraPilot } from './mastra-pilot.server';

export const askMastraPilot = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ message: z.string().trim().min(1).max(2000), threadId: z.string().uuid().optional() }).strict().parse(input))
  .handler(async ({ context, data }) => {
    // Retrieve the canonical verified identity, not a browser-supplied email or role.
    // Pass the verified request JWT explicitly; the server client does not persist sessions.
    const { getRequest } = await import('@tanstack/react-start/server');
    const authorization = getRequest().headers.get('authorization') ?? '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!token) return { ok: false as const, error: 'Sessão inválida. Entre novamente. (DEMO_SESSION)' };
    const { data: auth, error } = await context.supabase.auth.getUser(token);
    if (error || !auth.user || auth.user.id !== context.userId) return { ok: false as const, error: 'Sessão inválida. Entre novamente. (DEMO_SESSION)' };
    return runMastraPilot(data.message, auth.user, data.threadId);
  });
