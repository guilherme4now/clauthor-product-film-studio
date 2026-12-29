/**
 * Unified Nano Banana (Google AI Studio) visual engine for Brand Launch.
 * Reuses the EXACT same infrastructure as Álbum de Natal (`generateImageWithFailover`
 * reading the Admin-configured `google_gemini` token & model from `api_keys_config`),
 * enforcing `strictGoogleNanoBanana: true` so Brand Studio NEVER silently downgrades
 * to legacy providers, logging every model used into `audit_logs`, and pushing errors
 * to `pushAdminNotification`.
 */
import { generateImageWithFailover, type ImageAspectRatio } from '@/lib/ai/ai-failover.server';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { createServiceClient } from '@/lib/backend/clients.server';
import { TOKENS_PER_ALBUM_PHOTO } from '@/lib/billing/pricing-catalog';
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

export async function resolveImageAsDataUrl(urlOrData: string | undefined): Promise<string | undefined> {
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
        user_id: entry.userId,
        event_type: 'studio_photo_generated',
        metadata: {
          source: 'brand_studio',
          sceneTitle: entry.feature,
          tokensUsed: TOKENS_PER_ALBUM_PHOTO,
          provider: entry.provider ?? 'google_gemini_direct',
          model: entry.model ?? 'nano-banana',
        },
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
  const quota = input.userId ? await acquireAiQuota(input.userId, 'editorial_visual') : null;
  if (quota && !quota.ok) {
    return {
      ok: false as const,
      code: quota.code === 'rate_limited' ? ('rate_limited' as const) : ('payment_required' as const),
      error: quota.message,
    };
  }

  let settled = false;
  try {
    const res = await generateImageWithFailover({
      prompt: input.prompt,
      aspectRatio: input.aspectRatio,
      referenceImageDataUrls: input.referenceImageDataUrls,
      referenceImageLabels: input.referenceImageLabels,
      strictGoogleNanoBanana: true,
    });

    if (res.ok) {
      if (quota?.ok) {
        settled = true;
        await settleAiQuota(quota.reservation);
      }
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
  } finally {
    if (quota?.ok && !settled) {
      await releaseAiQuota(quota.reservation);
    }
  }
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
  const roundVariationCue =
    baseVer > 1
      ? `CREATIVE EXPLORATION ROUND #${baseVer} (seed ${Date.now().toString(36).slice(-4)}): Invent a COMPLETELY NEW, bold, unexpected icon silhouette and fresh typographic character distinct from any previous round.`
      : '';
  const results = await Promise.all(
    directions.map(async (dir, i) => {
      const prompt = [
        `Award-winning commercial brand logo design for "${dna.name}" (${dna.category}).`,
        `Target audience: ${dna.audience || 'modern discerning customers'}.`,
        `Positioning: ${dna.positioning || dna.category}. Personality: ${personality}.`,
        `Brand color palette: ${paletteText(dna)}.`,
        dir.artDirection,
        roundVariationCue,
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
 * art-direction command and/or reference image, or recreates from scratch when requested.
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
  const wantsFreshRedesign = /recri|do zero|novo logo|nova logo|outr[oa]|diferente|refa[çz]|mudar tudo|totalmente/i.test(
    opts.instruction,
  );
  const [baseLogoData, userRefData] = await Promise.all([
    wantsFreshRedesign ? Promise.resolve(undefined) : resolveImageAsDataUrl(opts.currentLogoUrl),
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
    wantsFreshRedesign
      ? `COMPLETELY RECREATE from scratch a brand-new, world-class agency logo for "${dna.name}" (${dna.category}) following the founder's exact direction:`
      : `Refine the brand logo for "${dna.name}" (${dna.category}) following the founder's exact art-direction command:`,
    `"${opts.instruction.trim()}".`,
    baseLogoData
      ? 'Preserve the core brand DNA, recognizable silhouette and identity of the current logo while executing the requested evolution cleanly.'
      : `Create a bold, original Pentagram/Wolff-Olins-caliber brand mark for "${dna.name}" (${dna.category}) with unmistakable silhouette and crisp bespoke typography.`,
    `Brand palette: ${paletteText(dna)}. Visual direction: ${dna.visualDirection || dna.category}.`,
    `CRITICAL: Keep the brand name spelled strictly as "${dna.name}", crisp commercial vector-like quality on a pure solid flat background, centered 1:1 presentation, zero watermarks, zero extra random text.`,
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

const STUDIO_CRAFT_SUFFIX =
  'Shot on Hasselblad X2D 100C, 85mm f/2 lens, authentic tactile materials, realistic contact shadows, sculpted natural architectural lighting, Behance featured brand identity case study photography, ZERO plastic CGI look, ZERO distorted text.';

const MOCKUP_PROMPTS: Record<MockupKind, (dna: BrandDNA, hasLogoRef: boolean) => string> = {
  business_card: (dna, hasRef) =>
    `Photorealistic overhead studio photography of luxury minimalist front-and-back business cards for "${dna.name}" (${dna.category}), thick 600gsm cotton paper in brand colors ${paletteText(dna)}, ${hasRef ? 'applying the EXACT logo from the attached brand logo reference in crisp blind deboss & foil stamping' : `crisp foil-stamped wordmark "${dna.name}"`}, soft architectural shadows on warm travertine stone desk. ${STUDIO_CRAFT_SUFFIX}`,
  storefront: (dna, hasRef) =>
    `Photorealistic architectural exterior photography of a modern flagship boutique storefront for "${dna.name}" (${dna.category}), backlit brushed metal minimalist facade signage ${hasRef ? 'featuring the EXACT logo from the attached brand logo reference' : `reading "${dna.name}"`}, golden twilight architectural lighting, inviting glass display window, brand palette ${paletteText(dna)}. ${STUDIO_CRAFT_SUFFIX}`,
  mobile: (dna, hasRef) =>
    `Photorealistic editorial studio shot of a titanium bezel-less smartphone resting on honed limestone displaying the sleek luxury mobile website of "${dna.name}" (${dna.category}), ${hasRef ? 'displaying the EXACT logo from the attached brand logo reference in the header' : `header reading "${dna.name}"`}, brand palette ${paletteText(dna)}, crisp UI hierarchy. ${STUDIO_CRAFT_SUFFIX}`,
  laptop: (dna, hasRef) =>
    `Photorealistic editorial desk shot of a minimalist anodized aluminum laptop on a designer oak desk displaying the award-winning website homepage of "${dna.name}" (${dna.category}), ${hasRef ? 'using the EXACT logo from the attached reference' : `reading "${dna.name}"`}, brand colors ${paletteText(dna)}, soft architectural daylight. ${STUDIO_CRAFT_SUFFIX}`,
  packaging: (dna, hasRef) =>
    `Photorealistic luxury studio product packaging photography for "${dna.name}" (${dna.category}), tactile minimalist rigid box and signature vessel in brand colors ${paletteText(dna)}, ${hasRef ? 'printed with the EXACT logo from the attached brand logo reference' : `clean embossed label "${dna.name}"`}, soft diffused key light. ${STUDIO_CRAFT_SUFFIX}`,
  tshirt: (dna, hasRef) =>
    `Photorealistic studio apparel photography of a heavyweight 300gsm organic cotton uniform / t-shirt neatly styled on a minimalist concrete plinth for "${dna.name}" (${dna.category}), brand palette ${paletteText(dna)}, ${hasRef ? 'with the EXACT logo from the attached brand logo reference cleanly embroidered on the left chest' : `clean chest mark "${dna.name}"`}, editorial fashion lighting. ${STUDIO_CRAFT_SUFFIX}`,
  totebag: (dna, hasRef) =>
    `Photorealistic studio photography of a luxury heavyweight retail shopping bag & canvas tote bag for "${dna.name}" (${dna.category}) in brand colors ${paletteText(dna)}, ${hasRef ? 'featuring the EXACT logo from the attached brand logo reference centered cleanly' : `minimalist printed wordmark "${dna.name}"`}, soft architectural shadows. ${STUDIO_CRAFT_SUFFIX}`,
  instagram_post: (dna, hasRef) =>
    `High-fashion editorial Instagram campaign visual (1:1) for "${dna.name}" (${dna.category}), lifestyle art direction matching "${dna.photographyStyle || dna.category}", brand palette ${paletteText(dna)}, ${hasRef ? 'incorporating the EXACT brand logo from the attached reference cleanly' : `subtle refined brand mark "${dna.name}"`}, zero cluttered text. ${STUDIO_CRAFT_SUFFIX}`,
};

/**
 * Enhances brand mockups with Nano Banana photorealistic renders with gentle pacing,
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
  const BATCH_SIZE = 2;
  let hitPaymentLimit = false;

  for (let i = 0; i < targets.length && !hitPaymentLimit; i += BATCH_SIZE) {
    if (i > 0) await sleep(450);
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

const boardTemplateCache = new Map<string, string>();

async function resolveBoardTemplateAsDataUrl(
  templateSrc: string,
  originUrl?: string,
): Promise<string | undefined> {
  const cached = boardTemplateCache.get(templateSrc);
  if (cached) return cached;

  // 1. Try local filesystem first (Node / dev / SSR with public/ folder)
  if (templateSrc.startsWith('/brand-mockups/') && !templateSrc.includes('..')) {
    try {
      const [{ readFile }, { join }] = await Promise.all([
        import('node:fs/promises'),
        import('node:path'),
      ]);
      const diskPath = join(process.cwd(), 'public', templateSrc.replace(/^\/+/, ''));
      const buf = await readFile(diskPath);
      const mime = templateSrc.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
      const dataUrl = `data:${mime};base64,${buf.toString('base64')}`;
      boardTemplateCache.set(templateSrc, dataUrl);
      return dataUrl;
    } catch {
      // Fall through to HTTP origin fetch (Cloudflare Workers / edge runtime)
    }
  }

  // 2. Fetch from app origin (trusted static public asset)
  const candidates: string[] = [];
  if (originUrl && /^https?:\/\//i.test(originUrl)) {
    candidates.push(`${originUrl.replace(/\/+$/, '')}${templateSrc.startsWith('/') ? '' : '/'}${templateSrc}`);
  }
  candidates.push(`https://clauthor.com${templateSrc.startsWith('/') ? '' : '/'}${templateSrc}`);

  for (const url of candidates) {
    const dataUrl = await resolveImageAsDataUrl(url);
    if (dataUrl) {
      boardTemplateCache.set(templateSrc, dataUrl);
      return dataUrl;
    }
  }
  return undefined;
}

function brandSlug(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '') || 'suamarca'
  );
}

/**
 * Takes one of the 9 official attached Agency Mockup Boards (`public/brand-mockups/board-01.jpg`..`board-09.jpg`)
 * and uses Nano Banana image-to-image to COMPLETELY REPLACE the placeholder "CLAUTHOR" brand, "C•" icon,
 * slogans, emails, domains, and colors across EVERY item in the board with the customer's chosen brand.
 */
export async function applyBrandToMockupBoardWithNanoBanana(
  dna: BrandDNA,
  opts: {
    board: import('./mockup-boards').BrandMockupBoardSpec;
    activeLogoUrl?: string;
    originUrl?: string;
    userId?: string;
  },
): Promise<NanoBananaRenderResult> {
  const [templateDataUrl, logoDataUrl] = await Promise.all([
    resolveBoardTemplateAsDataUrl(opts.board.templateSrc, opts.originUrl),
    resolveImageAsDataUrl(opts.activeLogoUrl),
  ]);

  if (!templateDataUrl) {
    return {
      error: `Não foi possível carregar o template ${opts.board.title}. Tente novamente.`,
    };
  }

  const slug = brandSlug(dna.name);
  const slogan = (dna.slogan || dna.positioning || dna.category).trim();
  const primaryHex = dna.colorPalette[0]?.hex || '#111114';
  const secondaryHex = dna.colorPalette[1]?.hex || '#F4F4F5';
  const accentHex = dna.colorPalette[2]?.hex || '#E5484D';
  const hexSummary = dna.colorPalette.slice(0, 4).map((c) => `${c.name} ${c.hex}`).join(', ');

  const refs: string[] = [];
  const labels: string[] = [];
  if (logoDataUrl) {
    refs.push(logoDataUrl);
    labels.push(
      `=== IMAGE 1 (OFFICIAL CUSTOMER BRAND LOGO FOR "${dna.name}"): COPY THIS EXACT SYMBOL & WORDMARK FAITHFULLY ONTO EVERY MOCKUP OBJECT ===`,
    );
    refs.push(templateDataUrl);
    labels.push(
      `=== IMAGE 2 (AGENCY MOCKUP BOARD LAYOUT TEMPLATE): PRESERVE THIS EXACT MULTI-PANEL COMPOSITION, PHOTOGRAPHY, LIGHTING & MATERIALS — COMPLETELY ERASE "CLAUTHOR" AND ITS "C•" LOGO AND REPLACE WITH IMAGE 1'S BRAND "${dna.name}" ===`,
    );
  } else {
    refs.push(templateDataUrl);
    labels.push(
      `=== IMAGE 1 (AGENCY MOCKUP BOARD LAYOUT TEMPLATE): PRESERVE THIS EXACT MULTI-PANEL COMPOSITION, PHOTOGRAPHY, LIGHTING & MATERIALS — COMPLETELY ERASE "CLAUTHOR" AND ITS "C•" LOGO AND REPLACE WITH "${dna.name}" ===`,
    );
  }

  const prompt = [
    `WORLD-CLASS BRAND IDENTITY REBRANDING & MOCKUP BOARD REPLACEMENT FOR "${dna.name}" (${dna.category}).`,
    `LAYOUT & PHOTOGRAPHY LOCK: Preserve the EXACT multi-panel grid composition, objects, camera angles, tactile materials (cotton embroidery, blind deboss, metallic foil stamping, kraft paper, matte ceramic, brushed aluminum, glass, stone), studio lighting, reflections, and contact shadows from the Mockup Board Template (${opts.board.layoutNotes}).`,
    `COMPLETE PLACEHOLDER ERASURE (ZERO LEFTOVERS): COMPLETELY ERASE every single occurrence of the placeholder word "CLAUTHOR", the placeholder "C" with red dot emblem, and ALL placeholder taglines/contacts ("STAY REAL. LOOK SHARP.", "QUALITY INSIDE. CONFIDENCE OUTSIDE.", "BUILT DIFFERENT. MADE TO LAST.", "Soluções Inteligentes. Negócios Mais Fortes.", "SUA MARCA • SUA ESTRATÉGIA • SEUS RESULTADOS", "SUA FRASE OU SLOGAN AQUI", "hello@clauthor.com", "www.clauthor.com", "clauthor.com.br", "contato@seulogo.com"). ZERO trace of "CLAUTHOR" or the old "C•" icon may remain anywhere in the image.`,
    logoDataUrl
      ? `BRAND REPLACEMENT (FROM IMAGE 1): Apply the EXACT logo mark and typography of "${dna.name}" from Image 1 onto EVERY panel, cap, bag, hoodie, t-shirt, notebook, pen, bottle, mug, smartwatch screen, smartphone screen, laptop screen, storefront sign, hangtag, packaging box, business card, repeat pattern, and billboard in the template.`
      : `BRAND REPLACEMENT: Design a cohesive bespoke emblem + crisp typography spelling strictly "${dna.name}" (${dna.logoDirection || dna.visualDirection || dna.category}) and apply it consistently across EVERY object, sign, screen, pattern, and print piece in the template.`,
    `COPY & COLOR HARMONIZATION: Replace slogans/taglines with "${slogan}" (short and legible in Portuguese). Update business card / website / footer contact text to "contato@${slug}.com.br" and "www.${slug}.com.br". Re-harmonize the product colors, backgrounds, watch straps, bags, apparel, packaging, and color palette swatches (including any visible HEX code labels) to the customer's official palette: ${hexSummary} (primary ${primaryHex}, secondary ${secondaryHex}, accent ${accentHex}).`,
    `STRICT SPELLING & REALISM: Spell "${dna.name}" 100% accurately everywhere with zero gibberish characters. Maintain realistic fabric warp, embroidery stitching, debossing depth, specular reflections, and 8K Behance agency presentation quality. ${STUDIO_CRAFT_SUFFIX}`,
  ].join('\n\n');

  try {
    const res = await callNanoBananaStudio({
      prompt,
      aspectRatio: opts.board.aspectRatio,
      referenceImageDataUrls: refs,
      referenceImageLabels: labels,
      feature: `${opts.board.title} · ${dna.name}`,
      userId: opts.userId,
    });
    if (!res.ok) {
      return { error: res.error };
    }
    const cdnUrl = await persistBrandAssetImage(res.imageDataUrl, {
      brandName: dna.name,
      kind: `mockup-${opts.board.id}-${Date.now().toString(36)}`,
    });
    return {
      url: cdnUrl,
      engine: `Nano Banana · ${res.model}`,
      model: res.model,
      provider: res.provider,
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Erro ao aplicar sua marca na prancha de mockup.',
    };
  }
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
    privateOutput?: boolean;
  },
): Promise<NanoBananaRenderResult> {
  const { loadAdminArtReferences } = await import('@/lib/branding/brand-art-references.server');
  const [logoRefData, styleReferences] = await Promise.all([
    resolveImageAsDataUrl(opts.activeLogoUrl),
    loadAdminArtReferences(dna.segment || dna.category),
  ]);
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
    `Use ONLY the approved brand palette: ${paletteText(dna)}. Visual direction: ${dna.visualDirection || dna.category}.`,
    'Any style references are inspiration only; replace their logos, colors, prices and text with the customer brand and supplied facts. Never invent prices or promotions.',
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
    referenceImageDataUrls: [...(logoRefData ? [logoRefData] : []), ...styleReferences.map((ref) => ref.dataUrl)],
    referenceImageLabels: [...(logoRefData ? [`Official brand logo of "${dna.name}"`] : []), ...styleReferences.map(() => 'Admin style reference — composition only, never copy its palette or logo')],
  });

  if (!res.ok) {
    return { error: res.error };
  }
  const cdnUrl = opts.privateOutput ? res.imageDataUrl : await persistBrandAssetImage(res.imageDataUrl, {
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
