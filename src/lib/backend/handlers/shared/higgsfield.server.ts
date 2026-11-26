import { env, type AnyClient } from "../../clients.server";

export interface HiggsfieldConfig {
  apiKey: string;
  apiSecret: string | null;
  defaultModel: string;
  baseUrl: string;
}

export interface HiggsfieldJobStatus {
  done: boolean;
  error?: string;
  videoUrl?: string;
}

const DEFAULT_BASE_URL = "https://platform.higgsfield.ai";

const MODEL_PATH_MAP: Record<string, string> = {
  "seedance-2.5": "bytedance/seedance/v1/pro/image-to-video",
  "kling-2.5": "kling-video/v2.5/pro/image-to-video",
  "genjutsu": "higgsfield-ai/dop/standard",
};

/** Loads Higgsfield API credentials and preferences from api_keys_config or environment variables. */
export async function loadHiggsfieldConfig(admin: AnyClient): Promise<HiggsfieldConfig | null> {
  const { data } = await admin
    .from("api_keys_config")
    .select("config_data, is_configured")
    .eq("id", "higgsfield_video")
    .maybeSingle();

  const cfg = (data?.config_data as Record<string, unknown> | null) ?? {};
  const apiKey = String(cfg.api_key ?? env("HIGGSFIELD_API_KEY") ?? "").trim();
  const apiSecret = String(cfg.api_secret ?? env("HIGGSFIELD_API_SECRET") ?? "").trim() || null;
  const defaultModel = String(cfg.default_model ?? "seedance-2.5").trim();
  const rawBaseUrl = String(cfg.api_base_url ?? DEFAULT_BASE_URL).trim() || DEFAULT_BASE_URL;
  const baseUrl = rawBaseUrl.replace(/\/+$/, "");

  if (!apiKey || defaultModel === "veo-fallback") {
    return null;
  }

  return { apiKey, apiSecret, defaultModel, baseUrl };
}

/** Builds authentication headers supporting both Higgsfield Key:Secret and legacy hf-api-key headers. */
export function buildHiggsfieldHeaders(cfg: HiggsfieldConfig): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: cfg.apiSecret ? `Key ${cfg.apiKey}:${cfg.apiSecret}` : `Bearer ${cfg.apiKey}`,
    "hf-api-key": cfg.apiKey,
  };
  if (cfg.apiSecret) {
    headers["hf-secret"] = cfg.apiSecret;
  }
  return headers;
}

/** Submits a video generation request to Higgsfield AI and returns an `hf:`-prefixed request ID. */
export async function startHiggsfieldJob(
  cfg: HiggsfieldConfig,
  prompt: string,
  durationSeconds: number,
  format: string,
  productImage: { base64: string; mimeType: string } | null,
  influencerFaceImage?: { base64: string; mimeType: string } | null,
): Promise<string> {
  const modelPath = MODEL_PATH_MAP[cfg.defaultModel] ?? MODEL_PATH_MAP["seedance-2.5"];
  const endpoint = `${cfg.baseUrl}/${modelPath}`;
  const aspectRatio = format === "square" ? "1:1" : format === "horizontal" ? "16:9" : "9:16";
  const clampedDuration = durationSeconds >= 10 ? 10 : 5;

  const payload: Record<string, unknown> = {
    prompt: influencerFaceImage
      ? `${prompt} Preserve the presenter's exact facial features, skin tone, hair, and identity consistently from the character reference image.`
      : prompt,
    duration: clampedDuration,
    aspect_ratio: aspectRatio,
    resolution: "1080p",
  };

  if (productImage?.base64) {
    payload.image_url = `data:${productImage.mimeType};base64,${productImage.base64}`;
  }
  if (influencerFaceImage?.base64) {
    payload.character_reference_url = `data:${influencerFaceImage.mimeType};base64,${influencerFaceImage.base64}`;
  }

  const resp = await fetch(endpoint, {
    method: "POST",
    headers: buildHiggsfieldHeaders(cfg),
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25000),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Higgsfield API (${resp.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await resp.json()) as {
    request_id?: string;
    id?: string;
    status?: string;
  };
  const requestId = data.request_id ?? data.id;
  if (!requestId) {
    throw new Error("Higgsfield API não retornou request_id.");
  }

  return `hf:${requestId}`;
}

/** Polls a Higgsfield AI video request by its `hf:`-prefixed operation ID. */
export async function checkHiggsfieldJob(
  cfg: HiggsfieldConfig,
  providerOperation: string,
): Promise<HiggsfieldJobStatus> {
  const requestId = providerOperation.replace(/^hf:/, "");
  const statusUrl = `${cfg.baseUrl}/requests/${encodeURIComponent(requestId)}/status`;

  const resp = await fetch(statusUrl, {
    headers: buildHiggsfieldHeaders(cfg),
    signal: AbortSignal.timeout(15000),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Higgsfield status (${resp.status}): ${errText.slice(0, 250)}`);
  }

  const data = (await resp.json()) as {
    status?: string;
    error?: string;
    video?: { url?: string };
    output?: { video_url?: string; url?: string } | Array<{ url?: string }>;
  };

  const status = String(data.status ?? "").toLowerCase();
  if (status === "failed" || status === "error" || status === "nsfw" || status === "canceled") {
    return { done: true, error: data.error ?? `Higgsfield retornou status: ${data.status}` };
  }

  if (status !== "completed" && status !== "succeeded" && status !== "done") {
    return { done: false };
  }

  const videoUrl =
    data.video?.url ??
    (Array.isArray(data.output) ? data.output[0]?.url : data.output?.video_url ?? data.output?.url);

  if (!videoUrl) {
    return { done: true, error: "Higgsfield concluiu, mas não retornou URL do vídeo." };
  }

  return { done: true, videoUrl };
}
