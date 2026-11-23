import { GatewayError, PaymentRequiredError, RateLimitError, generateChatCompletion } from "@lovable.dev/ai-gateway";

/**
 * Drop-in replacement for fetch() on Gemini generateContent URLs.
 * Translates the Gemini request/response shape to the Lovable AI Gateway so the
 * original handlers keep their contracts without a separate Google API key.
 */
const GATEWAY_MODEL = "google/gemini-3.8-flash";

type GeminiPart = { text?: string; inlineData?: { mimeType?: string; data?: string } };
type GeminiBody = {
  systemInstruction?: { parts?: GeminiPart[] };
  contents?: { role?: string; parts?: GeminiPart[] }[];
  generationConfig?: { temperature?: number };
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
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
      messages.push({ role, content: parts.map((p) => p.inlineData?.data
        ? { type: "image_url", image_url: { url: `data:${p.inlineData.mimeType ?? "image/jpeg"};base64,${p.inlineData.data}` } }
        : { type: "text", text: p.text ?? "" }) });
    } else {
      messages.push({ role, content: parts.map((p) => p.text ?? "").join("\n") });
    }
  }

  try {
    const temperature = body.generationConfig?.temperature;
    const response = await generateChatCompletion({
      model: GATEWAY_MODEL,
      messages: messages as never,
      ...(typeof temperature === "number" ? { temperature } : {}),
    });
    const raw = response.choices?.[0]?.message?.content;
    const text = typeof raw === "string" ? raw : "";
    const total = (response as { usage?: { total_tokens?: number } }).usage?.total_tokens ?? 0;
    return json(200, {
      candidates: [{ content: { role: "model", parts: [{ text }] } }],
      usageMetadata: { totalTokenCount: total },
    });
  } catch (error) {
    if (error instanceof RateLimitError) return json(429, { error: "rate limited" });
    if (error instanceof PaymentRequiredError) return json(402, { error: "AI credits exhausted" });
    if (error instanceof GatewayError) return json(502, { error: error.message });
    return json(500, { error: String(error) });
  }
}
