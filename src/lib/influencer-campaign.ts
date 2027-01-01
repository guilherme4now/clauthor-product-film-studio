import { invokeFunction } from '@/lib/backend/invoke';
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export type VideoFormat = "vertical" | "horizontal";
export type CampaignStatus = "planning" | "completed" | "failed";
export type VideoGenStatus = "queued" | "processing" | "completed" | "failed" | "refunded";

export const VIDEO_FORMATS: { value: VideoFormat; label: string; hint: string }[] = [
  { value: "vertical", label: "Vertical", hint: "Reels, TikTok e Stories" },
  { value: "horizontal", label: "Horizontal", hint: "YouTube e anúncios" },
];

// Product-image videos use 8 seconds for better motion and speech; shorter legacy prices remain in CREDIT_COSTS.
export const VIDEO_DURATIONS = [8] as const;

export const CREDIT_COSTS: Record<number, number> = {
  4: 1,
  6: 2,
  8: 3,
};

export const STYLE_SUGGESTIONS = ["Clean e minimalista", "Divertido e animado", "Luxo e sofisticado", "Natural e casual"];

export interface CampaignBrief {
  description: string;
  format: VideoFormat;
  durationSeconds: number;
  style: string;
}

export interface CampaignScene {
  ordem: number;
  duracaoSegundos: number;
  acao: string;
  fala: string;
  expressao: string;
}

export interface CampaignPlan {
  analistaProduto: { produtoResumo: string; dadosFaltantes: string[]; observacoes: string };
  estrategista: { publicoAlvo: string; posicionamento: string; tom: string };
  criadora: { nome: string; aparencia: string; personalidade: string; estiloComunicacao: string };
  roteiro: { gancho: string; cenas: CampaignScene[]; chamadaFinal: string };
  revisora: { aprovado: boolean; ajustes: string[]; limitacoes: string[] };
}

export interface Campaign {
  id: string;
  status: CampaignStatus;
  brief: CampaignBrief | null;
  plan: CampaignPlan | null;
  errorMessage: string | null;
  demoMode: boolean;
  createdAt: string;
}

export interface VideoGeneration {
  id: string;
  status: VideoGenStatus;
  durationSeconds: number;
  creditsCost: number;
  videoUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CampaignRow {
  id: string;
  status: string;
  brief: CampaignBrief | null;
  plan: CampaignPlan | null;
  error_message: string | null;
  created_at: string;
}

const CAMPAIGN_STATUSES: CampaignStatus[] = ["planning", "completed", "failed"];

function toCampaign(row: CampaignRow): Campaign {
  if (!CAMPAIGN_STATUSES.includes(row.status as CampaignStatus)) throw new Error("Status da campanha desconhecido.");
  return {
    id: row.id,
    status: row.status as CampaignStatus,
    brief: row.brief,
    plan: row.plan,
    errorMessage: row.error_message,
    demoMode: false,
    createdAt: row.created_at ?? '',
  };
}

export async function loadLatestCampaign(draftId: string): Promise<Campaign | null> {
  const { data, error } = await supabase
    .from("influencer_campaigns")
    .select("id, status, brief, plan, error_message, created_at")
    .eq("draft_id", draftId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar o vídeo deste rascunho.");
  return data ? toCampaign(data as unknown as CampaignRow) : null;
}

async function readFunctionError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => null);
    if (body && typeof body.error === "string") return body.error;
  }
  return "Não foi possível preparar o vídeo. Tente novamente.";
}

export async function requestCampaignPlan(draftId: string, brief: CampaignBrief): Promise<{ campaign: Campaign; demoMode: boolean; demoMessage?: string }> {
  const { data, error } = await invokeFunction("plan-influencer-campaign", {
    body: { draftId, brief },
  });
  if (error) throw new Error(await readFunctionError(error));

  const response = data as { campaignId?: unknown; plan?: unknown; demoMode?: boolean; demoMessage?: string } | null;
  if (!response || typeof response.campaignId !== "string" || !response.plan) {
    throw new Error("A resposta do servidor veio incompleta. Tente novamente.");
  }

  const campaign: Campaign = {
    id: response.campaignId,
    status: "completed",
    brief,
    plan: response.plan as CampaignPlan,
    errorMessage: null,
    demoMode: response.demoMode ?? false,
    createdAt: new Date().toISOString(),
  };

  return {
    campaign,
    demoMode: response.demoMode ?? false,
    demoMessage: response.demoMessage,
  };
}

export async function getUserCredits(): Promise<number> {
  const { data, error } = await supabase
    .from("company_profiles")
    .select("credits")
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar seus créditos.");
  const credits = (data as { credits?: number } | null)?.credits;
  if (typeof credits !== 'number' || !Number.isFinite(credits) || credits < 0) throw new Error('Não foi possível confirmar o saldo.');
  return credits;
}

export async function getCreditPricing(requireConfigured = false): Promise<Record<number, number>> {
  const { data, error } = await supabase
    .from("credit_pricing")
    .select("pricing")
    .eq("id", "influencer_video")
    .maybeSingle();
  if (error || !data) {
    if (requireConfigured) throw new Error('Não foi possível consultar o preço do vídeo.');
    return CREDIT_COSTS;
  }
  const raw = (data as { pricing: Record<string, number> }).pricing;
  const result: Record<number, number> = {};
  for (const [key, val] of Object.entries(raw ?? {})) {
    const price = Number(val);
    if (Number.isInteger(price) && price > 0) result[Number(key)] = price;
  }
  if (requireConfigured && VIDEO_DURATIONS.some(seconds => !result[seconds])) throw new Error('Preço do vídeo não configurado.');
  return Object.keys(result).length > 0 ? result : CREDIT_COSTS;
}

export type ReferenceProblem = { code: 'PRODUCT_IMAGE' | 'FACE_IMAGE'; message: string; reason?: 'missing' | 'format' | 'unavailable' };
export async function validateInfluencerVideoReference(campaignId: string, durationSeconds: number, repairProduct = false): Promise<{ ready: true } | { ready: false; problem?: ReferenceProblem; message: string }> {
  const { data, error } = await invokeFunction('generate-influencer-video', {body: {action: repairProduct ? 'repair-product-reference' : 'validate-reference', campaignId, durationSeconds}});
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const result = await error.context.json().catch(() => null);
      if (result?.noCharge === true && (result.code === 'PRODUCT_IMAGE' || result.code === 'FACE_IMAGE') && typeof result.error === 'string') {
        return {ready:false, problem:{code:result.code,message:result.error,reason:result.reason}, message:result.error};
      }
      if (typeof result?.error === 'string') return {ready:false,message:result.error};
    }
    return {ready:false,message:'Não foi possível verificar as fotos. Tente verificar novamente.'};
  }
  return data?.ready === true ? {ready:true} : {ready:false,message:'Não foi possível confirmar as fotos.'};
}

export async function generateVideo(campaignId: string, durationSeconds: number): Promise<{ generationId: string }> {
  const { data, error } = await invokeFunction("generate-influencer-video", {
    body: { campaignId, durationSeconds },
  });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      if (body?.noCharge === true && (body.code === 'PRODUCT_IMAGE' || body.code === 'FACE_IMAGE')) {
        throw Object.assign(new Error(body.error || 'A foto precisa ser corrigida.'), { referenceProblem: {code:body.code, message:body.error} as ReferenceProblem });
      }
      // An HTTP error may still carry the persisted job ID (e.g. a provider
      // rejected a job after reservation). Recover that exact job, never start another.
      if (typeof body?.generationId === 'string' && body.generationId) return { generationId: body.generationId };
      const message = typeof body?.error === 'string' ? body.error : 'Não foi possível confirmar o pedido de vídeo.';
      const noCharge = body?.code !== 'ACTIVE_VIDEO_GENERATION' &&
        (body?.noCharge === true || [400, 401, 402, 404].includes(error.context.status));
      throw Object.assign(new Error(message), { definiteNoCharge: noCharge });
    }
    throw new Error(await readFunctionError(error));
  }
  const response = data as { generationId?: unknown } | null;
  if (!response || typeof response.generationId !== "string") {
    throw new Error("A resposta do servidor veio incompleta. Tente novamente.");
  }
  return { generationId: response.generationId };
}

export async function getVideoStatus(generationId: string): Promise<{ status: VideoGenStatus; videoUrl: string | null; error?: string; message?: string; reviewRequired?: boolean }> {
  const { data, error } = await invokeFunction("generate-influencer-video", {
    body: { action: "status", generationId },
  });
  if (error) throw new Error(await readFunctionError(error));
  const response = data as { status?: unknown; videoUrl?: unknown; error?: unknown; message?: unknown; reviewRequired?: unknown } | null;
  if (!response || typeof response.status !== "string") {
    throw new Error("A resposta do servidor veio incompleta. Tente novamente.");
  }
  return {
    status: response.status as VideoGenStatus,
    videoUrl: typeof response.videoUrl === "string" ? response.videoUrl : null,
    error: typeof response.error === "string" ? response.error : undefined,
    message: typeof response.message === "string" ? response.message : undefined,
    reviewRequired: response.reviewRequired === true,
  };
}

export async function requestInfluencerVideoReview(generationId: string): Promise<{ ticketId: string; message: string }> {
  const { data, error } = await invokeFunction('generate-influencer-video', { body: { action: 'request-review', generationId } });
  if (error) throw new Error(await readFunctionError(error));
  if (typeof data?.ticketId !== 'string') throw new Error('Não foi possível confirmar a solicitação de revisão.');
  return { ticketId: data.ticketId, message: typeof data.message === 'string' ? data.message : 'Revisão solicitada.' };
}

export async function loadVideoGenerations(campaignId?: string): Promise<VideoGeneration[]> {
  let query = supabase
    .from("video_generations")
    .select("id, status, duration_seconds, credits_cost, video_url, error_message, created_at, updated_at")
    .order("created_at", { ascending: false })
    .limit(20);
  if (campaignId) {
    query = query.eq("campaign_id", campaignId);
  }
  const { data, error } = await query;
  if (error) throw new Error("Não foi possível carregar o histórico de vídeos.");
  return (data ?? []).map((row) => ({
    id: row.id,
    status: row.status as VideoGenStatus,
    durationSeconds: row.duration_seconds,
    creditsCost: row.credits_cost,
    videoUrl: row.video_url,
    errorMessage: row.error_message,
    createdAt: row.created_at ?? "",
    updatedAt: row.updated_at ?? row.created_at ?? "",
  }));
}

export const VIDEO_STATUS_LABELS: Record<VideoGenStatus, string> = {
  queued: "Aguardando confirmação",
  processing: "Processando",
  completed: "Concluído",
  failed: "Falhou",
  refunded: "Créditos devolvidos",
};
