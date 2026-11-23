import type { AnyClient } from '../../clients.server';
import { buildWhatsAppWelcome, whatsappWelcomeMessageId } from '@/lib/whatsapp/welcome-message';
import { digitsOf } from '@/lib/whatsapp/reply-rules';
import { evolutionError, sendText, sentMessageId, type EvolutionConfig } from './evolution.server';

const RECENT_SENDING_MS = 2 * 60 * 1000;

export type WhatsAppWelcomeResult = {
  status: 'sent' | 'already_sent' | 'pending' | 'skipped' | 'failed';
  error?: string;
};

type WelcomeConnection = {
  user_id: string;
  instance_name: string;
  phone_number: string | null;
};

type WelcomeRow = {
  id: string;
  status: string;
  attempts: number;
  created_at: string;
};

/**
 * Sends the connection greeting to the owner's own WhatsApp chat.
 * A deterministic local message id makes polling and webhook retries idempotent.
 */
export async function sendWhatsAppWelcomeOnce(
  admin: AnyClient,
  cfg: EvolutionConfig,
  connection: WelcomeConnection,
): Promise<WhatsAppWelcomeResult> {
  const phone = digitsOf(connection.phone_number);
  if (!phone) return { status: 'skipped', error: 'Número do WhatsApp ainda não identificado.' };

  try {
    const messageId = whatsappWelcomeMessageId(phone);
    // Match the reply webhook's canonical self-chat id so the dashboard keeps one thread.
    const remoteJid = phone;
    const [profileResult, subscriptionsResult, existingResult] = await Promise.all([
      admin.from('company_profiles').select('plan').eq('id', connection.user_id).maybeSingle(),
      admin.from('user_squad_subscriptions').select('squad_name, status').eq('user_id', connection.user_id),
      admin.from('whatsapp_messages').select('id, status, attempts, created_at')
        .eq('instance_name', connection.instance_name).eq('message_id', messageId).maybeSingle(),
    ]);
    if (profileResult.error) throw profileResult.error;
    if (subscriptionsResult.error) throw subscriptionsResult.error;
    if (existingResult.error) throw existingResult.error;

    const text = buildWhatsAppWelcome({
      plan: profileResult.data?.plan ?? 'essential',
      subscriptions: subscriptionsResult.data ?? [],
    });
    let row = existingResult.data as WelcomeRow | null;

    if (row?.status === 'sent') return { status: 'already_sent' };
    if ((row?.status === 'sending' || row?.status === 'failed') && Date.now() - new Date(row.created_at).getTime() < RECENT_SENDING_MS) {
      return row.status === 'failed'
        ? { status: 'failed', error: 'O último envio falhou; uma nova tentativa será feita após uma pausa.' }
        : { status: 'pending' };
    }

    if (!row) {
      const { data: inserted, error } = await admin.from('whatsapp_messages').insert({
        user_id: connection.user_id,
        instance_name: connection.instance_name,
        remote_jid: remoteJid,
        message_id: messageId,
        direction: 'out',
        from_me: true,
        message_type: 'text',
        body: text,
        agent_name: 'ClAuthor',
        payload: { kind: 'connection_welcome', version: 1 },
        status: 'sending',
        attempts: 1,
      }).select('id, status, attempts, created_at').single();

      if (error?.code === '23505') {
        const { data: concurrent, error: readError } = await admin.from('whatsapp_messages')
          .select('id, status, attempts, created_at')
          .eq('instance_name', connection.instance_name).eq('message_id', messageId).single();
        if (readError) throw readError;
        row = concurrent as WelcomeRow;
        if (row.status === 'sent') return { status: 'already_sent' };
        return { status: 'pending' };
      }
      if (error) throw error;
      row = inserted as WelcomeRow;
    } else {
      const { error } = await admin.from('whatsapp_messages').update({
        body: text,
        status: 'sending',
        error: null,
        attempts: row.attempts + 1,
        created_at: new Date().toISOString(),
        processed_at: null,
      }).eq('id', row.id);
      if (error) throw error;
    }

    const sent = await sendText(cfg, connection.instance_name, phone, text);
    const providerMessageId = sentMessageId(sent);
    const { error: updateError } = await admin.from('whatsapp_messages').update({
      status: sent.ok ? 'sent' : 'failed',
      error: sent.ok ? null : evolutionError(sent),
      payload: { kind: 'connection_welcome', version: 1, providerMessageId },
      processed_at: new Date().toISOString(),
    }).eq('id', row.id);
    if (updateError) throw updateError;

    return sent.ok
      ? { status: 'sent' }
      : { status: 'failed', error: evolutionError(sent) };
  } catch (error) {
    console.error('whatsapp connection welcome', error);
    return { status: 'failed', error: 'Não foi possível enviar a saudação automática agora.' };
  }
}
