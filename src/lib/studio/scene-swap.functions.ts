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
    'CROSS-CATEGORY PRODUCT REPLACEMENT & PROP CLEANUP: Replace the placeholder product in the Scene Template with the EXACT product from the Customer Photo. Keep the studio set, background, lighting, pedestal, snow, ornaments, pine branches, ribbons, and camera angle from the Scene Template, BUT COMPLETELY REMOVE the old placeholder product AND any niche-specific secondary props that do not belong to the customer’s product. Preserve 100% of the customer product’s exact label, typography, logo, shape, colors, packaging, material reflections, and true physical scale with realistic contact shadows.',
  mulher:
    'ABSOLUTE 1:1 IDENTITY, BIOTIPO & RELIGHTING LOCK (HIGHEST PRIORITY): Image 1 is the REAL CUSTOMER WOMAN. Image 2 is ONLY the set, lighting, framing, and outfit reference — COMPLETELY ERASE the template woman’s face, head shape, age, skin tone, hair, AND body build from Image 2. Reproduce the EXACT woman from Image 1 with 100% biometric fidelity: identical eye shape, eyelids, eyebrows, nose bridge/tip, cheekbones, lips, smile, jawline, age, skin tone, natural skin pores/microdetail, and exact hair length, texture, color, and volume. BIOTIPO & PROPORTIONS: Strictly preserve her real body build (biotipo), neck width, shoulder frame, torso fullness, weight, and natural head-to-body ratio from Image 1 — tailor and refit Image 2’s outfit naturally onto HER real body instead of pasting her head onto a different body. RELIGHTING & CLOSE-UP FIDELITY: Relight her face, hair, and skin naturally with the exact key light direction, warm/cool color temperature, soft studio shadows, rim light, and catchlights of Image 2 so she belongs 100% inside the photograph with zero pasted-on look. NEVER alter or replace secondary characters (Santa Claus, Grinch, elves, snowmen).',
  homem:
    'ABSOLUTE 1:1 IDENTITY, BIOTIPO & RELIGHTING LOCK (HIGHEST PRIORITY): Image 1 is the REAL CUSTOMER MAN. Image 2 is ONLY the set, lighting, framing, and outfit reference — COMPLETELY ERASE the template man’s face, skull shape, jawline, age, skin tone, hair, beard, AND body build from Image 2. Reproduce the EXACT man from Image 1 with 100% biometric fidelity: identical eye shape, eyelids, eyebrows, nose structure, cheekbones, ears, jawline, chin, beard/stubble density & shape (or clean-shaven if clean-shaven in Image 1), age, skin tone, natural skin pores/microdetail, hairline, and exact hair length/texture/color. BIOTIPO & PROPORTIONS: Strictly preserve his real body build (biotipo), neck thickness, shoulder width, chest/torso build, weight, and natural head-to-body scale from Image 1 — tailor and refit Image 2’s wardrobe naturally onto HIS real body instead of squeezing his head onto the template model’s body. RELIGHTING & CLOSE-UP FIDELITY: Relight his face, beard, hair, and skin seamlessly with the exact directional key light, soft fill shadows, specular highlights, rim light, and color grading of Image 2 so even in tight close-ups every pore, eye catchlight, hair strand, and shadow looks captured on an 85mm full-frame lens on set. NEVER replace or merge his face onto Santa Claus, the Grinch, elves, snowmen, or any secondary character.',
  familia:
    'ABSOLUTE 1:1 FAMILY IDENTITY, BIOTIPO & RELIGHTING LOCK: Image 1 is the REAL CUSTOMER FAMILY. Image 2 is ONLY the set, lighting, and festive styling reference. Completely erase the template faces and builds from Image 2 and reproduce every person from Image 1 with 100% biometric fidelity (exact faces, ages, skin tones, hair, and real body proportions), naturally relit by Image 2’s studio lighting.',
  bebe:
    'ABSOLUTE 1:1 BABY IDENTITY, HAIR & RELIGHTING LOCK (HIGHEST PRIORITY): Image 1 is the REAL CUSTOMER BABY. Image 2 is ONLY the set, props, lighting, and festive styling reference — COMPLETELY ERASE the template baby’s face, head shape, skin tone, and hair from Image 2. Reproduce the EXACT baby from Image 1 with 100% fidelity: exact eye shape, bright dark eyes, eyelashes, eyebrows, nose, chubby cheeks, mouth/smile, exact warm skin tone, age/size, and EXACT hair (length, curl pattern, volume — NEVER shorten curly/afro hair). Relight the baby naturally with Image 2’s soft warm studio lighting and realistic shadows.',
  pet:
    'ABSOLUTE 1:1 PET IDENTITY & RELIGHTING LOCK: Image 1 is the REAL CUSTOMER PET (dog or cat). Image 2 is ONLY the set, lighting, and festive prop reference — COMPLETELY ERASE the template pet from Image 2. Reproduce 100% of the exact pet from Image 1: exact species, breed, coat colors, fur length/texture, facial markings, eyes, ear shape, snout/whiskers, body size/build, and expression. Relight its fur and eyes naturally with Image 2’s studio lighting and shadows.',
};

/**
 * Built-in catalog swapPrompts were authored referencing "Image 1" as the scene template
 * and "Image 2" as the customer photo. When we pass the Customer Photo FIRST (Image 1)
 * for people/pets so Gemini anchors biometric identity & biotipo first, we cleanly remap
 * those references so there is zero contradiction in the prompt.
 */
function adaptScenePromptForSubjectFirst(rawPrompt: string): string {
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
      'LIGHTING, SKIN & CLOSE-UP INTEGRATION: Match directional key light, soft fill shadows, warm/cool color bounce, and specular highlights from the studio set onto the subject’s skin, hair, eyes, and clothing so the photo looks genuinely shot on set with an 85mm f/2.0 full-frame lens (crisp eye catchlights, natural skin pores, realistic hair/beard strands, zero pasted-on cut-out edges, zero plastic/AI smoothing).',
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
