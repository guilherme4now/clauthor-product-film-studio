import { describe, expect, it } from 'vitest';
import { buildWhatsAppWelcome, WHATSAPP_WELCOME_OPENING, whatsappWelcomeMessageId } from '@/lib/whatsapp/welcome-message';
import { decideReply } from '@/lib/whatsapp/reply-rules';

describe('WhatsApp connection welcome', () => {
  it('starts with the requested greeting and names the contracted service', () => {
    const message = buildWhatsAppWelcome({
      plan: 'essential',
      subscriptions: [{ squad_name: 'Time de Influencer IA', status: 'trialing' }],
    });
    expect(message.startsWith('Olá, tudo bem? Sou o agente da Clautor')).toBe(true);
    expect(message).toContain('O serviço que você contratou é *Time de Influencer IA*.');
    expect(message).toContain('O que você precisa hoje?');
  });

  it('includes active and trial services, but excludes cancelled services', () => {
    const message = buildWhatsAppWelcome({
      plan: 'scale',
      subscriptions: [
        { squad_name: 'Time de Influencer IA', status: 'active' },
        { squad_name: 'Time de Vendas', status: 'trialing' },
        { squad_name: 'Time Antigo', status: 'cancelled' },
      ],
    });
    expect(message).toContain('• *Time de Influencer IA*');
    expect(message).toContain('• *Time de Vendas*');
    expect(message).not.toContain('Time Antigo');
  });

  it('uses the current plan when there is no active team', () => {
    const message = buildWhatsAppWelcome({ plan: 'essential', subscriptions: [] });
    expect(message).toContain('Seu plano atual é *Essencial*');
  });

  it('uses a stable id per phone so polling cannot repeat the greeting', () => {
    expect(whatsappWelcomeMessageId('55 (11) 98765-4321')).toBe('welcome-v1-5511987654321');
    expect(whatsappWelcomeMessageId('5511987654321')).toBe(whatsappWelcomeMessageId('5511987654321'));
  });

  it('never lets the automatic greeting trigger an agent reply loop', () => {
    const owner = '5511987654321';
    const decision = decideReply(
      { remoteJid: `${owner}@s.whatsapp.net`, fromMe: true, text: `${WHATSAPP_WELCOME_OPENING} e vim aqui para te ajudar.` },
      { mode: 'self', ownerPhone: owner, allowedNumbers: [] },
    );
    expect(decision).toEqual({ answer: false, reason: 'automatic_message' });
  });
});
