import { GatewayError, PaymentRequiredError, RateLimitError, generateChatCompletion } from "@lovable.dev/ai-gateway";

/**
 * Drop-in replacement for fetch() on Gemini generateContent URLs.
 * Translates the Gemini request/response shape to the Lovable AI Gateway so the
 * original handlers keep their contracts without a separate Google API key.
 */
const GATEWAY_MODELS = ["google/gemini-3.8-flash", "google/gemini-2.5-flash"] as const;

type GeminiPart = { text?: string; inlineData?: { mimeType?: string; data?: string } };
type GeminiBody = {
  systemInstruction?: { parts?: GeminiPart[] };
  contents?: { role?: string; parts?: GeminiPart[] }[];
  generationConfig?: { temperature?: number; maxOutputTokens?: number };
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function extractGatewayText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part && typeof (part as { text?: unknown }).text === "string") {
          return (part as { text: string }).text;
        }
        return "";
      })
      .join("");
  }
  return "";
}

export async function geminiFetch(_url: string, init: RequestInit): Promise<Response> {
  let body: GeminiBody;
  try { body = JSON.parse(String(init.body ?? "{}")) as GeminiBody; } catch { return json(400, { error: "invalid body" }); }

  const messages: { role: "system" | "user" | "assistant"; content: unknown }[] = [];
  const system = (body.systemInstruction?.parts ?? []).map((p) => p.text ?? "").join("\n").trim();
  if (system) messages.push({ role: "system", content: system });
  for (const c of body.contents ?? []) {
    const parts = c.parts ?? [];
    const hasImage = parts.some((p) => p.inlineData?.data);
    const role = c.role === "model" ? "assistant" : "user";
    if (hasImage && role === "user") {
      messages.push({
        role,
        content: parts.map((p) =>
          p.inlineData?.data
            ? { type: "image_url", image_url: { url: `data:${p.inlineData.mimeType ?? "image/jpeg"};base64,${p.inlineData.data}` } }
            : { type: "text", text: p.text ?? "" },
        ),
      });
    } else {
      messages.push({ role, content: parts.map((p) => p.text ?? "").join("\n") });
    }
  }

  const temperature = body.generationConfig?.temperature;
  const maxTokens = body.generationConfig?.maxOutputTokens;
  let lastError: unknown = null;

  for (const model of GATEWAY_MODELS) {
    try {
      const response = await generateChatCompletion({
        model,
        messages: messages as never,
        ...(typeof temperature === "number" ? { temperature } : {}),
        ...(typeof maxTokens === "number" && maxTokens > 0 ? { max_tokens: maxTokens } : {}),
      });
      const text = extractGatewayText(response.choices?.[0]?.message?.content);
      if (!text.trim()) {
        lastError = new Error(`Empty response from ${model}`);
        continue;
      }
      const total = (response as { usage?: { total_tokens?: number } }).usage?.total_tokens ?? 0;
      return json(200, {
        candidates: [{ content: { role: "model", parts: [{ text }] } }],
        usageMetadata: { totalTokenCount: total },
      });
    } catch (error) {
      if (error instanceof RateLimitError) return json(429, { error: "rate limited" });
      if (error instanceof PaymentRequiredError) return json(402, { error: "AI credits exhausted" });
      console.error("[geminiFetch] model failed", model, error);
      lastError = error;
    }
  }

  if (lastError instanceof GatewayError) return json(502, { error: lastError.message });
  return json(500, { error: String(lastError ?? "Gateway error") });
}
