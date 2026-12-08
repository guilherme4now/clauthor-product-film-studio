import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export interface SendProposalEmailInput {
  toEmail: string;
  clientName: string;
  issuerName: string;
  proposalTitle: string;
  investmentLabel: string;
  publicLink: string;
}

export type SendProposalEmailResult =
  | { ok: true; delivered: true; provider: 'resend'; message: string }
  | { ok: false; needsResendSecret?: boolean; error: string };

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Signed-in server function: sends a clean commercial proposal & signature invite
 * directly to the signatory's email via Resend API when RESEND_API_KEY is configured.
 */
export const sendProposalInviteEmail = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: SendProposalEmailInput) => ({
    toEmail: String(input.toEmail || '').trim().slice(0, 180),
    clientName: String(input.clientName || 'Cliente').trim().slice(0, 120),
    issuerName: String(input.issuerName || 'CLauthor').trim().slice(0, 120),
    proposalTitle: String(input.proposalTitle || 'Proposta Comercial').trim().slice(0, 180),
    investmentLabel: String(input.investmentLabel || '').trim().slice(0, 80),
    publicLink: String(input.publicLink || '').trim().slice(0, 4000),
  }))
  .handler(async ({ data }): Promise<SendProposalEmailResult> => {
    if (!data.toEmail || !data.toEmail.includes('@')) {
      return { ok: false, error: 'Informe um e-mail válido para o signatário.' };
    }
    if (!data.publicLink.startsWith('http')) {
      return { ok: false, error: 'Link público da proposta inválido.' };
    }

    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (!resendKey) {
      return {
        ok: false,
        needsResendSecret: true,
        error:
          'Configure RESEND_API_KEY nos Secrets do servidor para disparar e-mails automáticos. Abrindo seu app de e-mail como alternativa.',
      };
    }

    const from =
      process.env.RESEND_FROM_EMAIL?.trim() || `${data.issuerName} <onboarding@resend.dev>`;

    const html = `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#111827;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;">
        <p style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#6b7280;margin:0 0 12px;">
          ${escapeHtml(data.issuerName)} · Proposta Comercial &amp; Assinatura Digital
        </p>
        <h1 style="font-size:22px;line-height:1.25;margin:0 0 14px;color:#09090b;">
          Olá ${escapeHtml(data.clientName)}, sua proposta está pronta
        </h1>
        <p style="font-size:14px;line-height:1.6;color:#374151;margin:0 0 18px;">
          <strong>${escapeHtml(data.issuerName)}</strong> enviou a proposta
          <strong>"${escapeHtml(data.proposalTitle)}"</strong>${data.investmentLabel ? ` (${escapeHtml(data.investmentLabel)})` : ''} para sua revisão e assinatura eletrônica com integridade SHA-256.
        </p>
        <a href="${escapeHtml(data.publicLink)}" style="display:inline-block;background:#09090b;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:13px 24px;border-radius:999px;">
          Abrir proposta e assinar agora →
        </a>
        <p style="font-size:12px;color:#6b7280;margin:22px 0 0;line-height:1.5;">
          Você pode visualizar pelo celular ou computador sem precisar criar conta.
        </p>
      </div>
    `;

    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [data.toEmail],
          subject: `Proposta Comercial: ${data.proposalTitle} — ${data.issuerName}`,
          html,
        }),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        return {
          ok: false,
          error: `Falha no envio via Resend (${res.status}): ${errBody.slice(0, 140) || 'verifique RESEND_FROM_EMAIL'}`,
        };
      }

      return {
        ok: true,
        delivered: true,
        provider: 'resend',
        message: `E-mail enviado com sucesso para ${data.toEmail}!`,
      };
    } catch {
      return { ok: false, error: 'Erro de conexão ao enviar e-mail pela Resend API.' };
    }
  });
