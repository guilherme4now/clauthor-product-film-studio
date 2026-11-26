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

    let sceneBase64 = '';
    let sceneMime = 'image/webp';
    try {
      const sceneResp = await fetch(resolvedSceneUrl, { signal: AbortSignal.timeout(10000) });
      if (!sceneResp.ok) throw new Error('Scene image unavailable');
      sceneMime = sceneResp.headers.get('content-type') || 'image/webp';
      const buf = Buffer.from(await sceneResp.arrayBuffer());
      sceneBase64 = buf.toString('base64');
    } catch {
      return {
        ok: false as const,
        notConfigured: false,
        message: 'Não foi possível carregar a imagem base do cenário para composição.',
      };
    }

    const prompt = [
      `You are the ClAuthor Seasonal Creation Team (Art Director + Studio Lighting + Visual Preservation).`,
      `Image 1 is the target campaign scene: "${data.sceneTitle}" (${data.scenePrompt}).`,
      `Image 2 is the user's real subject photo.`,
      `Keep the exact background, design structure, props, lighting, color grading and framing of Image 1.`,
      CATEGORY_DIRECTIVE[data.subjectCategory],
      data.customNote?.trim() ? `Extra user instruction: ${data.customNote.trim()}` : '',
      `Output a photorealistic, high-end commercial campaign image.`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const resp = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType: sceneMime, data: sceneBase64 } },
                  { inlineData: { mimeType: data.subjectMimeType, data: data.subjectImageBase64 } },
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
        return {
          ok: false as const,
          notConfigured: false,
          message: `O modelo de imagem retornou erro (${resp.status}). Confira sua chave Gemini no Admin.`,
        };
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
      if (!imagePart?.inlineData?.data) {
        return {
          ok: false as const,
          notConfigured: false,
          message: 'A IA não retornou uma imagem gerada nesta tentativa. Tente outra foto ou cenário.',
        };
      }

      const outMime = imagePart.inlineData.mimeType || 'image/png';
      return {
        ok: true as const,
        imageDataUrl: `data:${outMime};base64,${imagePart.inlineData.data}`,
      };
    } catch {
      return {
        ok: false as const,
        notConfigured: false,
        message: 'Tempo limite ao gerar a cena. Tente novamente.',
      };
    }
  });
