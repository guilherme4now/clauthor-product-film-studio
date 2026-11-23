import { geminiFetch } from "./shared/gateway-fetch.server";
import { createServiceClient, createUserClient, env, type AnyClient } from "../clients.server";
import { serviceFetch, userResponseFor, backendConfigured } from "./shared/supabase-http.server";
// Edge Function: analyze-company
// Fetches a company website, extracts text content, and uses Google Gemini to
// auto-detect segment, suggested goals, tools, and a summary — making
// onboarding faster and smarter. Requires authenticated session.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const GEMINI_MODEL = "gemini-2.0-flash";

async function callGeminiWithRetry(
  apiKey: string,
  systemInstruction: string,
  contents: { role: "user"; parts: { text: string }[] }[],
  maxTokens: number,
  temperature: number,
): Promise<{ ok: boolean; status: number; data?: Record<string, unknown>; text: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const resp = await geminiFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: { maxOutputTokens: maxTokens, temperature },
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

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<nav[\s\S]*?<\/nav>/gi, "")
    .replace(/<footer[\s\S]*?<\/footer>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

const SEGMENTS = [
  "Tecnologia e software",
  "Serviços profissionais",
  "Marketing e vendas",
  "Finanças",
  "Jurídico",
  "Outro",
];

const GOAL_OPTIONS = [
  "Vendas e prospecção",
  "Marketing e conteúdo",
  "Atendimento",
  "Reputação",
  "Operações jurídicas",
  "Produtividade e automação",
];

const TOOL_OPTIONS = [
  "Gmail ou Google Workspace",
  "Outlook ou Microsoft 365",
  "WhatsApp",
  "CRM",
  "Notion ou documentos",
  "Outro sistema",
];

export async function handler(req: Request): Promise<Response> {

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Método não permitido." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }


  const aiApiKey = (env("GEMINI_API_KEY") ?? env("GOOGLE_AI_API_KEY") ?? "lovable-ai-gateway");

  try {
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

    const body = await req.json();
    const { url } = body as { url: string };

    if (!url || !url.trim()) {
      return new Response(JSON.stringify({ error: "URL é obrigatória" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let normalizedUrl = url.trim();
    if (!/^https?:\/\//.test(normalizedUrl)) {
      normalizedUrl = `https://${normalizedUrl}`;
    }

    if (!aiApiKey) {
      return new Response(JSON.stringify({
        error: "Análise não disponível agora. Preencha manualmente.",
      }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let websiteContent = "";
    let fetchOk = false;
    try {
      const fetchResp = await fetch(normalizedUrl, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; ClAuthorBot/1.0)" },
        signal: AbortSignal.timeout(8000),
      });
      if (fetchResp.ok) {
        const html = await fetchResp.text();
        websiteContent = stripHtml(html).slice(0, 4000);
        fetchOk = websiteContent.length > 100;
      }
    } catch {
      // Network failure — continue without website content
    }

    const systemPrompt = `Você é um analista de empresas. Analise o site e o nome da empresa para preencher automaticamente o cadastro. Responda APENAS em JSON válido com este formato:
{
  "company_name": "Nome da Empresa",
  "segment": "Tecnologia e software",
  "suggested_goals": ["Vendas e prospecção", "Marketing e conteúdo"],
  "suggested_tools": ["Gmail ou Google Workspace", "WhatsApp"],
  "summary": "Empresa foca em X, atua no mercado Y, parece ter Z funcionários."
}

Regras:
- segment DEVE ser um destes exatamente: ${SEGMENTS.map((s) => `"${s}"`).join(", ")}
- suggested_goals deve conter apenas itens destes: ${GOAL_OPTIONS.map((g) => `"${g}"`).join(", ")}
- suggested_tools deve conter apenas itens destes: ${TOOL_OPTIONS.map((t) => `"${t}"`).join(", ")}
- summary é uma frase curta em português descrevendo o que a empresa faz.
- Se não conseguir determinar um campo, use null para strings ou array vazio para arrays.`;

    const userContent = fetchOk
      ? `URL: ${normalizedUrl}\n\nConteúdo do site:\n${websiteContent}`
      : `URL: ${normalizedUrl}\n\nNão foi possível acessar o site. Tente inferir a partir do domínio.`;

    const aiResult = await callGeminiWithRetry(aiApiKey, systemPrompt, [{ role: "user", parts: [{ text: userContent }] }], 500, 0.2);

    if (!aiResult.ok || !aiResult.data) {
      return new Response(JSON.stringify({
        error: "Não foi possível analisar o site agora. Preencha manualmente.",
      }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const content = extractGeminiText(aiResult.data).trim();

    let parsed: {
      company_name?: string;
      segment?: string;
      suggested_goals?: string[];
      suggested_tools?: string[];
      summary?: string;
    };
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch ? jsonMatch[0] : content);
    } catch {
      return new Response(JSON.stringify({
        error: "Não foi possível interpretar a análise. Preencha manualmente.",
      }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const validSegment = parsed.segment && SEGMENTS.includes(parsed.segment) ? parsed.segment : null;
    const validGoals = (parsed.suggested_goals ?? []).filter((g) => GOAL_OPTIONS.includes(g));
    const validTools = (parsed.suggested_tools ?? []).filter((t) => TOOL_OPTIONS.includes(t));

    return new Response(JSON.stringify({
      company_name: parsed.company_name ?? null,
      segment: validSegment,
      suggested_goals: validGoals,
      suggested_tools: validTools,
      summary: parsed.summary ?? null,
      website_accessible: fetchOk,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({
      error: err instanceof Error ? err.message : "Erro interno na análise.",
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}
