import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { getStudioFormatSpec } from '@/lib/studio/format-export';
import { storageProvider } from '@/lib/ai/providers.server';
import { generateImageWithFailover } from '@/lib/ai/ai-failover.server';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { UNIVERSAL_PHOTOREALISM_DIRECTIVE } from '@/lib/influencer-photorealism-prompt';
import { resolveServerWorkspaceAccess } from '@/lib/auth/tester-access.server';
import { createServiceClient } from '@/lib/backend/clients.server';
import { BUILTIN_STUDIO_ALBUMS } from '@/lib/studio/albums-catalog';

const SERVER_BUILTIN_SCENE_PROMPTS = new Map<string, { swapPrompt: string; subjectType: string }>(
  BUILTIN_STUDIO_ALBUMS.flatMap((album) =>
    album.scenes.map((scene) => [scene.id, { swapPrompt: scene.swapPrompt, subjectType: scene.subjectType }]),
  ),
);

const sceneSwapSchema = z.object({
  sceneId: z.string().max(180).optional(),
  sceneImageUrl: z.string().min(1),
  sceneStoragePath: z.string().max(400).optional(),
  sceneTitle: z.string().min(1).max(180),
  scenePrompt: z.string().max(2400).optional(),
  subjectCategory: z.enum(['produto', 'mulher', 'homem', 'familia', 'bebe', 'pet']),
  babyGender: z.enum(['auto', 'menina', 'menino']).optional(),
  subjectImageBase64: z.string().min(20),
  subjectMimeType: z.string().min(3).max(60),
  outputFormat: z.enum(['reels', 'stories', 'feed-4-5', 'feed-1-1']).optional(),
  customNote: z.string().max(300).optional(),
  originUrl: z.string().url(),
});

const UNIVERSAL_HUMAN_BIOMETRIC_LOCK =
  'MASTER BIOMETRIC & ANATOMICAL PRESERVATION (100% NON-NEGOTIABLE ACROSS EVERY SHOT — CLOSE-UP, MEDIUM & FULL-BODY): ' +
  '(1) FACE & TRAITS: Preserve the EXACT real person from Image 1 — identical skull/bone structure, forehead, cheekbones, nose bridge/tip/nostrils, ears, jawline, chin, facial asymmetry, natural age, skin tone, freckles/moles, and micro-texture. ' +
  '(2) EYES & EYE COLOR: Preserve the EXACT eye shape, eyelid fold, eyebrows, eyelashes, AND EXACT NATURAL IRIS/EYE COLOR from Image 1 (NEVER shift brown eyes to blue/green or alter eye color/size). ' +
  '(3) TEETH, LIPS & EXPRESSION: Preserve exact lip fullness, natural teeth shape/alignment/smile (NEVER invent generic porcelain veneers or alter their natural smile), and authentic micro-expression. ' +
  '(4) HAIR & BEARD: Preserve exact hairline, hair length, curl/wave texture, volume, color, and exact beard/mustache/stubble density & shape (or clean-shaven if clean-shaven in Image 1). ' +
  '(5) HEIGHT, PHYSICAL BUILD & BIOTIPO: Strictly preserve the customer’s real height proportions, physical build (porte físico: slim, athletic, muscular, broad-shouldered, stocky, curvy, or plus-size), biotipo, neck thickness, shoulder breadth, chest/torso/arm proportions, and natural head-to-body scale from Image 1 — tailor and refit Image 2’s outfit naturally onto THEIR real body instead of pasting their head onto the template model’s body. ' +
  '(6) STUDIO RELIGHTING & CLOSE-UP DETAIL: Relight skin, eyes, teeth, hair, and wardrobe seamlessly with the exact directional key light, soft fill shadows, rim light, and ambient color bounce of Image 2; render optically true 85mm full-frame close-up microdetail (natural skin pores, realistic eye catchlights, crisp hair strands, zero plastic AI smoothing, zero pasted-on cut-out edges).';

const CATEGORY_DIRECTIVE: Record<'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet', string> = {
  produto:
    'CROSS-CATEGORY PRODUCT REPLACEMENT & PROP CLEANUP: Replace the placeholder product in the Scene Template with the EXACT product from the Customer Photo. Keep the studio set, background, lighting, pedestal, snow, ornaments, pine branches, ribbons, and camera angle from the Scene Template, BUT COMPLETELY REMOVE the old placeholder product AND any niche-specific secondary props that do not belong to the customer’s product. Preserve 100% of the customer product’s exact label, typography, logo, shape, colors, packaging, material reflections, and true physical scale with realistic contact shadows.',
  mulher:
    `${UNIVERSAL_HUMAN_BIOMETRIC_LOCK} IMAGE ROLES: Image 1 is the REAL CUSTOMER WOMAN; Image 2 is ONLY the studio set, lighting, framing, and outfit reference — COMPLETELY ERASE the template woman’s face, eyes, teeth, hair, height, and body build from Image 2. NEVER alter or replace secondary characters (Santa Claus, Grinch, elves, snowmen).`,
  homem:
    `${UNIVERSAL_HUMAN_BIOMETRIC_LOCK} IMAGE ROLES: Image 1 is the REAL CUSTOMER MAN; Image 2 is ONLY the studio set, lighting, framing, and outfit reference — COMPLETELY ERASE the template man’s face, eyes, teeth, beard, hair, height, and body build from Image 2. NEVER replace or merge his face onto Santa Claus, the Grinch, elves, snowmen, or any secondary character.`,
  familia:
    `${UNIVERSAL_HUMAN_BIOMETRIC_LOCK} IMAGE ROLES: Image 1 is the REAL CUSTOMER FAMILY; Image 2 is ONLY the set, lighting, and festive styling reference. Reproduce every person from Image 1 with 100% biometric, height, biotipo, eye-color, teeth, and expression fidelity, naturally relit by Image 2’s studio lighting.`,
  bebe:
    `${UNIVERSAL_HUMAN_BIOMETRIC_LOCK} BABY SPECIFICS: Image 1 is the REAL CUSTOMER BABY; Image 2 is ONLY the set, props, lighting, and festive styling reference — COMPLETELY ERASE the template baby from Image 2. Preserve the baby’s exact age/size, chubby cheeks, eye color, smile/teeth, exact warm skin tone, and EXACT hair (length, curl pattern, volume — NEVER shorten curly/afro hair).`,
  pet:
    'ABSOLUTE 1:1 PET IDENTITY, SIZE & RELIGHTING LOCK: Image 1 is the REAL CUSTOMER PET (dog or cat). Image 2 is ONLY the set, lighting, and festive prop reference — COMPLETELY ERASE the template pet from Image 2. Reproduce 100% of the exact pet from Image 1: exact species, breed, coat colors, fur length/texture, facial markings, exact eye color & shape, ear shape, snout/whiskers, real body size/build (porte físico), and authentic expression. Relight its fur and eyes naturally with Image 2’s studio lighting and shadows.',
};

/**
 * Built-in & Admin-uploaded swapPrompts may reference "Image 1" as the scene template
 * and "Image 2" as the customer photo (or omit image numbers entirely).
 * When we pass the Customer Photo FIRST (Image 1) for people/pets so Gemini anchors
 * biometric identity, height & biotipo first, we safely remap those references.
 */
function adaptScenePromptForSubjectFirst(rawPrompt: string): string {
  if (!/\bImage\s*[12]\b/i.test(rawPrompt)) {
    return `${rawPrompt} Place the EXACT customer from Image 1 into this scene from Image 2.`;
  }
  if (/Image\s*1\s*\(the real customer\)/i.test(rawPrompt)) {
    return rawPrompt;
  }
  return rawPrompt
    .replace(/\bImage\s*1\b/gi, '__SCENE_TEMPLATE__')
    .replace(/\bImage\s*2\b/gi, 'Image 1 (the real customer)')
    .replace(/__SCENE_TEMPLATE__/g, 'Image 2 (the scene template)');
}

function normalizeImageMime(rawMime: string, urlOrName: string): string {
  const clean = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (clean === 'image/png' || clean === 'image/jpeg' || clean === 'image/webp') return clean;
  if (urlOrName.toLowerCase().endsWith('.png')) return 'image/png';
  if (urlOrName.toLowerCase().endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function isTrustedSceneUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'clauthor.com' ||
      host === 'www.clauthor.com' ||
      host.endsWith('.lovable.app') ||
      host.endsWith('.lovableproject.com') ||
      host.endsWith('.supabase.co') ||
      host === 'localhost' ||
      host === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

function isAllowedAdminScenePath(path: string | undefined): path is string {
  return Boolean(path && path.startsWith('system/studio-albums/images/') && !path.includes('..'));
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

type GeminiAspectRatio = '9:16' | '4:5' | '1:1';

const FORMAT_TO_ASPECT: Record<'reels' | 'stories' | 'feed-4-5' | 'feed-1-1', GeminiAspectRatio> = {
  reels: '9:16',
  stories: '9:16',
  'feed-4-5': '4:5',
  'feed-1-1': '1:1',
};

/** Small in-memory cache for static/admin scene base64 payloads so parallel 7-scene batches don't re-fetch assets. */
const sceneDataUrlCache = new Map<string, string>();
const MAX_SCENE_CACHE = 32;

function rememberSceneDataUrl(key: string, value: string): void {
  if (sceneDataUrlCache.size >= MAX_SCENE_CACHE) {
    const oldest = sceneDataUrlCache.keys().next().value;
    if (oldest) sceneDataUrlCache.delete(oldest);
  }
  sceneDataUrlCache.set(key, value);
}

export const generateSceneSwap = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => sceneSwapSchema.parse(input))
  .handler(async ({ data, context }) => {
    const quota = await acquireAiQuota(context.userId, 'scene_swap');
    if (!quota.ok) {
      return {
        ok: false as const,
        code: quota.code === 'quota_exceeded' ? ('payment_required' as const) : ('rate_limited' as const),
        notConfigured: false,
        message: quota.message,
      };
    }

    let settled = false;
    try {
    let sceneDataUrl = '';

    if (isAllowedAdminScenePath(data.sceneStoragePath)) {
      const cacheKey = `storage:${data.sceneStoragePath}`;
      const cached = sceneDataUrlCache.get(cacheKey);
      if (cached) {
        sceneDataUrl = cached;
      } else {
        try {
          const stored = await storageProvider.downloadBinary(data.sceneStoragePath);
          if (!stored || stored.bytes.byteLength === 0) {
            throw new Error('Arquivo do cenário não encontrado no armazenamento.');
          }
          if (stored.bytes.byteLength > 10 * 1024 * 1024) {
            throw new Error('Imagem do cenário excede 10 MB.');
          }
          const sceneMime = normalizeImageMime(stored.contentType, data.sceneStoragePath);
          const ab = stored.bytes.buffer.slice(
            stored.bytes.byteOffset,
            stored.bytes.byteOffset + stored.bytes.byteLength,
          ) as ArrayBuffer;
          sceneDataUrl = `data:${sceneMime};base64,${arrayBufferToBase64(ab)}`;
          rememberSceneDataUrl(cacheKey, sceneDataUrl);
        } catch (err) {
          return {
            ok: false as const,
            notConfigured: false,
            message: `Não foi possível carregar o cenário salvo (${err instanceof Error ? err.message : 'erro'}).`,
          };
        }
      }
    } else {
      const resolvedSceneUrl = data.sceneImageUrl.startsWith('http')
        ? data.sceneImageUrl
        : `${data.originUrl.replace(/\/+$/, '')}${data.sceneImageUrl.startsWith('/') ? '' : '/'}${data.sceneImageUrl}`;

      if (!isTrustedSceneUrl(resolvedSceneUrl)) {
        return {
          ok: false as const,
          notConfigured: false,
          message: 'URL de cenário não autorizada.',
        };
      }

      const cached = sceneDataUrlCache.get(resolvedSceneUrl);
      if (cached) {
        sceneDataUrl = cached;
      } else {
        try {
          const sceneResp = await fetch(resolvedSceneUrl, { signal: AbortSignal.timeout(12000) });
          const rawContentType = sceneResp.headers.get('content-type') || '';
          if (!sceneResp.ok || !rawContentType.toLowerCase().startsWith('image/')) {
            throw new Error(`Cenário retornou ${sceneResp.status} (${rawContentType || 'sem imagem'})`);
          }
          const sceneMime = normalizeImageMime(rawContentType, resolvedSceneUrl);
          const ab = await sceneResp.arrayBuffer();
          if (ab.byteLength > 10 * 1024 * 1024) {
            throw new Error('Imagem do cenário excede 10 MB.');
          }
          sceneDataUrl = `data:${sceneMime};base64,${arrayBufferToBase64(ab)}`;
          rememberSceneDataUrl(resolvedSceneUrl, sceneDataUrl);
        } catch (err) {
          return {
            ok: false as const,
            notConfigured: false,
            message: `Não foi possível carregar a imagem base do cenário (${err instanceof Error ? err.message : 'erro'}).`,
          };
        }
      }
    }

    const subjectMime = normalizeImageMime(data.subjectMimeType, 'subject');
    const subjectDataUrl = data.subjectImageBase64.startsWith('data:image/')
      ? data.subjectImageBase64
      : `data:${subjectMime};base64,${data.subjectImageBase64}`;

    const targetFormat = data.outputFormat ?? 'feed-4-5';
    const formatSpec = getStudioFormatSpec(targetFormat);
    const aspectRatio = FORMAT_TO_ASPECT[targetFormat];

    const claimsEmail = typeof context.claims?.email === 'string' ? context.claims.email : null;
    const workspaceAccess = await resolveServerWorkspaceAccess(context.userId, claimsEmail).catch(() => null);
    let hasCleanImageAccess = Boolean(workspaceAccess?.isAdmin || workspaceAccess?.isDemoTester);

    if (!hasCleanImageAccess) {
      try {
        const admin = createServiceClient();
        const [{ data: profileRow }, { data: activeSub }] = await Promise.all([
          admin
            .from('company_profiles')
            .select('plan, subscription_status, credits')
            .eq('id', context.userId)
            .maybeSingle(),
          admin
            .from('user_squad_subscriptions')
            .select('id')
            .eq('user_id', context.userId)
            .eq('status', 'active')
            .limit(1)
            .maybeSingle(),
        ]);
        const plan = String((profileRow as { plan?: string | null } | null)?.plan ?? '').toLowerCase();
        const subStatus = String((profileRow as { subscription_status?: string | null } | null)?.subscription_status ?? '').toLowerCase();
        const hasPaidPlan = plan === 'scale' || plan === 'enterprise';
        const hasActiveBilling = subStatus === 'active' || subStatus === 'paid' || Boolean(activeSub);
        hasCleanImageAccess = hasPaidPlan || hasActiveBilling;
      } catch {
        hasCleanImageAccess = false;
      }
    }

    // Keep preview watermark clean in the bottom-right corner ONLY — NEVER across the face/eyes,
    // which degrades facial likeness and studio lighting during generation.
    const watermarkDirective = hasCleanImageAccess
      ? 'Do NOT add any watermarks, text overlays, or logos. Deliver a clean, museum-grade studio photograph.'
      : 'PREVIEW WATERMARK (UNPAID ACCOUNT): Place ONE small, clean, semi-transparent white label reading "CLAUTHOR PRÉVIA" ONLY in the bottom-right margin (at ~35% opacity). CRITICAL: NEVER place watermark text over the subject’s face, eyes, hair, or main lighting area.';

    const serverSceneMeta = data.sceneId ? SERVER_BUILTIN_SCENE_PROMPTS.get(data.sceneId) : undefined;
    const rawScenePrompt =
      serverSceneMeta?.swapPrompt ||
      data.scenePrompt?.trim() ||
      `Place the exact subject from Image 2 into the studio scene and lighting of "${data.sceneTitle}" from Image 1.`;

    const isBabyScene = serverSceneMeta?.subjectType === 'bebe' || data.subjectCategory === 'bebe';
    const isSubjectFirst = data.subjectCategory !== 'produto';

    const resolvedScenePrompt = isSubjectFirst
      ? adaptScenePromptForSubjectFirst(rawScenePrompt)
      : rawScenePrompt;

    const babyGenderDirective = isBabyScene
      ? data.babyGender === 'menino'
        ? 'STRICT BABY BOY ADAPTATION: The baby in Image 1 is a BABY BOY. Completely remove any hair bows, headbands, frills or dresses from Image 2 and dress the baby boy in a charming matching Christmas baby boy outfit (such as a red/cream knit romper, velvet overalls or festive collared shirt/suspenders and optional Santa beanie), while keeping 100% of the baby boy’s real face and hair from Image 1.'
        : data.babyGender === 'menina'
          ? 'STRICT BABY GIRL ADAPTATION: The baby in Image 1 is a BABY GIRL. Style the baby girl naturally in a charming festive Christmas outfit while keeping 100% of the baby girl’s real face and hair from Image 1.'
          : 'STRICT BABY GENDER RESPECT: Detect the real gender of the baby in Image 1 and strictly adapt the holiday outfit, headwear and accessories from Image 2 to match that baby’s gender while keeping 100% of the baby’s real face and hair from Image 1.'
      : '';

    const prompt = [
      'You are a world-class editorial portrait photographer, studio lighting director, and biometric identity specialist.',
      isSubjectFirst
        ? `PRIMARY SUBJECT (IMAGE 1): The real customer shown in Image 1. Their exact face, identity, age, skin tone, hair/beard, and REAL BODY BUILD (biotipo & head-to-shoulder proportions) MUST remain 100% recognizable and faithful.`
        : `SCENE TEMPLATE (IMAGE 1): "${data.sceneTitle}". Keep its studio set, lighting, and camera angle, removing the old placeholder product.`,
      isSubjectFirst
        ? `TARGET STUDIO SET & LIGHTING (IMAGE 2): "${data.sceneTitle}". Borrow ONLY the set, Christmas props, camera framing, studio lighting direction, color grading, and outfit style from Image 2 — completely discarding the template person/pet from Image 2.`
        : `REAL CUSTOMER PRODUCT (IMAGE 2): Copy this exact product, label, typography, logo, shape, and materials 1:1 into Image 1.`,
      `Scene art direction: ${resolvedScenePrompt}`,
      babyGenderDirective,
      CATEGORY_DIRECTIVE[data.subjectCategory],
      '8K SCENE COLOR & LIGHT HARMONIZATION (MANDATORY — WORKS FOR EVERY BUILT-IN AND FUTURE UPLOADED SCENE): Match the subject’s face, neck, hands, hair, beard, eyes, teeth, and clothing 1:1 to the EXACT color temperature (Kelvin), ambient color cast/tint (warm tungsten/firelight, cool winter snow, emerald studio strobe, crimson editorial key, golden hour, etc.), directional key light angle, shadow density, specular highlights, rim light, film grain, and exposure/contrast curve of the Scene Template. The face and skin MUST live inside the exact same light and color space as the scene — NEVER brighter, colder, warmer, or flatter than the background, with ZERO cut-out or pasted-on look. Render in ultra-sharp 8K full-frame 85mm f/2.0 editorial studio clarity (razor-sharp iris & natural catchlights, realistic skin pores and subsurface scattering, individual hair/beard strands, true fabric texture, zero plastic AI smoothing).',
      UNIVERSAL_PHOTOREALISM_DIRECTIVE,
      `ASPECT RATIO: Output MUST natively fill ${aspectRatio} (${formatSpec.label}, ${formatSpec.width}x${formatSpec.height}) edge-to-edge without black bars or borders. ${formatSpec.promptDirective}`,
      data.customNote?.trim() ? `Extra client instruction: ${data.customNote.trim()}` : '',
      watermarkDirective,
    ]
      .filter(Boolean)
      .join('\n\n');

    const isPersonCategory =
      data.subjectCategory === 'bebe' ||
      data.subjectCategory === 'mulher' ||
      data.subjectCategory === 'homem' ||
      data.subjectCategory === 'familia';

    const referenceImageDataUrls = isSubjectFirst
      ? [subjectDataUrl, sceneDataUrl]
      : [sceneDataUrl, subjectDataUrl];

    const referenceImageLabels = isPersonCategory
      ? [
          '=== IMAGE 1 (PRIMARY IDENTITY & BIOTIPO ANCHOR): REAL CUSTOMER PHOTO — PRESERVE THIS EXACT FACE, EYES, NOSE, JAWLINE, HAIR, BEARD, SKIN TONE, AGE AND REAL BODY BUILD (BIOTIPO) 100% ===',
          '=== IMAGE 2 (SET, LIGHTING & OUTFIT TEMPLATE ONLY): COMPLETELY ERASE THE TEMPLATE PERSON’S FACE AND BODY BUILD — KEEP ONLY THE STUDIO SET, PROPS, LIGHTING AND OUTFIT STYLE REFITTED TO IMAGE 1 ===',
        ]
      : data.subjectCategory === 'pet'
        ? [
            '=== IMAGE 1 (PRIMARY PET IDENTITY ANCHOR): REAL CUSTOMER PET — PRESERVE THIS EXACT SPECIES, BREED, COAT, FACE, EYES, EARS AND BODY SIZE 100% ===',
            '=== IMAGE 2 (SET & LIGHTING TEMPLATE ONLY): ERASE THE TEMPLATE PET — KEEP ONLY THE STUDIO SET, PROPS AND LIGHTING ===',
          ]
        : [
            '=== IMAGE 1 (STUDIO SCENE, LIGHTING & BACKGROUND TEMPLATE ONLY): REMOVE THE PLACEHOLDER PRODUCT ===',
            '=== IMAGE 2 (REAL CUSTOMER PRODUCT): COPY THIS EXACT PRODUCT, LABEL, TYPOGRAPHY, LOGO AND COLORS 1:1 ===',
          ];

    const result = await generateImageWithFailover({
      prompt,
      referenceImageDataUrls,
      referenceImageLabels,
      aspectRatio,
    });

    if (result.ok) {
      settled = true;
      await settleAiQuota(quota.reservation);
      return {
        ok: true as const,
        imageDataUrl: result.imageDataUrl,
        format: formatSpec.id,
        watermarked: !hasCleanImageAccess,
      };
    }

    return {
      ok: false as const,
      code: result.code,
      notConfigured: false,
      message: result.error,
    };
    } finally {
      if (!settled) {
        await releaseAiQuota(quota.reservation);
      }
    }
  });
