import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { generateChatCompletion } from '@lovable.dev/ai-gateway';
import { env } from '@/lib/backend/clients.server';
import { checkSlidingRateLimit } from '@/lib/ai/usage-guard.server';
import {
  evaluatePhotoCategoryCompatibility,
  type DetectedPhotoSubject,
  type PhotoValidationResult,
} from '@/lib/studio/photo-validation';
import type { AlbumSubjectType } from '@/lib/studio/albums-catalog';

const VALID_DETECTED: readonly DetectedPhotoSubject[] = [
  'homem',
  'mulher',
  'bebe',
  'produto',
  'pet',
  'familia',
  'uncertain',
];

const validatePhotoSchema = z.object({
  imageDataUrl: z.string().startsWith('data:image/').max(7_500_000),
  targetCategory: z.enum(['produto', 'mulher', 'homem', 'familia', 'bebe', 'pet']),
});

/**
 * Visually classifies an uploaded photo using Lovable AI Gateway multimodal vision
 * (never relies on filename) and evaluates compatibility with the chosen Studio album/flow.
 * Never consumes user credits.
 */
export async function classifyAndValidateStudioPhoto(input: {
  imageDataUrl: string;
  targetCategory: AlbumSubjectType;
  rateKey?: string;
}): Promise<PhotoValidationResult> {
  const rate = checkSlidingRateLimit(`photo_validate:${input.rateKey ?? 'anon'}`, 24);
  if (!rate.allowed) {
    return {
      status: 'needs_confirmation',
      detected: 'uncertain',
      targetCategory: input.targetCategory,
      confidence: 0,
      title: 'Confirme sua foto',
      message: 'Muitas validações em sequência. Confirme se a foto combina com o álbum escolhido.',
      canConfirmOverride: true,
    };
  }

  const apiKey = env('LOVABLE_API_KEY');
  if (!apiKey) {
    return {
      status: 'approved',
      detected: input.targetCategory,
      targetCategory: input.targetCategory,
      confidence: 0.5,
      title: 'Foto recebida',
      message: 'Foto pronta para geração.',
      canConfirmOverride: false,
    };
  }

  try {
    const completion = await generateChatCompletion({
      model: 'google/gemini-3.1-flash-lite',
      temperature: 0,
      max_tokens: 140,
      messages: [
        {
          role: 'system',
          content:
            'You are a respectful, accurate visual photo classifier for a photography studio. Classify the PRIMARY subject of the image into EXACTLY ONE category: "homem" (adult male person), "mulher" (adult female person), "bebe" (baby, infant, or young toddler), "produto" (commercial product, object, bottle, packaging, food, clothing item without a portrait subject), "pet" (dog, cat, or animal), "familia" (2 or more people together, couple, or family), or "uncertain" (ambiguous, unclear, or respectful uncertainty when gender/age is not clearly distinguishable). NEVER use stereotypes; if there is any genuine ambiguity, return "uncertain" with low confidence. Respond ONLY with valid JSON: {"detected":"...","confidence":0.0}.',
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Classify the primary visual subject of this uploaded photo for album category "${input.targetCategory}". Return JSON only.`,
            },
            {
              type: 'image_url',
              image_url: { url: input.imageDataUrl },
            },
          ] as unknown as string,
        },
      ],
    });

    const rawText = String(completion.choices?.[0]?.message?.content ?? '').trim();
    const jsonMatch = /\{[\s\S]*\}/.exec(rawText);
    if (!jsonMatch) {
      return evaluatePhotoCategoryCompatibility({
        detected: 'uncertain',
        targetCategory: input.targetCategory,
        confidence: 0,
      });
    }

    const parsed = JSON.parse(jsonMatch[0]) as { detected?: string; confidence?: number };
    const normalizedDetected = String(parsed.detected ?? 'uncertain').toLowerCase().trim() as DetectedPhotoSubject;
    const detected: DetectedPhotoSubject = (VALID_DETECTED as readonly string[]).includes(normalizedDetected)
      ? normalizedDetected
      : 'uncertain';
    const confidence = typeof parsed.confidence === 'number' ? parsed.confidence : 0.5;

    return evaluatePhotoCategoryCompatibility({
      detected,
      targetCategory: input.targetCategory,
      confidence,
    });
  } catch (err) {
    console.warn('[photo-validation] vision check fallback:', err instanceof Error ? err.message : err);
    return {
      status: 'needs_confirmation',
      detected: 'uncertain',
      targetCategory: input.targetCategory,
      confidence: 0,
      title: 'Confirme a categoria da foto',
      message: 'Não foi possível validar automaticamente agora. Confirme se a foto combina com o álbum selecionado.',
      canConfirmOverride: true,
    };
  }
}

export const validateStudioPhoto = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => validatePhotoSchema.parse(input))
  .handler(async ({ data }): Promise<PhotoValidationResult> => {
    let clientKey = 'anon';
    try {
      const { getRequestHeader } = await import('@tanstack/react-start/server');
      const forwarded = getRequestHeader('x-forwarded-for') ?? getRequestHeader('cf-connecting-ip') ?? '';
      const firstIp = forwarded.split(',')[0]?.trim();
      if (firstIp) clientKey = `ip:${firstIp.slice(0, 64)}`;
    } catch {
      // non-request test environment
    }

    // Strict per-IP cap (10/min) + global abuse cap (60/min) for unauthenticated landing uploads
    const perIp = checkSlidingRateLimit(`photo_validate_ip:${clientKey}`, 10);
    const globalCap = checkSlidingRateLimit('photo_validate_global', 60);
    if (!perIp.allowed || !globalCap.allowed) {
      return {
        status: 'needs_confirmation',
        detected: 'uncertain',
        targetCategory: data.targetCategory,
        confidence: 0,
        title: 'Confirme sua foto',
        message: 'Muitas validações em sequência. Confirme se a foto combina com o álbum escolhido.',
        canConfirmOverride: true,
      };
    }

    return classifyAndValidateStudioPhoto({
      imageDataUrl: data.imageDataUrl,
      targetCategory: data.targetCategory,
      rateKey: clientKey,
    });
  });
