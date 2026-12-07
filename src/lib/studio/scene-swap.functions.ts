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

const CATEGORY_DIRECTIVE: Record<'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet', string> = {
  produto:
    'CROSS-CATEGORY PRODUCT REPLACEMENT & PROP CLEANUP: Replace the featured placeholder product in Image 1 with the EXACT product from Image 2 (even if Image 2 is a completely different product category, such as placing an iPod/electronics/watch/sneaker inside a perfume or coffee scene). Keep the studio/Christmas set, background, lighting, pedestal, snow, ornaments, pine branches, ribbons, and camera angle from Image 1, BUT COMPLETELY REMOVE the old placeholder product AND any niche-specific secondary props that only belong to the old product category (for example: remove coffee beans, spilled coffee, cinnamon sticks, lipstick smears, protein powder scoops/splashes, old bottle caps, or perfume mist if they do not match the uploaded product in Image 2). Preserve 100% of the uploaded product’s exact label, typography, logo, shape, colors, packaging, material reflections, and proportions with physically plausible shadows.',
  mulher:
    'BIOMETRIC 1:1 FACE & HAIR SWAP: Completely DISCARD the placeholder woman’s face, head shape, eyes, eyelashes, eyebrows, nose, cheeks, lips, skin tone, and hairstyle from Image 1. COPY 1:1 the EXACT woman from Image 2 — matching her exact eye shape, eyelids, eyelashes, eyebrows, nose bridge/tip, cheekbones, lips, smile, skin tone, natural skin microdetail, and exact hair length, texture, color, and volume. Ignore any watermarks, text overlays, backgrounds, or held objects in Image 2. CRITICAL CHARACTER LOCK: NEVER replace or merge her face onto Santa Claus, the Grinch, elves, snowmen, reindeer, or any secondary holiday character in Image 1.',
  homem:
    'BIOMETRIC 1:1 FACE & HAIR SWAP: Completely DISCARD the placeholder man’s face, head shape, eyes, eyelashes, eyebrows, nose, cheeks, jawline, beard, skin tone, and hairstyle from Image 1. COPY 1:1 the EXACT man from Image 2 — matching his exact eye shape, eyelids, eyelashes, eyebrows, nose, ears, beard/stubble (if any), smile, skin tone, natural skin microdetail, and exact hair length, hairline, texture, and color. Ignore any watermarks, text overlays, backgrounds, or held objects in Image 2. CRITICAL CHARACTER LOCK: NEVER replace or merge his face onto Santa Claus (keep Santa’s beard, glasses, face, hat, and suit 100% unchanged), the Grinch (keep the Grinch’s green furry face and expression 100% unchanged), elves, snowmen, reindeer, or any secondary character in Image 1.',
  familia:
    'BIOMETRIC 1:1 FAMILY IDENTITY SWAP: Completely DISCARD the placeholder faces, skin tones, and hairstyles in Image 1 and COPY 1:1 the exact faces, eyes, eyelashes, smiles, skin tones, ages, and hairstyles of the people from Image 2 naturally into the scene and lighting of Image 1.',
  bebe:
    'BIOMETRIC 1:1 BABY IDENTITY & HAIR SWAP (HIGHEST PRIORITY): Completely DISCARD and ERASE the placeholder baby’s face, head shape, eyes, eyelashes, eyebrows, nose, chubby cheeks, mouth, skin tone, and hair from Image 1 — do NOT keep any facial feature or hairstyle from Image 1’s baby. COPY 1:1 the EXACT baby from Image 2: preserve the EXACT eye shape, dark bright eyes, eyelids, eyelashes, eyebrows, nose shape, cheek fullness, smile/teeth, exact warm skin tone, and EXACT hair (keep the exact hair length, curl pattern, volume, and curls on the forehead from Image 2 — NEVER shorten curly/afro hair into a buzz cut or change its texture). Ignore any watermarks, text, dark studio background, or held pets/objects in Image 2 — extract ONLY the clean baby’s face, skin tone, and hair and blend naturally into the pose, wardrobe, and studio lighting of Image 1.',
  pet: 'Replace ONLY the pet in Image 1 with the EXACT pet (whether it is a dog or a cat) from Image 2. Preserve 100% of the uploaded pet’s species, breed, coat colors, fur length, facial markings, eyes, ear shape, snout/whiskers and expression. Adapt any costume, hat, reindeer antlers, pajama or blanket naturally to either canine or feline anatomy without distorting its face.',
};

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

    const watermarkDirective = hasCleanImageAccess
      ? 'Do NOT add watermarks, placeholder text, or invented text overlays. Deliver a candid, high-resolution, physically plausible real photograph.'
      : 'MANDATORY PREVIEW PROTECTION WATERMARK (UNPAID ACCOUNT): Bake a clean, semi-transparent diagonal repeating watermark pattern reading "CLAUTHOR PRÉVIA" across the entire image at ~22% white opacity (subtle enough to evaluate quality, strong enough to prevent unauthorized commercial use without upgrading). Do NOT add any other random text.';

    const serverSceneMeta = data.sceneId ? SERVER_BUILTIN_SCENE_PROMPTS.get(data.sceneId) : undefined;
    const resolvedScenePrompt =
      serverSceneMeta?.swapPrompt ||
      data.scenePrompt?.trim() ||
      `Replace the main subject in Image 1 with the exact subject from Image 2 while preserving the exact studio setting and lighting of "${data.sceneTitle}".`;

    const isBabyScene = serverSceneMeta?.subjectType === 'bebe' || data.subjectCategory === 'bebe';
    const babyGenderDirective = isBabyScene
      ? data.babyGender === 'menino'
        ? 'STRICT BABY BOY ADAPTATION: The baby in Image 2 is a BABY BOY. Completely remove any hair bows, headbands, frills or dresses from Image 1 and dress the baby boy in a charming matching Christmas baby boy outfit (such as a red/cream knit romper, velvet overalls or festive collared shirt/suspenders and optional Santa beanie), while keeping the exact scene, lighting, props and 100% of the baby boy’s real face from Image 2.'
        : data.babyGender === 'menina'
          ? 'STRICT BABY GIRL ADAPTATION: The baby in Image 2 is a BABY GIRL. Style the baby girl naturally in a charming festive Christmas outfit (matching red/cream holiday dress or romper and delicate bow/Santa hat when fitting), while keeping the exact scene, lighting, props and 100% of the baby girl’s real face from Image 2.'
          : 'STRICT BABY GENDER RESPECT: Detect the real gender of the baby in Image 2 and strictly adapt the holiday outfit, headwear and accessories to match that baby’s gender (if boy: remove any hair bows/dresses and dress in a festive baby boy romper/overalls; if girl: keep delicate festive baby girl styling) while keeping the exact scene, lighting, props and 100% of the baby’s real face.'
      : '';

    const prompt = [
      'You are the Clauthor Studio Creation Team (Art Director + Studio Lighting + Strict Identity & Product Preservation).',
      `Image 1 is the target reference scene: "${data.sceneTitle}".`,
      `Scene art direction & swap instructions: ${resolvedScenePrompt}`,
      babyGenderDirective,
      'Image 2 is the customer’s real uploaded photo.',
      'REFERENCE IMAGE — STRICT PRESERVATION: Preserve the exact recognizable identity, facial structure, age, skin tone, hairstyle, expression, or product packaging/label from Image 2. Do not reshape faces, beautify into a different person, or invent new features.',
      'Keep the art direction, atmosphere, props, lighting, shadows, reflections and studio elegance of Image 1.',
      CATEGORY_DIRECTIVE[data.subjectCategory],
      UNIVERSAL_PHOTOREALISM_DIRECTIVE,
      `CRITICAL ASPECT RATIO REQUIREMENT: Output MUST be natively framed in ${aspectRatio} (${formatSpec.label}, ${formatSpec.width}x${formatSpec.height}). Extend or recompose the background/foreground naturally to fill the full ${aspectRatio} frame edge-to-edge without black bars, borders, or letterbox padding. ${formatSpec.promptDirective}`,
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

    const referenceImageLabels = isPersonCategory
      ? [
          '=== IMAGE 1: SCENE, POSE, LIGHTING & WARDROBE TEMPLATE ONLY (COMPLETELY DISCARD THE PLACEHOLDER PERSON’S FACE, SKIN TONE AND HAIR FROM THIS IMAGE) ===',
          '=== IMAGE 2: REAL CUSTOMER PHOTO — COPY THIS EXACT FACE, EYES, EYELASHES, EYEBROWS, NOSE, CHEEKS, SMILE, SKIN TONE AND EXACT HAIR 1:1 (IGNORE ANY WATERMARKS OR HELD OBJECTS IN IMAGE 2) ===',
        ]
      : data.subjectCategory === 'pet'
        ? [
            '=== IMAGE 1: SCENE, POSE & LIGHTING TEMPLATE ONLY (DISCARD THE PLACEHOLDER PET FROM THIS IMAGE) ===',
            '=== IMAGE 2: REAL CUSTOMER PET — COPY THIS EXACT SPECIES, BREED, COAT, FACE, EYES AND EARS 1:1 ===',
          ]
        : [
            '=== IMAGE 1: STUDIO SCENE, LIGHTING & BACKGROUND TEMPLATE ONLY (REMOVE THE PLACEHOLDER PRODUCT) ===',
            '=== IMAGE 2: REAL CUSTOMER PRODUCT — COPY THIS EXACT PRODUCT, LABEL, TYPOGRAPHY, LOGO AND COLORS 1:1 ===',
          ];

    const result = await generateImageWithFailover({
      prompt,
      referenceImageDataUrls: [sceneDataUrl, subjectDataUrl],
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
