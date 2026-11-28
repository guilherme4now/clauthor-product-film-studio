import { createServiceClient } from "../../clients.server";

export interface ClauthorFinOpsMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ClauthorFinOpsResult {
  text: string;
  tokensUsed: number;
  providerUsed: string;
  modelUsed: string;
}

interface ProviderCandidate {
  id: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

const ROUTINE_MAX_CHARS = 240;
const HEAVY_REGEX = /auditoria|contrato|jur[ií]dic|estrategia completa|plano anual|or[cç]amento detalhado|storyboard/i;

function isSimpleChatQuery(message: string): boolean {
  return message.length <= ROUTINE_MAX_CHARS && !HEAVY_REGEX.test(message);
}

/**
 * Loads optional ultra-cheap external AI providers (Gemini Flash-Lite, DeepSeek-V3, Groq Llama 3.3, OpenRouter)
 * from env vars or Admin api_keys_config. Returns empty array if none configured — caller seamlessly falls back to Lovable AI Gateway.
 */
async function loadCheapCandidates(): Promise<ProviderCandidate[]> {
  const candidates: ProviderCandidate[] = [];

  if (process.env.DEEPSEEK_API_KEY?.trim()) {
    candidates.push({
      id: "deepseek",
      baseUrl: "https://api.deepseek.com/v1",
      apiKey: process.env.DEEPSEEK_API_KEY.trim(),
      model: process.env.DEEPSEEK_MODEL?.trim() || "deepseek-chat",
    });
  }
  if (process.env.GROQ_API_KEY?.trim()) {
    candidates.push({
      id: "groq",
      baseUrl: "https://api.groq.com/openai/v1",
      apiKey: process.env.GROQ_API_KEY.trim(),
      model: process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
    });
  }
  if (process.env.OPENROUTER_API_KEY?.trim()) {
    candidates.push({
      id: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: process.env.OPENROUTER_API_KEY.trim(),
      model: process.env.OPENROUTER_MODEL?.trim() || "google/gemini-2.5-flash-lite",
    });
  }

  // Also check Admin api_keys_config (optional DB-configured providers)
  try {
    const admin = createServiceClient();
    const { data } = await admin
      .from("api_keys_config")
      .select("id, config_data")
      .in("id", ["deepseek", "groq", "openrouter"]);
    for (const row of data ?? []) {
      const cfg = (row.config_data ?? {}) as Record<string, unknown>;
      const key = typeof cfg.api_key === "string" ? cfg.api_key.trim() : "";
      if (!key || candidates.some((c) => c.id === row.id)) continue;
      if (row.id === "deepseek") {
        candidates.push({ id: "deepseek", baseUrl: "https://api.deepseek.com/v1", apiKey: key, model: String(cfg.model || "deepseek-chat") });
      } else if (row.id === "groq") {
        candidates.push({ id: "groq", baseUrl: "https://api.groq.com/openai/v1", apiKey: key, model: String(cfg.model || "llama-3.3-70b-versatile") });
      } else if (row.id === "openrouter") {
        candidates.push({ id: "openrouter", baseUrl: "https://openrouter.ai/api/v1", apiKey: key, model: String(cfg.model || "google/gemini-2.5-flash-lite") });
      }
    }
  } catch {
    // non-blocking
  }

  return candidates;
}

/**
 * Attempts ultra-cheap Multi-IA inference for conversational chat turns (saving up to 85% token cost).
 * Returns null if no external provider is configured or if all fail — caller falls back to Lovable AI Gateway.
 */
export async function trySmartCheapChat(params: {
  systemPrompt: string;
  history?: ClauthorFinOpsMessage[];
  message: string;
  maxTokens: number;
}): Promise<ClauthorFinOpsResult | null> {
  if (!isSimpleChatQuery(params.message)) return null;
  const candidates = await loadCheapCandidates();
  if (candidates.length === 0) return null;

  const messages = [
    { role: "system", content: params.systemPrompt },
    ...(params.history ?? []).slice(-8),
    { role: "user", content: params.message },
  ];

  for (const prov of candidates) {
    try {
      const resp = await fetch(`${prov.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${prov.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: prov.model,
          max_tokens: params.maxTokens,
          temperature: 0.7,
          messages,
        }),
        signal: AbortSignal.timeout(18_000),
      });
      if (!resp.ok) continue;
      const body = (await resp.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { total_tokens?: number };
      };
      const text = body.choices?.[0]?.message?.content?.trim() || "";
      if (!text) continue;
      const tokensUsed = Number(body.usage?.total_tokens ?? Math.ceil((params.message.length + text.length) / 4));
      return {
        text,
        tokensUsed,
        providerUsed: prov.id,
        modelUsed: prov.model,
      };
    } catch {
      // failover to next cheap provider or Lovable AI Gateway
    }
  }

  return null;
}
