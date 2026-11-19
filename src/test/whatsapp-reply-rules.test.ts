import { describe, expect, it } from 'vitest';
import { decideReply } from '@/lib/whatsapp/reply-rules';

const owner = '5511987654321';
const base = { ownerPhone: owner, allowedNumbers: ['5521999990000'] };

describe('who the WhatsApp agents answer', () => {
  it('"Só eu": answers the owner writing in the chat with themselves', () => {
    const d = decideReply({ remoteJid: `${owner}@s.whatsapp.net`, fromMe: true, text: 'Crie uma imagem de um sérum' }, { ...base, mode: 'self' });
    expect(d).toEqual({ answer: true, replyTo: owner, isSelfChat: true });
  });

  it('"Só eu": does not answer other people who write to the number', () => {
    const d = decideReply({ remoteJid: '5521999990000@s.whatsapp.net', fromMe: false, text: 'oi' }, { ...base, mode: 'self' });
    expect(d.answer).toBe(false);
  });

  it('"Números autorizados": answers only numbers on the list', () => {
    expect(decideReply({ remoteJid: '5521999990000@s.whatsapp.net', fromMe: false, text: 'oi' }, { ...base, mode: 'allowlist' }).answer).toBe(true);
    expect(decideReply({ remoteJid: '5531988887777@s.whatsapp.net', fromMe: false, text: 'oi' }, { ...base, mode: 'allowlist' }).answer).toBe(false);
  });

  it('"Todos": answers anyone, but never groups', () => {
    expect(decideReply({ remoteJid: '5531988887777@s.whatsapp.net', fromMe: false, text: 'oi' }, { ...base, mode: 'everyone' }).answer).toBe(true);
    expect(decideReply({ remoteJid: '1203630@g.us', fromMe: false, text: 'oi' }, { ...base, mode: 'everyone' }).answer).toBe(false);
  });

  it('never answers its own agent replies (no reply loop)', () => {
    const d = decideReply({ remoteJid: `${owner}@s.whatsapp.net`, fromMe: true, text: '🤖 *Copywriter*\nAqui está' }, { ...base, mode: 'self' });
    expect(d.answer).toBe(false);
  });

  it('never answers messages the owner sends to other people', () => {
    const d = decideReply({ remoteJid: '5531988887777@s.whatsapp.net', fromMe: true, text: 'oi' }, { ...base, mode: 'everyone' });
    expect(d.answer).toBe(false);
  });

  it('recognises the owner in the newer WhatsApp chat ids', () => {
    const d = decideReply({ remoteJid: '123456789@lid', remoteJidAlt: `${owner}@s.whatsapp.net`, fromMe: true, text: 'oi' }, { ...base, mode: 'self' });
    expect(d.answer).toBe(true);
  });
});
