import { createServerFn } from '@tanstack/react-start';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { albumConceptRequestSchema } from './album-concept';
import { createAlbumConcept } from './album-concept.server';

/** Signed-in customers only: proposes the album concept and texts with the AI model. */
export const generateAlbumConcept = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => albumConceptRequestSchema.parse(input))
  .handler(async ({ data }) => createAlbumConcept(data));
