import { geminiFetch } from "./shared/gateway-fetch.server";
import { createServiceClient, createUserClient, env, type AnyClient } from "../clients.server";
import { serviceFetch, userResponseFor, backendConfigured } from "./shared/supabase-http.server";
// Edge Function: gpt-action
// Authenticated REST endpoint for a ChatGPT GPT Action.
// Uses per-user OAuth tokens (not a shared master key).
// The user generates a token from their workspace; ChatGPT sends it as a Bearer token.
// This function validates the token, loads the user's profile context, and calls the AI model (Google Gemini).

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const MAX_OUTPUT_TOKENS = 1500;
const MAX_INPUT_CHARS = 6000;
const AI_MAX_RETRIES = 3;
const AI_RETRY_BASE_MS = 1000;
const GEMINI_MODEL = "gemini-2.0-flash";

interface GeminiContent {
  role: "user" | "model";
  parts: { text: string }[];
}

async function callGeminiWithRetry(
  apiKey: string,
  systemInstruction: string,
  contents: GeminiContent[],
  maxTokens: number,
): Promise<{ ok: boolean; status: number; text: string; data?: Record<string, unknown> }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  for (let attempt = 0; attempt < AI_MAX_RETRIES; attempt++) {
    const resp = await geminiFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: { maxOutputTokens: maxTokens, temperature: 0.7 },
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

export async function handler(req: Request): Promise<Response> {

  const supabaseUrl = env("SUPABASE_URL")!;

  const aiApiKey = (env("GEMINI_API_KEY") ?? env("GOOGLE_AI_API_KEY") ?? "lovable-ai-gateway");

  const serviceHeaders = {
    
    
    "Content-Type": "application/json",
  };

  try {
    // GET returns service info for the GPT Action manifest (OpenAI spec)
    if (req.method === "GET") {
      const pathname = new URL(req.url).pathname;
      if (pathname.endsWith("/agents")) {
        const agentsResponse = await serviceFetch(`${supabaseUrl}/rest/v1/agent_instructions?is_active=eq.true&select=slug,name,description&order=name.asc`, { headers: serviceHeaders });
        if (!agentsResponse.ok) {
          return new Response(JSON.stringify({ error: "Unable to list agents" }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        return new Response(JSON.stringify({ agents: await agentsResponse.json() }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      return new Response(
        JSON.stringify({
          service: "clauthor",
          version: "1.0.0",
          description: "Clauthor GPT Action endpoint. Authenticate with your per-user token.",
          endpoints: {
            chat: "POST / with { agentSlug, message }",
            agents: "GET /agents to list available agents",
          },
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Método não permitido." }), {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const parsedBody = await req.json().catch(() => null);
    if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
      return new Response(JSON.stringify({ error: "Envie um JSON válido com agentSlug e message." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const bodyRecord = parsedBody as Record<string, unknown>;
    const agentSlug = bodyRecord['agentSlug'];
    const message = bodyRecord['message'];
    if (
      typeof agentSlug !== "string" || !/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(agentSlug) ||
      typeof message !== "string" || !message.trim()
    ) {
      return new Response(JSON.stringify({ error: "agentSlug e message são obrigatórios e precisam ser válidos." }), {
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

    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Token ausente. Gere um token na sua conta clauthor." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");

    // Hash the token and look it up
    const tokenData = new TextEncoder().encode(token);
    const hashBuffer = await crypto.subtle.digest("SHA-256", tokenData);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const tokenHash = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

    const tokenLookupResponse = await serviceFetch(
      `${supabaseUrl}/rest/v1/gpt_action_tokens?token_hash=eq.${tokenHash}&is_revoked=eq.false&select=id,user_id,expires_at`,
      { headers: serviceHeaders },
    );

    const tokenRows = await tokenLookupResponse.json();
    if (!tokenRows || tokenRows.length === 0) {
      return new Response(JSON.stringify({ error: "Token inválido ou revogado." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const tokenRow = tokenRows[0];

    // Check expiry
    if (tokenRow.expires_at && new Date(tokenRow.expires_at) < new Date()) {
      return new Response(JSON.stringify({ error: "Token expirado. Gere um novo token na sua conta clauthor." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId: string = tokenRow.user_id;

    // Update last_used_at
    await serviceFetch(`${supabaseUrl}/rest/v1/gpt_action_tokens?id=eq.${tokenRow.id}`, {
      method: "PATCH",
      headers: serviceHeaders,
      body: JSON.stringify({ last_used_at: new Date().toISOString() }),
    });

    // Load the user's profile for context
    const profileResponse = await serviceFetch(
      `${supabaseUrl}/rest/v1/company_profiles?id=eq.${userId}&select=full_name,company_name,company_segment,company_size,company_website,tokens_used,tokens_limit,tokens_reserved,plan`,
      { headers: serviceHeaders },
    );

    const profileData = await profileResponse.json();
    if (!profileData || profileData.length === 0) {
      return new Response(JSON.stringify({ error: "Perfil de usuário não encontrado." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const profile = profileData[0];

    const availableTokens = profile.tokens_limit - profile.tokens_used - (profile.tokens_reserved ?? 0);
    const reservedTokens = Math.min(MAX_OUTPUT_TOKENS, availableTokens);
    if (reservedTokens < 1) {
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

    // Load ONLY the requested agent
    const agentResponse = await serviceFetch(
      `${supabaseUrl}/rest/v1/agent_instructions?slug=eq.${encodeURIComponent(agentSlug)}&is_active=eq.true&select=name,description,instructions,license,license_notice`,
      { headers: serviceHeaders },
    );

    const agentData = await agentResponse.json();
    if (!agentData || agentData.length === 0) {
      await serviceFetch(`${supabaseUrl}/rest/v1/rpc/release_agent_tokens`, {
        method: "POST",
        headers: serviceHeaders,
        body: JSON.stringify({ p_user_id: userId, p_reserved: reservedTokens }),
      });
      return new Response(JSON.stringify({ error: "Agente não encontrado ou inativo." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const agent = agentData[0];

    if (!aiApiKey) {
      await serviceFetch(`${supabaseUrl}/rest/v1/rpc/release_agent_tokens`, {
        method: "POST",
        headers: serviceHeaders,
        body: JSON.stringify({ p_user_id: userId, p_reserved: reservedTokens }),
      });
      return new Response(
        JSON.stringify({ error: "Modelo de IA não configurado. Contate o administrador." }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Build context-aware system prompt
    const companyContext = `User context: ${profile.full_name} from ${profile.company_name} (${profile.company_segment}, ${profile.company_size}). Website: ${profile.company_website || "N/A"}.`;

    const systemPrompt = `${agent.instructions}\n\n${companyContext}\n\n---\nLicense: ${agent.license}\n${agent.license_notice}`;

    const aiResult = await callGeminiWithRetry(aiApiKey, systemPrompt, [{ role: "user", parts: [{ text: message }] }], reservedTokens);

    if (!aiResult.ok) {
      console.error("AI provider error:", aiResult.status, aiResult.text);
      await serviceFetch(`${supabaseUrl}/rest/v1/rpc/release_agent_tokens`, {
        method: "POST",
        headers: serviceHeaders,
        body: JSON.stringify({ p_user_id: userId, p_reserved: reservedTokens }),
      });
      return new Response(JSON.stringify({ error: "Erro no modelo de IA. Tente novamente." }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiData = aiResult.data!;
    const outputText = extractGeminiText(aiData);
    const tokensUsed = extractGeminiTokens(aiData);

    // Record the run
    await serviceFetch(`${supabaseUrl}/rest/v1/agent_runs`, {
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({
        user_id: userId,
        agent_slug: agentSlug,
        input_preview: message.substring(0, 500),
        output_text: outputText,
        tokens_used: tokensUsed,
        status: "completed",
      }),
    });

    const billableTokens = Math.min(tokensUsed, reservedTokens);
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
        agent: agent.name,
        response: outputText,
        tokensUsed: billableTokens,
        plan: profile.plan,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("gpt-action error:", err);
    return new Response(
      JSON.stringify({ error: "Ocorreu um erro inesperado." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
}
