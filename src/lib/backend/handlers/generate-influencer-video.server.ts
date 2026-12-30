import { readReferenceImage } from './shared/video-reference.server';
import { isSharedBrandProductPath, isProjectMediaPath } from '@/lib/branding/brand-project-media';
import { GatewayError, PaymentRequiredError, RateLimitError, downloadVideo, getVideo, type VeoInlineMedia } from '@lovable.dev/ai-gateway';
import { createServiceClient, type AnyClient } from "../clients.server";
import { checkHiggsfieldJob, loadHiggsfieldConfig } from "./shared/higgsfield.server";
import { userResponseFor } from "./shared/supabase-http.server";
import {
  downloadDirectGoogleVeoVideo,
  loadBackupAICredentials,
  pollDirectGoogleVeoJob,
  startDirectGoogleVeoJob,
} from "@/lib/ai/ai-failover.server";
import {
  buildInfluencerVideoPrompt,
  INFLUENCER_VIDEO_NEGATIVE_PROMPT,
} from "@/lib/influencer-photorealism-prompt";

import { loadBrandInfluencerVersion } from "@/lib/branding/brand-influencer-identity.server";
import { isDefiniteVideoRejection } from "@/lib/ai/omni-video.server";
import { brandIdentityPlanFields } from "@/lib/branding/brand-influencer-identity";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_DURATIONS = [8];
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

type GatewayVideoJob = {
  id?: string;
  status?: "queued" | "in_progress" | "completed" | "failed";
  error?: { message?: string };
};

function videoGatewayError(error: unknown, fallback: string): Error {
  if (error instanceof RateLimitError) return new Error("Muitos vídeos sendo gerados ao mesmo tempo. Espere um pouco e tente de novo.");
  if (error instanceof PaymentRequiredError) {
    return new Error(
      "O motor de vídeo atingiu o limite temporário de processamento. Consulte o saldo para confirmar qualquer estorno antes de tentar novamente.",
    );
  }
  if (error instanceof GatewayError) {
    console.error("generate-influencer-video gateway error", error.code, error.httpStatus, error.ids, error.message);
    return new Error(error.message ? `${fallback} (${error.message.slice(0, 140)})` : fallback);
  }
  return error instanceof Error ? error : new Error(fallback);
}

function referenceFailure(kind: 'product' | 'reference', reason: 'missing' | 'format' | 'unavailable', official = false) {
  const label = kind === 'product' ? 'foto do produto' : official ? 'foto oficial da influencer' : 'foto do rosto';
  const message = reason === 'format' ? `A ${label} não está em JPG ou PNG válido. Envie novamente a imagem do mesmo ${kind === 'product' ? 'produto' : 'rosto'}.`
    : reason === 'missing' ? `Envie a ${label} antes de gerar.` : `Não conseguimos carregar a ${label} salva. Tente recuperá-la ou envie outra foto.`;
  return json({ error: message, code: kind === 'product' ? 'PRODUCT_IMAGE' : 'FACE_IMAGE', reason, noCharge: true }, 400);
}

async function startVeoJob(prompt: string, durationSeconds: number, format: string, productImage: VeoInlineMedia, characterReference?: VeoInlineMedia): Promise<string> {
  const aspectRatio = (ASPECT_RATIOS[format] ?? "9:16") as "9:16" | "16:9";
  const negativePrompt = INFLUENCER_VIDEO_NEGATIVE_PROMPT;

  try {
    const { submitOmniFirstVideo } = await import("@/lib/ai/omni-video.server");
    const submitted = await submitOmniFirstVideo({
      prompt,
      aspectRatio,
      durationSeconds,
      imageBase64: productImage.bytesBase64Encoded,
      imageMimeType: productImage.mimeType ?? "image/jpeg",
      characterReference,
      negativePrompt,
      preferHighRes: false,
      exactDuration: true,
    });
    return submitted.jobId;
  } catch (error) {
    const wrapped=videoGatewayError(error, "A IA de vídeo não aceitou a solicitação. Tente novamente.");
    wrapped.cause=error;
    throw wrapped;
  }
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

async function startGeneration(admin: Admin, userId: string, body: Record<string, unknown>, authorization: string): Promise<Response> {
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
  const review = (campaign.plan as { revisora?: { aprovado?: unknown } } | null)?.revisora;
  if (!body['action'] && review?.aprovado !== true) return json({ error: 'Revise e ajuste o roteiro antes de gerar o vídeo. Nenhum crédito de vídeo foi utilizado.', noCharge: true }, 400);
  const approvedDuration = (campaign.brief as { durationSeconds?: unknown } | null)?.durationSeconds;
  if (approvedDuration !== undefined && approvedDuration !== durationSeconds) return json({ error: 'A duração não corresponde ao roteiro aprovado.', noCharge: true }, 400);

  const { data: draft, error: draftError } = await admin
    .from("influencer_drafts")
    .select("product_image_path, reference_image_path, product")
    .eq("id", campaign.draft_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (draftError) throw draftError;
  const campaignBrief = campaign.brief as Record<string, unknown> | null;
  const brandProjectId = campaignBrief?.["brandProjectId"];
  const brandIdentityRevision = campaignBrief?.["brandIdentityRevision"];
  const hasBrandSnapshot = brandProjectId !== undefined || brandIdentityRevision !== undefined;
  let official = null;
  if (hasBrandSnapshot) {
    if (typeof brandProjectId !== "string" || typeof brandIdentityRevision !== "string" || typeof campaignBrief?.["productImagePath"] !== "string") {
      return json({error:"Identidade oficial do roteiro inválida. Prepare um novo roteiro."},400);
    }
    try { official = await loadBrandInfluencerVersion(userId,brandProjectId,brandIdentityRevision); }
    catch { return json({error:"A versão oficial usada no roteiro está indisponível. Prepare um novo roteiro."},400); }
  }
  const repair = body['action'] === 'repair-product-reference';
  if (repair && (!official || !draft || draft.product?.brandProjectId !== brandProjectId || !draft.product?.confirmed)) {
    return json({error:'Não foi possível vincular a nova foto a este roteiro de marca.'},400);
  }
  const productPath = official && !repair ? String(campaignBrief?.["productImagePath"]) : draft?.product_image_path;
  if (repair && (typeof productPath !== 'string' || !productPath.startsWith(`${userId}/influencer/product-`))) {
    return json({error:'Envie uma nova foto do mesmo produto antes de continuar.'},400);
  }
  if (!productPath) {
    return referenceFailure("product", "missing");
  }
  if (isSharedBrandProductPath(productPath) && (!official || typeof brandProjectId !== 'string' || !isProjectMediaPath(userId,brandProjectId,'product',productPath))) {
    return json({ error: 'A foto do produto não pertence à marca deste roteiro.' }, 400);
  }
  const productRead = await readReferenceImage(admin, userId, productPath, authorization);
  if (!productRead.ok) return referenceFailure('product', productRead.reason);
  const productImage = productRead.media;
  // Repair is an explicit action after a new draft photo has been saved.
  // Keep the original official portrait and script, and guard concurrent updates.
  if (repair && productPath !== campaignBrief?.["productImagePath"]) {
    const { data: updated, error } = await admin.from('influencer_campaigns')
      .update({brief:{...campaignBrief,productImagePath:productPath},updated_at:new Date().toISOString()})
      .eq('id',campaignId).eq('user_id',userId).eq('status','completed')
      .eq('brief->>productImagePath',String(campaignBrief?.["productImagePath"])).select('id').maybeSingle();
    if (error || !updated) return json({error:'Não foi possível atualizar a foto deste roteiro. Verifique novamente.'},409);
  }
  const facePath = official?.referencePath ?? draft?.reference_image_path;
  const faceRead = facePath ? await readReferenceImage(admin, userId, facePath, authorization) : null;
  if (faceRead && !faceRead.ok) return referenceFailure('reference', faceRead.reason, Boolean(official));
  const influencerFaceImage = faceRead?.ok ? faceRead.media : null;
  // A preflight is deliberately read-only: no pricing, quota, reservation or generation.
  if (body['action'] === 'validate-reference' || repair) return json({ ready: true });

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
      return json({ error: "Já existe uma geração pendente. Abra o vídeo anterior no histórico ou solicite suporte pelo pedido. Não pague novamente.", code: "ACTIVE_VIDEO_GENERATION", noCharge: true }, 409);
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

  const prompt = buildInfluencerVideoPrompt({
    plan: official ? { ...(campaign.plan as Record<string, unknown> | null), criadora: brandIdentityPlanFields(official.profile) } : campaign.plan as Record<string, unknown> | null,
    brief: campaign.brief as Record<string, unknown> | null,
    durationSeconds,
    hasInfluencerReference: Boolean(influencerFaceImage),
    officialSpeechStyle: official ? `${official.profile.languageAccent} · ${official.profile.speechStyle}` : undefined,
  });
  const format = String((campaign.brief as Record<string, unknown> | null)?.['format'] ?? "vertical");

  let operation: string | null = null;
  let uncertainSubmission = false;
  // Eight seconds and a supplied face are part of the approved request.
  // Higgsfield's configured adapter only submits 5/10s; do not silently substitute it.
  try {
    let primaryErr: unknown = null;
    try {
      operation = await startVeoJob(prompt, durationSeconds, format, productImage, influencerFaceImage ?? undefined);
    } catch (err) {
      primaryErr = err;
      uncertainSubmission = !isDefiniteVideoRejection(err);
    }
    if (!operation && !uncertainSubmission && !influencerFaceImage) {
      // A null result means no configured/accepting backup, not an uncertain charge.
      try {
        operation = await startDirectGoogleVeoJob({
          prompt, aspectRatio: (ASPECT_RATIOS[format] ?? "9:16") as "9:16" | "16:9",
          durationSeconds, productImage, negativePrompt: INFLUENCER_VIDEO_NEGATIVE_PROMPT,
          strictSubmission: true,
        });
      } catch (err) {
        uncertainSubmission = true;
        throw err;
      }
    }
    if (!operation) throw primaryErr ?? new Error("Nenhum motor compatível de vídeo disponível no momento.");

    const { data: savedOperation, error: saveOperationError } = await admin.from("video_generations")
      .update({ provider_operation: operation, updated_at: new Date().toISOString() })
      .eq("id", genRecord.id)
      .eq("user_id", userId)
      .eq("status", "processing")
      .select("id")
      .maybeSingle();
    if (saveOperationError || !savedOperation) {
      throw saveOperationError ?? new Error("Não foi possível salvar o identificador da geração.");
    }
    return json({ generationId: genRecord.id, status: "processing" });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao iniciar a geração do vídeo.";
    if (operation || uncertainSubmission) {
      console.error("[influencer-video] accepted operation requires reconciliation", genRecord.id, operation);
      try { await admin.from("audit_logs").insert({user_id:userId,event_type:"billing_video_reconciliation",metadata:{generationId:genRecord.id,providerOperation:operation}}); } catch { /* generation record remains */ }
      return json({generationId:genRecord.id,status:"processing",message:"A geração está em verificação. Não inicie outro vídeo até confirmar seu saldo."});
    }
    await failGeneration(admin, genRecord as GenerationRow, message);
    return json({ generationId: genRecord.id, status: "failed", error: message }, 502);
  }
}

// Recover a provider job that was accepted but whose first database update failed.
// The audit entry is written only by the server and scoped to the same owner/attempt.
async function restoreProviderOperation(admin: Admin, userId: string, generationId: string): Promise<string | null> {
  try {
    const { data, error } = await admin.from('audit_logs')
      .select('metadata').eq('user_id', userId).eq('event_type', 'billing_video_reconciliation')
      .eq('metadata->>generationId', generationId).order('created_at', { ascending: false }).limit(10);
    if (error || !data) return null;
    const operations = [...new Set(data.map(row => (row.metadata as { providerOperation?: unknown } | null)?.providerOperation)
      .filter((value): value is string => typeof value === 'string' && value.length > 0 && value.length <= 2048 && !/\s/.test(value)))];
    if (operations.length !== 1) return null;
    const operation = operations[0];
    const { data: restored, error: restoreError } = await admin.from('video_generations')
      .update({ provider_operation: operation, updated_at: new Date().toISOString() })
      .eq('id', generationId).eq('user_id', userId).eq('status', 'processing').is('provider_operation', null)
      .select('id').maybeSingle();
    return !restoreError && restored ? operation : null;
  } catch { return null; }
}

// Explicit owner action; this does not create a new video or alter credits.
async function requestGenerationReview(admin: Admin, userId: string, gen: GenerationRow): Promise<Response> {
  if (gen.status !== 'processing' && gen.status !== 'queued') return json({ error: 'Este pedido já foi finalizado. Consulte o histórico.' }, 409);
  if (!Number.isFinite(Date.parse(gen.created_at)) || Date.now() - Date.parse(gen.created_at) < STALE_GENERATION_MS) {
    return json({ error: 'O pedido ainda está no prazo de processamento. Consulte o status.' }, 409);
  }
  const subject = '[UGC] Revisão de geração ' + gen.id;
  const { data: existing, error } = await admin.from('support_tickets').select('id')
    .eq('user_id', userId).eq('subject', subject).limit(1).maybeSingle();
  if (error) throw error;
  if (existing?.id) return json({ ticketId: existing.id, message: 'Seu pedido de revisão já está registrado.' });
  const { data: ticket, error: ticketError } = await admin.from('support_tickets').insert({
    user_id: userId, subject, message: 'O vídeo permanece sem confirmação. Verificar a entrega e o saldo do pedido ' + gen.id + ' antes de autorizar uma nova geração.',
    priority: 'high', status: 'open',
  }).select('id').single();
  if (ticketError || !ticket) return json({ error: 'Não foi possível registrar a revisão. Tente novamente usando o mesmo pedido.' }, 503);
  return json({ ticketId: ticket.id, message: 'Revisão solicitada. Acompanhe em Minha Conta > Suporte.' });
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

  if (body['action'] === 'request-review') return requestGenerationReview(admin, userId, gen as GenerationRow);

  if (gen.status === "completed" && gen.video_url) {
    return json(await withSignedUrl(admin, gen as GenerationRow));
  }
  if (gen.status !== "processing") {
    if (gen.status === "queued") return json({ generationId, status: "queued", reviewRequired: Date.now() - Date.parse(gen.created_at) >= STALE_GENERATION_MS, message: "Pedido na fila de geração." });
    return json({ generationId, status: gen.status, error: gen.error_message ?? "Não foi possível gerar o vídeo." });
  }

  const ageMs = Date.now() - new Date(gen.created_at).getTime();
  if (!gen.provider_operation) {
    const recovered = await restoreProviderOperation(admin, userId, generationId);
    if (recovered) gen.provider_operation = recovered;
  }
  if (!gen.provider_operation) {
    const reviewRequired = ageMs >= STALE_GENERATION_MS;
    return json({ generationId, status: "processing", reviewRequired,
      message: reviewRequired ? "O motor ainda não confirmou o pedido. Solicite uma revisão sem gerar ou pagar novamente." : "Aguardando confirmação do motor de vídeo." });
  }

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
      return json({ generationId, status: "processing", message: msg });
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
      return json({ generationId, status: "processing", message: msg });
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
      return json({ generationId, status: "processing", message: msg });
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
      return json({ generationId, status: "processing", message });
    }
  }
  // Do not mark a provider response containing HTML/JSON/empty bytes as a delivered MP4.
  if (bytes.length < 16 || String.fromCharCode(...bytes.subarray(4, 8)) !== 'ftyp') {
    return json({ generationId, status: 'processing', reviewRequired: ageMs >= STALE_GENERATION_MS,
      message: 'O arquivo retornado não é um MP4 válido. A entrega precisa ser confirmada.' });
  }
  const path = `${userId}/${gen.id}.mp4`;
  const { error: uploadError } = await admin.storage
    .from(VIDEO_BUCKET)
    .upload(path, bytes, { contentType: "video/mp4", upsert: true });
  if (uploadError) {
    return json({ generationId, status: "processing", message: "Aguardando sincronização do vídeo gerado." });
  }

  const { data: completed } = await admin
    .from("video_generations")
    .update({ status: "completed", video_url: path, error_message: null, updated_at: new Date().toISOString() })
    .eq("id", gen.id)
    .eq("user_id", userId)
    .eq("status", "processing")
    .select("id");
  if (!completed || completed.length === 0) {
    const current = await admin.from("video_generations").select("id, user_id, status, credits_cost, video_url, error_message, provider_operation, created_at").eq("id", gen.id).eq("user_id", userId).single();
    if (!current.data || current.data.status === "processing") return json({generationId, status:"processing", message:"Vídeo recebido. Aguardando sincronização."});
    return json(await withSignedUrl(admin, current.data as GenerationRow));
  }

  return json(await withSignedUrl(admin, { ...(gen as GenerationRow), status: "completed", video_url: path }));
}

async function withSignedUrl(admin: Admin, gen: GenerationRow) {
  if (gen.status !== "completed" || !gen.video_url) {
    return { generationId: gen.id, status: gen.status, error: gen.error_message ?? undefined };
  }
  if (!gen.video_url.startsWith(`${gen.user_id}/`) || gen.video_url.split('/').some(segment => !segment || segment === '.' || segment === '..' || !/^[a-zA-Z0-9._-]+$/.test(segment))) {
    throw new Error('Referência de vídeo inválida.');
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

    if (body?.['action'] === "status" || body?.['action'] === "request-review") return await checkGeneration(admin, user.id, body);
    if (body?.['action'] && !['validate-reference', 'repair-product-reference'].includes(String(body['action']))) return json({error:'Ação inválida.'},400);
    return await startGeneration(admin, user.id, body ?? {}, authorization);
  } catch (err) {
    console.error("generate-influencer-video failed", err);
    return json({ error: "Não foi possível gerar o vídeo. Tente novamente." }, 500);
  }
}

