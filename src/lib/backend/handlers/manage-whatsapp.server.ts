import { createServiceClient, createUserClient, env, type AnyClient } from "../clients.server";
import { serviceFetch, userResponseFor, backendConfigured } from "./shared/supabase-http.server";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Apikey, X-Client-Info",
};

type Action = "connect" | "status" | "disconnect";
type EvolutionConfig = { api_url?: unknown; api_key?: unknown; webhook_url?: unknown; instance?: unknown };

type ConnectionRow = {
  id: string;
  user_id: string;
  instance_name: string;
  phone_number: string | null;
  status: string;
  last_error: string | null;
  connected_at: string | null;
  last_checked_at: string | null;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

function cleanInstance(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function extractStatus(payload: any): "connected" | "connecting" | "disconnected" {
  const state = String(payload?.instance?.state ?? payload?.state ?? payload?.status ?? payload?.connectionStatus ?? "").toLowerCase();
  if (["open", "connected", "online"].includes(state)) return "connected";
  if (["connecting", "qr", "qrcode"].includes(state)) return "connecting";
  return "disconnected";
}

function extractQr(payload: any): string | null {
  const value = payload?.base64 ?? payload?.qrcode?.base64 ?? payload?.qr?.base64 ?? payload?.instance?.qrcode?.base64;
  return typeof value === "string" && value.length > 0 ? value : null;
}

function extractPhone(payload: any): string | null {
  const value = payload?.instance?.owner ?? payload?.owner ?? payload?.phoneNumber ?? payload?.number;
  return typeof value === "string" && value.length > 0 ? value.split("@")[0]! : null;
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  try {
    const supabaseUrl = env("SUPABASE_URL");


    const authHeader = req.headers.get("Authorization");
    if (!backendConfigured() || !authHeader) return json({ error: "Sessão não identificada." }, 401);

    const userClient = createUserClient(authHeader);
    const adminClient = createServiceClient();
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return json({ error: "Sessão inválida." }, 401);

    const body = await req.json().catch(() => ({}));
    const action = body.action as Action;
    if (!['connect', 'status', 'disconnect'].includes(action)) return json({ error: "Ação inválida." }, 400);

    const { data: savedConfig } = await adminClient.from("api_keys_config").select("config_data, is_configured").eq("id", "evolution_whatsapp").maybeSingle();
    const config = (savedConfig?.config_data ?? {}) as EvolutionConfig;
    const apiUrl = typeof config.api_url === "string" ? config.api_url.trim().replace(/\/+$/, "") : "";
    const apiKey = typeof config.api_key === "string" ? config.api_key.trim() : "";
    const webhookUrl = typeof config.webhook_url === "string" ? config.webhook_url.trim() : "";
    if (!savedConfig?.is_configured || !apiUrl || !apiKey || !webhookUrl) {
      return json({ error: "O administrador ainda não configurou a Evolution API." }, 409);
    }

    const { data: existing } = await adminClient.from("whatsapp_connections").select("*").eq("user_id", authData.user.id).maybeSingle() as { data: ConnectionRow | null };
    const instanceName = cleanInstance(body.instanceName ?? existing?.instance_name);
    if (!instanceName || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{2,60}$/.test(instanceName)) {
      return json({ error: "Informe um nome de instância com 3 a 61 caracteres, usando letras, números, _ ou -." }, 400);
    }

    const headers = { apikey: apiKey, "Content-Type": "application/json" };
    const callEvolution = async (path: string, init: RequestInit = {}) => {
      const response = await fetch(`${apiUrl}${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(15000) });
      const text = await response.text();
      let parsed: any = null;
      try { parsed = text ? JSON.parse(text) : null; } catch { parsed = { raw: text.slice(0, 500) }; }
      return { response, data: parsed };
    };

    if (action === "connect") {
      const { error: upsertError } = await adminClient.from("whatsapp_connections").upsert({
        user_id: authData.user.id,
        instance_name: instanceName,
        status: "connecting",
        last_error: null,
        last_checked_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      if (upsertError) {
        if (upsertError.code === "23505") return json({ error: "Esta instância ou número já está sendo usado por outra conexão do ClAuthor." }, 409);
        return json({ error: "Não foi possível salvar a conexão." }, 500);
      }

      let result = await callEvolution(`/instance/connect/${encodeURIComponent(instanceName)}`);
      if (result.response.status === 404) {
        result = await callEvolution(`/instance/create`, {
          method: "POST",
          body: JSON.stringify({
            instanceName,
            instance: instanceName,
            integration: "WHATSAPP-BAILEYS",
            qrcode: true,
            webhook: {
              enabled: true,
              url: webhookUrl,
              events: ["MESSAGES_UPSERT", "CONNECTION_UPDATE"],
              base64: false,
            },
          }),
        });
        if (result.response.ok || result.response.status === 409) {
          result = await callEvolution(`/instance/connect/${encodeURIComponent(instanceName)}`);
        }
      }

      if (!result.response.ok) {
        const message = result.data?.message || result.data?.error || `Evolution API respondeu ${result.response.status}.`;
        await adminClient.from("whatsapp_connections").update({ status: "error", last_error: String(message).slice(0, 500), last_checked_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("user_id", authData.user.id);
        return json({ error: `Não foi possível iniciar a conexão: ${String(message).slice(0, 300)}` }, 502);
      }

      const qrCode = extractQr(result.data);
      const status = qrCode ? "connecting" : extractStatus(result.data);
      const phoneNumber = extractPhone(result.data);
      await adminClient.from("whatsapp_connections").update({
        instance_name: instanceName,
        phone_number: phoneNumber,
        status,
        connected_at: status === "connected" ? new Date().toISOString() : existing?.connected_at ?? null,
        last_checked_at: new Date().toISOString(),
        last_error: null,
        updated_at: new Date().toISOString(),
      }).eq("user_id", authData.user.id);
      return json({ success: true, connection: { instanceName, status, phoneNumber }, qrCode, provider: result.data });
    }

    if (!existing) return json({ error: "Nenhuma instância foi cadastrada para este usuário." }, 404);
    const effectiveInstance = existing.instance_name;

    if (action === "status") {
      const result = await callEvolution(`/instance/connectionState/${encodeURIComponent(effectiveInstance)}`);
      if (!result.response.ok) return json({ error: `Não foi possível consultar a instância (${result.response.status}).` }, 502);
      const status = extractStatus(result.data);
      const phoneNumber = extractPhone(result.data) ?? existing.phone_number;
      await adminClient.from("whatsapp_connections").update({ status, phone_number: phoneNumber, last_checked_at: new Date().toISOString(), updated_at: new Date().toISOString(), last_error: null }).eq("user_id", authData.user.id);
      return json({ success: true, connection: { instanceName: effectiveInstance, status, phoneNumber } });
    }

    const result = await callEvolution(`/instance/logout/${encodeURIComponent(effectiveInstance)}`, { method: "DELETE" });
    if (!result.response.ok && result.response.status !== 404) return json({ error: `Não foi possível desconectar a instância (${result.response.status}).` }, 502);
    await adminClient.from("whatsapp_connections").update({ status: "disconnected", phone_number: null, connected_at: null, last_checked_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("user_id", authData.user.id);
    return json({ success: true, connection: { instanceName: effectiveInstance, status: "disconnected", phoneNumber: null } });
  } catch (error) {
    console.error("manage-whatsapp", error);
    return json({ error: "Erro inesperado ao falar com a Evolution API." }, 500);
  }
}
