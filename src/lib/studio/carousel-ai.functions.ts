import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { carouselCopyRequestSchema, editorialVisualRequestSchema } from './carousel-ai';
import { createCarouselCopy, createEditorialVisual } from './carousel-ai.server';

/** Signed-in only: generates real AI editorial carousel slides and visual prompts. */
export const generateCarouselCopy = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => carouselCopyRequestSchema.parse(input))
  .handler(async ({ data }) => createCarouselCopy(data));

/** Signed-in only: generates magazine-grade editorial photography for a slide or ad creative. */
export const generateEditorialVisual = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => editorialVisualRequestSchema.parse(input))
  .handler(async ({ data }) => createEditorialVisual(data));
