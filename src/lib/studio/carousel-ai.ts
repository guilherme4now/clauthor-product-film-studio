import { z } from 'zod';

export const carouselCopyRequestSchema = z.object({
  topic: z.string().trim().min(2).max(280),
  brandName: z.string().trim().max(80).optional(),
  slideCount: z.number().int().min(3).max(7).default(5),
  tone: z.string().trim().max(60).optional(),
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

  const base = [
    `Create a vertical 4:5 editorial photograph for an Instagram carousel slide.`,
    `Subject & scene: ${req.prompt}.`,
    `Art direction: ${styleCue}.`,
    `Composition: leave clean negative space in the lower third for editorial typography overlay.`,
    `CRITICAL RULE: ZERO text, ZERO letters, ZERO words, ZERO watermarks, ZERO logos rendered inside the image.`,
    `Photorealistic, razor-sharp optics, 85mm lens depth of field, magazine-grade color grading.`,
  ];

  if (req.referenceImage) {
    base.push(
      `Use the attached reference photo as the exact real hero product/subject in the scene, preserving its exact shape, colors, label, and identity.`,
    );
  }

  return base.join(' ');
}
