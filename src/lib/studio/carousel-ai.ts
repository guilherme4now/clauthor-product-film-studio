import { z } from 'zod';
import { UNIVERSAL_PHOTOREALISM_DIRECTIVE } from '@/lib/influencer-photorealism-prompt';
import { GLOBAL_REFERENCE_HUMAN_AND_LIGHT_RULE } from '@/lib/studio/biometric-fidelity-rule';

export const carouselCopyRequestSchema = z.object({
  topic: z.string().trim().min(2).max(280),
  brandName: z.string().trim().max(80).optional(),
  slideCount: z.number().int().min(3).max(10).default(5),
  tone: z.string().trim().max(60).optional(),
  segment: z.string().trim().max(80).optional(),
});

export type CarouselCopyRequest = z.infer<typeof carouselCopyRequestSchema>;

export type GeneratedCarouselSlide = {
  kicker: string;
  headline: string;
  body: string;
  imagePrompt: string;
};

export type CarouselCopyResult =
  | { ok: true; slides: GeneratedCarouselSlide[] }
  | { ok: false; error: string };

export const editorialVisualRequestSchema = z.object({
  prompt: z.string().trim().min(3).max(600),
  style: z.string().trim().max(80).optional(),
  referenceImage: z.string().max(12_000_000).optional(),
});

export type EditorialVisualRequest = z.infer<typeof editorialVisualRequestSchema>;

export type EditorialVisualResult =
  | { ok: true; image: string }
  | { ok: false; error: string };

export function buildEditorialVisualPrompt(req: EditorialVisualRequest): string {
  const styleCue =
    req.style === 'editorial-clean'
      ? 'bright minimalist architectural studio lighting, crisp porcelain gallery shadows, Kinfolk magazine editorial photography'
      : req.style === 'luxury-gold'
        ? 'warm editorial low-key lighting, brushed champagne and dark obsidian textures, high-fashion luxury product photography'
        : req.style === 'clauthor-red'
          ? 'dramatic dark obsidian studio with subtle deep crimson rim lighting, cinema editorial photography'
          : 'ultra-clean obsidian architectural minimalism, soft directional studio light, Apple and Leica industrial editorial photography';

  const wantsHoliday = /natal|christmas|papai noel|santa|neve|snow|reindeer|rena|sazonal|holiday/i.test(req.prompt);

  const base = [
    `Create an exceptionally photorealistic vertical 4:5 editorial photograph for an Instagram carousel slide.`,
    `Subject & scene: ${req.prompt}.`,
    `Art direction: ${styleCue}.`,
    `Composition: leave clean negative space in the lower third for editorial typography overlay.`,
    wantsHoliday
      ? ''
      : `EVERGREEN CLEAN RULE: Keep the scene 100% timeless and evergreen — ZERO Christmas trees, ZERO Santa hats, ZERO holiday ornaments, ZERO snow or festive decorations.`,
    `CRITICAL RULE: ZERO text, ZERO letters, ZERO words, ZERO watermarks, ZERO logos rendered inside the image.`,
    UNIVERSAL_PHOTOREALISM_DIRECTIVE,
  ].filter(Boolean);

  if (req.referenceImage) {
    base.push(
      `REFERENCE IMAGE — STRICT PRESERVATION: Use the attached reference photo as the exact real hero product or person in the scene, strictly preserving product shape, colors, label, and proportions without reshaping or inventing details.\n\n${GLOBAL_REFERENCE_HUMAN_AND_LIGHT_RULE}`,
    );
  }

  return base.join('\n\n');
}
