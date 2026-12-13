/**
 * Nano Banana (Google AI Studio) visual generator for Brand Launch.
 * Uses the existing `generateImageWithFailover` engine (which automatically prioritizes
 * the Google AI Studio key saved in `/admin?tab=apis` → `google_gemini`, running
 * `gemini-3-pro-image-preview` / `gemini-nano-banana-2.1` / `gemini-3.1-flash-image-preview`).
 *
 * Non-blocking by design: if image generation fails or no image key is configured,
 * callers keep the crisp deterministic vector SVG logos and mockups with zero errors.
 */
import { generateImageWithFailover } from '@/lib/ai/ai-failover.server';
import type { BrandDNA } from './brand-dna';
import type { BrandMockup, MockupKind } from './mockups';

function paletteText(dna: BrandDNA): string {
  return dna.colorPalette.map((c) => `${c.name} (${c.hex})`).join(', ');
}

/** Generates a 1:1 luxury studio 3D emblem / logo presentation via Nano Banana. */
export async function generateNanoBananaLogoShowcase(dna: BrandDNA): Promise<string | undefined> {
  try {
    const prompt = [
      `Ultra-clean luxury brand logo presentation mockup for "${dna.name}" (${dna.category}).`,
      `Architectural minimalist studio lighting, embossed metallic and matte textured surface,`,
      `brand palette: ${paletteText(dna)}.`,
      `Visual direction: ${dna.visualDirection}. Logo direction: ${dna.logoDirection}.`,
      `Sharp geometric emblem, crisp typography spelling exactly "${dna.name}", 8K commercial brand design portfolio shot, no watermarks, no extra random text.`,
    ].join(' ');
    const res = await generateImageWithFailover({ prompt, aspectRatio: '1:1' });
    return res.ok ? res.imageDataUrl : undefined;
  } catch {
    return undefined;
  }
}

const MOCKUP_PROMPTS: Partial<Record<MockupKind, (dna: BrandDNA) => string>> = {
  business_card: (dna) =>
    `Photorealistic overhead studio photography of luxury minimalist business cards for "${dna.name}" (${dna.category}), thick matte cotton paper in brand colors ${paletteText(dna)}, subtle foil-stamped wordmark "${dna.name}", soft architectural shadows on dark stone desk, 8K editorial product photography.`,
  storefront: (dna) =>
    `Photorealistic architectural exterior photography of a modern flagship boutique storefront for "${dna.name}" (${dna.category}), illuminated minimalist facade sign reading "${dna.name}", warm twilight editorial lighting, glass showcase, brand palette ${paletteText(dna)}, 8K commercial photography.`,
  packaging: (dna) =>
    `Photorealistic luxury studio product packaging photography for "${dna.name}" (${dna.category}), tactile minimalist box and signature product in brand colors ${paletteText(dna)}, clean label with "${dna.name}", soft diffused studio key light, 8K commercial campaign shot.`,
  instagram_post: (dna) =>
    `High-fashion editorial social media campaign visual for "${dna.name}" (${dna.category}), aesthetic lifestyle composition matching "${dna.photographyStyle}", brand palette ${paletteText(dna)}, clean luxury art direction, 8K studio photography, no cluttered text.`,
};

/** Enhances the top 4 brand mockups with Nano Banana photorealistic renders in parallel. */
export async function enhanceMockupsWithNanoBanana(
  dna: BrandDNA,
  mockups: BrandMockup[],
): Promise<BrandMockup[]> {
  const targets = mockups.filter((m) => Boolean(MOCKUP_PROMPTS[m.kind]));
  if (targets.length === 0) return mockups;

  const results = await Promise.all(
    targets.map(async (m) => {
      try {
        const prompt = MOCKUP_PROMPTS[m.kind]!(dna);
        const aspect = m.kind === 'instagram_post' ? '1:1' : '16:9';
        const res = await generateImageWithFailover({ prompt, aspectRatio: aspect });
        return { id: m.id, url: res.ok ? res.imageDataUrl : undefined };
      } catch {
        return { id: m.id, url: undefined };
      }
    }),
  );

  const byId = new Map(results.filter((r) => r.url).map((r) => [r.id, r.url!]));
  if (byId.size === 0) return mockups;
  return mockups.map((m) => (byId.has(m.id) ? { ...m, aiImageUrl: byId.get(m.id) } : m));
}

/** Generates a 16:9 editorial hero photograph for the brand's website via Nano Banana. */
export async function generateNanoBananaWebsiteHero(dna: BrandDNA): Promise<string | undefined> {
  try {
    const prompt = [
      `Widescreen 16:9 luxury editorial hero photography for the official website of "${dna.name}" (${dna.category}).`,
      `Mood & style: ${dna.photographyStyle}. Visual direction: ${dna.visualDirection}.`,
      `Color harmony: ${paletteText(dna)}.`,
      `Clean negative space on the left for website headline readability, cinema-grade lighting, 8K editorial commercial photography, zero text or logos overlaid.`,
    ].join(' ');
    const res = await generateImageWithFailover({ prompt, aspectRatio: '16:9' });
    return res.ok ? res.imageDataUrl : undefined;
  } catch {
    return undefined;
  }
}
