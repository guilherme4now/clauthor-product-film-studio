import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { getStudioFormatSpec } from '@/lib/studio/format-export';
import { canExportCleanAlbumImage } from '@/lib/studio/album-primary-action';
import { storageProvider } from '@/lib/ai/providers.server';
import { generateImageWithFailover } from '@/lib/ai/ai-failover.server';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { UNIVERSAL_PHOTOREALISM_DIRECTIVE } from '@/lib/influencer-photorealism-prompt';
import { resolveServerWorkspaceAccess } from '@/lib/auth/tester-access.server';
import { createServiceClient } from '@/lib/backend/clients.server';
import { BUILTIN_STUDIO_ALBUMS } from '@/lib/studio/albums-catalog';
import { verifyAlbumImage } from '@/lib/studio/album-image-quality.server';
import { adaptScenePromptForSubjectFirst } from '@/lib/studio/scene-direction';
import {
  MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE,
  MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE,
} from '@/lib/studio/biometric-fidelity-rule';
import {
  MAX_IMAGE_VARIATIONS,
  PRODUCT_COMMERCIAL_PHOTOREALISM_RULE,
  buildAlbumVisualContext,
  formatAlbumVisualContextForPrompt,
  type AlbumVisualContext,
} from '@/lib/studio/album-visual-context';
import {
  checkImageVariationAllowanceServer,
  isOwnedUserAlbumPath,
  recordAlbumImageVariationServer,
} from '@/lib/studio/user-albums.server';

const SERVER_BUILTIN_SCENE_PROMPTS = new Map<string, { swapPrompt: string; subjectType: string }>(
  BUILTIN_STUDIO_ALBUMS.flatMap((album) =>
    album.scenes.map((scene) => [scene.id, { swapPrompt: scene.swapPrompt, subjectType: scene.subjectType }]),
  ),
);

const visualContextSchema = z.object({
  albumId: z.string().max(160),
  albumTitle: z.string().max(200),
  theme: z.string().max(160),
  category: z.enum(['produto', 'mulher', 'homem', 'familia', 'bebe', 'pet']),
  productName: z.string().max(160),
  outputFormat: z.enum(['reels', 'stories', 'feed-4-5', 'feed-1-1']),
  aspectRatio: z.enum(['9:16', '4:5', '1:1']),
  scenario: z.string().max(500),
  colorPalette: z.string().max(500),
  lighting: z.object({
    temperature: z.string().max(300),
    direction: z.string().max(300),
    intensity: z.string().max(300),
    shadows: z.string().max(300),
  }),
  exposureAndContrast: z.string().max(400),
  reflections: z.string().max(400),
  perspectiveAndScale: z.string().max(400),
  framing: z.string().max(500),
  photographicStyle: z.string().max(400),
  productIdentityRules: z.string().max(600),
  consistencyRules: z.array(z.string().max(400)).max(12),
  avoidanceRules: z.array(z.string().max(400)).max(16),
});

const sceneSwapSchema = z.object({
  sceneId: z.string().max(180).optional(),
  sceneImageUrl: z.string().min(1),
  sceneStoragePath: z.string().max(400).optional(),
  sceneTitle: z.string().min(1).max(180),
  scenePrompt: z.string().max(2400).optional(),
  subjectCategory: z.enum(['produto', 'mulher', 'homem', 'familia', 'bebe', 'pet']),
  babyGender: z.enum(['auto', 'menina', 'menino']).optional(),
  subjectImageBase64: z.string().optional().default(''),
  subjectMimeType: z.string().min(3).max(60).optional().default('image/jpeg'),
  outputFormat: z.enum(['reels', 'stories', 'feed-4-5', 'feed-1-1']).optional(),
  customNote: z.string().max(300).optional(),
  originUrl: z.string().url(),
  confirmedCategoryOverride: z.boolean().optional(),
  skipPhotoValidation: z.boolean().optional(),
  /** Single-image regeneration & album consistency metadata */
  albumId: z.string().max(160).optional(),
  imageId: z.string().max(180).optional(),
  isRegeneration: z.boolean().optional(),
  regenerationFeedback: z.string().max(600).optional(),
  editedPrompt: z.string().max(2400).optional(),
  idempotencyKey: z.string().max(160).optional(),
  referenceStoragePath: z.string().max(400).optional(),
  visualContext: visualContextSchema.optional(),
});

const CATEGORY_DIRECTIVE: Record<'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet', string> = {
  produto:
    `PRODUCT REPLACEMENT & PROP CLEANUP: Replace ONLY the placeholder product in Image 1 with the EXACT customer product from Image 2. Keep Image 1's studio set, background, lighting, pedestal, and camera angle, while removing the old placeholder product and any unrelated secondary props. Preserve 100% of the customer product's exact shape, cap, colors, packaging, logo, label typography, material reflections, and true physical scale with realistic contact shadows. HUMAN SAFEGUARD (IF ANY PERSON APPEARS IN IMAGE 2): ${MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE}`,
  mulher:
    `${MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE} IMAGE ROLES: Image 1 is the REAL CUSTOMER WOMAN; Image 2 is ONLY the studio set, lighting, framing, and outfit reference — COMPLETELY ERASE the template woman’s face, nose, mouth, smile, eyes, eyebrows, eyelashes, hair, hands, weight, height, and body build from Image 2. ZERO glamourization, ZERO body slimming, ZERO model-face morphing. NEVER alter or replace secondary characters (Santa Claus, Grinch, elves, snowmen, pets).`,
  homem:
    `${MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE} IMAGE ROLES: Image 1 is the REAL CUSTOMER MAN; Image 2 is ONLY the studio set, lighting, framing, and outfit reference — COMPLETELY ERASE the template man’s face, nose, mouth, smile, eyes, eyebrows, eyelashes, beard, hair, hands, weight, height, and body build from Image 2. ZERO body slimming or model-face morphing. NEVER replace or merge his face onto Santa Claus, the Grinch, elves, snowmen, or any secondary character.`,
  familia:
    `${MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE} IMAGE ROLES: Image 1 is the REAL CUSTOMER FAMILY; Image 2 is ONLY the set, lighting, and festive styling reference. Reproduce every person from Image 1 with 100% facial, nose, mouth, smile, eyebrow, eyelash, hair, hand, weight, height, and body fidelity, naturally relit by Image 2’s studio lighting.`,
  bebe:
    `${MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE} BABY SPECIFICS: Image 1 is the REAL CUSTOMER BABY; Image 2 is ONLY the set, props, lighting, and festive styling reference — COMPLETELY ERASE the template baby from Image 2. Preserve the baby’s exact age/size/weight, chubby cheeks, tiny hands, nose, mouth, eye color, eyebrows, eyelashes, smile/teeth, exact warm skin tone, and EXACT hair (length, curl pattern, volume — NEVER shorten curly/afro hair).`,
  pet:
    'ABSOLUTE 1:1 PET IDENTITY, SIZE & RELIGHTING LOCK: Image 1 is the REAL CUSTOMER PET (dog or cat). Image 2 is ONLY the set, lighting, and festive prop reference — COMPLETELY ERASE the template pet from Image 2. Reproduce 100% of the exact pet from Image 1: exact species, breed, coat colors, fur length/texture, facial markings, exact eye color & shape, ear shape, snout/whiskers, paws, real body weight/size/build (porte físico), and authentic expression. Relight its fur and eyes naturally with Image 2’s studio lighting and shadows.',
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

/** In-flight regeneration/idempotency lock preventing duplicate clicks from double-charging or double-counting variations. */
const inFlightSwapLocks = new Set<string>();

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
    const lockKeys: string[] = [];
    if (data.isRegeneration && data.albumId && (data.imageId || data.sceneId)) {
      lockKeys.push(`regen:${context.userId}:${data.albumId}:${data.imageId || data.sceneId}`);
    }
    if (data.idempotencyKey) {
      lockKeys.push(`idem:${context.userId}:${data.idempotencyKey}`);
    }
    for (const key of lockKeys) {
      if (inFlightSwapLocks.has(key)) {
        return {
          ok: false as const,
          code: 'duplicate_request' as const,
          notConfigured: false,
          message: 'Esta imagem já está sendo regenerada. Aguarde a conclusão para evitar cobrança duplicada.',
        };
      }
    }
    for (const key of lockKeys) inFlightSwapLocks.add(key);

    try {
      // 1. Backend validation of the 2-variation limit BEFORE touching credits or AI
      let persistedAlbumReferencePath: string | undefined = data.referenceStoragePath;
      let persistedVisualContext: AlbumVisualContext | undefined = data.visualContext;
      let persistedOriginalPrompt: string | undefined;
      let nextVariationNumber: number | undefined;

      if (data.isRegeneration && (!data.albumId || !data.imageId)) {
        return { ok: false as const, code: 'album_not_saved' as const, notConfigured: false, message: 'Salve o álbum antes de editar uma foto.' };
      }
      if (data.isRegeneration && data.albumId && data.imageId) {
        const allowance = await checkImageVariationAllowanceServer(
          context.userId,
          data.albumId,
          data.imageId || data.sceneId!,
        );
        if (!allowance.allowed) {
          return {
            ok: false as const,
            code: 'variation_limit_reached' as const,
            notConfigured: false,
            variationCount: allowance.variationCount,
            message: allowance.message,
          };
        }
        if (!allowance.album || !allowance.image || allowance.image.id !== data.imageId || allowance.image.watermarked) {
          return { ok: false as const, code: 'album_not_saved' as const, notConfigured: false, message: 'Abra uma foto paga do álbum salvo para editar.' };
        }
        nextVariationNumber = allowance.nextVariationNumber;
        // The saved album is authoritative, not a reference from a different album in the browser.
        persistedAlbumReferencePath = allowance.album.referencePath;
        persistedVisualContext = allowance.album.visualContext ?? data.visualContext;
        if (allowance.image?.originalPrompt) {
          persistedOriginalPrompt = allowance.image.originalPrompt;
        }
      }

      // 2. Resolve customer product/subject photo (either sent directly or loaded from owner-scoped saved album storage)
      let subjectDataUrl = '';
      if (!data.isRegeneration && data.subjectImageBase64 && data.subjectImageBase64.trim().length >= 20) {
        const subjectMime = normalizeImageMime(data.subjectMimeType, 'subject');
        subjectDataUrl = data.subjectImageBase64.startsWith('data:image/')
          ? data.subjectImageBase64
          : `data:${subjectMime};base64,${data.subjectImageBase64}`;
      } else if (isOwnedUserAlbumPath(context.userId, persistedAlbumReferencePath)) {
        try {
          const storedRef = await storageProvider.downloadBinary(persistedAlbumReferencePath);
          if (storedRef && storedRef.bytes.byteLength > 0 && storedRef.bytes.byteLength <= 10 * 1024 * 1024) {
            const refMime = normalizeImageMime(storedRef.contentType, persistedAlbumReferencePath);
            const ab = storedRef.bytes.buffer.slice(
              storedRef.bytes.byteOffset,
              storedRef.bytes.byteOffset + storedRef.bytes.byteLength,
            ) as ArrayBuffer;
            subjectDataUrl = `data:${refMime};base64,${arrayBufferToBase64(ab)}`;
          }
        } catch {
          // handled below
        }
      }

      if (!subjectDataUrl) {
        return {
          ok: false as const,
          code: 'missing_reference' as const,
          notConfigured: false,
          message: 'Foto de referência do produto não encontrada para este álbum. Envie a foto novamente para regenerar.',
        };
      }

      const serverSceneMetaEarly = data.sceneId ? SERVER_BUILTIN_SCENE_PROMPTS.get(data.sceneId) : undefined;
      const validCategoriesEarly = ['produto', 'mulher', 'homem', 'familia', 'bebe', 'pet'] as const;
      const targetCategoryForValidation =
        serverSceneMetaEarly?.subjectType &&
        (validCategoriesEarly as readonly string[]).includes(serverSceneMetaEarly.subjectType)
          ? (serverSceneMetaEarly.subjectType as (typeof validCategoriesEarly)[number])
          : data.subjectCategory;

      if (!data.skipPhotoValidation && !data.isRegeneration) {
        const { classifyAndValidateStudioPhoto } = await import(
          '@/lib/studio/photo-validation.functions'
        );
        const validation = await classifyAndValidateStudioPhoto({
          imageDataUrl: subjectDataUrl,
          targetCategory: targetCategoryForValidation,
          rateKey: context.userId,
        });
        if (validation.status === 'blocked') {
          return {
            ok: false as const,
            code: 'incompatible_photo' as const,
            notConfigured: false,
            message: `${validation.message} ${validation.suggestion ?? ''}`.trim(),
          };
        }
        if (validation.status === 'needs_confirmation' && !data.confirmedCategoryOverride) {
          return {
            ok: false as const,
            code: 'photo_needs_confirmation' as const,
            notConfigured: false,
            message: `${validation.message} ${validation.suggestion ?? ''}`.trim(),
          };
        }
      }

      // 3. Reserve 1 photo credit (50,000 tokens) — automatically refunded on any failure
      const quota = await acquireAiQuota(context.userId, 'scene_swap');
      if (!quota.ok) {
        return {
          ok: false as const,
          code: quota.code === 'quota_exceeded' ? ('payment_required' as const) : quota.code === 'rate_limited' ? ('rate_limited' as const) : ('quota_unavailable' as const),
          notConfigured: false,
          retrySafe: quota.code === 'rate_limited' || quota.retrySafe === true,
          message: quota.message,
        };
      }

      let settled = false;
      let releaseAttempted = false;
      const releaseSceneReservation = async (): Promise<boolean> => {
        releaseAttempted = true;
        const released = await releaseAiQuota(quota.reservation);
        if (released) {
          try {
            await createServiceClient().from('audit_logs').insert({
              user_id: context.userId,
              event_type: 'studio_photo_refunded',
              metadata: {
                detail: `Estorno automático (${data.sceneTitle}) · +1 crédito devolvido`,
                sceneTitle: data.sceneTitle,
                category: data.subjectCategory,
                albumId: data.albumId,
                imageId: data.imageId,
                isRegeneration: Boolean(data.isRegeneration),
              },
            });
          } catch {
            // non-blocking refund audit log
          }
        }
        return released;
      };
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
            } catch {
              return {
                ok: false as const,
                notConfigured: false,
                refundConfirmed: await releaseSceneReservation(),
                message: 'Não foi possível carregar o cenário salvo.',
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
              refundConfirmed: await releaseSceneReservation(),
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
            } catch {
              return {
                ok: false as const,
                notConfigured: false,
                refundConfirmed: await releaseSceneReservation(),
                message: 'Não foi possível carregar a imagem base do cenário.',
              };
            }
          }
        }

        const targetFormat = data.outputFormat ?? 'feed-4-5';
        const formatSpec = getStudioFormatSpec(targetFormat);
        const aspectRatio = FORMAT_TO_ASPECT[targetFormat];

        const claimsEmail = typeof context.claims?.email === 'string' ? context.claims.email : null;
        const workspaceAccess = await resolveServerWorkspaceAccess(context.userId, claimsEmail).catch(() => null);
        const privileged = Boolean(quota.reservation.bypassed || workspaceAccess?.isAdmin || workspaceAccess?.isDemoTester);
        let hasCleanImageAccess = privileged;
        if (!privileged) {
          const admin = createServiceClient();
          const [profile, activeSub, reservation] = await Promise.all([
            admin.from('company_profiles').select('subscription_status, tokens_limit').eq('id', context.userId).maybeSingle(),
            admin.from('user_squad_subscriptions').select('id').eq('user_id', context.userId).eq('status', 'active').limit(1).maybeSingle(),
            admin.from('billing_ai_reservations').select('preview_allowance').eq('id', quota.reservation.reservationId!).eq('profile_id', context.userId).maybeSingle(),
          ]);
          // Never mark a free image as paid if the reservation or entitlement cannot be read.
          // The enclosing finally releases the reservation on failure.
          if (profile.error || activeSub.error || reservation.error || !profile.data || !reservation.data) {
            return { ok: false as const, code: 'quota_unavailable' as const, notConfigured: false, refundConfirmed: await releaseSceneReservation(), message: 'Não foi possível validar o acesso à imagem. Atualize o saldo e tente novamente.' };
          }
          hasCleanImageAccess = canExportCleanAlbumImage({
            privileged,
            temporaryPreviewAllowance: Number(reservation.data.preview_allowance ?? 0),
            subscriptionStatus: profile.data.subscription_status,
            activeSubscription: Boolean(activeSub.data),
            tokensLimit: Number(profile.data.tokens_limit ?? 0),
          });
        }

        if (data.isRegeneration && !hasCleanImageAccess) {
          const refundConfirmed = await releaseSceneReservation();
          return {ok:false as const,code:'variation_requires_credit' as const,notConfigured:false,refundConfirmed,retrySafe:refundConfirmed || quota.reservation.bypassed,message:'Você precisa de um crédito pago para editar esta foto.'};
        }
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

        const baseScenePrompt =
          serverSceneMeta?.swapPrompt ||
          persistedOriginalPrompt ||
          data.scenePrompt?.trim() ||
          `Place the exact subject from Image 2 into the studio scene and lighting of "${data.sceneTitle}" from Image 1.`;

        const editedScenePrompt = data.editedPrompt?.trim();
        const rawScenePrompt = editedScenePrompt || baseScenePrompt;

        const isBabyScene = effectiveCategory === 'bebe';
        const isSubjectFirst = effectiveCategory !== 'produto';

        const resolvedScenePrompt = isSubjectFirst
          ? adaptScenePromptForSubjectFirst(rawScenePrompt, effectiveCategory)
          : rawScenePrompt;

        const resolvedVisualContext: AlbumVisualContext =
          persistedVisualContext ??
          buildAlbumVisualContext({
            albumId: data.albumId || 'studio-album',
            albumTitle: data.sceneTitle,
            theme: effectiveCategory === 'pet' ? 'Pets' : 'Natal',
            category: effectiveCategory,
            outputFormat: targetFormat,
            customNote: data.customNote,
          });

        const babyGenderDirective = isBabyScene
          ? data.babyGender === 'menino'
            ? 'STRICT BABY BOY ADAPTATION: The baby in Image 1 is a BABY BOY. Completely remove any hair bows, headbands, frills or dresses from Image 2 and dress the baby boy in a charming matching Christmas baby boy outfit (such as a red/cream knit romper, velvet overalls or festive collared shirt/suspenders and optional Santa beanie), while keeping 100% of the baby boy’s real face, eyes, eyebrows, eyelashes, nose, mouth, hands, weight, and hair from Image 1.'
            : data.babyGender === 'menina'
              ? 'STRICT BABY GIRL ADAPTATION: The baby in Image 1 is a BABY GIRL. Style the baby girl naturally in a charming festive Christmas outfit while keeping 100% of the baby girl’s real face, eyes, eyebrows, eyelashes, nose, mouth, hands, weight, and hair from Image 1.'
              : 'STRICT BABY GENDER RESPECT: Detect the real gender of the baby in Image 1 and strictly adapt the holiday outfit, headwear and accessories from Image 2 to match that baby’s gender while keeping 100% of the baby’s real face, eyes, eyebrows, eyelashes, nose, mouth, hands, weight, and hair from Image 1.'
          : '';

        const photorealismBlock =
          effectiveCategory === 'produto'
            ? PRODUCT_COMMERCIAL_PHOTOREALISM_RULE
            : effectiveCategory === 'pet'
              ? 'Photorealistic animal photography, natural coat or bare skin texture, accurate animal anatomy, real contact shadows and natural lighting.'
              : UNIVERSAL_PHOTOREALISM_DIRECTIVE;

        const prompt = [
          effectiveCategory === 'produto'
            ? 'You are a world-class commercial product photographer and studio lighting director.'
            : 'You are a world-class editorial portrait photographer, studio lighting director, and forensic biometric identity specialist.',
          formatAlbumVisualContextForPrompt(resolvedVisualContext),
          effectiveCategory === 'pet'
            ? 'PRIMARY SUBJECT (IMAGE 1): Reproduce the actual customer animal, including hairlessness if present. Never invent fur, replace the breed, or copy the animal from the template.'
            : isSubjectFirst
            ? `PRIMARY SUBJECT (IMAGE 1 — ABSOLUTE SOURCE OF TRUTH): The REAL customer shown in Image 1. Reproduce 100% of their exact face, facial traits, nose, mouth, lips, natural smile/teeth, eyes & iris color, eyebrows, eyelashes, hair/beard, hands & fingers, real body WEIGHT (peso), real HEIGHT (altura), and full BODY silhouette from Image 1 with ZERO beautification and ZERO slimming.`
            : `SCENE TEMPLATE (IMAGE 1): "${data.sceneTitle}". Keep its studio set, lighting, and camera angle, removing the old placeholder product.`,
          effectiveCategory === 'pet'
            ? 'IMAGE 2: set, lighting and accessories only. Remove the entire template animal, even if it looks similar to the reference.'
            : isSubjectFirst
            ? `TARGET STUDIO SET & LIGHTING (IMAGE 2 — SET & OUTFIT REFERENCE ONLY): "${data.sceneTitle}". Completely ERASE the template person/pet (their face, hair, hands, skinny body, weight, height, and pose silhouette) from Image 2. Borrow ONLY the studio set, props, lighting direction, color grading, and outfit design, tailored naturally onto Image 1’s real body.`
            : `REAL CUSTOMER PRODUCT (IMAGE 2): Copy this exact product 1:1 into Image 1 preserving shape, proportions, label, typography, logo, and colors.`,
          CATEGORY_DIRECTIVE[effectiveCategory],
          `Scene art direction: ${resolvedScenePrompt}`,
          data.regenerationFeedback?.trim()
            ? `TARGETED SINGLE-IMAGE CORRECTION (apply ONLY the requested adjustment while preserving 100% product/subject identity and the exact album global visual context): ${data.regenerationFeedback.trim()}`
            : '',
          babyGenderDirective,
          effectiveCategory === 'pet' ? 'Match the animal’s coat or skin, eyes, and shadows to the actual scene lighting without altering its anatomy.' : MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE,
          photorealismBlock,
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
          strictGoogleNanoBanana: true,
          previewFastMode: !hasCleanImageAccess,
        });

        if (result.ok) {
          const quality = verifyAlbumImage({
            customer: subjectDataUrl,
            template: sceneDataUrl,
            output: result.imageDataUrl,
            category: effectiveCategory,
          });
          if (quality !== 'pass') {
            const refundConfirmed = await releaseSceneReservation();
            const retrySafe = refundConfirmed || quota.reservation.bypassed;
            return {
              ok: false as const,
              code: 'image_quality_failed' as const,
              notConfigured: false,
              refundConfirmed,
              retrySafe,
              message: retrySafe
                ? 'A imagem retornada não foi transformada corretamente. Nenhum crédito foi consumido. Tente novamente.'
                : 'Não foi possível confirmar a devolução do crédito. Atualize o saldo antes de tentar novamente.',
            };
          }
          // Persist the result before finalizing its credit. Failed storage must never be reported as success.
          // Persist single-image variation atomically on the server so variationCount & history survive reload
          let recordedVariation:
            | {
                variationCount: number;
                newVersionId?: string;
                newVersionImageUrl?: string;
                newVersionStoragePath?: string;
                updatedAlbum: import('@/lib/studio/user-albums').UserAlbumRecord;
              }
            | undefined;

          if (data.isRegeneration && data.albumId && data.imageId) {
            const recorded = await recordAlbumImageVariationServer(context.userId, {
              albumId: data.albumId,
              imageId: data.imageId,
              sceneId: data.sceneId,
              newImageDataUrl: result.imageDataUrl,
              originalPrompt: persistedOriginalPrompt || baseScenePrompt,
              editedPrompt: editedScenePrompt || undefined,
              feedback: data.regenerationFeedback?.trim() || undefined,
              finalPrompt: prompt,
              activateImmediately: false,
              creditsCharged: 1,
            });
            if (!recorded.ok) {
              const refundConfirmed = await releaseSceneReservation();
              return { ok: false as const, code: 'variation_save_failed' as const, notConfigured: false, refundConfirmed,
                retrySafe: refundConfirmed || quota.reservation.bypassed,
                message: refundConfirmed || quota.reservation.bypassed ? 'Não foi possível salvar a nova versão. A foto anterior foi preservada.' : 'Não foi possível confirmar a devolução do crédito. Confira o saldo antes de repetir.' };
            }
            if (recorded.ok) {
              recordedVariation = {
                variationCount: recorded.variationCount,
                newVersionId: recorded.newVersion.id,
                newVersionImageUrl: recorded.newVersion.imageUrl ?? result.imageDataUrl,
                newVersionStoragePath: recorded.newVersion.storagePath,
                updatedAlbum: recorded.album,
              };
            }
          }

          settled = true;
          await settleAiQuota(quota.reservation);

          try {
            const adminLog = createServiceClient();
            const varTag =
              data.isRegeneration && (recordedVariation?.variationCount ?? nextVariationNumber)
                ? ` · Variação ${recordedVariation?.variationCount ?? nextVariationNumber} de ${MAX_IMAGE_VARIATIONS}`
                : '';
            await adminLog.from('audit_logs').insert({
              user_id: context.userId,
              event_type: 'studio_photo_generated',
              metadata: {
                detail: `${data.sceneTitle} (${effectiveCategory})${varTag} · -1 crédito de foto`,
                sceneTitle: data.sceneTitle,
                category: effectiveCategory,
                albumId: data.albumId,
                imageId: data.imageId,
                isRegeneration: Boolean(data.isRegeneration),
                variationNumber: recordedVariation?.variationCount ?? nextVariationNumber,
                watermarked: !hasCleanImageAccess,
                tokens: 50_000,
              },
            });
          } catch {
            // non-blocking history log
          }

          return {
            ok: true as const,
            imageDataUrl: result.imageDataUrl,
            format: formatSpec.id,
            watermarked: !hasCleanImageAccess,
            appliedPrompt: prompt,
            variationCount: recordedVariation?.variationCount,
            newVersionId: recordedVariation?.newVersionId,
            newVersionStoragePath: recordedVariation?.newVersionStoragePath,
            updatedAlbum: recordedVariation?.updatedAlbum,
          };
        }

        const { pushAdminNotification } = await import('@/lib/admin/admin-notifications.server');
        void pushAdminNotification({
          category: result.code === 'payment_required' ? 'api_failure' : 'generation_error',
          severity: 'error',
          userId: context.userId,
          userEmail: claimsEmail ?? undefined,
          feature: `Estúdio (${data.sceneTitle})`,
          message: result.error,
          errorCode: result.code,
        });

        const refundConfirmed = await releaseSceneReservation();
        const retrySafe = refundConfirmed || quota.reservation.bypassed;
        return {
          ok: false as const,
          code: result.code === 'payment_required' ? ('provider_unavailable' as const) : result.code,
          notConfigured: false,
          refundConfirmed,
          retrySafe,
          message: retrySafe
            ? result.error
            : 'Não foi possível confirmar a devolução do crédito. Atualize o saldo antes de tentar novamente.',
        };
      } finally {
        if (!settled && !releaseAttempted) await releaseSceneReservation();
      }
    } finally {
      for (const key of lockKeys) inFlightSwapLocks.delete(key);
    }
  });
