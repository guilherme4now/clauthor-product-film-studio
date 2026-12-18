import { createServerFn } from '@tanstack/react-start';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';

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
  .middleware([requireFullWorkspaceAuth])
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

export interface ClientProposalFeedbackInput {
  issuerEmail: string;
  issuerName: string;
  clientName: string;
  proposalTitle: string;
  investmentLabel: string;
  kind: 'revision' | 'decline';
  message: string;
}

export type ClientProposalFeedbackResult =
  | { ok: true; delivered: true; message: string }
  | { ok: false; needsResendSecret?: boolean; error: string };

/**
 * Public server function called from /p/$token when a client requests an adjustment
 * ("Pedir ajuste / negociar") or declines a proposal, notifying the issuer by email.
 */
export const notifyProposalClientFeedback = createServerFn({ method: 'POST' })
  .inputValidator((input: ClientProposalFeedbackInput) => ({
    issuerEmail: String(input.issuerEmail || '').trim().slice(0, 180),
    issuerName: String(input.issuerName || 'CLauthor').trim().slice(0, 120),
    clientName: String(input.clientName || 'Cliente').trim().slice(0, 120),
    proposalTitle: String(input.proposalTitle || 'Proposta Comercial').trim().slice(0, 180),
    investmentLabel: String(input.investmentLabel || '').trim().slice(0, 80),
    kind: (input.kind === 'decline' ? 'decline' : 'revision') as 'revision' | 'decline',
    message: String(input.message || '').trim().slice(0, 1500),
  }))
  .handler(async ({ data }): Promise<ClientProposalFeedbackResult> => {
    if (!data.issuerEmail || !data.issuerEmail.includes('@')) {
      return { ok: false, needsResendSecret: true, error: 'E-mail do emissor não configurado nesta proposta.' };
    }
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (!resendKey) {
      return {
        ok: false,
        needsResendSecret: true,
        error: 'Envio automático por e-mail ainda não ativado no servidor — use o botão do WhatsApp ou app de e-mail.',
      };
    }

    const from =
      process.env.RESEND_FROM_EMAIL?.trim() || `${data.issuerName} <onboarding@resend.dev>`;
    const isRevision = data.kind === 'revision';
    const badge = isRevision ? 'EM REVISÃO · PEDIDO DE AJUSTE' : 'PROPOSTA NÃO ACEITA';
    const subject = isRevision
      ? `Pedido de ajuste na proposta "${data.proposalTitle}" — ${data.clientName}`
      : `Retorno sobre a proposta "${data.proposalTitle}" — ${data.clientName}`;

    const html = `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#111827;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;">
        <p style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#6b7280;margin:0 0 12px;">
          ${escapeHtml(badge)}
        </p>
        <h1 style="font-size:20px;line-height:1.3;margin:0 0 14px;color:#09090b;">
          ${escapeHtml(data.clientName)} respondeu sua proposta
        </h1>
        <p style="font-size:14px;line-height:1.6;color:#374151;margin:0 0 16px;">
          <strong>Proposta:</strong> ${escapeHtml(data.proposalTitle)}${data.investmentLabel ? ` (${escapeHtml(data.investmentLabel)})` : ''}
        </p>
        <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:16px;font-size:14px;line-height:1.6;color:#111827;white-space:pre-wrap;">
          ${escapeHtml(data.message || (isRevision ? 'O cliente solicitou uma revisão antes de assinar.' : 'O cliente informou que não vai seguir agora.'))}
        </div>
        <p style="font-size:12px;color:#6b7280;margin:20px 0 0;">
          Responda rápido ao cliente pelo WhatsApp ou ajuste a proposta no seu painel CLauthor.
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
          to: [data.issuerEmail],
          subject,
          html,
        }),
      });
      if (!res.ok) {
        return { ok: false, error: `Não foi possível enviar o e-mail (${res.status}).` };
      }
      return { ok: true, delivered: true, message: 'Notificação enviada por e-mail com sucesso!' };
    } catch {
      return { ok: false, error: 'Erro de conexão ao notificar por e-mail.' };
    }
  });

