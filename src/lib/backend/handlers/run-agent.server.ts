import { geminiFetch } from "./shared/gateway-fetch.server";
import { trySmartCheapChat } from "./shared/smart-ai-router.server";
import { createServiceClient, createUserClient, env, type AnyClient } from "../clients.server";
import { serviceFetch, userResponseFor, backendConfigured } from "./shared/supabase-http.server";
// Edge Function: run-agent
// Receives an allowed agent slug and the user's message, validates session + plan + quota,
// loads ONLY that agent's instructions from the database, calls the configured AI model
// (Google Gemini) using a server-side secret, records consumption, and returns the response.
// Never exposes the AI API key to the frontend.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface RunAgentRequest {
  agentSlug: string;
  message: string;
  conversationHistory?: { role: "user" | "assistant"; content: string }[];
}

const MAX_OUTPUT_TOKENS = 2000;
const MAX_INPUT_CHARS = 8000;
const INPUT_PREVIEW_LENGTH = 500;
const AI_MAX_RETRIES = 3;
const AI_RETRY_BASE_MS = 1000;
const GEMINI_MODEL = "gemini-2.0-flash";

interface GeminiContent {
  role: "user" | "model";
  parts: { text: string }[];
}

async function callGeminiWithRetry(
  apiKey: string,
  model: string,
  systemInstruction: string,
  contents: GeminiContent[],
  maxTokens: number,
  temperature: number,
): Promise<{ ok: boolean; status: number; text: string; data?: Record<string, unknown> }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  for (let attempt = 0; attempt < AI_MAX_RETRIES; attempt++) {
    const resp = await geminiFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: {
          maxOutputTokens: maxTokens,
          temperature,
        },
      }),
    });
    if (resp.ok) {
      return { ok: true, status: resp.status, text: "", data: await resp.json() };
    }
    const errorText = await resp.text();
    if (resp.status !== 429 && resp.status < 500) {
      return { ok: false, status: resp.status, text: errorText };
    }
    if (attempt < AI_MAX_RETRIES - 1) {
      await new Promise((r) => setTimeout(r, AI_RETRY_BASE_MS * Math.pow(2, attempt)));
    } else {
      return { ok: false, status: resp.status, text: errorText };
    }
  }
  return { ok: false, status: 503, text: "Max retries exceeded" };
}

function extractGeminiText(data: Record<string, unknown>): string {
  const candidates = data['candidates'] as Record<string, unknown>[] | undefined;
  if (!candidates || candidates.length === 0) return "";
  const content = candidates[0]!['content'] as Record<string, unknown> | undefined;
  if (!content) return "";
  const parts = content['parts'] as Record<string, string>[] | undefined;
  if (!parts || parts.length === 0) return "";
  return parts.map((p) => p['text'] ?? "").join("");
}

function extractGeminiTokens(data: Record<string, unknown>): number {
  const usage = data['usageMetadata'] as Record<string, number> | undefined;
  return usage?.['totalTokenCount'] ?? 0;
}

function toGeminiContents(
  systemPrompt: string,
  history: { role: "user" | "assistant"; content: string }[] | undefined,
  message: string,
): GeminiContent[] {
  const contents: GeminiContent[] = [];
  if (history) {
    for (const h of history) {
      contents.push({
        role: h.role === "assistant" ? "model" : "user",
        parts: [{ text: h.content }],
      });
    }
  }
  contents.push({ role: "user", parts: [{ text: message }] });
  return contents;
}

export async function handler(req: Request): Promise<Response> {

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Método não permitido." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = env("SUPABASE_URL")!;

  const aiApiKey = (env("GEMINI_API_KEY") ?? env("GOOGLE_AI_API_KEY") ?? "lovable-ai-gateway");

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Token de autenticação ausente." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userToken = authHeader.replace("Bearer ", "");

    // Validate the user's session by making a request with their token
    const userResponse = await userResponseFor(authHeader);

    if (!userResponse.ok) {
      return new Response(JSON.stringify({ error: "Sessão inválida." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userData = await userResponse.json();
    const userId: string = userData.id;

    const body: RunAgentRequest = await req.json();
    const { agentSlug, message, conversationHistory } = body;

    if (!agentSlug || !message || !message.trim()) {
      return new Response(JSON.stringify({ error: "Identificador do agente e mensagem são obrigatórios." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (message.length > MAX_INPUT_CHARS) {
      return new Response(JSON.stringify({ error: "Mensagem muito longa." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Use service role to bypass RLS for reading instructions and profile
    const serviceHeaders = {
      
      
      "Content-Type": "application/json",
    };

    // Load ONLY the requested agent's instructions
    const agentResponse = await serviceFetch(
      `${supabaseUrl}/rest/v1/agent_instructions?slug=eq.${encodeURIComponent(agentSlug)}&is_active=eq.true&select=id,name,description,instructions,license,license_notice`,
      { headers: serviceHeaders },
    );

    const agentData = await agentResponse.json();
    if (!agentData || agentData.length === 0) {
      return new Response(JSON.stringify({ error: "Agente não encontrado ou inativo." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const agent = agentData[0];

    // Check the user's plan and token quota
    const profileResponse = await serviceFetch(
      `${supabaseUrl}/rest/v1/company_profiles?id=eq.${userId}&select=tokens_used,tokens_limit,tokens_reserved,plan,role`,
      { headers: serviceHeaders },
    );

    const profileData = await profileResponse.json();
    if (!profileData || profileData.length === 0) {
      return new Response(JSON.stringify({ error: "Perfil não encontrado." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const profile = profileData[0];
    const availableTokens = profile.tokens_limit - profile.tokens_used - (profile.tokens_reserved ?? 0);
    const reservedTokens = Math.min(MAX_OUTPUT_TOKENS, availableTokens);

    if (reservedTokens < 1) {
      await serviceFetch(`${supabaseUrl}/rest/v1/agent_runs`, {
        method: "POST",
        headers: serviceHeaders,
        body: JSON.stringify({
          user_id: userId,
          agent_slug: agentSlug,
          input_preview: message.substring(0, INPUT_PREVIEW_LENGTH),
          output_text: null,
          tokens_used: 0,
          status: "quota_exceeded",
        }),
      });

      return new Response(JSON.stringify({ error: "Cota de tokens excedida neste ciclo." }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const reservationResponse = await serviceFetch(`${supabaseUrl}/rest/v1/rpc/reserve_agent_tokens`, {
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({ p_user_id: userId, p_tokens: reservedTokens }),
    });

    if (!reservationResponse.ok) {
      return new Response(JSON.stringify({ error: "Cota de tokens excedida neste ciclo." }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build the system prompt
    const systemPrompt = `${agent.instructions}\n\n---\nLicense: ${agent.license}\n${agent.license_notice}`;
    const contents = toGeminiContents(systemPrompt, conversationHistory, message);

    // Call the AI model
    if (!aiApiKey) {
      await serviceFetch(`${supabaseUrl}/rest/v1/rpc/release_agent_tokens`, {
        method: "POST",
        headers: serviceHeaders,
        body: JSON.stringify({ p_user_id: userId, p_reserved: reservedTokens }),
      });
      return new Response(JSON.stringify({ error: "Modelo de IA não configurado. Peça ao administrador para definir a chave GEMINI_API_KEY.", agentName: agent.name }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // FinOps Smart Router: try ultra-cheap configured providers (DeepSeek / Groq / OpenRouter) for routine chat first,
    // seamlessly falling back to Lovable AI Gateway (Gemini) with zero downtime.
    const cheapResult = await trySmartCheapChat({
      systemPrompt,
      history: conversationHistory,
      message,
      maxTokens: reservedTokens,
    });

    let outputText = "";
    let tokensUsed = 0;

    if (cheapResult) {
      outputText = cheapResult.text;
      tokensUsed = cheapResult.tokensUsed;
    } else {
      const aiResult = await callGeminiWithRetry(aiApiKey, GEMINI_MODEL, systemPrompt, contents, reservedTokens, 0.7);

      if (!aiResult.ok) {
        console.error("AI provider error:", aiResult.status, aiResult.text);
        await serviceFetch(`${supabaseUrl}/rest/v1/rpc/release_agent_tokens`, {
          method: "POST",
          headers: serviceHeaders,
          body: JSON.stringify({ p_user_id: userId, p_reserved: reservedTokens }),
        });
        return new Response(JSON.stringify({ error: "O modelo de IA retornou um erro. Tente novamente." }), {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const aiData = aiResult.data!;
      outputText = extractGeminiText(aiData);
      tokensUsed = extractGeminiTokens(aiData);
    }
    const billableTokens = Math.min(tokensUsed, reservedTokens);

    // Record the run and increment token usage
    await serviceFetch(`${supabaseUrl}/rest/v1/agent_runs`, {
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({
        user_id: userId,
        agent_slug: agentSlug,
        input_preview: message.substring(0, INPUT_PREVIEW_LENGTH),
        output_text: outputText,
        tokens_used: billableTokens,
        status: "completed",
      }),
    });

    const finalizationResponse = await serviceFetch(`${supabaseUrl}/rest/v1/rpc/finalize_agent_tokens`, {
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({ p_user_id: userId, p_reserved: reservedTokens, p_actual: billableTokens }),
    });

    if (!finalizationResponse.ok) {
      return new Response(JSON.stringify({ error: "Não foi possível registrar o uso de tokens. Tente novamente." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        agentSlug,
        agentName: agent.name,
        response: outputText,
        tokensUsed: billableTokens,
        remainingTokens: Math.max(0, availableTokens - billableTokens),
        license: agent.license,
        licenseNotice: agent.license_notice,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (err) {
    console.error("run-agent error:", err);
    return new Response(
      JSON.stringify({ error: "Ocorreu um erro inesperado." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
}
