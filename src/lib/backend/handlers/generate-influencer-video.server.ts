import { createServiceClient, createUserClient, env, type AnyClient } from "../clients.server";
import { serviceFetch, userResponseFor, backendConfigured } from "./shared/supabase-http.server";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_DURATIONS = [4, 6, 8];
const VEO_MODEL = "veo-3.1-fast-generate-preview";
const VEO_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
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

function getApiKey(): string {
  const apiKey = env("GEMINI_API_KEY") ?? env("GOOGLE_AI_API_KEY");
  if (!apiKey) throw new Error("VIDEO_API_KEY_NOT_CONFIGURED");
  return apiKey;
}

function buildPrompt(plan: Record<string, unknown> | null, brief: Record<string, unknown> | null, durationSeconds: number): string {
  const criadora = plan?.['criadora'] as Record<string, string> | undefined;
  const roteiro = plan?.['roteiro'] as Record<string, unknown> | undefined;
  const scenes = (roteiro?.['cenas'] as Record<string, string>[]) ?? [];
  const sceneText = scenes
    .map((scene) => `${scene['acao'] ?? ""}. Says in Portuguese: "${scene['fala'] ?? ""}". Expression: ${scene['expressao'] ?? ""}.`)
    .join(" ");
  const prompt = [
    `A ${durationSeconds} second ${brief?.['format'] === "horizontal" ? "horizontal" : "vertical"} social media video.`,
    criadora ? `Character: ${criadora['nome']}, ${criadora['aparencia']}. Personality: ${criadora['personalidade']}.` : "",
    `Hook: ${String(roteiro?.['gancho'] ?? "")}`,
    sceneText,
    `Call to action: ${String(roteiro?.['chamadaFinal'] ?? "")}`,
    brief?.['style'] ? `Visual style: ${String(brief['style'])}.` : "",
    "Natural lighting, smooth camera movement, product clearly visible, realistic and professional look.",
  ].filter(Boolean).join(" ");
  return prompt.slice(0, 2000);
}

async function startVeoOperation(apiKey: string, prompt: string, durationSeconds: number, format: string): Promise<string> {
  const response = await fetch(`${VEO_BASE_URL}/models/${VEO_MODEL}:predictLongRunning`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      instances: [{ prompt }],
      parameters: {
        aspectRatio: ASPECT_RATIOS[format] ?? "9:16",
        durationSeconds,
        personGeneration: "allow_adult",
        sampleCount: 1,
      },
    }),
  });
  if (!response.ok) throw new Error(`A IA de vídeo não aceitou a solicitação (código ${response.status}).`);
  const payload = await response.json();
  if (typeof payload?.name !== "string") throw new Error("A IA de vídeo não retornou um identificador de geração.");
  return payload.name;
}

async function fetchVeoOperation(apiKey: string, operation: string): Promise<Record<string, any>> {
  const response = await fetch(`${VEO_BASE_URL}/${operation}`, {
    headers: { "x-goog-api-key": apiKey },
  });
  if (!response.ok) throw new Error(`Não foi possível consultar a geração (código ${response.status}).`);
  return await response.json();
}

function extractVideoUri(operation: Record<string, any>): string | null {
  const response = operation['response'] ?? {};
  const samples = response.generateVideoResponse?.generatedSamples ?? response.generatedVideos ?? [];
  const uri = samples[0]?.video?.uri;
  return typeof uri === "string" ? uri : null;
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
  if (!ALLOWED_DURATIONS.includes(durationSeconds)) return json({ error: "Duração inválida." }, 400);

  const apiKey = getApiKey();

  const { data: campaign, error: campaignError } = await admin
    .from("influencer_campaigns")
    .select("id, user_id, status, plan, brief")
    .eq("id", campaignId)
    .eq("user_id", userId)
    .maybeSingle();
  if (campaignError) throw campaignError;
  if (!campaign) return json({ error: "Campanha não encontrada." }, 404);
  if (campaign.status !== "completed") return json({ error: "O roteiro precisa estar aprovado antes de gerar o vídeo." }, 400);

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
    const operation = await startVeoOperation(apiKey, prompt, durationSeconds, format);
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

  const apiKey = getApiKey();
  const ageMs = Date.now() - new Date(gen.created_at).getTime();
  if (ageMs > STALE_GENERATION_MS) {
    await failGeneration(admin, gen as GenerationRow, "A geração demorou mais que o esperado. Seus créditos foram devolvidos.");
    return json({ generationId, status: "failed", error: "A geração demorou mais que o esperado. Seus créditos foram devolvidos." });
  }
  if (!gen.provider_operation) return json({ generationId, status: "processing" });

  let operation: Record<string, any>;
  try {
    operation = await fetchVeoOperation(apiKey, gen.provider_operation);
  } catch {
    // A transient provider/API outage is not evidence that generation failed.
    // Keep the reservation and let the client retry status polling.
    return json({ generationId, status: "processing" });
  }
  if (!operation['done']) return json({ generationId, status: "processing" });

  const failure = operation['error']?.message ?? (operation['response']?.raiMediaFilteredCount ? "O conteúdo foi bloqueado pelas regras de segurança da IA." : null);
  const uri = failure ? null : extractVideoUri(operation);
  if (failure || !uri) {
    const message = failure ?? "A IA não retornou um vídeo.";
    await failGeneration(admin, gen as GenerationRow, message);
    return json({ generationId, status: "failed", error: message });
  }

  const download = await fetch(uri, { headers: { "x-goog-api-key": apiKey } });
  if (!download.ok) {
    await failGeneration(admin, gen as GenerationRow, `Não foi possível baixar o vídeo gerado (código ${download.status}).`);
    return json({ generationId, status: "failed", error: "Não foi possível baixar o vídeo gerado." });
  }
  const bytes = new Uint8Array(await download.arrayBuffer());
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
    if (err instanceof Error && err.message === "VIDEO_API_KEY_NOT_CONFIGURED") {
      return json({ error: "A geração de vídeo ainda não está disponível. Tente mais tarde." }, 503);
    }
    console.error("generate-influencer-video failed", err);
    return json({ error: "Não foi possível gerar o vídeo. Tente novamente." }, 500);
  }
}
