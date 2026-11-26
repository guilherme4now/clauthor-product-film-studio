import { WHATSAPP_WELCOME_OPENING } from './welcome-message';

/**
 * Decides whether the Clauthor agents should answer an incoming WhatsApp message.
 * Pure module (no server imports) so it can be unit tested and reused by the UI.
 */
export type ReplyMode = 'self' | 'allowlist' | 'everyone';

export const REPLY_MODES: ReplyMode[] = ['self', 'allowlist', 'everyone'];

/** Every agent message starts with this marker, so our own replies never trigger new replies. */
export const AGENT_MARKER = '🤖';

export type IncomingMessage = {
  remoteJid: string;
  remoteJidAlt?: string | null;
  senderPn?: string | null;
  fromMe: boolean;
  text: string;
};

export type ReplyDecision =
  | { answer: true; replyTo: string; isSelfChat: boolean }
  | { answer: false; reason: string };

export function digitsOf(value: string | null | undefined): string {
  if (!value) return '';
  return value.split('@')[0]!.split(':')[0]!.replace(/\D/g, '');
}

/** Brazilian mobiles may arrive with or without the extra 9 after the area code. */
export function samePhone(a: string, b: string): boolean {
  const x = digitsOf(a);
  const y = digitsOf(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const strip9 = (n: string) => (n.length === 13 && n.startsWith('55') ? n.slice(0, 4) + n.slice(5) : n);
  return strip9(x) === strip9(y);
}

export function normalizeNumbers(list: string[]): string[] {
  const out = new Set<string>();
  for (const item of list) {
    const d = digitsOf(item);
    if (d.length >= 10 && d.length <= 15) out.add(d);
  }
  return [...out].slice(0, 50);
}

function isIgnoredChat(jid: string): boolean {
  return jid.endsWith('@g.us') || jid === 'status@broadcast' || jid.endsWith('@newsletter') || jid.endsWith('@broadcast');
}

/** Real phone number of the other side of the chat (LID chats carry it in remoteJidAlt/senderPn). */
export function senderPhone(msg: IncomingMessage): string {
  if (msg.remoteJid.endsWith('@s.whatsapp.net')) return digitsOf(msg.remoteJid);
  return digitsOf(msg.remoteJidAlt) || digitsOf(msg.senderPn) || '';
}

export function decideReply(
  msg: IncomingMessage,
  settings: { mode: ReplyMode; ownerPhone: string | null; allowedNumbers: string[] },
): ReplyDecision {
  if (isIgnoredChat(msg.remoteJid)) return { answer: false, reason: 'group_or_broadcast' };
  const text = msg.text.trim();
  if (!text) return { answer: false, reason: 'empty' };
  if (text.startsWith(AGENT_MARKER) || text.startsWith(WHATSAPP_WELCOME_OPENING)) return { answer: false, reason: 'automatic_message' };

  const phone = senderPhone(msg);
  const owner = settings.ownerPhone ?? '';
  const isSelfChat = msg.fromMe && !!owner && !!phone && samePhone(phone, owner);

  if (isSelfChat) return { answer: true, replyTo: digitsOf(owner), isSelfChat: true };
  if (msg.fromMe) return { answer: false, reason: 'sent_by_owner_to_someone_else' };

  const replyTo = phone || msg.remoteJid;
  if (settings.mode === 'everyone') return { answer: true, replyTo, isSelfChat: false };
  if (settings.mode === 'allowlist' && phone && settings.allowedNumbers.some((n) => samePhone(n, phone))) {
    return { answer: true, replyTo, isSelfChat: false };
  }
  return { answer: false, reason: 'not_allowed' };
}
