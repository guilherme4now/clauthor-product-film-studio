import { GatewayError, PaymentRequiredError, RateLimitError, downloadVideo, generateVideo, getVideo, type VeoInlineMedia } from '@lovable.dev/ai-gateway';
import { createServiceClient, type AnyClient } from "../clients.server";
import { checkHiggsfieldJob, loadHiggsfieldConfig, startHiggsfieldJob } from "./shared/higgsfield.server";
import { userResponseFor } from "./shared/supabase-http.server";
import {
  downloadDirectGoogleVeoVideo,
  loadBackupAICredentials,
  pollDirectGoogleVeoJob,
  startDirectGoogleVeoJob,
} from "@/lib/ai/ai-failover.server";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_DURATIONS = [8];
const VEO_MODEL = "google/veo-3.1-fast";
const VIDEO_BUCKET = "influencer-videos";
const SIGNED_URL_SECONDS = 3600;
const STALE_GENERATION_MS = 15 * 60 * 1000;
const ASPECT_RATIOS: Record<string, string> = { vertical: "9:16", horizontal: "16:9" };

type Admin = AnyClient;

interface GenerationRow {
  id: string;
  user_id: string;
  status: string;
  credits_cost: number;
  video_url: string | null;
  error_message: string | null;
  provider_operation: string | null;
  created_at: string;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function buildPrompt(plan: Record<string, unknown> | null, brief: Record<string, unknown> | null, durationSeconds: number): string {
  const criadora = plan?.['criadora'] as Record<string, string> | undefined;
  const roteiro = plan?.['roteiro'] as Record<string, unknown> | undefined;
  const scenes = (roteiro?.['cenas'] as Record<string, string>[]) ?? [];
  const sceneText = scenes
    .map((scene) => `${scene['acao'] ?? ""}${scene['fala'] ? ` Speaks naturally to camera in Brazilian Portuguese: "${scene['fala']}"` : ""}. Expression: ${scene['expressao'] ?? "warm, natural, engaging"}.`)
    .join(" ");
  const prompt = [
    `Create a pure, clean, full-frame ${durationSeconds}-second ${brief?.['format'] === "horizontal" ? "horizontal 16:9" : "vertical 9:16"} raw camera video of an adult presenter speaking naturally to camera while presenting the exact product from the reference photo.`,
    "PURE CLEAN FRAME — ABSOLUTE RULE: Render ONLY raw, clean, full-bleed camera footage of the person and the physical product. NEVER add ANY text, subtitles, captions, banners, lower-thirds, floating icons, social media buttons, heart/like icons, badges, stickers, price tags, picture-in-picture frames, borders, split-screens, or graphic overlays around or over the video. The ONLY readable text allowed anywhere in the frame is the original printed label on the physical product itself.",
    "REALISM & OPTICS: Real human skin texture with natural pores, 35mm f/1.8 natural depth of field, soft natural daylight, authentic eye contact with the lens, subtle natural handheld camera feel, realistic blinking and hand anatomy, natural lip-synced Brazilian Portuguese audio, zero CGI gloss.",
    "PRODUCT FIDELITY IS THE HIGHEST PRIORITY: naturally hold or bring into frame the exact physical product from the supplied reference image. Preserve its exact packaging shape, proportions, colors, label, and printed branding; never redesign, rename, replace, or morph it.",
    criadora ? `Presenter persona: ${criadora['nome']}, ${criadora['aparencia']}. Personality: ${criadora['personalidade']}.` : "",
    brief?.['description'] ? `Scene direction: ${String(brief['description'])}.` : "",
    roteiro?.['gancho'] ? `Opening action: ${String(roteiro['gancho'])}` : "",
    sceneText,
    "Clean background with soft natural bokeh, zero UI graphics, zero borders, pure studio-grade camera video.",
  ].filter(Boolean).join(" ");
  return prompt.slice(0, 3500);
}

type GatewayVideoJob = {
  id?: string;
  status?: "queued" | "in_progress" | "completed" | "failed";
  error?: { message?: string };
};

function videoGatewayError(error: unknown, fallback: string): Error {
  if (error instanceof RateLimitError) return new Error("Muitos vídeos sendo gerados ao mesmo tempo. Espere um pouco e tente de novo.");
  if (error instanceof PaymentRequiredError) {
    return new Error(
      "Os créditos de IA do Lovable AI Gateway acabaram neste workspace. Recarregue o saldo de AI/Cloud no painel do Lovable para gerar vídeos (seus créditos do app foram estornados).",
    );
  }
  if (error instanceof GatewayError) {
    console.error("generate-influencer-video gateway error", error.code, error.httpStatus, error.ids, error.message);
    return new Error(error.message ? `${fallback} (${error.message.slice(0, 140)})` : fallback);
  }
  return error instanceof Error ? error : new Error(fallback);
}

function detectImageMimeFromBytes(bytes: Uint8Array, path: string, blobType?: string): string {
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45) {
    return "image/webp";
  }
  if (blobType && blobType.startsWith("image/")) return blobType;
  const ext = path.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
}

async function readReferenceImage(admin: Admin, userId: string, path: string | null): Promise<VeoInlineMedia | null> {
  if (!path || !path.startsWith(`${userId}/`)) return null;
  const { data, error } = await admin.storage.from("squad-attachments").download(path);
  if (error || !data) return null;
  const bytes = new Uint8Array(await data.arrayBuffer());
  const mime = detectImageMimeFromBytes(bytes, path, data.type);
  if (mime !== "image/jpeg" && mime !== "image/png") {
    throw new Error("A foto enviada está em WebP. Reenvie a foto do produto (JPG ou PNG) para gerar o vídeo.");
  }
  return {
    bytesBase64Encoded: Buffer.from(bytes).toString("base64"),
    mimeType: mime,
  };
}

/** Higgsfield expects `{ base64, mimeType }`; the AI Gateway hands us `{ bytesBase64Encoded, mimeType }`. */
function toHiggsfieldImage(img: VeoInlineMedia | null): { base64: string; mimeType: string } | null {
  if (!img) return null;
  return { base64: img.bytesBase64Encoded, mimeType: img.mimeType ?? "image/jpeg" };
}

async function startVeoJob(prompt: string, durationSeconds: number, format: string, productImage: VeoInlineMedia): Promise<string> {
  const aspectRatio = (ASPECT_RATIOS[format] ?? "9:16") as "9:16" | "16:9";
  const negativePrompt =
    "text, subtitles, captions, titles, banners, ribbons, lower thirds, UI overlays, social media icons, TikTok icons, Instagram buttons, heart icons, emojis, stickers, floating badges, price tags, picture-in-picture, frames, borders, split screen, graphic design elements, watermarks, changed packaging, changed logo, deformed hands, extra fingers, face morphing, identity changes, waxy skin, mannequin, jitter, abrupt cuts";

  const attempts: Array<{ model: "google/veo-3.1-fast" | "google/veo-3.1-lite"; resolution: "1080p" | "720p" }> = [
    { model: VEO_MODEL, resolution: durationSeconds === 8 ? "1080p" : "720p" },
    { model: VEO_MODEL, resolution: "720p" },
    { model: "google/veo-3.1-lite", resolution: "720p" },
  ];

  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      const job = await generateVideo({
        model: attempt.model,
        instances: [{ prompt, image: productImage }],
        parameters: {
          aspectRatio,
          durationSeconds,
          resolution: attempt.resolution,
          personGeneration: "allow_adult",
          sampleCount: 1,
          generateAudio: true,
          negativePrompt,
        },
      });
      if (job.id) return job.id;
      lastError = new Error("A IA de vídeo não retornou um identificador de geração.");
    } catch (error) {
      if (error instanceof RateLimitError || error instanceof PaymentRequiredError) {
        throw videoGatewayError(error, "A IA de vídeo não aceitou a solicitação. Tente novamente.");
      }
      console.error("startVeoJob attempt failed", attempt.model, attempt.resolution, error);
      lastError = error;
    }
  }
  throw videoGatewayError(lastError, "A IA de vídeo não aceitou a solicitação. Tente novamente.");
}

async function fetchVeoJob(jobId: string): Promise<GatewayVideoJob> {
  try {
    return await getVideo(jobId) as GatewayVideoJob;
  } catch (error) {
    throw videoGatewayError(error, "Não foi possível consultar a geração do vídeo.");
  }
}

async function failGeneration(admin: Admin, gen: GenerationRow, message: string): Promise<void> {
  const { error } = await admin.rpc("fail_video_generation_and_refund", {
    p_generation_id: gen.id,
    p_error_message: message,
  });
  if (error) throw error;
}

async function startGeneration(admin: Admin, userId: string, body: Record<string, unknown>): Promise<Response> {
  const campaignId = typeof body['campaignId'] === "string" ? body['campaignId'] : "";
  const durationSeconds = typeof body['durationSeconds'] === "number" ? body['durationSeconds'] : 0;

  if (!UUID_PATTERN.test(campaignId)) return json({ error: "Campanha inválida." }, 400);
  if (!ALLOWED_DURATIONS.includes(durationSeconds)) return json({ error: "Para preservar a foto de referência do produto, escolha 8 segundos." }, 400);

  const { data: campaign, error: campaignError } = await admin
    .from("influencer_campaigns")
    .select("id, user_id, draft_id, status, plan, brief")
    .eq("id", campaignId)
    .eq("user_id", userId)
    .maybeSingle();
  if (campaignError) throw campaignError;
  if (!campaign) return json({ error: "Campanha não encontrada." }, 404);
  if (campaign.status !== "completed") return json({ error: "O roteiro precisa estar aprovado antes de gerar o vídeo." }, 400);

  const { data: draft, error: draftError } = await admin
    .from("influencer_drafts")
    .select("product_image_path, reference_image_path")
    .eq("id", campaign.draft_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (draftError) throw draftError;
  if (!draft?.product_image_path) {
    return json({ error: "Envie uma foto real e nítida do produto antes de gerar, para preservar a embalagem." }, 400);
  }
  const productImage = await readReferenceImage(admin, userId, draft.product_image_path);
  if (!productImage) return json({ error: "Não foi possível ler a foto do produto. Envie-a novamente." }, 400);
  const influencerFaceImage = draft.reference_image_path
    ? await readReferenceImage(admin, userId, draft.reference_image_path)
    : null;

  const { data: pricingRow, error: pricingError } = await admin
    .from("credit_pricing")
    .select("pricing")
    .eq("id", "influencer_video")
    .maybeSingle();
  if (pricingError) throw pricingError;
  const creditsCost = Number((pricingRow?.pricing as Record<string, unknown> | null)?.[String(durationSeconds)]);
  if (!Number.isInteger(creditsCost) || creditsCost < 1) return json({ error: "Preço do vídeo não configurado." }, 500);

  const { data: profile, error: profileError } = await admin
    .from("company_profiles")
    .select("credits")
    .eq("id", userId)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile || (profile.credits ?? 0) < creditsCost) {
    return json({ error: `Você precisa de ${creditsCost} créditos para este vídeo. Seu saldo atual é insuficiente.` }, 402);
  }

  const { data: generationId, error: startError } = await admin.rpc("start_video_generation", {
    p_user_id: userId,
    p_campaign_id: campaignId,
    p_duration_seconds: durationSeconds,
    p_credits_cost: creditsCost,
  });
  if (startError) {
    if (startError.message.includes("active_video_generation")) {
      return json({ error: "Você já tem um vídeo sendo gerado. Confira o status antes de iniciar outro." }, 409);
    }
    if (startError.message.includes("insufficient_video_credits")) {
      return json({ error: "Saldo de créditos insuficiente para gerar este vídeo." }, 402);
    }
    if (startError.message.includes("approved_campaign_required")) {
      return json({ error: "O roteiro precisa estar aprovado antes de gerar o vídeo." }, 400);
    }
    throw startError;
  }
  if (typeof generationId !== "string" || !UUID_PATTERN.test(generationId)) {
    throw new Error("Não foi possível criar o registro da geração.");
  }
  const genRecord: GenerationRow = {
    id: generationId,
    user_id: userId,
    status: "processing",
    credits_cost: creditsCost,
    video_url: null,
    error_message: null,
    provider_operation: null,
    created_at: new Date().toISOString(),
  };

  const prompt = buildPrompt(
    campaign.plan as Record<string, unknown> | null,
    campaign.brief as Record<string, unknown> | null,
    durationSeconds,
  );
  const format = String((campaign.brief as Record<string, unknown> | null)?.['format'] ?? "vertical");

  try {
    const hfConfig = await loadHiggsfieldConfig(admin);
    let operation: string | null = null;
    let primaryErr: unknown = null;

    if (hfConfig) {
      try {
        operation = await startHiggsfieldJob(
          hfConfig,
          prompt,
          durationSeconds,
          format,
          toHiggsfieldImage(productImage),
          toHiggsfieldImage(influencerFaceImage),
        );
      } catch (err) {
        console.warn("[influencer-video] Higgsfield primary failed, trying Veo failover:", err);
        primaryErr = err;
      }
    }

    const backupCreds = await loadBackupAICredentials();
    const preferGoogleDirectVeo = Boolean(
      backupCreds.googleGeminiKey && backupCreds.googleGeminiPriority === "primary",
    );
    const aspectRatio = (ASPECT_RATIOS[format] ?? "9:16") as "9:16" | "16:9";

    if (!operation && preferGoogleDirectVeo) {
      try {
        const directOp = await startDirectGoogleVeoJob({
          prompt,
          aspectRatio,
          durationSeconds,
          productImage,
        });
        if (directOp) operation = directOp;
      } catch (err) {
        console.warn("[influencer-video] Google AI Studio Direct Veo primary failed, falling back:", err);
        primaryErr = err;
      }
    }

    if (!operation) {
      try {
        operation = await startVeoJob(prompt, durationSeconds, format, productImage);
      } catch (err) {
        console.warn("[influencer-video] Lovable Veo failed, trying backup video providers:", err);
        primaryErr = err;
      }
    }

    // Failover #1: Higgsfield backup (even if default_model was veo-fallback)
    if (!operation && !hfConfig) {
      if (backupCreds.higgsfieldKey) {
        try {
          operation = await startHiggsfieldJob(
            {
              apiKey: backupCreds.higgsfieldKey,
              apiSecret: backupCreds.higgsfieldSecret,
              defaultModel: backupCreds.higgsfieldModel,
              baseUrl: backupCreds.higgsfieldBaseUrl,
            },
            prompt,
            durationSeconds,
            format,
            toHiggsfieldImage(productImage),
            toHiggsfieldImage(influencerFaceImage),
          );
        } catch (err) {
          console.warn("[influencer-video] Higgsfield backup failed:", err);
        }
      }
    }

    // Failover #2: Direct Google Gemini Veo API (when not already tried as primary)
    if (!operation && !preferGoogleDirectVeo) {
      const directOp = await startDirectGoogleVeoJob({
        prompt,
        aspectRatio,
        durationSeconds,
        productImage,
      });
      if (directOp) operation = directOp;
    }

    if (!operation) {
      throw primaryErr ?? new Error("Nenhum provedor de vídeo disponível no momento.");
    }

    const { data: savedOperation, error: saveOperationError } = await admin.from("video_generations")
      .update({ provider_operation: operation, updated_at: new Date().toISOString() })
      .eq("id", genRecord.id)
      .eq("status", "processing")
      .select("id")
      .maybeSingle();
    if (saveOperationError || !savedOperation) {
      throw saveOperationError ?? new Error("Não foi possível salvar o identificador da geração.");
    }
    return json({ generationId: genRecord.id, status: "processing" });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao iniciar a geração do vídeo.";
    await failGeneration(admin, genRecord as GenerationRow, message);
    return json({ generationId: genRecord.id, status: "failed", error: message }, 502);
  }
}

async function checkGeneration(admin: Admin, userId: string, body: Record<string, unknown>): Promise<Response> {
  const generationId = typeof body['generationId'] === "string" ? body['generationId'] : "";
  if (!UUID_PATTERN.test(generationId)) return json({ error: "Geração inválida." }, 400);

  const { data: gen, error: genError } = await admin
    .from("video_generations")
    .select("id, user_id, status, credits_cost, video_url, error_message, provider_operation, created_at")
    .eq("id", generationId)
    .eq("user_id", userId)
    .maybeSingle();
  if (genError) throw genError;
  if (!gen) return json({ error: "Geração não encontrada." }, 404);

  if (gen.status === "completed" && gen.video_url) {
    return json(await withSignedUrl(admin, gen as GenerationRow));
  }
  if (gen.status !== "processing") {
    return json({ generationId, status: gen.status, error: gen.error_message ?? "Não foi possível gerar o vídeo." });
  }

  const ageMs = Date.now() - new Date(gen.created_at).getTime();
  if (ageMs > STALE_GENERATION_MS) {
    await failGeneration(admin, gen as GenerationRow, "A geração demorou mais que o esperado. Seus créditos foram devolvidos.");
    return json({ generationId, status: "failed", error: "A geração demorou mais que o esperado. Seus créditos foram devolvidos." });
  }
  if (!gen.provider_operation) return json({ generationId, status: "processing" });

  let bytes: Uint8Array;
  if (gen.provider_operation.startsWith("gveo:")) {
    let directStatus;
    try {
      directStatus = await pollDirectGoogleVeoJob(gen.provider_operation);
    } catch {
      return json({ generationId, status: "processing" });
    }
    if (directStatus.status === "processing") return json({ generationId, status: "processing" });
    if (directStatus.status === "failed") {
      await failGeneration(admin, gen as GenerationRow, directStatus.error);
      return json({ generationId, status: "failed", error: directStatus.error });
    }
    try {
      const dl = await downloadDirectGoogleVeoVideo(directStatus.downloadUri);
      bytes = dl.bytes;
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Falha ao baixar vídeo do Google Veo.";
      await failGeneration(admin, gen as GenerationRow, msg);
      return json({ generationId, status: "failed", error: msg });
    }
  } else if (gen.provider_operation.startsWith("hf:")) {
    let hfConfig = await loadHiggsfieldConfig(admin);
    if (!hfConfig) {
      const backupCreds = await loadBackupAICredentials();
      if (backupCreds.higgsfieldKey) {
        hfConfig = {
          apiKey: backupCreds.higgsfieldKey,
          apiSecret: backupCreds.higgsfieldSecret,
          defaultModel: backupCreds.higgsfieldModel,
          baseUrl: backupCreds.higgsfieldBaseUrl,
        };
      }
    }
    if (!hfConfig) {
      const msg = "Configuração Higgsfield AI ausente para concluir a geração.";
      await failGeneration(admin, gen as GenerationRow, msg);
      return json({ generationId, status: "failed", error: msg });
    }
    let hfStatus;
    try {
      hfStatus = await checkHiggsfieldJob(hfConfig, gen.provider_operation);
    } catch {
      return json({ generationId, status: "processing" });
    }
    if (!hfStatus.done) return json({ generationId, status: "processing" });
    if (hfStatus.error || !hfStatus.videoUrl) {
      const msg = hfStatus.error ?? "Higgsfield não retornou um vídeo.";
      await failGeneration(admin, gen as GenerationRow, msg);
      return json({ generationId, status: "failed", error: msg });
    }
    try {
      const videoResp = await fetch(hfStatus.videoUrl, { signal: AbortSignal.timeout(45000) });
      if (!videoResp.ok) throw new Error(`HTTP ${videoResp.status}`);
      bytes = new Uint8Array(await videoResp.arrayBuffer());
    } catch (error) {
      const msg = error instanceof Error ? `Falha ao baixar vídeo do Higgsfield: ${error.message}` : "Falha ao baixar vídeo do Higgsfield.";
      await failGeneration(admin, gen as GenerationRow, msg);
      return json({ generationId, status: "failed", error: msg });
    }
  } else {
    let operation: GatewayVideoJob;
    try {
      operation = await fetchVeoJob(gen.provider_operation);
    } catch {
      // A transient provider/API outage is not evidence that generation failed.
      // Keep the reservation and let the client retry status polling.
      return json({ generationId, status: "processing" });
    }
    if (operation.status === "failed") {
      const message = operation.error?.message ?? "A IA não retornou um vídeo.";
      await failGeneration(admin, gen as GenerationRow, message);
      return json({ generationId, status: "failed", error: message });
    }
    if (operation.status !== "completed") return json({ generationId, status: "processing" });

    try {
      const download = await downloadVideo(gen.provider_operation);
      bytes = new Uint8Array(await (await download.blob()).arrayBuffer());
    } catch (error) {
      const message = videoGatewayError(error, "Não foi possível baixar o vídeo gerado.").message;
      await failGeneration(admin, gen as GenerationRow, message);
      return json({ generationId, status: "failed", error: message });
    }
  }
  const path = `${userId}/${gen.id}.mp4`;
  const { error: uploadError } = await admin.storage
    .from(VIDEO_BUCKET)
    .upload(path, bytes, { contentType: "video/mp4", upsert: true });
  if (uploadError) {
    await failGeneration(admin, gen as GenerationRow, "Não foi possível salvar o vídeo gerado.");
    return json({ generationId, status: "failed", error: "Não foi possível salvar o vídeo gerado." });
  }

  const { data: completed } = await admin
    .from("video_generations")
    .update({ status: "completed", video_url: path, error_message: null, updated_at: new Date().toISOString() })
    .eq("id", gen.id)
    .eq("status", "processing")
    .select("id");
  if (!completed || completed.length === 0) {
    const current = await admin.from("video_generations").select("id, user_id, status, credits_cost, video_url, error_message, provider_operation, created_at").eq("id", gen.id).single();
    return json(await withSignedUrl(admin, current.data as GenerationRow));
  }

  return json(await withSignedUrl(admin, { ...(gen as GenerationRow), status: "completed", video_url: path }));
}

async function withSignedUrl(admin: Admin, gen: GenerationRow) {
  if (gen.status !== "completed" || !gen.video_url) {
    return { generationId: gen.id, status: gen.status, error: gen.error_message ?? undefined };
  }
  const { data, error } = await admin.storage.from(VIDEO_BUCKET).createSignedUrl(gen.video_url, SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) throw new Error("Não foi possível preparar o vídeo para exibição.");
  return { generationId: gen.id, status: "completed", videoUrl: data.signedUrl };
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return json({ error: "Entre na sua conta para continuar." }, 401);




    const userResponse = await userResponseFor(authorization);
    if (!userResponse.ok) return json({ error: "Sua sessão expirou. Entre novamente." }, 401);
    const user = (await userResponse.json()) as { id?: string };
    if (!user.id) return json({ error: "Sua sessão expirou. Entre novamente." }, 401);

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const admin = createServiceClient();

    if (body?.['action'] === "status") return await checkGeneration(admin, user.id, body);
    return await startGeneration(admin, user.id, body ?? {});
  } catch (err) {
    console.error("generate-influencer-video failed", err);
    return json({ error: "Não foi possível gerar o vídeo. Tente novamente." }, 500);
  }
}
