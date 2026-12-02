import { geminiFetch } from "./shared/gateway-fetch.server";
import { createServiceClient, createUserClient, env, type AnyClient } from "../clients.server";
import { serviceFetch, userResponseFor, backendConfigured } from "./shared/supabase-http.server";
import { isDemoTesterEmail } from "@/lib/auth/tester-access.server";
// Edge Function: route-request
// Classifies a free-text user request into a squad using Google Gemini.
// Returns structured JSON: { squad_id, confidence, reason }
// Validates: squad_id exists, is active, user has permission.
// If confidence is low, returns { needs_disambiguation: true }.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const ALLOWED_SQUADS = [
  "squad-reels-ia",
  "squad-influencer-ia",
  "squad-seasonal-studio",
  "squad-conteudo",
  "squad-reacende",
  "squad-juridico",
  "squad-marketing",
  "squad-videos",
  "squad-reputacao",
  "squad-social-seller",
  "squad-copywriting",
  "squad-redes-sociais",
  "squad-videos-virais",
  "squad-oferta-irresistivel",
  "squad-closer-dm",
  "squad-atendimento-vip",
  "squad-cfo-lucro",
  "squad-hooks-3s",
  "squad-carrossel-viral",
];

const CONFIDENCE_THRESHOLD = 0.65;
const GEMINI_MODEL = "gemini-2.0-flash";

async function callGeminiWithRetry(
  apiKey: string,
  systemInstruction: string,
  userText: string,
  maxTokens: number,
): Promise<{ ok: boolean; status: number; data?: Record<string, unknown>; text: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const resp = await geminiFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: userText }] }],
        generationConfig: { maxOutputTokens: maxTokens, temperature: 0.1 },
      }),
    });
    if (resp.ok) {
      return { ok: true, status: resp.status, data: await resp.json(), text: "" };
    }
    const errorText = await resp.text();
    if (resp.status !== 429 && resp.status < 500) {
      return { ok: false, status: resp.status, text: errorText };
    }
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt)));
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

export async function handler(req: Request): Promise<Response> {

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Método não permitido." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = env("SUPABASE_URL")!;


  const aiApiKey = (env("GEMINI_API_KEY") ?? env("GOOGLE_AI_API_KEY") ?? "lovable-ai-gateway");

  const serviceHeaders: Record<string, string> = {
    
    
    "Content-Type": "application/json",
  };

  try {
    // Validate session
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Token de autenticação ausente." }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userToken = authHeader.replace("Bearer ", "");
    const userResponse = await userResponseFor(authHeader);
    if (!userResponse.ok) {
      return new Response(JSON.stringify({ error: "Sessão inválida." }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userData = await userResponse.json();
    const userId: string = userData.id;
    const isDemoTester = isDemoTesterEmail(typeof userData.email === "string" ? userData.email : null);

    const body = await req.json();
    const { text } = body as { text: string };

    if (!text || !text.trim()) {
      return new Response(JSON.stringify({ error: "Texto é obrigatório." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (text.length > 4000) {
      return new Response(JSON.stringify({ error: "Texto muito longo (máximo 4000 caracteres)." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // If no AI key, return a graceful error
    if (!aiApiKey) {
      return new Response(JSON.stringify({ error: "Roteamento não disponível agora. Tente usar um dos atalhos." }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Load active squads from DB (demo_tester can also validate squads under development)
    const squadsResp = await serviceFetch(`${supabaseUrl}/rest/v1/squad_configs?select=id,name,description,coming_soon`, {
      headers: serviceHeaders,
    });
    const squadsData = await squadsResp.json();
    const activeSquads = isDemoTester
      ? (squadsData ?? [])
      : (squadsData ?? []).filter((s: { coming_soon: boolean }) => !s.coming_soon);
    const squadDescriptions = activeSquads
      .map((s: { id: string; name: string; description: string }) => `- ${s.id}: ${s.name} — ${s.description}`)
      .join("\n");

    // Ask Gemini to classify the request
    const systemPrompt = `Você é um roteador de solicitações. Analise o texto do usuário e escolha o time de agentes mais adequado da lista abaixo. Responda APENAS em JSON válido com este formato:
{"squad_id": "squad-conteudo", "confidence": 0.92, "reason": "A solicitação pede criação de conteúdo."}

Regras:
- O squad_id DEVE ser exatamente um dos IDs da lista. Nunca invente um ID.
- confidence é um número entre 0 e 1 representando quão certo você está.
- Se a solicitação for ambígua ou não corresponder claramente a nenhum time de agentes, use confidence baixo (abaixo de 0.65).
- reason é uma frase curta em português explicando a escolha.

Times de agentes disponíveis:
${squadDescriptions}`;

    const aiResult = await callGeminiWithRetry(aiApiKey, systemPrompt, text, 200);

    if (!aiResult.ok || !aiResult.data) {
      return new Response(JSON.stringify({ error: "Não foi possível classificar sua solicitação agora." }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const content = extractGeminiText(aiResult.data).trim();

    let parsed: { squad_id?: string; confidence?: number; reason?: string };
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch ? jsonMatch[0] : content);
    } catch {
      return new Response(JSON.stringify({
        needs_disambiguation: true,
        reason: "Não foi possível entender claramente o que você precisa.",
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const squadId = parsed.squad_id;
    const confidence = typeof parsed.confidence === "number" ? parsed.confidence : 0;
    const reason = parsed.reason ?? "";

    // Validate squad_id exists in allowed list
    if (!squadId || !ALLOWED_SQUADS.includes(squadId)) {
      return new Response(JSON.stringify({
        needs_disambiguation: true,
        reason: "A solicitação não corresponde claramente a um fluxo disponível.",
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validate squad is active in DB
    const squadExists = activeSquads.find((s: { id: string }) => s.id === squadId);
    if (!squadExists) {
      return new Response(JSON.stringify({
        needs_disambiguation: true,
        reason: "O fluxo identificado não está disponível no momento.",
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check user subscription (demo_tester receives full server-side test entitlement)
    let hasSubscription = isDemoTester;
    if (!hasSubscription) {
      const subResp = await serviceFetch(
        `${supabaseUrl}/rest/v1/user_squad_subscriptions?user_id=eq.${userId}&squad_id=eq.${squadId}&status=in.("active","trialing")`,
        { headers: serviceHeaders },
      );
      const subData = await subResp.json();
      hasSubscription = (subData ?? []).length > 0;
    }

    // Log the routing decision
    await serviceFetch(`${supabaseUrl}/rest/v1/audit_logs`, {
      method: "POST",
      headers: { ...serviceHeaders, Prefer: "return=minimal" },
      body: JSON.stringify({
        user_id: userId,
        event_type: "request_routed",
        metadata: { text_preview: text.substring(0, 200), squad_id: squadId, confidence, reason, is_demo_tester: isDemoTester },
      }),
    });

    // Low confidence — ask for disambiguation
    if (confidence < CONFIDENCE_THRESHOLD) {
      return new Response(JSON.stringify({
        needs_disambiguation: true,
        reason,
        suggested_squad_id: squadId,
        confidence,
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({
      squad_id: squadId,
      confidence,
      reason,
      has_subscription: hasSubscription,
      is_demo_tester: isDemoTester,
    }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({
      error: err instanceof Error ? err.message : "Erro interno no roteamento.",
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}
