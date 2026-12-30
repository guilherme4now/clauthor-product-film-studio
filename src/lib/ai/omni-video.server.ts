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
  /** Optional official character image; must never be dropped in a fallback. */
  characterReference?: VeoInlineMedia;
  negativePrompt?: string;
  systemInstruction?: string;
  preferHighRes?: boolean;
  /** Paid influencer videos must preserve the approved duration and avoid ambiguous resubmission. */
  exactDuration?: boolean;
  /** Product commercials prioritize the native Veo duration contract. */
  preferVeo?: boolean;
}

export interface OmniVideoSubmitResult {
  jobId: string;
  model: string;
  resolution: "1080p" | "720p";
}

export function isDefiniteVideoRejection(error: unknown): boolean {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  return cause instanceof GatewayError && !cause.ids?.jobId &&
    (cause.outcome === 'not_started' || [400, 401, 402, 403, 404, 422, 429].includes(Number(cause.httpStatus)));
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
  // The Omni video endpoint rejects system_instruction. Keep the same creative
  // direction as text in the actual user input instead.
  const direction = params.systemInstruction || DEFAULT_OMNI_SYSTEM_INSTRUCTION;
  const cleanPrompt = [direction, params.prompt, params.negativePrompt ? `Avoid: ${params.negativePrompt}` : ''].filter(Boolean).join("\n\n");

  if (params.imageBase64) {
    return [
      {
        type: "image",
        data: params.imageBase64,
        mime_type: params.imageMimeType || "image/jpeg",
      },
      ...(params.characterReference ? [{
        type: "image" as const, data: params.characterReference.bytesBase64Encoded,
        mime_type: params.characterReference.mimeType || "image/jpeg",
      }] : []),
      {
        type: "text",
        text: params.characterReference ? `Image 1 = exact product. Image 2 = official presenter identity. Use both as separate references in the same natural scene. ${cleanPrompt}` : cleanPrompt,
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
  if (params.characterReference && (!params.imageBase64 || !params.characterReference.bytesBase64Encoded || params.durationSeconds !== 8)) {
    throw new Error("As duas referências e duração de 8 segundos são obrigatórias para a influencer oficial.");
  }
  const durationSec = Math.max(4, Math.min(10, Math.round(params.durationSeconds ?? 6)));
  const omniModel = getPrimaryOmniVideoModel();
  const omniInput = buildOmniInput(params);
  const resOrder: Array<"1080p" | "720p"> =
    params.preferHighRes === false ? ["720p"] : ["1080p", "720p"];

  let lastError: unknown = null;

  // 1. Primary: Omni Flash (1080p -> 720p)
  for (const resolution of params.preferVeo ? [] : resOrder) {
    try {
      const job = await generateVideo({
        model: omniModel as "google/gemini-omni-1.1-flash",
        input: omniInput,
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
      if (params.characterReference || params.exactDuration) throw new Error("O motor não confirmou o identificador do vídeo.");
    } catch (err) {
      if (err instanceof GatewayError && err.ids?.jobId) return { jobId: err.ids.jobId, model: omniModel, resolution };
      if (params.exactDuration && !isDefiniteVideoRejection(err)) throw err;
      if (err instanceof PaymentRequiredError || err instanceof RateLimitError ||
        (params.characterReference && !(err instanceof GatewayError && [400, 422].includes(Number(err.httpStatus))))) {
        throw err;
      }
      lastError = err;
      const msg = err instanceof GatewayError ? err.message : String(err);
      console.warn(`[omni-video] ${omniModel} (${resolution}) falhou, tentando fallback:`, msg);
    }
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

  if (params.characterReference && inlineImage) {
    // SDK VeoReferenceInstance accepts two assets and requires 8 seconds.
    // Don't silently fall back to a first-frame-only or shorter clip.
    for (const resolution of resOrder) {
      try {
        const job = await generateVideo({
          model: "google/veo-3.1-fast",
          instances: [{ prompt: `First reference = exact product. Second reference = official presenter. ${params.prompt}`,
            referenceImages: [
              { image: inlineImage, referenceType: "asset" },
              { image: params.characterReference, referenceType: "asset" },
            ],
          }],
          parameters: { aspectRatio: params.aspectRatio, durationSeconds: 8, resolution, sampleCount: 1, generateAudio: true,
            ...(params.negativePrompt ? {negativePrompt:params.negativePrompt} : {}) },
        });
        if (job?.id) return { jobId:job.id, model:"google/veo-3.1-fast", resolution };
        throw new Error("O motor não confirmou o identificador do vídeo.");
      } catch (err) {
        if (err instanceof GatewayError && err.ids?.jobId) return {jobId:err.ids.jobId, model:"google/veo-3.1-fast", resolution};
        if (!(err instanceof GatewayError && [400,422].includes(Number(err.httpStatus)))) throw err;
        lastError = err;
      }
    }
    throw lastError ?? new Error("Nenhum motor compatível com as duas referências respondeu.");
  }
  if (params.exactDuration && (durationSec === 4 || durationSec === 6 || durationSec === 8)) {
    const exactResOrder = durationSec === 8 ? resOrder : ["720p" as const];
    for (const resolution of exactResOrder) {
      try {
        const job = await generateVideo({
          model: "google/veo-3.1-fast",
          instances: [inlineImage ? { prompt: params.prompt, image: inlineImage } : { prompt: params.prompt }],
          parameters: {
            ...(resolution === "1080p" ? { resolution: "1080p" as const, durationSeconds: 8 as const }
              : { resolution: "720p" as const, durationSeconds: durationSec }),
            aspectRatio: params.aspectRatio, sampleCount: 1, generateAudio: true,
            ...(params.negativePrompt ? {negativePrompt: params.negativePrompt} : {}) },

        });
        if (job?.id) return {jobId: job.id, model: "google/veo-3.1-fast", resolution};
        throw new Error("O motor não confirmou o identificador do vídeo.");
      } catch (err) {
        if (err instanceof GatewayError && err.ids?.jobId) return {jobId: err.ids.jobId, model: "google/veo-3.1-fast", resolution};
        if (!isDefiniteVideoRejection(err) || err instanceof PaymentRequiredError || err instanceof RateLimitError) throw err;
        lastError = err;
      }
    }
    throw lastError ?? new Error(`Nenhum motor compatível com ${durationSec} segundos respondeu.`);
  }
  for (const attempt of veoAttempts) {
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
      if (err instanceof PaymentRequiredError || err instanceof RateLimitError) {
        throw err;
      }
      lastError = err;
      const msg = err instanceof GatewayError ? err.message : String(err);
      console.warn(`[omni-video] fallback ${attempt.model} (${attempt.resolution}) falhou:`, msg);
    }
  }

  throw lastError ?? new Error("Nenhum motor de vídeo disponível respondeu no momento.");
}
