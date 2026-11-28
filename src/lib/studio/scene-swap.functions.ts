import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';

const sceneSwapSchema = z.object({
  sceneImageUrl: z.string().min(1),
  sceneTitle: z.string().min(1).max(180),
  scenePrompt: z.string().min(1).max(500),
  subjectCategory: z.enum(['produto', 'familia', 'bebe', 'pet']),
  subjectImageBase64: z.string().min(20),
  subjectMimeType: z.string().min(3).max(60),
  customNote: z.string().max(300).optional(),
  originUrl: z.string().url(),
});

async function loadGeminiKey(): Promise<string | null> {
  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey) return envKey;
  const admin = createServiceClient();
  const { data } = await admin
    .from('api_keys_config')
    .select('config_data')
    .eq('id', 'google_gemini')
    .maybeSingle();
  const cfg = (data?.config_data ?? {}) as Record<string, unknown>;
  const dbKey = typeof cfg.api_key === 'string' ? cfg.api_key.trim() : '';
  return dbKey || null;
}

const CATEGORY_DIRECTIVE: Record<'produto' | 'familia' | 'bebe' | 'pet', string> = {
  produto: 'Replace ONLY the featured product in Image 1 with the exact product from Image 2, preserving its label, shape, colors and proportions.',
  familia: 'Place the exact people/family from Image 2 naturally into the scene of Image 1, preserving facial identity, expressions, lighting and composition.',
  bebe: 'Place the exact baby from Image 2 gently and naturally into the scene of Image 1, preserving facial features, lighting and soft studio aesthetics.',
  pet: 'Place the exact dog/pet from Image 2 naturally into the scene of Image 1, preserving fur markings, proportions, lighting and shadows.',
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

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export const generateSceneSwap = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => sceneSwapSchema.parse(input))
  .handler(async ({ data }) => {
    const apiKey = await loadGeminiKey();
    if (!apiKey) {
      return {
        ok: false as const,
        notConfigured: true,
        message: 'Configure a chave do Google Gemini em Admin → APIs para ativar a geração de imagens com troca de cenário.',
      };
    }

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

    let sceneBase64 = '';
    let sceneMime = 'image/webp';
    try {
      const sceneResp = await fetch(resolvedSceneUrl, { signal: AbortSignal.timeout(10000) });
      const rawContentType = sceneResp.headers.get('content-type') || '';
      if (!sceneResp.ok || !rawContentType.toLowerCase().startsWith('image/')) {
        throw new Error(`Cenário retornou ${sceneResp.status} (${rawContentType || 'sem imagem'})`);
      }
      sceneMime = normalizeImageMime(rawContentType, resolvedSceneUrl);
      const ab = await sceneResp.arrayBuffer();
      if (ab.byteLength > 10 * 1024 * 1024) {
        throw new Error('Imagem do cenário excede 10 MB.');
      }
      sceneBase64 = arrayBufferToBase64(ab);
    } catch (err) {
      return {
        ok: false as const,
        notConfigured: false,
        message: `Não foi possível carregar a imagem base do cenário (${err instanceof Error ? err.message : 'erro'}).`,
      };
    }

    const subjectMime = normalizeImageMime(data.subjectMimeType, 'subject');
    const prompt = [
      `You are the Clauthor Seasonal Creation Team (Art Director + Studio Lighting + Visual Preservation).`,
      `Image 1 is the target campaign scene: "${data.sceneTitle}" (${data.scenePrompt}).`,
      `Image 2 is the user's real subject photo.`,
      `Keep the exact background, design structure, props, lighting, color grading and framing of Image 1.`,
      CATEGORY_DIRECTIVE[data.subjectCategory],
      data.customNote?.trim() ? `Extra user instruction: ${data.customNote.trim()}` : '',
      `Output a photorealistic, high-end commercial campaign image.`,
    ]
      .filter(Boolean)
      .join('\n');

    const models = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'];
    let lastError = '';

    for (const model of models) {
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    { text: prompt },
                    { inlineData: { mimeType: sceneMime, data: sceneBase64 } },
                    { inlineData: { mimeType: subjectMime, data: data.subjectImageBase64 } },
                  ],
                },
              ],
              generationConfig: {
                responseModalities: ['IMAGE', 'TEXT'],
              },
            }),
            signal: AbortSignal.timeout(45000),
          },
        );

        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          let detail = errText.slice(0, 180);
          try {
            const parsed = JSON.parse(errText) as { error?: { message?: string } };
            if (parsed.error?.message) detail = parsed.error.message;
          } catch {
            // keep raw slice
          }
          lastError = `${model} (${resp.status}): ${detail}`;
          if (resp.status === 404 || resp.status === 400) continue;
          break;
        }

        const payload = (await resp.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                text?: string;
                inlineData?: { mimeType?: string; data?: string };
              }>;
            };
          }>;
        };

        const parts = payload.candidates?.[0]?.content?.parts ?? [];
        const imagePart = parts.find((p) => p.inlineData?.data);
        if (imagePart?.inlineData?.data) {
          const outMime = imagePart.inlineData.mimeType || 'image/png';
          return {
            ok: true as const,
            imageDataUrl: `data:${outMime};base64,${imagePart.inlineData.data}`,
          };
        }
        lastError = `${model}: o modelo não retornou imagem nesta tentativa.`;
      } catch {
        lastError = `${model}: tempo limite excedido.`;
      }
    }

    return {
      ok: false as const,
      notConfigured: false,
      message: `Erro ao gerar cena: ${lastError || 'tente novamente com outra foto.'}`,
    };
  });
