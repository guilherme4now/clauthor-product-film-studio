import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  generateVideo,
  type OmniVideoInput,
  type VeoInlineMedia,
} from "@lovable.dev/ai-gateway";

export interface OmniVideoSubmitParams {
  prompt: string;
  aspectRatio: "9:16" | "16:9";
  durationSeconds?: number;
  imageBase64?: string;
  imageMimeType?: string;
  presenterReference?: { base64: string; mimeType: string };
  strictDuration?: boolean;
  negativePrompt?: string;
  systemInstruction?: string;
  preferHighRes?: boolean;
}

export interface OmniVideoSubmitResult {
  jobId: string;
  model: string;
  resolution: "1080p" | "720p";
}

const DEFAULT_OMNI_SYSTEM_INSTRUCTION =
  "You are a commercial film director creating ultra-photorealistic, cinema-grade advertising videos. " +
  "Strictly preserve the reference product, label, logo, or human identity with zero morphing, zero distortion, " +
  "physically accurate lighting, realistic textures, smooth stabilized camera movement, and clean framing.";

/**
 * Resolves the primary Omni video model.
 * Uses `google/gemini-omni-1.1-flash` (the Omni Flash model published in the current gateway SDK)
 * and supports overriding via `CLAUTHOR_OMNI_VIDEO_MODEL` when newer revisions (e.g. 1.2) roll out.
 */
export function getPrimaryOmniVideoModel(): string {
  const override = process.env.CLAUTHOR_OMNI_VIDEO_MODEL?.trim();
  return override || "google/gemini-omni-1.1-flash";
}

function buildOmniInput(params: OmniVideoSubmitParams): OmniVideoInput {
  const cleanPrompt = params.negativePrompt
    ? `${params.prompt}\n\nAvoid: ${params.negativePrompt}`
    : params.prompt;

  if (params.imageBase64) {
    return [
      {
        type: "image",
        data: params.imageBase64,
        mime_type: params.imageMimeType || "image/jpeg",
      },
      ...(params.presenterReference
        ? [{
            type: "image" as const,
            data: params.presenterReference.base64,
            mime_type: params.presenterReference.mimeType,
          }]
        : []),
      {
        type: "text",
        text: params.presenterReference
          ? "The first image is the product; the second image is the presenter identity. Preserve both independently.\n\n" + cleanPrompt
          : cleanPrompt,
      },
    ];
  }

  return cleanPrompt;
}

/**
 * Submits a high-quality video generation job prioritizing **Omni Flash** (1080p → 720p)
 * and automatically falling back to Veo 3.1 / Fast / Lite if the primary Omni model is busy or rejects parameters.
 * Immediately propagates PaymentRequiredError and RateLimitError so billing/credit handling stays accurate.
 */
export async function submitOmniFirstVideo(
  params: OmniVideoSubmitParams,
): Promise<OmniVideoSubmitResult> {
  if (params.presenterReference && !params.imageBase64) {
    throw new Error("A referência do produto é obrigatória junto com a imagem da influencer.");
  }
  const durationSec = Math.max(4, Math.min(10, Math.round(params.durationSeconds ?? 6)));
  const omniModel = getPrimaryOmniVideoModel();
  const omniInput = buildOmniInput(params);
  const resOrder: Array<"1080p" | "720p"> =
    params.preferHighRes === false ? ["720p"] : ["1080p", "720p"];

  let lastError: unknown = null;

  // 1. Primary: Omni Flash (1080p -> 720p)
  for (const resolution of resOrder) {
    try {
      const job = await generateVideo({
        model: omniModel as "google/gemini-omni-1.1-flash",
        input: omniInput,
        system_instruction: params.systemInstruction || DEFAULT_OMNI_SYSTEM_INSTRUCTION,
        response_format: {
          type: "video",
          aspect_ratio: params.aspectRatio,
          duration: `${durationSec}s`,
          resolution,
        },
      });
      if (job?.id) {
        return { jobId: job.id, model: omniModel, resolution };
      }
    } catch (err) {
      if (err instanceof PaymentRequiredError || err instanceof RateLimitError ||
          !(err instanceof GatewayError && [400, 404, 422].includes(Number(err.httpStatus)))) {
        throw err;
      }
      lastError = err;
      const msg = err instanceof GatewayError ? err.message : String(err);
      console.warn(`[omni-video] ${omniModel} (${resolution}) falhou, tentando fallback:`, msg);
    }
  }

  // The single-image Veo path must never discard a supplied presenter reference.
  if (params.presenterReference) {
    throw lastError ?? new Error("Nenhum motor de vídeo com suporte às duas referências respondeu.");
  }

  // 2. Fallback: Veo 3.1 -> Veo 3.1 Fast -> Veo 3.1 Lite
  const inlineImage: VeoInlineMedia | undefined = params.imageBase64
    ? { bytesBase64Encoded: params.imageBase64, mimeType: params.imageMimeType || "image/jpeg" }
    : undefined;

  const veoAttempts: Array<
    | { model: "google/veo-3.1-fast"; resolution: "1080p"; durationSeconds: 8 }
    | { model: "google/veo-3.1-fast"; resolution: "720p"; durationSeconds: 6 }
    | { model: "google/veo-3.1-lite"; resolution: "720p"; durationSeconds: 6 }
  > =
    durationSec <= 6
      ? [
          { model: "google/veo-3.1-fast", resolution: "720p", durationSeconds: 6 },
          { model: "google/veo-3.1-lite", resolution: "720p", durationSeconds: 6 },
          { model: "google/veo-3.1-fast", resolution: "1080p", durationSeconds: 8 },
        ]
      : [
          { model: "google/veo-3.1-fast", resolution: "1080p", durationSeconds: 8 },
          { model: "google/veo-3.1-fast", resolution: "720p", durationSeconds: 6 },
          { model: "google/veo-3.1-lite", resolution: "720p", durationSeconds: 6 },
        ];

  for (const attempt of veoAttempts) {
    if (params.strictDuration && attempt.durationSeconds !== durationSec) continue;
    try {
      const parameters =
        attempt.resolution === "1080p"
          ? {
              aspectRatio: params.aspectRatio,
              durationSeconds: 8 as const,
              resolution: "1080p" as const,
              sampleCount: 1 as const,
              ...(params.negativePrompt ? { negativePrompt: params.negativePrompt } : {}),
            }
          : {
              aspectRatio: params.aspectRatio,
              durationSeconds: 6 as const,
              resolution: "720p" as const,
              sampleCount: 1 as const,
              ...(params.negativePrompt ? { negativePrompt: params.negativePrompt } : {}),
            };
      const job = await generateVideo({
        model: attempt.model,
        instances: [
          inlineImage ? { prompt: params.prompt, image: inlineImage } : { prompt: params.prompt },
        ],
        parameters,
      });
      if (job?.id) {
        return { jobId: job.id, model: attempt.model, resolution: attempt.resolution };
      }
    } catch (err) {
      if (err instanceof PaymentRequiredError || err instanceof RateLimitError ||
          !(err instanceof GatewayError && [400, 404, 422].includes(Number(err.httpStatus)))) {
        throw err;
      }
      lastError = err;
      const msg = err instanceof GatewayError ? err.message : String(err);
      console.warn(`[omni-video] fallback ${attempt.model} (${attempt.resolution}) falhou:`, msg);
    }
  }

  throw lastError ?? new Error("Nenhum motor de vídeo disponível respondeu no momento.");
}
