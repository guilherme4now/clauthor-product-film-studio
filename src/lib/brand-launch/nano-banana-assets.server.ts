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
import type { LogoProposal } from './visual-identity';

function paletteText(dna: BrandDNA): string {
  return dna.colorPalette.map((c) => `${c.name} (${c.hex})`).join(', ');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function resolveImageAsDataUrl(urlOrData: string | undefined): Promise<string | undefined> {
  if (!urlOrData) return undefined;
  const trimmed = urlOrData.trim();
  if (trimmed.startsWith('data:image/')) return trimmed;
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  try {
    const res = await fetch(trimmed, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return undefined;
    const ct = res.headers.get('content-type') || 'image/png';
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${ct.split(';')[0]};base64,${buf.toString('base64')}`;
  } catch {
    return undefined;
  }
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

/**
 * Generates 3 original, art-directed logo proposals from the full Brand DNA using Nano Banana.
 * Supports an optional user-uploaded visual reference image (image-to-image) and extra creative brief.
 */
export async function generateNanoBananaLogoProposals(
  dna: BrandDNA,
  opts: {
    customBrief?: string;
    referenceImageDataUrl?: string;
    startingVersion?: number;
  } = {},
): Promise<{ proposals: LogoProposal[]; errors: string[] }> {
  const refData = await resolveImageAsDataUrl(opts.referenceImageDataUrl);
  const personality = (dna.personality ?? []).slice(0, 4).join(', ') || 'sofisticada, autêntica';
  const extra = opts.customBrief?.trim() ? `Extra creative brief from founder: ${opts.customBrief.trim()}.` : '';
  const refInstruction = refData
    ? 'Use the attached reference image strictly for aesthetic mood, proportion and material inspiration — never copy its brand name or text.'
    : '';

  const directions: Array<{
    direction: LogoProposal['direction'];
    conceptTitle: string;
    rationale: string;
    artDirection: string;
  }> = [
    {
      direction: 'monogram',
      conceptTitle: 'Monograma Arquitetônico',
      rationale: `Símbolo geométrico de alta precisão construído a partir das iniciais de ${dna.name}, pensado para memorabilidade instantânea em selos, fachadas e ícone de app.`,
      artDirection: `Bespoke architectural geometric monogram mark + refined spaced wordmark spelling exactly "${dna.name}". Pure Swiss/Pentagram agency grid proportions, flat vector-clean precision presented on a matte studio presentation card.`,
    },
    {
      direction: 'emblem',
      conceptTitle: 'Símbolo Autoral + Assinatura',
      rationale: `Emblema conceitual original inspirado no universo de ${dna.category} e no arquétipo ${dna.archetype || 'Criador'}, equilibrando personalidade (${personality}) e autoridade.`,
      artDirection: `Original conceptual brand symbol inspired by ${dna.category} paired with balanced custom wordmark spelling exactly "${dna.name}". World-class branding studio Behance/Awwwards case study presentation, tactile subtle lighting, zero generic clip-art icons.`,
    },
    {
      direction: 'wordmark',
      conceptTitle: 'Wordmark Editorial Contemporâneo',
      rationale: `Tipografia sob medida com ligadura/detalhe único para ${dna.name}, comunicando posicionamento "${dna.positioning || dna.category}" sem excessos visuais.`,
      artDirection: `Bespoke high-fashion editorial wordmark spelling exactly "${dna.name}" with one signature typographic flourish/ligature, generous negative space, ultra-clean luxury brand identity board presentation.`,
    },
  ];

  const proposals: LogoProposal[] = [];
  const errors: string[] = [];
  let ver = opts.startingVersion ?? 1;

  for (let i = 0; i < directions.length; i++) {
    const dir = directions[i]!;
    if (i > 0) await sleep(400);
    const prompt = [
      `World-class branding agency logo design for "${dna.name}" (${dna.category}).`,
      `Target audience: ${dna.targetAudience || 'modern discerning customers'}.`,
      `Brand positioning: ${dna.positioning || dna.category}. Personality: ${personality}.`,
      `Color palette: ${paletteText(dna)}.`,
      dir.artDirection,
      extra,
      refInstruction,
      `CRITICAL: Spell the brand name strictly and legibly as "${dna.name}" with zero typos, zero extra random words, zero watermarks, centered 1:1 composition.`,
    ]
      .filter(Boolean)
      .join(' ');

    try {
      const res = await generateImageWithFailover({
        prompt,
        aspectRatio: '1:1',
        ...(refData
          ? {
              referenceImageDataUrls: [refData],
              referenceImageLabels: ['Visual style reference uploaded by founder'],
            }
          : {}),
      });
      if (res.ok) {
        const cdnUrl = await persistBrandAssetImage(res.imageDataUrl, {
          brandName: dna.name,
          kind: `logo-proposal-${dir.direction}-${Date.now().toString(36)}`,
        });
        proposals.push({
          id: `lp-${Date.now().toString(36)}-${i + 1}`,
          conceptTitle: dir.conceptTitle,
          rationale: dir.rationale,
          direction: dir.direction,
          imageUrl: cdnUrl,
          engine: `Nano Banana · ${res.model}`,
          prompt,
          createdAt: new Date().toISOString(),
          versionNumber: ver++,
        });
      } else {
        errors.push(`${dir.conceptTitle}: ${res.error}`);
        if (res.code === 'payment_required') break;
      }
    } catch (err) {
      errors.push(`${dir.conceptTitle}: ${err instanceof Error ? err.message : 'erro inesperado'}`);
    }
  }

  return { proposals, errors };
}

/**
 * Iteratively refines an existing logo via Nano Banana (image-to-image) using a natural-language
 * art-direction command (e.g. "Deixe mais sofisticado, minimalista e com aparência de luxo")
 * and/or a user-uploaded reference image, preserving the original brand concept & spelling.
 */
export async function refineNanoBananaLogo(
  dna: BrandDNA,
  opts: {
    instruction: string;
    currentLogoUrl?: string;
    referenceImageDataUrl?: string;
    parentVersionId?: string;
    nextVersionNumber: number;
  },
): Promise<{ ok: true; proposal: LogoProposal } | { ok: false; error: string }> {
  const [baseLogoData, userRefData] = await Promise.all([
    resolveImageAsDataUrl(opts.currentLogoUrl),
    resolveImageAsDataUrl(opts.referenceImageDataUrl),
  ]);

  const refs: string[] = [];
  const labels: string[] = [];
  if (baseLogoData) {
    refs.push(baseLogoData);
    labels.push(`Current logo of "${dna.name}" to refine while preserving brand identity`);
  }
  if (userRefData) {
    refs.push(userRefData);
    labels.push('Visual reference image uploaded by founder for style direction');
  }

  const prompt = [
    `Refine the brand logo for "${dna.name}" (${dna.category}) following the founder's exact art-direction command:`,
    `"${opts.instruction.trim()}".`,
    baseLogoData
      ? 'Preserve the core brand DNA, recognizable silhouette and identity of the current logo while executing the requested evolution cleanly.'
      : `Create an original agency-grade logo for "${dna.name}" (${dna.category}).`,
    `Brand palette: ${paletteText(dna)}. Visual direction: ${dna.visualDirection || dna.category}.`,
    `CRITICAL: Keep the brand name spelled strictly as "${dna.name}", crisp commercial vector-like quality, centered 1:1 presentation, zero watermarks, zero extra random text.`,
  ].join(' ');

  try {
    const res = await generateImageWithFailover({
      prompt,
      aspectRatio: '1:1',
      ...(refs.length > 0 ? { referenceImageDataUrls: refs, referenceImageLabels: labels } : {}),
    });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    const cdnUrl = await persistBrandAssetImage(res.imageDataUrl, {
      brandName: dna.name,
      kind: `logo-v${opts.nextVersionNumber}-${Date.now().toString(36)}`,
    });
    const proposal: LogoProposal = {
      id: `lp-v${opts.nextVersionNumber}-${Date.now().toString(36)}`,
      conceptTitle: `Versão ${opts.nextVersionNumber} · Refinamento IA`,
      rationale: `Refinado a partir do comando: "${opts.instruction.trim()}"`,
      direction: 'refinement',
      imageUrl: cdnUrl,
      engine: `Nano Banana · ${res.model}`,
      prompt,
      createdAt: new Date().toISOString(),
      parentVersionId: opts.parentVersionId,
      refinementInstruction: opts.instruction.trim(),
      versionNumber: opts.nextVersionNumber,
    };
    return { ok: true, proposal };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro ao refinar logotipo no Nano Banana.' };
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
