import { geminiFetch } from "./gateway-fetch.server";
const GEMINI_MODEL = "gemini-2.0-flash";
const AI_MAX_RETRIES = 3;
const AI_RETRY_BASE_MS = 1000;
const AI_CALL_TIMEOUT_MS = 60_000;

export type GeminiResult =
  | { ok: true; text: string; tokens: number }
  | { ok: false; timedOut: boolean; status: number; detail: string };

export async function callGemini(
  apiKey: string,
  systemInstruction: string,
  userText: string,
  maxOutputTokens: number,
  temperature: number,
): Promise<GeminiResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: "user", parts: [{ text: userText }] }],
    generationConfig: { maxOutputTokens, temperature },
  });

  let lastStatus = 503;
  let lastDetail = "Max retries exceeded";
  for (let attempt = 0; attempt < AI_MAX_RETRIES; attempt++) {
    let resp: Response;
    try {
      resp = await geminiFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body,
        signal: AbortSignal.timeout(AI_CALL_TIMEOUT_MS),
      });
    } catch (err) {
      const timedOut = err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError");
      return { ok: false, timedOut, status: 0, detail: timedOut ? "Tempo limite da IA excedido" : String(err) };
    }

    if (resp.ok) {
      const data = await resp.json() as Record<string, unknown>;
      const text = extractGeminiText(data);
      if (!text.trim()) {
        return { ok: false, timedOut: false, status: resp.status, detail: "Resposta vazia da IA" };
      }
      return { ok: true, text, tokens: extractGeminiTokens(data) };
    }

    lastStatus = resp.status;
    lastDetail = (await resp.text()).substring(0, 300);
    if (resp.status !== 429 && resp.status < 500) break;
    if (attempt < AI_MAX_RETRIES - 1) {
      await new Promise((r) => setTimeout(r, AI_RETRY_BASE_MS * Math.pow(2, attempt)));
    }
  }
  return { ok: false, timedOut: false, status: lastStatus, detail: lastDetail };
}

function extractGeminiText(data: Record<string, unknown>): string {
  const candidates = data['candidates'] as Record<string, unknown>[] | undefined;
  const content = candidates?.[0]?.['content'] as Record<string, unknown> | undefined;
  const parts = content?.['parts'] as Record<string, string>[] | undefined;
  if (!parts || parts.length === 0) return "";
  return parts.map((p) => p['text'] ?? "").join("");
}

function extractGeminiTokens(data: Record<string, unknown>): number {
  const usage = data['usageMetadata'] as Record<string, number> | undefined;
  const total = usage?.['totalTokenCount'] ?? 0;
  return Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
}
