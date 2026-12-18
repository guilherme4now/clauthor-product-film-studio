import { createServerFn } from '@tanstack/react-start';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { generateChatWithFailover } from '@/lib/ai/ai-failover.server';
import {
  getSolutionById,
  type ArtifactKind,
  type SolutionId,
  type StructuredBriefing,
} from './solutions-catalog';

export interface GeneratedSolutionDeliverable {
  name: string;
  type: ArtifactKind;
  content: string;
}

export interface ExecuteSolutionAIResult {
  ok: true;
  deliverables: GeneratedSolutionDeliverable[];
  approvalProposal: {
    exactAction: string;
    destination: string;
    contentPreview: string;
    permissionRequested: string;
  };
  summary: string;
  provider: string;
}

/**
 * Signed-in server function: executes a business solution using the real Lovable AI Gateway
 * (with quota/rate protection) and returns concrete structured deliverables + an explicit
 * human approval proposal. Never executes external actions (WhatsApp/posting/billing) automatically.
 */
export const executeSolutionWithAI = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator(
    (input: {
      solutionId: SolutionId;
      briefing: StructuredBriefing;
      companyContextSummary?: string;
    }) => ({
      solutionId: input.solutionId,
      briefing: input.briefing,
      companyContextSummary:
        typeof input.companyContextSummary === 'string'
          ? input.companyContextSummary.slice(0, 4000)
          : '',
    }),
  )
  .handler(async ({ data, context }): Promise<ExecuteSolutionAIResult | { ok: false; error: string }> => {
    const quota = await acquireAiQuota(context.userId, 'general_chat');
    if (!quota.ok) {
      return { ok: false, error: quota.message };
    }

    const solution = getSolutionById(data.solutionId);
    const systemPrompt = [
      'Você é o motor de execução de trabalho do CLauthor para empresas brasileiras.',
      'Sua tarefa é produzir entregáveis concretos, práticos, prontos para revisão humana e uso imediato em português do Brasil.',
      'REGRAS INEGOCIÁVEIS:',
      '1. Nunca invente depoimentos, métricas fictícias ou resultados que não foram informados.',
      '2. Nunca afirme que publicou algo, enviou mensagens ou alterou sistemas externos.',
      '3. Sempre proponha UMA ação externa sensível clara para aprovação humana explícita.',
      '4. Responda EXCLUSIVAMENTE em JSON válido no formato:',
      '{"summary":"string curta","deliverables":[{"name":"string","type":"Calendário de conteúdo|Pacote de textos|Página de produto|Relatório|Checklist|Planilha|Documento","content":"markdown detalhado e pronto para uso"}],"approvalProposal":{"exactAction":"ação exata","destination":"canal ou destino exato","contentPreview":"conteúdo exato que será enviado ou publicado","permissionRequested":"permissão específica"}}',
    ].join('\n');

    const userPrompt = [
      `SOLUÇÃO SELECIONADA: ${solution.name}`,
      `PROBLEMA RESOLVIDO: ${solution.problemSolved}`,
      `BRIEFING ESTRUTURADO:`,
      `- Objetivo: ${data.briefing.objective}`,
      `- Público: ${data.briefing.audience}`,
      `- Oferta: ${data.briefing.offer}`,
      `- Canal: ${data.briefing.channel}`,
      `- Prazo: ${data.briefing.deadline}`,
      `- Tom de voz: ${data.briefing.toneOfVoice}`,
      `- Restrições: ${data.briefing.restrictions}`,
      `- Critério de sucesso: ${data.briefing.successCriteria}`,
      `- Entregáveis esperados: ${data.briefing.deliverables.join(', ')}`,
      data.companyContextSummary ? `\nMEMÓRIA DA EMPRESA:\n${data.companyContextSummary}` : '',
      '\nProduza 2 entregáveis completos, ricos e acionáveis em Markdown (prontos para copiar/exportar) e 1 proposta explícita de aprovação humana.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const chatRes = await generateChatWithFailover({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        maxTokens: 3200,
        temperature: 0.45,
        jsonMode: true,
      });

      if (!chatRes.ok || !chatRes.text) {
        await releaseAiQuota(quota.reservation);
        return {
          ok: false,
          error: chatRes.ok ? 'Resposta vazia do motor de IA.' : chatRes.error || 'Falha ao executar solução com IA.',
        };
      }

      await settleAiQuota(quota.reservation, chatRes.tokensUsed || 2200);

      let parsed: {
        summary?: string;
        deliverables?: Array<{ name?: string; type?: string; content?: string }>;
        approvalProposal?: {
          exactAction?: string;
          destination?: string;
          contentPreview?: string;
          permissionRequested?: string;
        };
      } = {};

      try {
        const cleaned = chatRes.text
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```\s*$/i, '')
          .trim();
        parsed = JSON.parse(cleaned);
      } catch {
        parsed = {
          summary: 'Entregável principal gerado pelo motor de IA do CLauthor.',
          deliverables: [
            {
              name: `${solution.name} — Entrega Principal`,
              type: 'Documento',
              content: chatRes.text,
            },
          ],
        };
      }

      const validTypes: ArtifactKind[] = [
        'Documento',
        'Planilha',
        'Calendário de conteúdo',
        'Relatório',
        'Pacote de textos',
        'Página de produto',
        'Checklist',
        'Criativo',
      ];

      const deliverables: GeneratedSolutionDeliverable[] = (parsed.deliverables ?? [])
        .filter((d) => d && typeof d.content === 'string' && d.content.trim().length > 0)
        .slice(0, 4)
        .map((d, idx) => ({
          name: (d.name || `${solution.name} · Entregável ${idx + 1}`).trim(),
          type: validTypes.includes(d.type as ArtifactKind) ? (d.type as ArtifactKind) : 'Documento',
          content: String(d.content).trim(),
        }));

      if (deliverables.length === 0) {
        deliverables.push({
          name: `${solution.name} — Entrega Principal`,
          type: 'Documento',
          content: chatRes.text.trim(),
        });
      }

      const approvalProposal = {
        exactAction:
          parsed.approvalProposal?.exactAction?.trim() ||
          solution.approvalActions[0] ||
          `Aprovar entrega final de "${solution.name}" para uso externo`,
        destination: parsed.approvalProposal?.destination?.trim() || data.briefing.channel,
        contentPreview:
          parsed.approvalProposal?.contentPreview?.trim() ||
          deliverables[0].content.slice(0, 420),
        permissionRequested:
          parsed.approvalProposal?.permissionRequested?.trim() ||
          'Autorização humana explícita antes de publicar ou enviar externamente',
      };

      try {
        const admin = createServiceClient();
        await admin.from('audit_logs').insert({
          profile_id: context.userId,
          actor_id: context.userId,
          event: 'solution_execution_ai_completed',
          detail: `Solução "${solution.name}" executada com IA (${chatRes.provider}) — ${deliverables.length} entregável(is) gerado(s) aguardando aprovação.`,
        });
      } catch {
        // non-blocking audit log
      }

      return {
        ok: true,
        deliverables,
        approvalProposal,
        summary:
          parsed.summary?.trim() ||
          `${deliverables.length} entregável(is) produzido(s) e pronto(s) para revisão e aprovação.`,
        provider: chatRes.provider,
      };
    } catch {
      await releaseAiQuota(quota.reservation);
      return { ok: false, error: 'Erro ao executar a solução agora. Tente novamente em instantes.' };
    }
  });

/**
 * Signed-in server function: records explicit human governance actions (approval, edit,
 * rejection, pause, resume, cancel) into `audit_logs` for traceability.
 */
export const recordGovernanceAuditEvent = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator(
    (input: {
      executionId: string;
      action: 'approved' | 'edited_and_approved' | 'rejected' | 'paused' | 'resumed' | 'canceled';
      detail: string;
    }) => ({
      executionId: String(input.executionId || '').slice(0, 120),
      action: input.action,
      detail: String(input.detail || '').slice(0, 500),
    }),
  )
  .handler(async ({ data, context }) => {
    try {
      const admin = createServiceClient();
      await admin.from('audit_logs').insert({
        profile_id: context.userId,
        actor_id: context.userId,
        event: `solution_governance_${data.action}`,
        detail: `[${data.executionId}] ${data.detail}`,
      });
      return { ok: true as const };
    } catch {
      return { ok: false as const };
    }
  });

