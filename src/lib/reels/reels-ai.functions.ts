import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { reelsAiRequestSchema } from './reels-ai';
import { createReelsContent } from './reels-ai.server';

export const generateReelsContent = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => reelsAiRequestSchema.parse(input))
  .handler(async ({ data }) => createReelsContent(data));
