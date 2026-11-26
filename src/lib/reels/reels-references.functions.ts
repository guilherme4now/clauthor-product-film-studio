import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { searchAudiovisualReferencesServer } from './reels-references.server';

const searchSchema = z.object({
  query: z.string().trim().min(2).max(240),
});

export const searchAudiovisualReferences = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => searchSchema.parse(input))
  .handler(async ({ data }) => searchAudiovisualReferencesServer(data.query));
