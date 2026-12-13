/**
 * Nano Banana (Google AI Studio) visual generator for Brand Launch.
 * Uses `generateImageWithFailover` (which prioritizes the Google AI Studio key saved
 * in `/admin?tab=apis` → `google_gemini`, starting with `gemini-2.5-flash-image` /
 * `gemini-3.1-flash-image-preview`).
 *
 * Runs mockup generations sequentially with a short breather to prevent Google AI Studio
 * burst 429 rate-limits, and returns transparent engine/error diagnostics so the UI never
 * fails silently.
 */
import { generateImageWithFailover } from '@/lib/ai/ai-failover.server';
import { persistBrandAssetImage } from './asset-storage.server';
import type { BrandDNA } from './brand-dna';
import type { BrandMockup, MockupKind } from './mockups';

function paletteText(dna: BrandDNA): string {
  return dna.colorPalette.map((c) => `${c.name} (${c.hex})`).join(', ');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type NanoBananaRenderResult = {
  url?: string;
  engine?: string;
  error?: string;
};

/** Generates a 1:1 luxury studio 3D emblem / logo presentation via Nano Banana and uploads to CDN. */
export async function generateNanoBananaLogoShowcase(dna: BrandDNA): Promise<NanoBananaRenderResult> {
  try {
    const prompt = [
      `Ultra-clean luxury brand logo presentation mockup for "${dna.name}" (${dna.category}).`,
      `Architectural minimalist studio lighting, embossed metallic and matte textured surface,`,
      `brand palette: ${paletteText(dna)}.`,
      `Visual direction: ${dna.visualDirection || dna.category}. Logo direction: ${dna.logoDirection || 'minimalist geometric monogram'}.`,
      `Sharp geometric emblem, crisp typography spelling exactly "${dna.name}", 8K commercial brand design portfolio shot, no watermarks, no extra random text.`,
    ].join(' ');
    const res = await generateImageWithFailover({ prompt, aspectRatio: '1:1' });
    if (res.ok) {
      const cdnUrl = await persistBrandAssetImage(res.imageDataUrl, { brandName: dna.name, kind: 'logo-3d' });
      return { url: cdnUrl, engine: `Nano Banana · ${res.model}` };
    }
    console.warn('[brand-launch:nano-banana] Logo showcase failed:', res.code, res.error);
    return { error: res.error };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'erro inesperado no Nano Banana';
    console.warn('[brand-launch:nano-banana] Logo showcase exception:', msg);
    return { error: msg };
  }
}

const MOCKUP_PROMPTS: Partial<Record<MockupKind, (dna: BrandDNA) => string>> = {
  business_card: (dna) =>
    `Photorealistic overhead studio photography of luxury minimalist business cards for "${dna.name}" (${dna.category}), thick matte cotton paper in brand colors ${paletteText(dna)}, subtle foil-stamped wordmark "${dna.name}", soft architectural shadows on stone desk, 8K editorial product photography.`,
  storefront: (dna) =>
    `Photorealistic architectural exterior photography of a modern flagship boutique storefront for "${dna.name}" (${dna.category}), illuminated minimalist facade sign reading "${dna.name}", warm twilight editorial lighting, glass showcase, brand palette ${paletteText(dna)}, 8K commercial photography.`,
  packaging: (dna) =>
    `Photorealistic luxury studio product packaging photography for "${dna.name}" (${dna.category}), tactile minimalist box and signature product in brand colors ${paletteText(dna)}, clean label with "${dna.name}", soft diffused studio key light, 8K commercial campaign shot.`,
  instagram_post: (dna) =>
    `High-fashion editorial social media campaign visual for "${dna.name}" (${dna.category}), aesthetic lifestyle composition matching "${dna.photographyStyle || dna.category}", brand palette ${paletteText(dna)}, clean luxury art direction, 8K studio photography, no cluttered text.`,
};

/**
 * Enhances the top 4 brand mockups with Nano Banana photorealistic renders sequentially
 * (avoids Google AI Studio RPM burst 429 cooldowns) and uploads each render to Supabase Storage CDN.
 */
export async function enhanceMockupsWithNanoBanana(
  dna: BrandDNA,
  mockups: BrandMockup[],
): Promise<BrandMockup[]> {
  const targets = mockups.filter((m) => Boolean(MOCKUP_PROMPTS[m.kind]));
  if (targets.length === 0) return mockups;

  const byId = new Map<string, string>();
  for (let i = 0; i < targets.length; i++) {
    const m = targets[i];
    if (i > 0) await sleep(350);
    try {
      const prompt = MOCKUP_PROMPTS[m.kind]!(dna);
      const aspect = m.kind === 'instagram_post' ? '1:1' : '16:9';
      const res = await generateImageWithFailover({ prompt, aspectRatio: aspect });
      if (res.ok) {
        const cdnUrl = await persistBrandAssetImage(res.imageDataUrl, {
          brandName: dna.name,
          kind: `mockup-${m.kind}`,
        });
        byId.set(m.id, cdnUrl);
      } else {
        console.warn(`[brand-launch:nano-banana] Mockup ${m.kind} failed:`, res.code, res.error);
        if (res.code === 'payment_required') break;
      }
    } catch (err) {
      console.warn(`[brand-launch:nano-banana] Mockup ${m.kind} exception:`, err);
    }
  }

  if (byId.size === 0) return mockups;
  return mockups.map((m) => (byId.has(m.id) ? { ...m, aiImageUrl: byId.get(m.id) } : m));
}

/** Generates a 16:9 editorial hero photograph for the brand's website via Nano Banana and uploads to CDN. */
export async function generateNanoBananaWebsiteHero(dna: BrandDNA): Promise<string | undefined> {
  try {
    const prompt = [
      `Widescreen 16:9 luxury editorial hero photography for the official website of "${dna.name}" (${dna.category}).`,
      `Mood & style: ${dna.photographyStyle || dna.category}. Visual direction: ${dna.visualDirection || 'minimalist editorial'}.`,
      `Color harmony: ${paletteText(dna)}.`,
      `Clean negative space on the left for website headline readability, cinema-grade lighting, 8K editorial commercial photography, zero text or logos overlaid.`,
    ].join(' ');
    const res = await generateImageWithFailover({ prompt, aspectRatio: '16:9' });
    if (res.ok) {
      return await persistBrandAssetImage(res.imageDataUrl, { brandName: dna.name, kind: 'website-hero' });
    }
    console.warn('[brand-launch:nano-banana] Website hero failed:', res.code, res.error);
    return undefined;
  } catch (err) {
    console.warn('[brand-launch:nano-banana] Website hero exception:', err);
    return undefined;
  }
}
