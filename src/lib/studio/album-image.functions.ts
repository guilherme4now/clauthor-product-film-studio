import { createServerFn } from '@tanstack/react-start';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { albumImageRequestSchema } from './album-image';
import { createAlbumImage } from './album-image.server';

/** Signed-in customers only: creates one album scene from the uploaded product photo. */
export const generateAlbumImage = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => albumImageRequestSchema.parse(input))
  .handler(async ({ data }) => createAlbumImage(data));
