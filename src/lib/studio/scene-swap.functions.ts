import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { GatewayError, PaymentRequiredError, RateLimitError, generateImage } from '@lovable.dev/ai-gateway';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { getStudioFormatSpec } from '@/lib/studio/format-export';
import { storageProvider } from '@/lib/ai/providers.server';

const sceneSwapSchema = z.object({
  sceneImageUrl: z.string().min(1),
  sceneStoragePath: z.string().max(400).optional(),
  sceneTitle: z.string().min(1).max(180),
  scenePrompt: z.string().min(1).max(2400),
  subjectCategory: z.enum(['produto', 'familia', 'bebe', 'pet']),
  subjectImageBase64: z.string().min(20),
  subjectMimeType: z.string().min(3).max(60),
  outputFormat: z.enum(['reels', 'stories', 'feed-4-5', 'feed-1-1']).optional(),
  customNote: z.string().max(300).optional(),
  originUrl: z.string().url(),
});

const CATEGORY_DIRECTIVE: Record<'produto' | 'familia' | 'bebe' | 'pet', string> = {
  produto:
    'Replace ONLY the featured product in Image 1 with the EXACT product from Image 2, preserving its label, typography, logo, shape, colors, cap/packaging and proportions faithfully.',
  familia:
    'Place the exact people/family from Image 2 naturally into the scene of Image 1, preserving facial identity, expressions, lighting and composition.',
  bebe: 'Place the exact baby from Image 2 gently and naturally into the scene of Image 1, preserving facial features, lighting and soft studio aesthetics.',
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

const IMAGE_MODELS = [
  'google/gemini-3-pro-image',
  'google/gemini-3.1-flash-lite-image',
  'google/gemini-2.5-flash-image',
] as const;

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
  .handler(async ({ data }) => {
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

    const prompt = [
      'You are the Clauthor Studio Creation Team (Art Director + Studio Lighting + Identity Preservation).',
      `Image 1 is the target reference scene: "${data.sceneTitle}".`,
      `Scene art direction & swap instructions: ${data.scenePrompt}`,
      'Image 2 is the customer’s real uploaded photo.',
      'Keep the art direction, atmosphere, props, lighting, shadows, reflections and studio elegance of Image 1.',
      CATEGORY_DIRECTIVE[data.subjectCategory],
      `CRITICAL ASPECT RATIO REQUIREMENT: Output MUST be natively framed in ${aspectRatio} (${formatSpec.label}, ${formatSpec.width}x${formatSpec.height}). Extend or recompose the background/foreground naturally to fill the full ${aspectRatio} frame edge-to-edge without black bars, borders, or letterbox padding. ${formatSpec.promptDirective}`,
      data.customNote?.trim() ? `Extra client instruction: ${data.customNote.trim()}` : '',
      'Do NOT add watermarks, placeholder text, or invented text overlays. Deliver a photorealistic luxury studio artwork.',
    ]
      .filter(Boolean)
      .join('\n');

    let lastError = '';

    for (const model of IMAGE_MODELS) {
      try {
        const res =
          model === 'google/gemini-2.5-flash-image'
            ? await generateImage({
                model,
                messages: [
                  {
                    role: 'user',
                    content: [
                      { type: 'text', text: prompt },
                      { type: 'image_url', image_url: { url: sceneDataUrl } },
                      { type: 'image_url', image_url: { url: subjectDataUrl } },
                    ],
                  },
                ],
                modalities: ['image', 'text'],
                image_config: { aspect_ratio: aspectRatio },
              })
            : await generateImage({
                model,
                messages: [
                  {
                    role: 'user',
                    content: [
                      { type: 'text', text: prompt },
                      { type: 'image_url', image_url: { url: sceneDataUrl } },
                      { type: 'image_url', image_url: { url: subjectDataUrl } },
                    ],
                  },
                ],
                modalities: ['image', 'text'],
                image_config: { aspect_ratio: aspectRatio, image_size: '1K' },
              });

        const first = res.data?.[0];
        const imageDataUrl = first?.b64_json ? `data:image/png;base64,${first.b64_json}` : first?.url;
        if (imageDataUrl) {
          return {
            ok: true as const,
            imageDataUrl,
            format: formatSpec.id,
          };
        }
        lastError = `${model}: o modelo não retornou imagem nesta tentativa.`;
      } catch (error) {
        if (error instanceof RateLimitError) {
          return {
            ok: false as const,
            code: 'rate_limited' as const,
            notConfigured: false,
            message: 'Muitas imagens ao mesmo tempo. Aguarde alguns segundos e tente novamente.',
          };
        }
        if (error instanceof PaymentRequiredError) {
          return {
            ok: false as const,
            code: 'payment_required' as const,
            notConfigured: false,
            message:
              'Os créditos de IA do Lovable AI Gateway acabaram neste workspace. Recarregue seu saldo de AI/Cloud no painel do Lovable para voltar a gerar imagens e vídeos.',
          };
        }
        if (error instanceof GatewayError) {
          console.error('[scene-swap]', model, error.code, error.httpStatus, error.ids);
          lastError = `${model}: ${error.message}`;
        } else {
          console.error('[scene-swap]', model, error);
          lastError = error instanceof Error ? error.message : 'erro inesperado';
        }
      }
    }

    return {
      ok: false as const,
      code: 'error' as const,
      notConfigured: false,
      message: `Não foi possível gerar esta cena agora (${lastError || 'tente novamente'}).`,
    };
  });
