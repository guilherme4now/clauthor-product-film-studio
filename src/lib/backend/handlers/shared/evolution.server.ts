import { env, type AnyClient } from "../../clients.server";

/** ClAuthor's own Evolution API server; EVOLUTION_API_URL overrides it. */
const DEFAULT_EVOLUTION_URL = "https://evolution-clauthor.g8prospect.com";
/** Stable public address of this app; APP_PUBLIC_URL overrides it (set it to the published URL). */
const DEFAULT_APP_URL = "https://project--0a528196-5f93-4c02-ab33-f41744519b93-dev.lovable.app";

export type EvolutionConfig = { apiUrl: string; apiKey: string };

export const WEBHOOK_EVENTS = ["MESSAGES_UPSERT", "CONNECTION_UPDATE"];

/** Server secrets first; the admin panel's saved config is the fallback. */
export async function loadEvolutionConfig(admin: AnyClient): Promise<EvolutionConfig | null> {
  const envKey = env("EVOLUTION_API_KEY")?.trim();
  const envUrl = (env("EVOLUTION_API_URL")?.trim() || DEFAULT_EVOLUTION_URL).replace(/\/+$/, "");
  if (envKey) return { apiUrl: envUrl, apiKey: envKey };

  const { data } = await admin.from("api_keys_config").select("config_data, is_configured").eq("id", "evolution_whatsapp").maybeSingle();
  const cfg = (data?.config_data ?? {}) as Record<string, unknown>;
  const apiUrl = typeof cfg["api_url"] === "string" ? cfg["api_url"].trim().replace(/\/+$/, "") : "";
  const apiKey = typeof cfg["api_key"] === "string" ? cfg["api_key"].trim() : "";
  if (!data?.is_configured || !apiUrl || !apiKey) return null;
  return { apiUrl, apiKey };
}

/** Address Evolution posts WhatsApp events to, carrying the shared webhook secret. */
export function webhookUrl(): string | null {
  const secret = env("EVOLUTION_WEBHOOK_SECRET");
  if (!secret) return null;
  const base = (env("APP_PUBLIC_URL")?.trim() || DEFAULT_APP_URL).replace(/\/+$/, "");
  return `${base}/api/public/evolution/webhook?token=${encodeURIComponent(secret)}`;
}

export type EvolutionResult = { ok: boolean; status: number; data: any };

export async function callEvolution(cfg: EvolutionConfig, path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<EvolutionResult> {
  try {
    const response = await fetch(`${cfg.apiUrl}${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: { apikey: cfg.apiKey, "Content-Type": "application/json" },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(init.timeoutMs ?? 15000),
    });
    const text = await response.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text.slice(0, 500) }; }
    return { ok: response.ok, status: response.status, data };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, status: 0, data: { message: `Servidor da Evolution inacessível: ${message}` } };
  }
}

export function evolutionError(result: EvolutionResult): string {
  const d = result.data;
  const msg = d?.response?.message ?? d?.message ?? d?.error ?? `Evolution API respondeu ${result.status}.`;
  return (Array.isArray(msg) ? msg.join(" ") : String(msg)).slice(0, 300);
}

/** Points the instance's webhook at this app (v2 body first, v1 body as fallback). */
export async function setInstanceWebhook(cfg: EvolutionConfig, instance: string): Promise<EvolutionResult> {
  const url = webhookUrl();
  if (!url) return { ok: false, status: 0, data: { message: "Segredo do webhook ausente." } };
  const settings = { enabled: true, url, byEvents: false, base64: false, events: WEBHOOK_EVENTS };
  const path = `/webhook/set/${encodeURIComponent(instance)}`;
  const v2 = await callEvolution(cfg, path, { body: { webhook: settings } });
  if (v2.ok || v2.status === 0) return v2;
  return callEvolution(cfg, path, { body: { ...settings, webhook_by_events: false } });
}

export async function sendText(cfg: EvolutionConfig, instance: string, number: string, text: string): Promise<EvolutionResult> {
  const path = `/message/sendText/${encodeURIComponent(instance)}`;
  const v2 = await callEvolution(cfg, path, { body: { number, text }, timeoutMs: 20000 });
  if (v2.ok || v2.status === 0 || v2.status >= 500) return v2;
  return callEvolution(cfg, path, { body: { number, textMessage: { text } }, timeoutMs: 20000 });
}

export async function sendImage(cfg: EvolutionConfig, instance: string, number: string, base64: string, mimeType: string, caption: string): Promise<EvolutionResult> {
  const path = `/message/sendMedia/${encodeURIComponent(instance)}`;
  const fileName = `clauthor.${mimeType.includes("jpeg") ? "jpg" : "png"}`;
  const v2 = await callEvolution(cfg, path, { body: { number, mediatype: "image", mimetype: mimeType, caption, media: base64, fileName }, timeoutMs: 30000 });
  if (v2.ok || v2.status === 0 || v2.status >= 500) return v2;
  return callEvolution(cfg, path, { body: { number, mediaMessage: { mediatype: "image", caption, media: base64, fileName } }, timeoutMs: 30000 });
}

export function sentMessageId(result: EvolutionResult): string | null {
  const id = result.data?.key?.id ?? result.data?.message?.key?.id;
  return typeof id === "string" ? id : null;
}

export function ownerFromPayload(payload: any): string | null {
  const value = payload?.instance?.owner ?? payload?.owner ?? payload?.ownerJid ?? payload?.wuid ?? payload?.phoneNumber ?? payload?.number;
  return typeof value === "string" && value.length > 0 ? value.split("@")[0]!.split(":")[0]! : null;
}

/** Reads the connected number from Evolution (v2 returns ownerJid, v1 instance.owner). */
export async function fetchOwnerPhone(cfg: EvolutionConfig, instance: string): Promise<string | null> {
  const result = await callEvolution(cfg, `/instance/fetchInstances?instanceName=${encodeURIComponent(instance)}`);
  if (!result.ok) return null;
  const list = Array.isArray(result.data) ? result.data : [result.data];
  for (const item of list) {
    const owner = ownerFromPayload(item);
    if (owner) return owner;
  }
  return null;
}
