import { z } from "zod";
import { createServiceClient, env, type AnyClient } from "../clients.server";
import { fetchOwnerPhone, loadEvolutionConfig, ownerFromPayload, sendImage, sendText, sentMessageId, type EvolutionConfig } from "./shared/evolution.server";
import { runWhatsAppBrain } from "./shared/whatsapp-brain.server";
import { sendWhatsAppWelcomeOnce } from "./shared/whatsapp-welcome.server";
import { AGENT_MARKER, decideReply, type ReplyMode } from "@/lib/whatsapp/reply-rules";

const PayloadSchema = z.object({
  event: z.string().min(1).max(100),
  instance: z.union([z.string().min(1).max(100), z.object({ instanceName: z.string().min(1).max(100) }).passthrough()]),
  data: z.unknown(),
}).passthrough();

type Connection = {
  user_id: string;
  instance_name: string;
  phone_number: string | null;
  status: string;
  reply_mode: ReplyMode;
  allowed_numbers: string[];
};

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function ok(body: Record<string, unknown> = { ok: true }) {
  return Response.json(body, { status: 200 });
}

function messageText(message: any): { text: string; type: string } {
  if (!message || typeof message !== "object") return { text: "", type: "unknown" };
  if (typeof message.conversation === "string") return { text: message.conversation, type: "text" };
  if (typeof message.extendedTextMessage?.text === "string") return { text: message.extendedTextMessage.text, type: "text" };
  if (typeof message.imageMessage?.caption === "string") return { text: message.imageMessage.caption, type: "image" };
  if (typeof message.videoMessage?.caption === "string") return { text: message.videoMessage.caption, type: "video" };
  const inner = message.ephemeralMessage?.message ?? message.viewOnceMessage?.message ?? message.editedMessage?.message;
  if (inner) return messageText(inner);
  return { text: "", type: Object.keys(message)[0] ?? "unknown" };
}

async function processMessage(admin: AnyClient, cfg: EvolutionConfig | null, conn: Connection, item: any) {
  const key = item?.key ?? {};
  const messageId = typeof key.id === "string" ? key.id : null;
  const remoteJid = typeof key.remoteJid === "string" ? key.remoteJid : null;
  if (!messageId || !remoteJid) return "skipped";
  const { text, type } = messageText(item.message);

  let ownerPhone = conn.phone_number;
  if (!ownerPhone && cfg) {
    ownerPhone = await fetchOwnerPhone(cfg, conn.instance_name);
    if (ownerPhone) await admin.from("whatsapp_connections").update({ phone_number: ownerPhone }).eq("instance_name", conn.instance_name);
  }

  const decision = decideReply(
    { remoteJid, remoteJidAlt: key.remoteJidAlt ?? null, senderPn: key.senderPn ?? item.senderPn ?? null, fromMe: key.fromMe === true, text },
    { mode: conn.reply_mode ?? "self", ownerPhone, allowedNumbers: conn.allowed_numbers ?? [] },
  );
  // Messages the agents don't answer are not stored, so other people's chats stay private.
  if (!decision.answer) return decision.reason;

  // Durable record first; the unique (instance, message id) blocks duplicate replies on retries.
  const { data: inserted, error: insertError } = await admin.from("whatsapp_messages").insert({
    user_id: conn.user_id, instance_name: conn.instance_name, remote_jid: decision.replyTo, message_id: messageId,
    direction: "in", from_me: key.fromMe === true, message_type: type, body: text.slice(0, 8000),
    payload: item, status: "processing", attempts: 1,
  }).select("id").single();

  let rowId = inserted?.id as string | undefined;
  if (insertError) {
    if (insertError.code !== "23505") throw new Error(`inbox insert failed: ${insertError.message}`);
    const { data: existing } = await admin.from("whatsapp_messages").select("id, status, attempts, created_at")
      .eq("instance_name", conn.instance_name).eq("message_id", messageId).single();
    if (!existing) return "duplicate";
    const recent = Date.now() - new Date(existing.created_at).getTime() < 3 * 60_000;
    if (["replied", "ignored"].includes(existing.status) || (existing.status === "processing" && recent) || existing.attempts >= 3) return "duplicate";
    await admin.from("whatsapp_messages").update({ status: "processing", attempts: existing.attempts + 1 }).eq("id", existing.id);
    rowId = existing.id;
  }

  const { data: history } = await admin.from("whatsapp_messages").select("direction, body, agent_name")
    .eq("user_id", conn.user_id).eq("remote_jid", decision.replyTo).neq("message_id", messageId)
    .order("created_at", { ascending: false }).limit(10);

  const outcome = await runWhatsAppBrain(admin, conn.user_id, text, (history ?? []).reverse());

  if (!cfg) {
    await admin.from("whatsapp_messages").update({ status: "failed", error: "Evolution not configured", processed_at: new Date().toISOString() }).eq("id", rowId);
    return "no_evolution";
  }

  const agent = outcome.kind === "error" ? "ClAuthor" : outcome.agent;
  const replyText = `${AGENT_MARKER} *${agent}*\n${outcome.kind === "error" ? outcome.userMessage : outcome.text}`;
  const sent = outcome.kind === "image"
    ? await sendImage(cfg, conn.instance_name, decision.replyTo, outcome.imageBase64, outcome.mimeType, replyText.slice(0, 1000))
    : await sendText(cfg, conn.instance_name, decision.replyTo, replyText);

  const outId = sentMessageId(sent) ?? `local-${crypto.randomUUID()}`;
  await admin.from("whatsapp_messages").insert({
    user_id: conn.user_id, instance_name: conn.instance_name, remote_jid: decision.replyTo, message_id: outId,
    direction: "out", from_me: true, message_type: outcome.kind === "image" ? "image" : "text",
    body: outcome.kind === "error" ? outcome.userMessage : outcome.text, agent_name: agent,
    status: sent.ok ? "sent" : "failed", error: sent.ok ? null : JSON.stringify(sent.data).slice(0, 500),
    reply_to: messageId, tokens_used: outcome.kind === "error" ? 0 : outcome.tokens,
  });

  await admin.from("whatsapp_messages").update({
    status: outcome.kind === "error" || !sent.ok ? "failed" : "replied",
    error: outcome.kind === "error" ? outcome.detail.slice(0, 500) : sent.ok ? null : `send ${sent.status}`,
    agent_name: agent, processed_at: new Date().toISOString(),
  }).eq("id", rowId);
  return outcome.kind === "error" ? "error_reply" : "replied";
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return Response.json({ error: "Método não permitido." }, { status: 405 });

  const secret = env("EVOLUTION_WEBHOOK_SECRET");
  if (!secret) return Response.json({ error: "Webhook não configurado." }, { status: 503 });
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? req.headers.get("x-clauthor-token") ?? "";
  if (!safeEqual(token, secret)) return Response.json({ error: "Não autorizado." }, { status: 401 });

  const raw = await req.text();
  if (raw.length > 4 * 1024 * 1024) return Response.json({ error: "Payload grande demais." }, { status: 413 });
  let parsed: z.infer<typeof PayloadSchema>;
  try {
    parsed = PayloadSchema.parse(JSON.parse(raw));
  } catch {
    return Response.json({ error: "Payload inválido." }, { status: 400 });
  }

  const event = parsed.event.toLowerCase().replace(/_/g, ".");
  const instanceName = typeof parsed.instance === "string" ? parsed.instance : parsed.instance.instanceName;
  const admin = createServiceClient();

  const { data: conn } = await admin.from("whatsapp_connections")
    .select("user_id, instance_name, phone_number, status, reply_mode, allowed_numbers")
    .eq("instance_name", instanceName).maybeSingle() as { data: Connection | null };
  if (!conn) return ok({ ignored: "unknown_instance" });

  const data = parsed.data as any;

  if (event === "connection.update") {
    const state = String(data?.state ?? "").toLowerCase();
    const status = state === "open" ? "connected" : state === "connecting" ? "connecting" : state === "close" ? "disconnected" : conn.status;
    let owner = ownerFromPayload(data) ?? conn.phone_number;
    const cfg = status === "connected" ? await loadEvolutionConfig(admin) : null;
    if (status === "connected" && !owner && cfg) owner = await fetchOwnerPhone(cfg, instanceName);
    await admin.from("whatsapp_connections").update({
      status, ...(owner ? { phone_number: owner } : {}), ...(status === "connected" ? { connected_at: conn.status === "connected" ? undefined : new Date().toISOString() } : {}),
      last_checked_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }).eq("instance_name", instanceName);
    const welcome = status === "connected" && cfg
      ? await sendWhatsAppWelcomeOnce(admin, cfg, { ...conn, phone_number: owner })
      : null;
    return ok({ status, ...(welcome ? { welcome } : {}) });
  }

  if (event !== "messages.upsert") return ok({ ignored: event });

  const items: any[] = Array.isArray(data) ? data : Array.isArray(data?.messages) ? data.messages : [data];
  const cfg = await loadEvolutionConfig(admin);
  const results: string[] = [];
  try {
    for (const item of items.slice(0, 5)) results.push(await processMessage(admin, cfg, conn, item));
  } catch (error) {
    console.error("evolution-webhook", error);
    return Response.json({ error: "Falha ao registrar a mensagem." }, { status: 500 });
  }
  return ok({ results });
}
