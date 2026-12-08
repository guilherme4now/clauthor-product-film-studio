import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildBriefingFromAnswers,
  buildExecutionPlan,
  getSolutionById,
  SOLUTIONS_CATALOG,
} from '@/lib/solutions/solutions-catalog';
import {
  addExecutionComment,
  advanceMockExecution,
  createDemoExecution,
  createExecutionFromPlan,
  decideExecutionApproval,
  getExecutionById,
  setExecutionControlState,
  updateExecutionArtifact,
} from '@/lib/solutions/execution-store';
import {
  clearTemporaryExecutionContext,
  createEmptyCompanyContext,
  loadCompanyContext,
  resetCompanyContext,
  saveCompanyContext,
  summarizeCompanyContextForPrompt,
} from '@/lib/solutions/company-context-store';

describe('Fase 5 — Validação do fluxo completo de Soluções e Governança', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('catálogo contém as 6 soluções da Home e as 3 prioritárias completas', () => {
    expect(SOLUTIONS_CATALOG).toHaveLength(6);
    const priority = SOLUTIONS_CATALOG.filter((s) => s.priority);
    expect(priority).toHaveLength(3);
    expect(priority.map((s) => s.id)).toEqual([
      'conteudo-30-dias',
      'recuperar-clientes',
      'lancar-oferta',
    ]);
  });

  it('briefing estruturado lida com dados incompletos sem quebrar e preserva campos preenchidos', () => {
    const sol = getSolutionById('conteudo-30-dias');
    const briefing = buildBriefingFromAnswers(sol, {
      goal: '',
      audienceChannel: 'Clínicas em SP · Instagram e WhatsApp',
      deadline: '',
    });
    expect(briefing.objective.length).toBeGreaterThan(5);
    expect(briefing.audience).toBe('Clínicas em SP');
    expect(briefing.channel).toBe('Instagram e WhatsApp');
    expect(briefing.deliverables.length).toBeGreaterThan(0);

    const plan = buildExecutionPlan(sol, briefing);
    expect(plan.steps.some((s) => s.requiresApproval)).toBe(true);
    expect(plan.approvalRequiredActions.length).toBeGreaterThan(0);
  });

  it('fluxo completo: criar execução -> avançar etapas -> aprovação humana -> entregáveis prontos', () => {
    const sol = getSolutionById('conteudo-30-dias');
    const briefing = buildBriefingFromAnswers(sol, {
      goal: 'Gerar agendamentos no WhatsApp',
      audienceChannel: 'Pacientes particulares · Instagram e WhatsApp',
      deadline: 'Segunda-feira',
    });
    const plan = buildExecutionPlan(sol, briefing);
    let exec = createExecutionFromPlan({
      solutionId: sol.id,
      briefing,
      plan,
      startImmediately: true,
    });

    expect(exec.status).toBe('Em execução');
    expect(exec.deliverables.length).toBeGreaterThan(0);

    // Advance until human approval gate is reached
    for (let i = 0; i < 6 && exec.status === 'Em execução'; i++) {
      exec = advanceMockExecution(exec.id)!;
    }

    expect(exec.status).toBe('Aguardando aprovação');
    expect(exec.approvals.length).toBe(1);
    expect(exec.approvals[0].status).toBe('pendente');

    // Approve explicitly
    const approved = decideExecutionApproval({
      executionId: exec.id,
      approvalId: exec.approvals[0].id,
      decision: 'editada_e_aprovada',
      editedContent: 'Conteúdo revisado e aprovado pelo responsável.',
    })!;

    expect(approved.status).toBe('Entregáveis prontos');
    expect(approved.progress).toBe(100);
    expect(approved.approvals[0].status).toBe('editada_e_aprovada');
    expect(approved.approvals[0].contentPreview).toBe('Conteúdo revisado e aprovado pelo responsável.');
  });

  it('aprovação recusada pausa a execução e registra motivo no histórico', () => {
    const demo = createDemoExecution();
    const rejected = decideExecutionApproval({
      executionId: demo.id,
      approvalId: demo.approvals[0].id,
      decision: 'recusada',
      note: 'Ajustar tom de voz antes de aprovar',
    })!;

    expect(rejected.status).toBe('Pausada');
    expect(rejected.approvals[0].status).toBe('recusada');
    expect(rejected.approvals[0].decisionNote).toBe('Ajustar tom de voz antes de aprovar');
    expect(rejected.activities[0].whatHappened).toContain('recusada');
  });

  it('execução pausada não avança até ser retomada; cancelamento registra estado de atenção', () => {
    const sol = getSolutionById('recuperar-clientes');
    const briefing = buildBriefingFromAnswers(sol, {
      goal: 'Reativar clientes há 60 dias',
      audienceChannel: 'Base antiga · WhatsApp',
      deadline: 'Amanhã',
    });
    const plan = buildExecutionPlan(sol, briefing);
    const created = createExecutionFromPlan({
      solutionId: sol.id,
      briefing,
      plan,
      startImmediately: true,
    });

    const paused = setExecutionControlState(created.id, 'pause')!;
    expect(paused.status).toBe('Pausada');

    // Advancing while paused must be a no-op
    const stillPaused = advanceMockExecution(created.id)!;
    expect(stillPaused.status).toBe('Pausada');
    expect(stillPaused.progress).toBe(paused.progress);

    const resumed = setExecutionControlState(created.id, 'resume')!;
    expect(resumed.status).toBe('Em execução');

    const canceled = setExecutionControlState(created.id, 'cancel')!;
    expect(canceled.status).toBe('Falhou e precisa de atenção');
  });

  it('edição de artefato incrementa versão, preserva histórico e suporta comentários', () => {
    const demo = createDemoExecution();
    const firstArt = demo.deliverables[0];
    const updated = updateExecutionArtifact(demo.id, firstArt.id, '# Nova versão revisada', 'Ajuste de CTA')!;
    const artV2 = updated.deliverables.find((a) => a.id === firstArt.id)!;

    expect(artV2.version).toBe(2);
    expect(artV2.content).toBe('# Nova versão revisada');
    expect(artV2.history).toHaveLength(2);

    const withComment = addExecutionComment(demo.id, 'Revisado pela diretoria')!;
    expect(withComment.comments.some((c) => c.text === 'Revisado pela diretoria')).toBe(true);
  });

  it('estado vazio / execução inexistente retorna null com segurança', () => {
    expect(getExecutionById('exec-nao-existe-999')).toBeNull();
  });

  it('memória da empresa separa empresa, projeto e dados temporários corretamente', () => {
    resetCompanyContext();
    const empty = createEmptyCompanyContext();
    const saved = saveCompanyContext({
      ...empty,
      company: {
        ...empty.company,
        companyName: 'Clínica Exemplo',
        toneOfVoice: 'Humano e direto',
        forbiddenWords: 'milagroso',
      },
      project: {
        ...empty.project,
        projectName: 'Campanha Dezembro',
      },
      temporary: {
        ...empty.temporary,
        pastedData: 'Resumo temporário de vendas',
      },
    });

    const promptSummary = summarizeCompanyContextForPrompt(saved);
    expect(promptSummary).toContain('Clínica Exemplo');
    expect(promptSummary).toContain('Campanha Dezembro');
    expect(promptSummary).toContain('Resumo temporário de vendas');

    const afterClearTemp = clearTemporaryExecutionContext();
    expect(afterClearTemp.temporary.pastedData).toBe('');
    expect(afterClearTemp.company.companyName).toBe('Clínica Exemplo');
    expect(loadCompanyContext().company.companyName).toBe('Clínica Exemplo');
  });
});
