import { geminiFetch } from "./gateway-fetch.server";
import { env, type AnyClient } from "../../clients.server";

const TEXT_MODEL = "gemini-2.5-flash";
const IMAGE_MODEL = "gemini-2.5-flash-image";
const RESERVE_TOKENS = 6000;

/** The specialists the coordinator can hand a WhatsApp message to. */
export const WHATSAPP_SPECIALISTS = [
  { name: "Estrategista de Marketing", does: "planos de marketing, campanhas, posicionamento, público-alvo, calendário" },
  { name: "Copywriter", does: "textos de venda, legendas, anúncios, e-mails, roteiros, headlines" },
  { name: "Social Media", does: "posts, ideias de conteúdo, hashtags, Instagram, TikTok, LinkedIn" },
  { name: "Diretor de Arte", does: "criar imagens, artes, fotos de produto, mockups, banners (gera a imagem)" },
  { name: "Vendas", does: "abordagem de clientes, follow-up, reativar clientes, scripts de WhatsApp, objeções" },
  { name: "Vídeos", does: "roteiros de vídeo, Reels, vídeos virais, influenciador IA" },
  { name: "Reputação", does: "responder avaliações, reclamações, Reclame Aqui, crise" },
  { name: "Jurídico", does: "dúvidas gerais sobre contratos, LGPD e termos (orientação, não substitui advogado)" },
];

export type BrainOutcome =
  | { kind: "text"; agent: string; text: string; tokens: number }
  | { kind: "image"; agent: string; text: string; imageBase64: string; mimeType: string; tokens: number }
  | { kind: "error"; userMessage: string; detail: string };

type HistoryItem = { direction: "in" | "out"; body: string | null; agent_name: string | null };

async function gemini(apiKey: string, model: string, body: unknown, timeoutMs: number) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let resp: Response;
    try {
      resp = await geminiFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      return { ok: false as const, status: 0, detail: String(error) };
    }
    if (resp.ok) return { ok: true as const, data: await resp.json() as any };
    const detail = (await resp.text()).slice(0, 400);
    if (resp.status !== 429 && resp.status < 500) return { ok: false as const, status: resp.status, detail };
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
  return { ok: false as const, status: 503, detail: "Max retries exceeded" };
}

function parts(data: any): any[] {
  return data?.candidates?.[0]?.content?.parts ?? [];
}

function tokensOf(data: any): number {
  const n = Number(data?.usageMetadata?.totalTokenCount ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function parseDecision(raw: string): { agent: string; reply: string; wants_image: boolean; image_prompt: string } | null {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    const obj = JSON.parse(cleaned);
    if (typeof obj?.reply !== "string") return null;
    return {
      agent: typeof obj.agent === "string" && obj.agent.trim() ? obj.agent.trim().slice(0, 60) : "Equipe Clauthor",
      reply: obj.reply.slice(0, 3500),
      wants_image: obj.wants_image === true,
      image_prompt: typeof obj.image_prompt === "string" ? obj.image_prompt.slice(0, 1500) : "",
    };
  } catch {
    return null;
  }
}

/** Runs the agent team for one WhatsApp message, with token reservation and settlement. */
export async function runWhatsAppBrain(admin: AnyClient, userId: string, message: string, history: HistoryItem[]): Promise<BrainOutcome> {
  const apiKey = (env("GEMINI_API_KEY") ?? env("GOOGLE_AI_API_KEY") ?? "lovable-ai-gateway");
  if (!apiKey) {
    return { kind: "error", userMessage: "Os agentes ainda não estão ativos: falta configurar a chave de IA no Clauthor.", detail: "missing GEMINI_API_KEY" };
  }

  const { data: profile } = await admin.from("company_profiles")
    .select("full_name, company_name, company_segment, company_size, goals, priority_problem, tokens_used, tokens_limit, tokens_reserved")
    .eq("id", userId).maybeSingle();
  if (!profile) return { kind: "error", userMessage: "Não encontrei sua conta no Clauthor. Termine o cadastro no site e tente de novo.", detail: "no profile" };

  const available = Number(profile.tokens_limit) - Number(profile.tokens_used) - Number(profile.tokens_reserved ?? 0);
  const reserved = Math.min(RESERVE_TOKENS, available);
  if (reserved < 500) return { kind: "error", userMessage: "Seus tokens deste ciclo acabaram. Recarregue no site do Clauthor para continuar.", detail: "quota" };

  const { error: reserveError } = await admin.rpc("reserve_agent_tokens", { p_user_id: userId, p_tokens: reserved });
  if (reserveError) return { kind: "error", userMessage: "Seus tokens deste ciclo acabaram. Recarregue no site do Clauthor para continuar.", detail: reserveError.message };

  let used = 0;
  const settle = async () => {
    const actual = Math.min(used, reserved);
    if (actual > 0) await admin.rpc("finalize_agent_tokens", { p_user_id: userId, p_reserved: reserved, p_actual: actual });
    else await admin.rpc("release_agent_tokens", { p_user_id: userId, p_reserved: reserved });
  };

  try {
    const team = WHATSAPP_SPECIALISTS.map((s) => `- ${s.name}: ${s.does}`).join("\n");
    const company = [
      `Empresa: ${profile.company_name}`,
      `Segmento: ${profile.company_segment}`,
      `Porte: ${profile.company_size}`,
      profile.goals?.length ? `Objetivos: ${profile.goals.join(", ")}` : "",
      profile.priority_problem ? `Problema prioritário: ${profile.priority_problem}` : "",
      `Responsável: ${profile.full_name}`,
    ].filter(Boolean).join("\n");

    const system = `Você é o coordenador da equipe de agentes de IA do Clauthor, conversando pelo WhatsApp com um cliente.
Escolha o especialista mais adequado para cada mensagem e responda como ele, em português do Brasil, de forma prática e curta (máximo 1200 caracteres), com formatação de WhatsApp (*negrito*, listas com •). Nunca use markdown de títulos (#).

Equipe:
${team}

Dados do cliente:
${company}

Quando o cliente pedir uma imagem, arte, foto ou banner, use o Diretor de Arte: wants_image=true, image_prompt com uma descrição visual detalhada em inglês (produto, cenário, luz, estilo, sem texto na imagem salvo se pedido) e reply com uma legenda curta para a imagem.
Para vídeos, explique que o vídeo é feito no Estúdio do site Clauthor (10, 14 ou 20 segundos) a partir da imagem escolhida.

Responda SOMENTE em JSON: {"agent": "<nome do especialista>", "reply": "<texto>", "wants_image": <true|false>, "image_prompt": "<texto ou vazio>"}`;

    const contents = history
      .filter((h) => h.body)
      .map((h) => ({ role: h.direction === "out" ? "model" : "user", parts: [{ text: h.direction === "out" ? JSON.stringify({ agent: h.agent_name ?? "Equipe Clauthor", reply: h.body, wants_image: false, image_prompt: "" }) : h.body! }] }));
    contents.push({ role: "user", parts: [{ text: message.slice(0, 4000) }] });

    const textResult = await gemini(apiKey, TEXT_MODEL, {
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: { temperature: 0.7, maxOutputTokens: 1500, responseMimeType: "application/json", thinkingConfig: { thinkingBudget: 0 } },
    }, 40000);
    if (!textResult.ok) {
      await settle();
      return { kind: "error", userMessage: "Os agentes tiveram um problema para responder agora. Tente de novo em alguns minutos.", detail: `text ${textResult.status}: ${textResult.detail}` };
    }
    used += tokensOf(textResult.data);
    const raw = parts(textResult.data).map((p: any) => p.text ?? "").join("");
    const decision = parseDecision(raw) ?? { agent: "Equipe Clauthor", reply: raw.slice(0, 3500), wants_image: false, image_prompt: "" };

    if (decision.wants_image && decision.image_prompt) {
      const imageResult = await gemini(apiKey, IMAGE_MODEL, {
        contents: [{ role: "user", parts: [{ text: decision.image_prompt }] }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
      }, 90000);
      if (imageResult.ok) {
        used += tokensOf(imageResult.data);
        const img = parts(imageResult.data).find((p: any) => p.inlineData?.data);
        if (img) {
          await settle();
          return { kind: "image", agent: decision.agent, text: decision.reply, imageBase64: img.inlineData.data, mimeType: img.inlineData.mimeType ?? "image/png", tokens: Math.min(used, reserved) };
        }
      }
      await settle();
      return { kind: "text", agent: decision.agent, text: `${decision.reply}\n\n_Não consegui gerar a imagem agora. Tente pedir de novo._`, tokens: Math.min(used, reserved) };
    }

    await settle();
    return { kind: "text", agent: decision.agent, text: decision.reply, tokens: Math.min(used, reserved) };
  } catch (error) {
    await settle().catch(() => undefined);
    return { kind: "error", userMessage: "Os agentes tiveram um problema para responder agora. Tente de novo em alguns minutos.", detail: String(error) };
  }
}
