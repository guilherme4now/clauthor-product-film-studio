/**
 * Unified Nano Banana (Google AI Studio) visual engine for Brand Launch.
 * Reuses the EXACT same infrastructure as Álbum de Natal (`generateImageWithFailover`
 * reading the Admin-configured `google_gemini` token & model from `api_keys_config`),
 * enforcing `strictGoogleNanoBanana: true` so Brand Studio NEVER silently downgrades
 * to legacy providers, logging every model used into `audit_logs`, and pushing errors
 * to `pushAdminNotification`.
 */
import { generateImageWithFailover, type ImageAspectRatio } from '@/lib/ai/ai-failover.server';
import { createServiceClient } from '@/lib/backend/clients.server';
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
  if (trimmed.startsWith('data:image/svg+xml')) return undefined;
  if (trimmed.startsWith('data:image/')) return trimmed;
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  try {
    const res = await fetch(trimmed, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return undefined;
    const ct = (res.headers.get('content-type') || 'image/png').split(';')[0].trim().toLowerCase();
    if (!ct.startsWith('image/') || ct === 'image/svg+xml') return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${ct};base64,${buf.toString('base64')}`;
  } catch {
    return undefined;
  }
}

async function logBrandStudioGeneration(entry: {
  userId?: string;
  feature: string;
  provider?: string;
  model?: string;
  ok: boolean;
  error?: string;
  errorCode?: string;
}) {
  try {
    const admin = createServiceClient();
    if (entry.ok && entry.userId) {
      await admin.from('audit_logs').insert({
        profile_id: entry.userId,
        actor_id: entry.userId,
        event: 'brand_studio_asset_generated',
        detail: `${entry.feature} · ${entry.provider ?? 'google_gemini_direct'} · ${entry.model ?? 'nano-banana'}`,
      });
    } else if (!entry.ok) {
      const { pushAdminNotification } = await import('@/lib/admin/admin-notifications.server');
      void pushAdminNotification({
        category: entry.errorCode === 'payment_required' ? 'api_failure' : 'generation_error',
        severity: 'error',
        userId: entry.userId,
        feature: `Brand Studio (${entry.feature})`,
        message: entry.error || 'Erro ao gerar ativo visual no Nano Banana',
        errorCode: entry.errorCode,
      });
    }
  } catch {
    // Non-blocking audit telemetry
  }
}

async function callNanoBananaStudio(input: {
  prompt: string;
  aspectRatio: ImageAspectRatio;
  referenceImageDataUrls?: string[];
  referenceImageLabels?: string[];
  feature: string;
  userId?: string;
}) {
  const res = await generateImageWithFailover({
    prompt: input.prompt,
    aspectRatio: input.aspectRatio,
    referenceImageDataUrls: input.referenceImageDataUrls,
    referenceImageLabels: input.referenceImageLabels,
    strictGoogleNanoBanana: true,
  });

  if (res.ok) {
    console.info(`[brand-studio:nano-banana] ${input.feature} → provider=${res.provider} model=${res.model}`);
    void logBrandStudioGeneration({
      userId: input.userId,
      feature: input.feature,
      provider: res.provider,
      model: res.model,
      ok: true,
    });
  } else {
    console.warn(`[brand-studio:nano-banana] ${input.feature} FAILED [${res.code}]: ${res.error}`);
    void logBrandStudioGeneration({
      userId: input.userId,
      feature: input.feature,
      ok: false,
      error: res.error,
      errorCode: res.code,
    });
  }
  return res;
}

export type NanoBananaRenderResult = {
  url?: string;
  engine?: string;
  model?: string;
  provider?: string;
  error?: string;
};

/** Generates a 1:1 studio-grade primary logo mark via Nano Banana and uploads to CDN. */
export async function generateNanoBananaLogoShowcase(
  dna: BrandDNA,
  userId?: string,
): Promise<NanoBananaRenderResult> {
  try {
    const prompt = [
      `Iconic, world-class agency brand logo design for "${dna.name}" (${dna.category}).`,
      `SINGLE centered flat vector-style geometric emblem paired with crisp bespoke typography spelling strictly "${dna.name}" on a pure solid matte background.`,
      `Brand palette: ${paletteText(dna)}.`,
      `Visual direction: ${dna.visualDirection || dna.category}. Logo direction: ${dna.logoDirection || 'minimalist geometric monogram'}.`,
      `Pentagram / Wolff Olins / Studio Dunbar design caliber, generous negative space, razor-sharp edges, balanced kerning.`,
      `STRICT NEGATIVE: NO presentation board, NO color palette swatches, NO grid lines, NO multiple logo variations, NO mockup props, NO watermarks, NO extra random words or subtitles.`,
    ].join(' ');
    const res = await callNanoBananaStudio({
      prompt,
      aspectRatio: '1:1',
      feature: `Logo Principal · ${dna.name}`,
      userId,
    });
    if (res.ok) {
      const cdnUrl = await persistBrandAssetImage(res.imageDataUrl, { brandName: dna.name, kind: 'logo-3d' });
      return {
        url: cdnUrl,
        engine: `Nano Banana · ${res.model}`,
        model: res.model,
        provider: res.provider,
      };
    }
    return { error: res.error };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'erro inesperado no Nano Banana';
    return { error: msg };
  }
}

/**
 * Generates 3 genuinely diverse, art-directed logo proposals from the full Brand DNA using Nano Banana.
 * Each proposal explores a distinct creative direction (Minimalista & Sofisticada, Conceitual & Autoral,
 * Forte & Editorial Premium) on a pure solid background — generated in parallel to prevent timeouts.
 */
export async function generateNanoBananaLogoProposals(
  dna: BrandDNA,
  opts: {
    customBrief?: string;
    referenceImageDataUrl?: string;
    startingVersion?: number;
    userId?: string;
  } = {},
): Promise<{ proposals: LogoProposal[]; errors: string[] }> {
  const refData = await resolveImageAsDataUrl(opts.referenceImageDataUrl);
  const personality = (dna.personality ?? []).slice(0, 4).join(', ') || 'sofisticada, autêntica';
  const extra = opts.customBrief?.trim() ? `Extra creative brief from founder: ${opts.customBrief.trim()}.` : '';
  const refInstruction = refData
    ? 'Use the attached reference image strictly for aesthetic mood, proportion and material inspiration — never copy its brand name or text.'
    : '';
  const primaryHex = dna.colorPalette[0]?.hex || '#111114';
  const accentHex = dna.colorPalette[2]?.hex || '#E5484D';

  const directions: Array<{
    direction: LogoProposal['direction'];
    conceptTitle: string;
    rationale: string;
    artDirection: string;
  }> = [
    {
      direction: 'monogram',
      conceptTitle: 'Minimalista & Sofisticada',
      rationale: `Monograma arquitetônico de alta precisão para ${dna.name}, construído em grid suíço para memorabilidade imediata em ícones, fachadas e selos.`,
      artDirection: `SINGLE centered ultra-minimalist geometric monogram symbol above a widely tracked modern sans-serif wordmark spelling strictly "${dna.name}". Pure solid matte dark obsidian (#0D0D10) background, crisp vector-like flat design using ${accentHex} and crisp white, generous negative space, Pentagram studio precision.`,
    },
    {
      direction: 'emblem',
      conceptTitle: 'Conceitual & Autoral',
      rationale: `Símbolo autoral criado sob medida para o segmento ${dna.category} e arquétipo ${dna.archetype || 'Criador'}, traduzindo personalidade (${personality}) sem clichês.`,
      artDirection: `SINGLE centered clever negative-space brand symbol metaphorically inspired by ${dna.category} paired with a bespoke balanced wordmark spelling strictly "${dna.name}". Pure solid warm ivory (#F7F5F0) background, flat modern commercial vector logo in ${primaryHex} and ${accentHex}, unmistakable silhouette, zero generic clip-art.`,
    },
    {
      direction: 'wordmark',
      conceptTitle: 'Forte & Editorial Premium',
      rationale: `Wordmark tipográfico de alto impacto com detalhe assinatura único para ${dna.name}, comunicando posicionamento "${dna.positioning || dna.category}".`,
      artDirection: `SINGLE centered bold high-contrast contemporary editorial wordmark spelling strictly "${dna.name}" featuring one unmistakable custom typographic ligature or geometric cut. Pure solid deep ${primaryHex} background with crisp contrasting lettering and subtle ${accentHex} accent detail, luxury flagship brand mark.`,
    },
  ];

  const baseVer = opts.startingVersion ?? 1;
  const results = await Promise.all(
    directions.map(async (dir, i) => {
      const prompt = [
        `Award-winning commercial brand logo design for "${dna.name}" (${dna.category}).`,
        `Target audience: ${dna.audience || 'modern discerning customers'}.`,
        `Positioning: ${dna.positioning || dna.category}. Personality: ${personality}.`,
        `Brand color palette: ${paletteText(dna)}.`,
        dir.artDirection,
        extra,
        refInstruction,
        `CRITICAL RULES: Render ONE single centered logo mark on a clean solid flat background. Spell the brand name strictly and legibly as "${dna.name}" with zero typos. NO brand board, NO color swatches, NO grid overlays, NO multiple variations, NO taglines, NO watermarks, NO extra text.`,
      ]
        .filter(Boolean)
        .join(' ');

      try {
        const res = await callNanoBananaStudio({
          prompt,
          aspectRatio: '1:1',
          feature: `Proposta Logo (${dir.conceptTitle}) · ${dna.name}`,
          userId: opts.userId,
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
          return {
            ok: true as const,
            proposal: {
              id: `lp-${Date.now().toString(36)}-${i + 1}`,
              conceptTitle: dir.conceptTitle,
              rationale: dir.rationale,
              direction: dir.direction,
              imageUrl: cdnUrl,
              engine: `Nano Banana · ${res.model}`,
              prompt,
              createdAt: new Date().toISOString(),
              versionNumber: baseVer + i,
            } satisfies LogoProposal,
          };
        }
        return { ok: false as const, error: `${dir.conceptTitle}: ${res.error}` };
      } catch (err) {
        return {
          ok: false as const,
          error: `${dir.conceptTitle}: ${err instanceof Error ? err.message : 'erro inesperado'}`,
        };
      }
    }),
  );

  const proposals: LogoProposal[] = [];
  const errors: string[] = [];
  for (const r of results) {
    if (r.ok) proposals.push(r.proposal);
    else errors.push(r.error);
  }

  return { proposals, errors };
}

/**
 * Iteratively refines an existing logo via Nano Banana (image-to-image) using a natural-language
 * art-direction command and/or reference image, preserving the original brand concept & spelling.
 */
export async function refineNanoBananaLogo(
  dna: BrandDNA,
  opts: {
    instruction: string;
    currentLogoUrl?: string;
    referenceImageDataUrl?: string;
    parentVersionId?: string;
    nextVersionNumber: number;
    userId?: string;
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
    const res = await callNanoBananaStudio({
      prompt,
      aspectRatio: '1:1',
      feature: `Refinamento Logo v${opts.nextVersionNumber} · ${dna.name}`,
      userId: opts.userId,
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

const MOCKUP_PROMPTS: Record<MockupKind, (dna: BrandDNA, hasLogoRef: boolean) => string> = {
  business_card: (dna, hasRef) =>
    `Photorealistic overhead studio photography of luxury minimalist front-and-back business cards for "${dna.name}" (${dna.category}), thick textured cotton paper in brand colors ${paletteText(dna)}, ${hasRef ? 'applying the EXACT logo from the attached brand logo reference in crisp foil stamping' : `crisp foil-stamped wordmark "${dna.name}"`}, soft architectural shadows on travertine stone desk, 8K editorial brand photography.`,
  storefront: (dna, hasRef) =>
    `Photorealistic architectural exterior photography of a modern flagship boutique storefront for "${dna.name}" (${dna.category}), illuminated minimalist facade signage ${hasRef ? 'featuring the EXACT logo from the attached brand logo reference' : `reading "${dna.name}"`}, warm twilight editorial lighting, glass display window, brand palette ${paletteText(dna)}, 8K commercial architecture photography.`,
  mobile: (dna, hasRef) =>
    `Photorealistic editorial studio shot of a modern bezel-less smartphone held on a clean architectural surface displaying the sleek mobile brand app & website of "${dna.name}" (${dna.category}), ${hasRef ? 'displaying the EXACT logo from the attached brand logo reference in the header' : `header reading "${dna.name}"`}, brand palette ${paletteText(dna)}, crisp UI hierarchy, 8K commercial tech photography.`,
  laptop: (dna, hasRef) =>
    `Photorealistic editorial desk shot of a minimalist aluminum laptop displaying the award-winning website homepage of "${dna.name}" (${dna.category}), ${hasRef ? 'using the EXACT logo from the attached reference' : `reading "${dna.name}"`}, brand colors ${paletteText(dna)}, warm studio daylight, 8K product photography.`,
  packaging: (dna, hasRef) =>
    `Photorealistic luxury studio product packaging photography for "${dna.name}" (${dna.category}), tactile minimalist rigid box and signature product in brand colors ${paletteText(dna)}, ${hasRef ? 'printed with the EXACT logo from the attached brand logo reference' : `clean embossed label "${dna.name}"`}, soft diffused key light, 8K commercial campaign shot.`,
  tshirt: (dna, hasRef) =>
    `Photorealistic studio apparel photography of a heavyweight premium cotton uniform / t-shirt neatly styled for "${dna.name}" (${dna.category}), brand palette ${paletteText(dna)}, ${hasRef ? 'with the EXACT logo from the attached brand logo reference subtly embroidered/printed on the chest' : `clean chest mark "${dna.name}"`}, editorial fashion lighting, 8K.`,
  totebag: (dna, hasRef) =>
    `Photorealistic studio photography of a luxury retail shopping bag & cotton tote bag for "${dna.name}" (${dna.category}) in brand colors ${paletteText(dna)}, ${hasRef ? 'featuring the EXACT logo from the attached brand logo reference centered cleanly' : `minimalist printed wordmark "${dna.name}"`}, soft architectural shadows, 8K.`,
  instagram_post: (dna, hasRef) =>
    `High-fashion editorial Instagram campaign visual (1:1) for "${dna.name}" (${dna.category}), lifestyle art direction matching "${dna.photographyStyle || dna.category}", brand palette ${paletteText(dna)}, ${hasRef ? 'incorporating the EXACT brand logo from the attached reference cleanly in a refined corner or centerpiece' : `subtle refined brand mark "${dna.name}"`}, 8K luxury commercial photography, zero cluttered text.`,
};

/**
 * Enhances brand mockups with Nano Banana photorealistic renders sequentially,
 * anchoring each mockup to the brand's active logo (image-to-image) for 100% visual cohesion.
 */
export async function enhanceMockupsWithNanoBanana(
  dna: BrandDNA,
  mockups: BrandMockup[],
  opts: {
    activeLogoUrl?: string;
    kinds?: MockupKind[];
    userId?: string;
  } = {},
): Promise<BrandMockup[]> {
  const allowedKinds = new Set<MockupKind>(
    opts.kinds ?? [
      'business_card',
      'storefront',
      'mobile',
      'laptop',
      'packaging',
      'tshirt',
      'totebag',
      'instagram_post',
    ],
  );
  const targets = mockups.filter((m) => allowedKinds.has(m.kind));
  if (targets.length === 0) return mockups;

  const logoRefData = await resolveImageAsDataUrl(opts.activeLogoUrl);
  const byId = new Map<string, string>();
  const BATCH_SIZE = 4;
  let hitPaymentLimit = false;

  for (let i = 0; i < targets.length && !hitPaymentLimit; i += BATCH_SIZE) {
    if (i > 0) await sleep(250);
    const slice = targets.slice(i, i + BATCH_SIZE);
    await Promise.all(
      slice.map(async (m) => {
        try {
          const prompt = MOCKUP_PROMPTS[m.kind](dna, Boolean(logoRefData));
          const aspect: ImageAspectRatio = m.kind === 'instagram_post' ? '1:1' : '16:9';
          const res = await callNanoBananaStudio({
            prompt,
            aspectRatio: aspect,
            feature: `Mockup ${m.label} · ${dna.name}`,
            userId: opts.userId,
            ...(logoRefData
              ? {
                  referenceImageDataUrls: [logoRefData],
                  referenceImageLabels: [
                    `OFFICIAL BRAND LOGO OF "${dna.name}" — reproduce this exact logo faithfully on the mockup`,
                  ],
                }
              : {}),
          });
          if (res.ok) {
            const cdnUrl = await persistBrandAssetImage(res.imageDataUrl, {
              brandName: dna.name,
              kind: `mockup-${m.kind}-${Date.now().toString(36)}`,
            });
            byId.set(m.id, cdnUrl);
          } else if (res.code === 'payment_required') {
            hitPaymentLimit = true;
          }
        } catch (err) {
          console.warn(`[brand-studio:nano-banana] Mockup ${m.kind} exception:`, err);
        }
      }),
    );
  }

  if (byId.size === 0) return mockups;
  return mockups.map((m) => (byId.has(m.id) ? { ...m, aiImageUrl: byId.get(m.id) } : m));
}

/**
 * Generates an on-demand custom brand artwork (Instagram, Stories, Ad Banner, Custom Command)
 * using the unified Nano Banana engine anchored to the active brand logo & palette.
 */
export async function generateBrandArtWithNanoBanana(
  dna: BrandDNA,
  opts: {
    format: 'instagram_post' | 'stories' | 'ad_banner' | 'custom';
    instruction: string;
    activeLogoUrl?: string;
    userId?: string;
  },
): Promise<NanoBananaRenderResult> {
  const logoRefData = await resolveImageAsDataUrl(opts.activeLogoUrl);
  const aspect: ImageAspectRatio =
    opts.format === 'stories' ? '9:16' : opts.format === 'ad_banner' ? '16:9' : '1:1';
  const formatDesc =
    opts.format === 'stories'
      ? 'vertical 9:16 Instagram Story campaign visual'
      : opts.format === 'ad_banner'
        ? 'widescreen 16:9 high-conversion digital ad banner'
        : 'square 1:1 editorial Instagram campaign visual';

  const prompt = [
    `Award-winning ${formatDesc} for the brand "${dna.name}" (${dna.category}).`,
    `Art direction request: "${opts.instruction.trim()}".`,
    `Brand palette: ${paletteText(dna)}. Visual direction: ${dna.visualDirection || dna.category}.`,
    `Photography style: ${dna.photographyStyle || dna.category}.`,
    logoRefData
      ? `Incorporate the EXACT official logo of "${dna.name}" from the attached reference naturally and cleanly.`
      : `Include a subtle refined brand signature "${dna.name}".`,
    `8K commercial advertising studio quality, balanced negative space, crisp composition, zero distorted gibberish text.`,
  ].join(' ');

  const res = await callNanoBananaStudio({
    prompt,
    aspectRatio: aspect,
    feature: `Arte Digital (${opts.format}) · ${dna.name}`,
    userId: opts.userId,
    ...(logoRefData
      ? {
          referenceImageDataUrls: [logoRefData],
          referenceImageLabels: [`Official brand logo of "${dna.name}" to keep visual identity consistent`],
        }
      : {}),
  });

  if (!res.ok) {
    return { error: res.error };
  }
  const cdnUrl = await persistBrandAssetImage(res.imageDataUrl, {
    brandName: dna.name,
    kind: `art-${opts.format}-${Date.now().toString(36)}`,
  });
  return {
    url: cdnUrl,
    engine: `Nano Banana · ${res.model}`,
    model: res.model,
    provider: res.provider,
  };
}

function nicheWebsitePhotoDirection(dna: BrandDNA): { hero: string; about: string } {
  const hay = `${dna.name} ${dna.category} ${dna.description} ${dna.visualDirection}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/\b(hamburguer|hamburgueria|burger|burguer|smash|churrasc|steak|grill|grelha|brasa|pizz)\b/.test(hay)) {
    return {
      hero: 'Dramatic dark-background gourmet smash burger photography on charred volcanic slate, melted aged cheddar, toasted brioche, subtle rising smoke and warm glowing grill embers in the background, Michelin-level food photography',
      about: 'Cinematic close-up of open-flame charcoal grill searing artisan burger patties with dramatic glowing embers, warm amber rim lighting, dark moody gourmet kitchen atmosphere',
    };
  }
  if (/\b(pet|petshop|veterinar|clinica pet|cao|cachorro|gato|banho e tosa)\b/.test(hay)) {
    return {
      hero: 'Warm sunlit boutique veterinary & pet care studio with a happy healthy golden retriever and affectionate modern care environment, soft natural light, clean Scandinavian pet aesthetic',
      about: 'Editorial candid photograph of a caring modern pet clinic examination and grooming space with warm wood accents, pastel teal touches, and a calm happy puppy',
    };
  }
  if (/\b(barbearia|barber|barbeiro|grooming|navalha)\b/.test(hay)) {
    return {
      hero: 'Moody luxury gentlemen barbershop interior with vintage black leather chair, warm brass amber lighting, matte obsidian walls, editorial GQ style',
      about: 'Artisanal grooming tools, matte black straight razor, warm towel and amber glass bottles arranged on dark walnut counter, dramatic studio lighting',
    };
  }
  return {
    hero: `Mood & style: ${dna.photographyStyle || dna.category}. Visual direction: ${dna.visualDirection || 'minimalist editorial'}.`,
    about: `Behind-the-scenes craft, space, or authentic lifestyle scene representing "${dna.name}" (${dna.category}), warm editorial lighting, high-craft studio photography`,
  };
}

/** Generates a 16:9 niche-tailored editorial hero photograph for the brand's website via Nano Banana. */
export async function generateNanoBananaWebsiteHero(
  dna: BrandDNA,
  userId?: string,
): Promise<string | undefined> {
  try {
    const dir = nicheWebsitePhotoDirection(dna);
    const prompt = [
      `Widescreen 16:9 Awwwards-level luxury editorial hero photography for the official website of "${dna.name}" (${dna.category}).`,
      dir.hero,
      `Color harmony: ${paletteText(dna)}.`,
      `Clean composition with breathing room, cinema-grade lighting, 8K editorial commercial photography, zero text or logos overlaid.`,
    ].join(' ');
    const res = await callNanoBananaStudio({
      prompt,
      aspectRatio: '16:9',
      feature: `Website Hero · ${dna.name}`,
      userId,
    });
    if (res.ok) {
      return await persistBrandAssetImage(res.imageDataUrl, { brandName: dna.name, kind: 'website-hero' });
    }
    return undefined;
  } catch (err) {
    console.warn('[brand-studio:nano-banana] Website hero exception:', err);
    return undefined;
  }
}

/** Generates a second 16:9 niche-tailored editorial photograph for the About/Experience section via Nano Banana. */
export async function generateNanoBananaWebsiteAboutPhoto(
  dna: BrandDNA,
  userId?: string,
): Promise<string | undefined> {
  try {
    const dir = nicheWebsitePhotoDirection(dna);
    const prompt = [
      `Widescreen 16:9 editorial lifestyle & craft photograph for the About section of "${dna.name}" (${dna.category}).`,
      dir.about,
      `Color harmony: ${paletteText(dna)}.`,
      `8K commercial photography, authentic textures, natural depth of field, zero text or watermarks.`,
    ].join(' ');
    const res = await callNanoBananaStudio({
      prompt,
      aspectRatio: '16:9',
      feature: `Website About · ${dna.name}`,
      userId,
    });
    if (res.ok) {
      return await persistBrandAssetImage(res.imageDataUrl, { brandName: dna.name, kind: 'website-about' });
    }
    return undefined;
  } catch (err) {
    console.warn('[brand-studio:nano-banana] Website about photo exception:', err);
    return undefined;
  }
}
