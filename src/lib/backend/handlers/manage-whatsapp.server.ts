import { createServiceClient, createUserClient } from "../clients.server";
import { backendConfigured } from "./shared/supabase-http.server";
import {
  callEvolution, evolutionError, fetchOwnerPhone, loadEvolutionConfig, ownerFromPayload,
  setInstanceWebhook, webhookUrl, WEBHOOK_EVENTS,
} from "./shared/evolution.server";
import { normalizeNumbers, REPLY_MODES, type ReplyMode } from "@/lib/whatsapp/reply-rules";
import { sendWhatsAppWelcomeOnce, type WhatsAppWelcomeResult } from "./shared/whatsapp-welcome.server";

const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.ALLOWED_ORIGIN || "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Apikey, X-Client-Info",
};

type Action = "connect" | "status" | "disconnect" | "settings";

type ConnectionRow = {
  id: string;
  user_id: string;
  instance_name: string;
  phone_number: string | null;
  status: string;
  connected_at: string | null;
  reply_mode: ReplyMode;
  allowed_numbers: string[];
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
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

function view(row: Pick<ConnectionRow, "instance_name" | "status" | "phone_number" | "reply_mode" | "allowed_numbers">) {
  return {
    instanceName: row.instance_name,
    status: row.status,
    phoneNumber: row.phone_number,
    replyMode: row.reply_mode ?? "self",
    allowedNumbers: row.allowed_numbers ?? [],
  };
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!backendConfigured() || !authHeader) return json({ error: "Sessão não identificada." }, 401);

    const userClient = createUserClient(authHeader);
    const admin = createServiceClient();
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return json({ error: "Sessão inválida." }, 401);
    const userId = authData.user.id;

    const body = await req.json().catch(() => ({}));
    const action = body.action as Action;
    if (!["connect", "status", "disconnect", "settings"].includes(action)) return json({ error: "Ação inválida." }, 400);

    const { data: existing } = await admin.from("whatsapp_connections").select("*").eq("user_id", userId).maybeSingle() as { data: ConnectionRow | null };

    // Settings only touch our own database, so they work even before Evolution is configured.
    if (action === "settings") {
      if (!existing) return json({ error: "Conecte o WhatsApp antes de escolher quem os agentes respondem." }, 404);
      const mode = body.replyMode as ReplyMode;
      if (!REPLY_MODES.includes(mode)) return json({ error: "Opção inválida." }, 400);
      const numbers = normalizeNumbers(Array.isArray(body.allowedNumbers) ? body.allowedNumbers.map(String) : []);
      if (mode === "allowlist" && numbers.length === 0) return json({ error: "Informe pelo menos um número com DDD (ex.: 5511999998888)." }, 400);
      const { data: updated, error } = await admin.from("whatsapp_connections")
        .update({ reply_mode: mode, allowed_numbers: numbers, updated_at: new Date().toISOString() })
        .eq("user_id", userId).select("*").single();
      if (error || !updated) return json({ error: "Não foi possível salvar." }, 500);
      return json({ success: true, connection: view(updated as ConnectionRow) });
    }

    const cfg = await loadEvolutionConfig(admin);
    if (!cfg) return json({ error: "O servidor do WhatsApp (Evolution) ainda não foi configurado pelo administrador." }, 409);
    if (!webhookUrl()) return json({ error: "Configuração do webhook ausente no servidor." }, 500);

    const instanceName = typeof (body.instanceName ?? existing?.instance_name) === "string" ? String(body.instanceName ?? existing?.instance_name).trim() : "";
    if (action === "connect" && (!instanceName || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{2,60}$/.test(instanceName))) {
      return json({ error: "Informe um nome de instância com 3 a 61 caracteres, usando letras, números, _ ou -." }, 400);
    }

    const now = () => new Date().toISOString();

    if (action === "connect") {
      const { error: upsertError } = await admin.from("whatsapp_connections").upsert({
        user_id: userId, instance_name: instanceName, status: "connecting", last_error: null, last_checked_at: now(), updated_at: now(),
      }, { onConflict: "user_id" });
      if (upsertError) {
        if (upsertError.code === "23505") return json({ error: "Esta instância ou número já está sendo usado por outra conexão do ClAuthor." }, 409);
        return json({ error: "Não foi possível salvar a conexão." }, 500);
      }

      let result = await callEvolution(cfg, `/instance/connect/${encodeURIComponent(instanceName)}`);
      if (result.status === 404) {
        result = await callEvolution(cfg, `/instance/create`, {
          body: {
            instanceName,
            integration: "WHATSAPP-BAILEYS",
            qrcode: true,
            webhook: { enabled: true, url: webhookUrl(), byEvents: false, base64: false, events: WEBHOOK_EVENTS },
          },
        });
        if (result.ok || result.status === 403 || result.status === 409) {
          result = await callEvolution(cfg, `/instance/connect/${encodeURIComponent(instanceName)}`);
        }
      }

      if (!result.ok) {
        const message = evolutionError(result);
        await admin.from("whatsapp_connections").update({ status: "error", last_error: message, last_checked_at: now(), updated_at: now() }).eq("user_id", userId);
        return json({ error: `Não foi possível iniciar a conexão: ${message}` }, 502);
      }

      // Make sure WhatsApp events reach the agents even for instances created earlier.
      const hook = await setInstanceWebhook(cfg, instanceName);
      if (!hook.ok) console.error("manage-whatsapp webhook", hook.status, JSON.stringify(hook.data).slice(0, 300));

      const qrCode = extractQr(result.data);
      const status = qrCode ? "connecting" : extractStatus(result.data);
      const phoneNumber = ownerFromPayload(result.data) ?? (status === "connected" ? await fetchOwnerPhone(cfg, instanceName) : null);
      const { data: row } = await admin.from("whatsapp_connections").update({
        instance_name: instanceName, phone_number: phoneNumber, status,
        connected_at: status === "connected" ? now() : existing?.connected_at ?? null,
        last_checked_at: now(), last_error: null, updated_at: now(),
      }).eq("user_id", userId).select("*").single();
      const savedConnection = (row ?? {
        id: existing?.id ?? "", user_id: userId, instance_name: instanceName, status, phone_number: phoneNumber,
        connected_at: status === "connected" ? now() : existing?.connected_at ?? null,
        reply_mode: existing?.reply_mode ?? "self", allowed_numbers: existing?.allowed_numbers ?? [],
      }) as ConnectionRow;
      let welcome: WhatsAppWelcomeResult | null = null;
      if (status === "connected") welcome = await sendWhatsAppWelcomeOnce(admin, cfg, savedConnection);
      return json({ success: true, connection: view(savedConnection), qrCode, welcome });
    }

    if (!existing) return json({ error: "Nenhuma instância foi cadastrada para este usuário." }, 404);
    const instance = existing.instance_name;

    if (action === "status") {
      const result = await callEvolution(cfg, `/instance/connectionState/${encodeURIComponent(instance)}`);
      if (!result.ok) return json({ error: `Não foi possível consultar a instância: ${evolutionError(result)}` }, 502);
      const status = extractStatus(result.data);
      let phoneNumber = ownerFromPayload(result.data) ?? existing.phone_number;
      if (status === "connected" && !phoneNumber) phoneNumber = await fetchOwnerPhone(cfg, instance);
      if (status === "connected" && existing.status !== "connected") await setInstanceWebhook(cfg, instance);
      const { data: row } = await admin.from("whatsapp_connections").update({
        status, phone_number: phoneNumber, last_checked_at: now(), updated_at: now(), last_error: null,
        connected_at: status === "connected" ? existing.connected_at ?? now() : existing.connected_at,
      }).eq("user_id", userId).select("*").single();
      const savedConnection = (row ?? existing) as ConnectionRow;
      const welcome = status === "connected" ? await sendWhatsAppWelcomeOnce(admin, cfg, savedConnection) : null;
      return json({ success: true, connection: view(savedConnection), welcome });
    }

    const result = await callEvolution(cfg, `/instance/logout/${encodeURIComponent(instance)}`, { method: "DELETE" });
    if (!result.ok && result.status !== 404) return json({ error: `Não foi possível desconectar: ${evolutionError(result)}` }, 502);
    const { data: row } = await admin.from("whatsapp_connections").update({
      status: "disconnected", phone_number: null, connected_at: null, last_checked_at: now(), updated_at: now(),
    }).eq("user_id", userId).select("*").single();
    return json({ success: true, connection: view((row ?? existing) as ConnectionRow) });
  } catch (error) {
    console.error("manage-whatsapp", error);
    return json({ error: "Erro inesperado ao falar com o servidor do WhatsApp." }, 500);
  }
}
