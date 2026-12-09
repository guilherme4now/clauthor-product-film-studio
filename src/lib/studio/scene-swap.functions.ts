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
  'MASTER 13-POINT ANATOMICAL & ZERO-BEAUTIFICATION BIOMETRIC LOCK (100% NON-NEGOTIABLE — CLOSE-UP, MEDIUM & FULL-BODY): ' +
  'CRITICAL ANTI-HEAD-SWAP RULE: NEVER paste Image 1’s head onto Image 2’s template model body. Completely ERASE the template person’s face, hair, hands, weight, height, and body from Image 2 and re-photograph the EXACT REAL PERSON from Image 1 inside Image 2’s set, wearing a tailored version of Image 2’s outfit fitted to THEIR real body. ' +
  '(1) FACE & TRAITS (ROSTO E TRAÇOS): Preserve 100% of the exact skull/bone structure, face width/roundness, forehead, cheekbones, cheeks, jawline, chin, natural facial asymmetry, age, skin tone, freckles/moles, and authentic skin micro-texture from Image 1. ZERO AI beautification, ZERO face slimming, ZERO Instagram filter, ZERO invented heavy makeup not present in Image 1. ' +
  '(2) NOSE (NARIZ): Preserve the EXACT nose bridge width/height, dorsal contour, nasal tip shape/width, and nostrils from Image 1 — NEVER narrow, slim, shorten, or lift the nose. ' +
  '(3) EYES, EYEBROWS & EYELASHES (OLHOS, SOBRANCELHAS E CÍLIOS): Preserve the EXACT eye shape, eye size, eyelid crease/hood, eye spacing, AND EXACT natural iris/eye color from Image 1 (NEVER shift iris color or enlarge eyes). Strictly preserve the EXACT natural eyebrow shape, thickness, arch, density, and hair direction (NEVER pluck/thin/re-arch into generic model brows) AND the EXACT natural eyelash length & volume (NEVER add heavy fake mascara or false eyelashes not shown in Image 1). ' +
  '(4) MOUTH, LIPS & SMILE (BOCA, LÁBIOS E SORRISO): Preserve the EXACT upper/lower lip shape, lip fullness, Cupid’s bow, mouth width, smile lines, and natural teeth shape/size/alignment from Image 1 — NEVER plump lips, NEVER invent porcelain veneers, and NEVER force an artificial exaggerated grin or duck-face pout that changes their real mouth and smile. ' +
  '(5) HAIR & BEARD (CABELO E BARBA): Preserve the EXACT hair color, root tone, hairline, parting, length, straight/wavy/curly/coily texture, volume, and styling from Image 1 (NEVER replace with generic long flowing stock-model hair) and exact beard/stubble density (or clean-shaven if clean-shaven in Image 1). ' +
  '(6) WEIGHT, HEIGHT & REAL BODY (PESO, ALTURA E CORPO): Strictly preserve the customer’s REAL body weight (peso), real height proportions (altura), body mass, neck thickness, shoulder breadth, bust/chest, torso, waist, hips, tummy, upper arms, forearms, and thighs from Image 1 — ZERO slimming, ZERO weight loss, ZERO swapping onto a skinny editorial model body! Drape and tailor Image 2’s outfit naturally around THEIR exact weight and body silhouette. ' +
  '(7) HANDS, WRISTS & FINGERS (MÃOS): Render anatomically accurate human hands (5 natural fingers per hand, natural joints and nail style) matching the customer’s EXACT skin tone, hand fullness/weight, finger proportions, and wrist thickness from Image 1 — NEVER leave skinny or mismatched template model hands from Image 2.';

const CATEGORY_DIRECTIVE: Record<'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet', string> = {
  produto:
    'CROSS-CATEGORY PRODUCT REPLACEMENT & PROP CLEANUP: Replace the placeholder product in the Scene Template with the EXACT product from the Customer Photo. Keep the studio set, background, lighting, pedestal, snow, ornaments, pine branches, ribbons, and camera angle from the Scene Template, BUT COMPLETELY REMOVE the old placeholder product AND any niche-specific secondary props that do not belong to the customer’s product. Preserve 100% of the customer product’s exact label, typography, logo, shape, colors, packaging, material reflections, and true physical scale with realistic contact shadows.',
  mulher:
    `${UNIVERSAL_HUMAN_BIOMETRIC_LOCK} IMAGE ROLES: Image 1 is the REAL CUSTOMER WOMAN; Image 2 is ONLY the studio set, lighting, framing, and outfit reference — COMPLETELY ERASE the template woman’s face, nose, mouth, smile, eyes, eyebrows, eyelashes, hair, hands, weight, height, and body build from Image 2. ZERO glamourization, ZERO body slimming, ZERO model-face morphing. NEVER alter or replace secondary characters (Santa Claus, Grinch, elves, snowmen, pets).`,
  homem:
    `${UNIVERSAL_HUMAN_BIOMETRIC_LOCK} IMAGE ROLES: Image 1 is the REAL CUSTOMER MAN; Image 2 is ONLY the studio set, lighting, framing, and outfit reference — COMPLETELY ERASE the template man’s face, nose, mouth, smile, eyes, eyebrows, eyelashes, beard, hair, hands, weight, height, and body build from Image 2. ZERO body slimming or model-face morphing. NEVER replace or merge his face onto Santa Claus, the Grinch, elves, snowmen, or any secondary character.`,
  familia:
    `${UNIVERSAL_HUMAN_BIOMETRIC_LOCK} IMAGE ROLES: Image 1 is the REAL CUSTOMER FAMILY; Image 2 is ONLY the set, lighting, and festive styling reference. Reproduce every person from Image 1 with 100% facial, nose, mouth, smile, eyebrow, eyelash, hair, hand, weight, height, and body fidelity, naturally relit by Image 2’s studio lighting.`,
  bebe:
    `${UNIVERSAL_HUMAN_BIOMETRIC_LOCK} BABY SPECIFICS: Image 1 is the REAL CUSTOMER BABY; Image 2 is ONLY the set, props, lighting, and festive styling reference — COMPLETELY ERASE the template baby from Image 2. Preserve the baby’s exact age/size/weight, chubby cheeks, tiny hands, nose, mouth, eye color, eyebrows, eyelashes, smile/teeth, exact warm skin tone, and EXACT hair (length, curl pattern, volume — NEVER shorten curly/afro hair).`,
  pet:
    'ABSOLUTE 1:1 PET IDENTITY, SIZE & RELIGHTING LOCK: Image 1 is the REAL CUSTOMER PET (dog or cat). Image 2 is ONLY the set, lighting, and festive prop reference — COMPLETELY ERASE the template pet from Image 2. Reproduce 100% of the exact pet from Image 1: exact species, breed, coat colors, fur length/texture, facial markings, exact eye color & shape, ear shape, snout/whiskers, paws, real body weight/size/build (porte físico), and authentic expression. Relight its fur and eyes naturally with Image 2’s studio lighting and shadows.',
};

/**
 * Built-in & Admin-uploaded swapPrompts may reference "Image 1" as the scene template
 * and "Image 2" as the customer photo (or omit image numbers entirely).
 * When we pass the Customer Photo FIRST (Image 1) for people/pets so Gemini anchors
 * biometric identity, weight, height, hands & facial traits first, we remap references
 * AND strip any template hairstyle/expression wording that could override Image 1.
 */
function adaptScenePromptForSubjectFirst(rawPrompt: string): string {
  const cleaned = rawPrompt
    .replace(/\bflowing hair\b/gi, 'the exact real hair from Image 2')
    .replace(/\bplayful kiss-face pose\b/gi, 'natural relaxed portrait pose')
    .replace(/\bwith a cute playful pout\b/gi, 'with their natural expression from Image 2')
    .replace(/\b(?:warm radiant smile|radiant smile|bright smile|laughing smile|warm laugh)\b/gi, 'their natural expression/smile from Image 2');

  if (!/\bImage\s*[12]\b/i.test(cleaned)) {
    return `${cleaned} Completely erase the template person in Image 2 and re-photograph the EXACT real customer from Image 1 (preserving their exact face, nose, mouth, smile, eyes, eyebrows, eyelashes, hair, hands, weight, height, and body) inside Image 2’s set and lighting.`;
  }
  if (/Image\s*1\s*\(the real customer\)/i.test(cleaned)) {
    return cleaned;
  }
  return cleaned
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
    const validCategories = ['produto', 'mulher', 'homem', 'familia', 'bebe', 'pet'] as const;
    type EffectiveCategory = (typeof validCategories)[number];
    const effectiveCategory: EffectiveCategory =
      serverSceneMeta?.subjectType && (validCategories as readonly string[]).includes(serverSceneMeta.subjectType)
        ? (serverSceneMeta.subjectType as EffectiveCategory)
        : data.subjectCategory;

    const rawScenePrompt =
      serverSceneMeta?.swapPrompt ||
      data.scenePrompt?.trim() ||
      `Place the exact subject from Image 2 into the studio scene and lighting of "${data.sceneTitle}" from Image 1.`;

    const isBabyScene = effectiveCategory === 'bebe';
    const isSubjectFirst = effectiveCategory !== 'produto';

    const resolvedScenePrompt = isSubjectFirst
      ? adaptScenePromptForSubjectFirst(rawScenePrompt)
      : rawScenePrompt;

    const babyGenderDirective = isBabyScene
      ? data.babyGender === 'menino'
        ? 'STRICT BABY BOY ADAPTATION: The baby in Image 1 is a BABY BOY. Completely remove any hair bows, headbands, frills or dresses from Image 2 and dress the baby boy in a charming matching Christmas baby boy outfit (such as a red/cream knit romper, velvet overalls or festive collared shirt/suspenders and optional Santa beanie), while keeping 100% of the baby boy’s real face, eyes, eyebrows, eyelashes, nose, mouth, hands, weight, and hair from Image 1.'
        : data.babyGender === 'menina'
          ? 'STRICT BABY GIRL ADAPTATION: The baby in Image 1 is a BABY GIRL. Style the baby girl naturally in a charming festive Christmas outfit while keeping 100% of the baby girl’s real face, eyes, eyebrows, eyelashes, nose, mouth, hands, weight, and hair from Image 1.'
          : 'STRICT BABY GENDER RESPECT: Detect the real gender of the baby in Image 1 and strictly adapt the holiday outfit, headwear and accessories from Image 2 to match that baby’s gender while keeping 100% of the baby’s real face, eyes, eyebrows, eyelashes, nose, mouth, hands, weight, and hair from Image 1.'
      : '';

    const prompt = [
      'You are a world-class editorial portrait photographer, studio lighting director, and forensic biometric identity specialist.',
      isSubjectFirst
        ? `PRIMARY SUBJECT (IMAGE 1 — ABSOLUTE SOURCE OF TRUTH): The REAL customer shown in Image 1. You MUST reproduce 100% of their exact face, facial traits, nose, mouth, lips, natural smile/teeth, eyes & iris color, eyebrows, eyelashes, hair/beard, hands & fingers, real body WEIGHT (peso), real HEIGHT (altura), and full BODY silhouette from Image 1 with ZERO beautification and ZERO slimming.`
        : `SCENE TEMPLATE (IMAGE 1): "${data.sceneTitle}". Keep its studio set, lighting, and camera angle, removing the old placeholder product.`,
      isSubjectFirst
        ? `TARGET STUDIO SET & LIGHTING (IMAGE 2 — SET & OUTFIT REFERENCE ONLY): "${data.sceneTitle}". Completely ERASE the template person/pet (their face, hair, hands, skinny body, weight, height, and pose silhouette) from Image 2. Borrow ONLY the studio set, Christmas props, lighting direction, color grading, and outfit design, tailored naturally onto Image 1’s real body.`
        : `REAL CUSTOMER PRODUCT (IMAGE 2): Copy this exact product, label, typography, logo, shape, and materials 1:1 into Image 1.`,
      CATEGORY_DIRECTIVE[effectiveCategory],
      `Scene art direction: ${resolvedScenePrompt}`,
      babyGenderDirective,
      '8K SCENE COLOR & LIGHT HARMONIZATION (MANDATORY — WORKS FOR EVERY BUILT-IN AND FUTURE UPLOADED SCENE): Match the subject’s face, neck, hands, arms, hair, beard, eyes, teeth, and clothing 1:1 to the EXACT color temperature (Kelvin), ambient color cast/tint (warm tungsten/firelight, cool winter snow, emerald studio strobe, crimson editorial key, golden hour, etc.), directional key light angle, shadow density, specular highlights, rim light, film grain, and exposure/contrast curve of the Scene Template. The face, hands, and skin MUST live inside the exact same light and color space as the scene — NEVER brighter, colder, warmer, or flatter than the background, with ZERO cut-out or pasted-on look. Render in ultra-sharp 8K full-frame 85mm f/2.0 editorial studio clarity (razor-sharp iris & natural catchlights, realistic eyebrows/eyelashes, natural skin pores and subsurface scattering, individual hair strands, realistic 5-finger hands matching Image 1’s skin tone and fullness, true fabric texture, zero plastic AI smoothing).',
      UNIVERSAL_PHOTOREALISM_DIRECTIVE,
      `ASPECT RATIO: Output MUST natively fill ${aspectRatio} (${formatSpec.label}, ${formatSpec.width}x${formatSpec.height}) edge-to-edge without black bars or borders. ${formatSpec.promptDirective}`,
      data.customNote?.trim() ? `Extra client instruction: ${data.customNote.trim()}` : '',
      watermarkDirective,
    ]
      .filter(Boolean)
      .join('\n\n');

    const isPersonCategory =
      effectiveCategory === 'bebe' ||
      effectiveCategory === 'mulher' ||
      effectiveCategory === 'homem' ||
      effectiveCategory === 'familia';

    const referenceImageDataUrls = isSubjectFirst
      ? [subjectDataUrl, sceneDataUrl]
      : [sceneDataUrl, subjectDataUrl];

    const referenceImageLabels = isPersonCategory
      ? [
          '=== IMAGE 1 (ABSOLUTE IDENTITY, FACE, HANDS & BODY ANCHOR): REAL CUSTOMER PHOTO — PRESERVE 100% OF THIS EXACT FACE, NOSE, MOUTH, SMILE, EYES, EYEBROWS, EYELASHES, HAIR, HANDS, WEIGHT (PESO), HEIGHT (ALTURA), AND REAL BODY (CORPO) — ZERO BEAUTIFICATION, ZERO SLIMMING ===',
          '=== IMAGE 2 (STUDIO SET, LIGHTING & OUTFIT DESIGN ONLY): COMPLETELY ERASE THE TEMPLATE PERSON’S FACE, HAIR, HANDS, WEIGHT & BODY — RE-PHOTOGRAPH IMAGE 1’S REAL PERSON INSIDE THIS SET WITH THIS OUTFIT TAILORED TO IMAGE 1’S REAL BODY ===',
        ]
      : effectiveCategory === 'pet'
        ? [
            '=== IMAGE 1 (PRIMARY PET IDENTITY ANCHOR): REAL CUSTOMER PET — PRESERVE THIS EXACT SPECIES, BREED, COAT, FACE, EYES, EARS, PAWS AND BODY WEIGHT/SIZE 100% ===',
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
