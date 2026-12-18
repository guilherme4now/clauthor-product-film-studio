import { createServerFn } from '@tanstack/react-start';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { generateChatWithFailover } from '@/lib/ai/ai-failover.server';
import type { ContractClause } from './proposal-contract-store';

export interface GeneratedProposalPayload {
  title: string;
  scopeSummary: string;
  deliverables: string[];
  differentials: string[];
  clauses: ContractClause[];
}

/**
 * Signed-in server function: generates a tailored Brazilian commercial proposal +
 * contract clauses using the Lovable AI Gateway with quota protection and audit logging.
 */
export const generateProposalAndContractWithAI = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator(
    (input: {
      clientName: string;
      clientCompany: string;
      serviceDescription: string;
      investmentLabel: string;
      paymentTerms: string;
      timeline: string;
      companyContextSummary?: string;
    }) => ({
      clientName: String(input.clientName || '').trim().slice(0, 120),
      clientCompany: String(input.clientCompany || '').trim().slice(0, 140),
      serviceDescription: String(input.serviceDescription || '').trim().slice(0, 1200),
      investmentLabel: String(input.investmentLabel || '').trim().slice(0, 80),
      paymentTerms: String(input.paymentTerms || '').trim().slice(0, 200),
      timeline: String(input.timeline || '').trim().slice(0, 140),
      companyContextSummary: String(input.companyContextSummary || '').trim().slice(0, 2500),
    }),
  )
  .handler(async ({ data, context }): Promise<{ ok: true; data: GeneratedProposalPayload; provider: string } | { ok: false; error: string }> => {
    const quota = await acquireAiQuota(context.userId, 'general_chat');
    if (!quota.ok) {
      return { ok: false, error: quota.message };
    }

    const systemPrompt = [
      'Você é um especialista brasileiro em propostas comerciais de alta conversão e contratos de prestação de serviços claros (sem juridiquês desnecessário, mas juridicamente sólidos).',
      'Nunca invente preços diferentes do informado nem promessas irrealistas.',
      'Responda EXCLUSIVAMENTE em JSON válido neste formato:',
      '{"title":"string","scopeSummary":"string","deliverables":["item 1","item 2","item 3","item 4"],"differentials":["dif 1","dif 2","dif 3"],"clauses":[{"id":"cl-1","title":"Cláusula 1 — Objeto","body":"texto"},{"id":"cl-2","title":"Cláusula 2 — Escopo e Entregáveis","body":"texto"},{"id":"cl-3","title":"Cláusula 3 — Investimento e Pagamento","body":"texto"},{"id":"cl-4","title":"Cláusula 4 — Prazo e Aprovações","body":"texto"},{"id":"cl-5","title":"Cláusula 5 — Confidencialidade","body":"texto"},{"id":"cl-6","title":"Cláusula 6 — Rescisão e Foro","body":"texto"}]}',
    ].join('\n');

    const userPrompt = [
      `Cliente: ${data.clientName} (${data.clientCompany || 'Empresa'})`,
      `Serviço / Escopo solicitado: ${data.serviceDescription}`,
      `Investimento: ${data.investmentLabel}`,
      `Condições de pagamento: ${data.paymentTerms}`,
      `Prazo estimado: ${data.timeline}`,
      data.companyContextSummary ? `\nContexto da contratada:\n${data.companyContextSummary}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const res = await generateChatWithFailover({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        maxTokens: 2400,
        temperature: 0.4,
        jsonMode: true,
      });

      if (!res.ok || !res.text) {
        await releaseAiQuota(quota.reservation);
        return { ok: false, error: res.ok ? 'Resposta vazia da IA.' : res.error };
      }

      await settleAiQuota(quota.reservation, res.tokensUsed || 1800);

      const cleaned = res.text
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned) as Partial<GeneratedProposalPayload>;

      const payload: GeneratedProposalPayload = {
        title: parsed.title?.trim() || data.serviceDescription.slice(0, 80),
        scopeSummary: parsed.scopeSummary?.trim() || data.serviceDescription,
        deliverables:
          Array.isArray(parsed.deliverables) && parsed.deliverables.length > 0
            ? parsed.deliverables.map((d) => String(d).trim()).filter(Boolean)
            : [data.serviceDescription],
        differentials:
          Array.isArray(parsed.differentials) && parsed.differentials.length > 0
            ? parsed.differentials.map((d) => String(d).trim()).filter(Boolean)
            : ['Aprovação humana em cada entrega importante', 'Transparência de escopo e prazos'],
        clauses:
          Array.isArray(parsed.clauses) && parsed.clauses.length > 0
            ? parsed.clauses.map((c, idx) => ({
                id: c.id || `cl-${idx + 1}`,
                title: String(c.title || `Cláusula ${idx + 1}`).trim(),
                body: String(c.body || '').trim(),
              }))
            : [],
      };

      try {
        const admin = createServiceClient();
        await admin.from('audit_logs').insert({
          profile_id: context.userId,
          actor_id: context.userId,
          event: 'proposal_contract_ai_generated',
          detail: `Proposta e minuta geradas com IA (${res.provider}) para ${data.clientCompany || data.clientName}.`,
        });
      } catch {
        // non-blocking
      }

      return { ok: true, data: payload, provider: res.provider };
    } catch {
      await releaseAiQuota(quota.reservation);
      return { ok: false, error: 'Não foi possível gerar a proposta com IA agora.' };
    }
  });

