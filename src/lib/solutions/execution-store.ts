/**
 * [MOCK_EXECUTION_ENGINE — FASE 2 MVP]
 *
 * Isolates client-side execution persistence (`localStorage`) for the new
 * outcome-first flow (`/solucoes` -> `/execucoes/:id`).
 *
 * INTEGRATION POINTS FOR FASE 3 (REAL BACKEND):
 * - `createExecution()` -> persist in `squad_executions` & trigger `run-squad.server.ts`
 * - `decideApproval()` -> call `approve-execution.server.ts` + log in `audit_logs`
 * - `pauseExecution()` / `cancelExecution()` -> update status in `squad_executions`
 *
 * IMPORTANT: Never simulates external publishing or WhatsApp sending as completed.
 * Approvals record explicit human authorization and mark the external step as
 * "Autorizado (pronto para conector real)" or deliver exportable artifacts.
 */

import {
  buildBriefingFromAnswers,
  buildExecutionPlan,
  getSolutionById,
  type ArtifactKind,
  type ExecutionPlanData,
  type ExecutionStatus,
  type SolutionId,
  type StructuredBriefing,
} from './solutions-catalog';

export interface ExecutionStepState {
  id: string;
  title: string;
  detail: string;
  agentRole: string;
  requiresApproval: boolean;
  status: 'pendente' | 'em_andamento' | 'aguardando_aprovacao' | 'concluida' | 'pausada' | 'recusada';
  completedAt?: string;
}

export interface ExecutionActivity {
  id: string;
  timestamp: string;
  whatHappened: string;
  executor: string;
  sourceUsed: string;
  result: string;
  needsHumanDecision: boolean;
}

export interface PendingApproval {
  id: string;
  exactAction: string;
  destination: string;
  contentPreview: string;
  dataUsed: string;
  permissionRequested: string;
  validUntil: string;
  requestedBy: string;
  status: 'pendente' | 'aprovada' | 'recusada' | 'editada_e_aprovada';
  decidedAt?: string;
  decisionNote?: string;
}

export interface ArtifactRevision {
  version: number;
  updatedAt: string;
  note: string;
  content: string;
}

export interface ExecutionArtifact {
  id: string;
  name: string;
  type: ArtifactKind;
  createdAt: string;
  executionId: string;
  status: 'Rascunho' | 'Em revisão' | 'Pronto para uso' | 'Aprovado';
  version: number;
  content: string;
  history: ArtifactRevision[];
}

export interface ExecutionComment {
  id: string;
  author: string;
  createdAt: string;
  text: string;
}

export interface SolutionExecution {
  id: string;
  isMockEngine: boolean;
  aiProvider?: string;
  solutionId: SolutionId;
  name: string;
  objective: string;
  status: ExecutionStatus;
  progress: number;
  deadline: string;
  createdAt: string;
  updatedAt: string;
  briefing: StructuredBriefing;
  plan: ExecutionPlanData;
  steps: ExecutionStepState[];
  agentsInvolved: Array<{ role: string; responsibility: string; status: string }>;
  sourcesUsed: string[];
  deliverables: ExecutionArtifact[];
  approvals: PendingApproval[];
  activities: ExecutionActivity[];
  comments: ExecutionComment[];
}

const STORAGE_KEY = 'clauthor_executions_v1';

function nowIso(): string {
  return new Date().toISOString();
}

function buildSeedArtifacts(
  executionId: string,
  solutionId: SolutionId,
  briefing: StructuredBriefing,
  createdAt: string,
): ExecutionArtifact[] {
  if (solutionId === 'recuperar-clientes') {
    const segContent = [
      `# Segmentação de Clientes Parados`,
      `Objetivo: ${briefing.objective}`,
      `Canal: ${briefing.channel}`,
      ``,
      `## Faixa A — Prioridade Alta (orçamento nos últimos 15 dias)`,
      `- Estratégia: retomada leve focada em tirar última dúvida sem pressionar.`,
      `- Próximo passo: enviar mensagem 1 e aguardar resposta em até 24h.`,
      ``,
      `## Faixa B — Base Recorrente (60 a 120 dias sem compra)`,
      `- Estratégia: check-in de reposição com condição exclusiva para clientes.`,
      ``,
      `## Faixa C — Inativos (+120 dias)`,
      `- Estratégia: pergunta curta de 1 linha para reabrir conversa com naturalidade.`,
    ].join('\n');

    const msgContent = [
      `# Pacote de Mensagens Personalizadas (WhatsApp)`,
      ``,
      `## Mensagem 1 — Orçamento em aberto`,
      `Oi [Nome], tudo bem? Passando rapidinho porque vi que conversamos sobre ${briefing.offer}. Ficou alguma dúvida que eu possa te ajudar a resolver hoje?`,
      ``,
      `## Mensagem 2 — Cliente antigo (60+ dias)`,
      `Oi [Nome]! Tudo certo por aí? Estamos organizando uma condição especial esta semana para quem já é cliente. Quer que eu te mande os detalhes rapidinho?`,
    ].join('\n');

    return [
      {
        id: `${executionId}-art-1`,
        name: 'Segmentação e Priorização da Base',
        type: 'Planilha',
        createdAt,
        executionId,
        status: 'Pronto para uso',
        version: 1,
        content: segContent,
        history: [{ version: 1, updatedAt: createdAt, note: 'Versão inicial gerada pelo plano', content: segContent }],
      },
      {
        id: `${executionId}-art-2`,
        name: 'Mensagens de Retomada (WhatsApp)',
        type: 'Pacote de textos',
        createdAt,
        executionId,
        status: 'Em revisão',
        version: 1,
        content: msgContent,
        history: [{ version: 1, updatedAt: createdAt, note: 'Aguardando aprovação humana antes do envio', content: msgContent }],
      },
    ];
  }

  if (solutionId === 'lancar-oferta') {
    const pageContent = [
      `# Estrutura da Página de Produto`,
      `Oferta: ${briefing.offer}`,
      `Público: ${briefing.audience}`,
      ``,
      `## Dobra 1 — Promessa clara`,
      `- Título direto focado no resultado principal sem jargão.`,
      `- Subtítulo explicando como funciona em 3 passos simples.`,
      `- CTA principal: Quero garantir agora.`,
      ``,
      `## Dobra 2 — O que está incluído + Ancoragem transparente`,
      `- Lista objetiva de entregáveis e condição de pagamento.`,
      ``,
      `## Dobra 3 — Quebra de objeções e Garantia`,
      `- Transparência de prazo, suporte e garantia clara.`,
    ].join('\n');

    const checkContent = [
      `# Checklist Operacional de Lançamento`,
      `- [ ] Revisar promessa, preço e condições de pagamento`,
      `- [ ] Testar link de checkout / WhatsApp no celular`,
      `- [ ] Aprovar sequência de abertura no WhatsApp`,
      `- [ ] Publicar página e conferir carregamento mobile`,
      `- [ ] Acompanhar primeiras conversas e dúvidas frequentes`,
    ].join('\n');

    return [
      {
        id: `${executionId}-art-1`,
        name: 'Copy da Página de Produto',
        type: 'Página de produto',
        createdAt,
        executionId,
        status: 'Pronto para uso',
        version: 1,
        content: pageContent,
        history: [{ version: 1, updatedAt: createdAt, note: 'Estrutura inicial em 7 blocos', content: pageContent }],
      },
      {
        id: `${executionId}-art-2`,
        name: 'Checklist de Lançamento',
        type: 'Checklist',
        createdAt,
        executionId,
        status: 'Pronto para uso',
        version: 1,
        content: checkContent,
        history: [{ version: 1, updatedAt: createdAt, note: 'Checklist operacional criado', content: checkContent }],
      },
    ];
  }

  // Default: Criar 30 dias de conteúdo (and other solutions)
  const calendarContent = [
    `# Calendário de 30 Dias — ${briefing.objective}`,
    `Público: ${briefing.audience} | Canais: ${briefing.channel}`,
    `Tom de voz: ${briefing.toneOfVoice}`,
    ``,
    `## Semana 1 — Atração & Diagnóstico`,
    `- Dia 01 (Reels): Erro #1 que faz ${briefing.audience} perder tempo/dinheiro + CTA para WhatsApp`,
    `- Dia 03 (Carrossel): 5 sinais de que está na hora de resolver ${briefing.objective}`,
    `- Dia 05 (Stories): Enquete rápida + bastidor real do processo`,
    `- Dia 07 (Post único): Guia prático de decisão em 3 passos`,
    ``,
    `## Semana 2 — Autoridade & Demonstração`,
    `- Dia 09 (Reels): Antes e depois real / demonstração passo a passo`,
    `- Dia 11 (Carrossel): Como funciona na prática (sem letra miúda)`,
    `- Dia 14 (Post): Perguntas que todo cliente faz antes de fechar`,
    ``,
    `## Semana 3 — Quebra de Objeções`,
    `- Dia 16 (Reels): "Será que funciona para o meu caso?" — resposta direta`,
    `- Dia 19 (Carrossel): Comparativo transparente de opções`,
    `- Dia 21 (Stories): Caixa de perguntas + convite para avaliação`,
    ``,
    `## Semana 4 — Conversão Direta`,
    `- Dia 23 (Reels): Oferta clara com benefício, prazo e próximo passo`,
    `- Dia 26 (Carrossel): Resumo do que o cliente recebe ao começar hoje`,
    `- Dia 29 (Stories + Post): Última chamada do mês com link direto para WhatsApp`,
  ].join('\n');

  const scriptsContent = [
    `# Roteiros de Reels & Legendas Prontas (Lote Semana 1)`,
    ``,
    `## Reels 01 — Gancho de 3 segundos`,
    `- Cena 1 (0–3s): "Se você quer ${briefing.objective}, pare de improvisar post toda semana."`,
    `- Cena 2 (4–18s): Mostre os 3 passos práticos que seu negócio entrega de forma transparente.`,
    `- Cena 3 (19–28s): CTA direto: "Comente QUERO ou toque no link da bio para falar no WhatsApp."`,
    ``,
    `## Legenda pronta`,
    `Organizar ${briefing.objective} não precisa tomar sua semana inteira. Montamos um caminho direto para ${briefing.audience} com acompanhamento real. Chame no WhatsApp para ver como aplicar no seu negócio.`,
  ].join('\n');

  return [
    {
      id: `${executionId}-art-1`,
      name: 'Calendário Editorial de 30 Dias',
      type: 'Calendário de conteúdo',
      createdAt,
      executionId,
      status: 'Pronto para uso',
      version: 1,
      content: calendarContent,
      history: [{ version: 1, updatedAt: createdAt, note: 'Calendário inicial de 4 semanas gerado', content: calendarContent }],
    },
    {
      id: `${executionId}-art-2`,
      name: 'Roteiros de Reels e Legendas (Semana 1)',
      type: 'Pacote de textos',
      createdAt,
      executionId,
      status: 'Em revisão',
      version: 1,
      content: scriptsContent,
      history: [{ version: 1, updatedAt: createdAt, note: 'Pacote de legendas e roteiros criado', content: scriptsContent }],
    },
  ];
}

function buildSeedApproval(
  executionId: string,
  solutionId: SolutionId,
  briefing: StructuredBriefing,
): PendingApproval {
  const validUntil = new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  if (solutionId === 'recuperar-clientes') {
    return {
      id: `${executionId}-apr-1`,
      exactAction: 'Preparar fila de envio de mensagens de retomada no WhatsApp (Faixa A)',
      destination: `WhatsApp Business · ${briefing.channel}`,
      contentPreview: `Oi [Nome], tudo bem? Passando rapidinho porque vi que conversamos sobre ${briefing.offer}. Ficou alguma dúvida que eu possa te ajudar a resolver hoje?`,
      dataUsed: 'Briefing da execução + lista priorizada Faixa A (nenhuma credencial exposta)',
      permissionRequested: 'Autorização de escrita para enfileirar envio externo via conector WhatsApp',
      validUntil: `Válida até ${validUntil}`,
      requestedBy: 'Coordenador de Retenção (CLauthor)',
      status: 'pendente',
    };
  }

  if (solutionId === 'lancar-oferta') {
    return {
      id: `${executionId}-apr-1`,
      exactAction: 'Autorizar copy final da página e sequência de abertura da oferta',
      destination: `Página de produto + ${briefing.channel}`,
      contentPreview: `Oferta pronta para publicação: ${briefing.offer}. Sequência de abertura com 3 mensagens de WhatsApp e checklist de verificação pré-lançamento.`,
      dataUsed: 'Briefing estruturado + condições comerciais informadas pelo usuário',
      permissionRequested: 'Autorização humana para liberar publicação e comunicação externa da oferta',
      validUntil: `Válida até ${validUntil}`,
      requestedBy: 'Gestor de Lançamento (CLauthor)',
      status: 'pendente',
    };
  }

  return {
    id: `${executionId}-apr-1`,
    exactAction: 'Aprovar lote da Semana 1 (4 posts + 2 roteiros de Reels) para agendamento',
    destination: `${briefing.channel} (fila de agendamento / exportação)`,
    contentPreview: `Lote Semana 1 pronto para ${briefing.audience}: 1 Reels de diagnóstico, 1 Carrossel de 5 sinais, 1 sequência de Stories e 1 Post guia — todos com CTA para WhatsApp.`,
    dataUsed: 'Briefing estruturado + diretrizes de tom de voz e restrições da marca',
    permissionRequested: 'Autorização para liberar o lote para agendamento externo ou exportação final',
    validUntil: `Válida até ${validUntil}`,
    requestedBy: 'Revisor de Qualidade Editorial (CLauthor)',
    status: 'pendente',
  };
}

export function createDemoExecution(): SolutionExecution {
  const solution = getSolutionById('conteudo-30-dias');
  const createdAt = new Date(Date.now() - 12 * 60 * 1000).toISOString();
  const briefing = buildBriefingFromAnswers(solution, {
    goal: 'Atrair agendamentos qualificados no WhatsApp para nossa clínica odontológica',
    audienceChannel: 'Pacientes particulares 30–55 anos · Instagram (Reels, Feed e Stories) e WhatsApp',
    deadline: 'Começar publicações na próxima segunda-feira',
  });
  const plan = buildExecutionPlan(solution, briefing);
  const id = 'demo-conteudo-30-dias';

  const steps: ExecutionStepState[] = plan.steps.map((step, index) => ({
    ...step,
    status:
      index < 4
        ? 'concluida'
        : 'aguardando_aprovacao',
    completedAt: index < 4 ? new Date(Date.now() - (10 - index * 2) * 60 * 1000).toISOString() : undefined,
  }));

  return {
    id,
    isMockEngine: true,
    solutionId: solution.id,
    name: `${solution.name} · Demonstração Real`,
    objective: briefing.objective,
    status: 'Aguardando aprovação',
    progress: 82,
    deadline: briefing.deadline,
    createdAt,
    updatedAt: nowIso(),
    briefing,
    plan,
    steps,
    agentsInvolved: plan.steps.map((s, idx) => ({
      role: s.agentRole,
      responsibility: s.title,
      status: idx < 4 ? 'Concluído' : 'Aguardando sua decisão',
    })),
    sourcesUsed: [
      'Briefing estruturado aprovado pelo usuário',
      'Diretrizes editoriais e restrições da marca',
      'Modelo de calendário comercial brasileiro (4 semanas)',
    ],
    deliverables: buildSeedArtifacts(id, solution.id, briefing, createdAt),
    approvals: [buildSeedApproval(id, solution.id, briefing)],
    activities: [
      {
        id: 'act-1',
        timestamp: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
        whatHappened: 'Briefing recebido e estruturado em 10 campos',
        executor: 'Sistema CLauthor (SmartBriefing)',
        sourceUsed: '3 respostas iniciais do usuário',
        result: 'Briefing validado e pronto para planejamento',
        needsHumanDecision: false,
      },
      {
        id: 'act-2',
        timestamp: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
        whatHappened: 'Plano de execução aprovado e iniciado',
        executor: 'Orquestrador CLauthor',
        sourceUsed: 'Briefing estruturado',
        result: '5 etapas agendadas em ordem de dependência',
        needsHumanDecision: false,
      },
      {
        id: 'act-3',
        timestamp: new Date(Date.now() - 7 * 60 * 1000).toISOString(),
        whatHappened: 'Calendário de 30 dias e roteiros da Semana 1 produzidos',
        executor: 'Planejador de Conteúdo + Redator de Conversão',
        sourceUsed: 'Diretrizes de tom de voz e canal Instagram/WhatsApp',
        result: '2 artefatos prontos na aba Entregáveis',
        needsHumanDecision: false,
      },
      {
        id: 'act-4',
        timestamp: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
        whatHappened: 'Revisão concluída — aguardando aprovação humana do lote',
        executor: 'Revisor de Qualidade Editorial',
        sourceUsed: 'Checklist de tom de voz e palavras proibidas',
        result: 'Lote liberado para revisão humana antes de qualquer agendamento externo',
        needsHumanDecision: true,
      },
    ],
    comments: [
      {
        id: 'cmt-1',
        author: 'CLauthor Governança',
        createdAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
        text: 'Nenhuma postagem foi agendada ainda. Revise o card de aprovação abaixo para aprovar, editar ou recusar.',
      },
    ],
  };
}

function readAllFromStorage(): SolutionExecution[] {
  if (typeof window === 'undefined') return [createDemoExecution()];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = [createDemoExecution()];
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as SolutionExecution[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seeded = [createDemoExecution()];
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    if (!parsed.some((e) => e.id === 'demo-conteudo-30-dias')) {
      parsed.push(createDemoExecution());
    }
    return parsed;
  } catch {
    return [createDemoExecution()];
  }
}

function writeAllToStorage(items: SolutionExecution[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export function listExecutions(): SolutionExecution[] {
  return readAllFromStorage().sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export function getExecutionById(id: string): SolutionExecution | null {
  const all = readAllFromStorage();
  const found = all.find((item) => item.id === id);
  if (found) return found;
  if (id === 'demo-conteudo-30-dias') return createDemoExecution();
  return null;
}

export function saveExecution(execution: SolutionExecution): SolutionExecution {
  const all = readAllFromStorage();
  const idx = all.findIndex((item) => item.id === execution.id);
  const updated = { ...execution, updatedAt: nowIso() };
  if (idx >= 0) {
    all[idx] = updated;
  } else {
    all.unshift(updated);
  }
  writeAllToStorage(all);
  return updated;
}

export function createExecutionFromPlan(params: {
  solutionId: SolutionId;
  briefing: StructuredBriefing;
  plan: ExecutionPlanData;
  startImmediately: boolean;
}): SolutionExecution {
  const solution = getSolutionById(params.solutionId);
  const createdAt = nowIso();
  const id = `exec-${params.solutionId}-${Date.now().toString(36)}`;

  const steps: ExecutionStepState[] = params.plan.steps.map((s, idx) => ({
    ...s,
    status: !params.startImmediately
      ? 'pendente'
      : idx === 0
        ? 'concluida'
        : idx === 1
          ? 'em_andamento'
          : 'pendente',
    completedAt: params.startImmediately && idx === 0 ? createdAt : undefined,
  }));

  const execution: SolutionExecution = {
    id,
    isMockEngine: true,
    solutionId: params.solutionId,
    name: `${solution.name}`,
    objective: params.briefing.objective,
    status: params.startImmediately ? 'Em execução' : 'Plano aguardando aprovação',
    progress: params.startImmediately ? 25 : 10,
    deadline: params.briefing.deadline,
    createdAt,
    updatedAt: createdAt,
    briefing: params.briefing,
    plan: params.plan,
    steps,
    agentsInvolved: params.plan.steps.map((s, idx) => ({
      role: s.agentRole,
      responsibility: s.title,
      status: !params.startImmediately
        ? 'Aguardando início'
        : idx === 0
          ? 'Concluído'
          : idx === 1
            ? 'Trabalhando'
            : 'Na fila',
    })),
    sourcesUsed: [
      'Briefing estruturado editado pelo usuário',
      params.briefing.sources,
    ],
    deliverables: params.startImmediately
      ? buildSeedArtifacts(id, params.solutionId, params.briefing, createdAt)
      : [],
    approvals: [],
    activities: [
      {
        id: `act-${Date.now()}-1`,
        timestamp: createdAt,
        whatHappened: 'Briefing estruturado confirmado',
        executor: 'SmartBriefing',
        sourceUsed: 'Respostas iniciais do usuário',
        result: '10 campos preenchidos e validados',
        needsHumanDecision: false,
      },
      {
        id: `act-${Date.now()}-2`,
        timestamp: createdAt,
        whatHappened: params.startImmediately
          ? 'Plano aprovado e execução iniciada'
          : 'Plano salvo para revisão posterior',
        executor: 'Orquestrador CLauthor',
        sourceUsed: 'Plano de execução',
        result: params.startImmediately
          ? `${steps.length} etapas em andamento com entregas parciais geradas`
          : 'Aguardando clique em "Executar plano"',
        needsHumanDecision: !params.startImmediately,
      },
    ],
    comments: [],
  };

  return saveExecution(execution);
}

export function advanceMockExecution(executionId: string): SolutionExecution | null {
  const exec = getExecutionById(executionId);
  if (!exec) return null;
  if (exec.status === 'Pausada' || exec.status === 'Concluída') return exec;

  const nextSteps = exec.steps.map((s) => ({ ...s }));
  const currentIdx = nextSteps.findIndex((s) => s.status === 'em_andamento' || s.status === 'pendente');

  if (currentIdx === -1) {
    return exec;
  }

  const target = nextSteps[currentIdx];
  const ts = nowIso();

  if (target.requiresApproval) {
    target.status = 'aguardando_aprovacao';
    const approvals =
      exec.approvals.length > 0
        ? exec.approvals
        : [buildSeedApproval(exec.id, exec.solutionId, exec.briefing)];
    const deliverables =
      exec.deliverables.length > 0
        ? exec.deliverables
        : buildSeedArtifacts(exec.id, exec.solutionId, exec.briefing, ts);

    return saveExecution({
      ...exec,
      status: 'Aguardando aprovação',
      progress: 82,
      steps: nextSteps,
      approvals,
      deliverables,
      agentsInvolved: nextSteps.map((s) => ({
        role: s.agentRole,
        responsibility: s.title,
        status:
          s.status === 'concluida'
            ? 'Concluído'
            : s.status === 'aguardando_aprovacao'
              ? 'Aguardando sua decisão'
              : 'Na fila',
      })),
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: ts,
          whatHappened: `Etapa "${target.title}" pausada para aprovação humana`,
          executor: target.agentRole,
          sourceUsed: 'Briefing estruturado + entregáveis produzidos',
          result: 'Card de aprovação criado — nenhuma ação externa será executada sem autorização',
          needsHumanDecision: true,
        },
        ...exec.activities,
      ],
    });
  }

  target.status = 'concluida';
  target.completedAt = ts;
  if (nextSteps[currentIdx + 1] && nextSteps[currentIdx + 1].status === 'pendente') {
    nextSteps[currentIdx + 1].status = nextSteps[currentIdx + 1].requiresApproval
      ? 'aguardando_aprovacao'
      : 'em_andamento';
  }

  const doneCount = nextSteps.filter((s) => s.status === 'concluida').length;
  const waitingApproval = nextSteps.some((s) => s.status === 'aguardando_aprovacao');
  const allDone = doneCount === nextSteps.length;
  const progress = allDone ? 100 : Math.min(90, Math.round((doneCount / nextSteps.length) * 100));

  const deliverables =
    exec.deliverables.length > 0
      ? exec.deliverables
      : buildSeedArtifacts(exec.id, exec.solutionId, exec.briefing, ts);

  const approvals = waitingApproval && exec.approvals.length === 0
    ? [buildSeedApproval(exec.id, exec.solutionId, exec.briefing)]
    : exec.approvals;

  return saveExecution({
    ...exec,
    status: allDone ? 'Entregáveis prontos' : waitingApproval ? 'Aguardando aprovação' : 'Em execução',
    progress,
    steps: nextSteps,
    deliverables,
    approvals,
    agentsInvolved: nextSteps.map((s) => ({
      role: s.agentRole,
      responsibility: s.title,
      status:
        s.status === 'concluida'
          ? 'Concluído'
          : s.status === 'em_andamento'
            ? 'Trabalhando'
            : s.status === 'aguardando_aprovacao'
              ? 'Aguardando sua decisão'
              : 'Na fila',
    })),
    activities: [
      {
        id: `act-${Date.now()}`,
        timestamp: ts,
        whatHappened: `Etapa concluída: ${target.title}`,
        executor: target.agentRole,
        sourceUsed: 'Briefing estruturado da execução',
        result: waitingApproval
          ? 'Entregáveis prontos e aguardando sua aprovação explícita'
          : 'Etapa finalizada com sucesso',
        needsHumanDecision: waitingApproval,
      },
      ...exec.activities,
    ],
  });
}

export function decideExecutionApproval(params: {
  executionId: string;
  approvalId: string;
  decision: 'aprovada' | 'recusada' | 'editada_e_aprovada';
  editedContent?: string;
  note?: string;
}): SolutionExecution | null {
  const exec = getExecutionById(params.executionId);
  if (!exec) return null;
  const ts = nowIso();

  const updatedApprovals = exec.approvals.map((apr) =>
    apr.id === params.approvalId
      ? {
          ...apr,
          status: params.decision,
          contentPreview: params.editedContent?.trim() ? params.editedContent.trim() : apr.contentPreview,
          decidedAt: ts,
          decisionNote: params.note?.trim() || undefined,
        }
      : apr,
  );

  const approved = params.decision === 'aprovada' || params.decision === 'editada_e_aprovada';
  const nextSteps = exec.steps.map((s) =>
    s.status === 'aguardando_aprovacao'
      ? { ...s, status: approved ? ('concluida' as const) : ('recusada' as const), completedAt: ts }
      : s,
  );

  const nextDeliverables = exec.deliverables.map((art) =>
    approved && art.status === 'Em revisão' ? { ...art, status: 'Aprovado' as const } : art,
  );

  return saveExecution({
    ...exec,
    status: approved ? 'Entregáveis prontos' : 'Pausada',
    progress: approved ? 100 : exec.progress,
    steps: nextSteps,
    approvals: updatedApprovals,
    deliverables: nextDeliverables,
    activities: [
      {
        id: `act-${Date.now()}`,
        timestamp: ts,
        whatHappened: approved
          ? params.decision === 'editada_e_aprovada'
            ? 'Ação editada e aprovada pelo responsável'
            : 'Ação aprovada explicitamente pelo responsável'
          : 'Ação recusada pelo responsável — execução pausada com segurança',
        executor: 'Aprovação Humana (Usuário)',
        sourceUsed: `Card de aprovação ${params.approvalId}`,
        result: approved
          ? 'Autorização registrada em auditoria. Entregáveis liberados para exportação e uso.'
          : params.note || 'Nenhuma ação externa foi disparada.',
        needsHumanDecision: false,
      },
      ...exec.activities,
    ],
  });
}

export function setExecutionControlState(
  executionId: string,
  action: 'pause' | 'resume' | 'cancel',
): SolutionExecution | null {
  const exec = getExecutionById(executionId);
  if (!exec) return null;
  const ts = nowIso();

  if (action === 'pause') {
    return saveExecution({
      ...exec,
      status: 'Pausada',
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: ts,
          whatHappened: 'Execução pausada manualmente',
          executor: 'Controle do Usuário',
          sourceUsed: 'Painel da execução',
          result: 'Nenhuma etapa ou ação externa será executada até você retomar',
          needsHumanDecision: false,
        },
        ...exec.activities,
      ],
    });
  }

  if (action === 'cancel') {
    return saveExecution({
      ...exec,
      status: 'Falhou e precisa de atenção',
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: ts,
          whatHappened: 'Execução cancelada pelo usuário',
          executor: 'Controle do Usuário',
          sourceUsed: 'Painel da execução',
          result: 'Trabalho interrompido e histórico preservado para auditoria',
          needsHumanDecision: false,
        },
        ...exec.activities,
      ],
    });
  }

  const hasPendingApproval = exec.approvals.some((a) => a.status === 'pendente');
  return saveExecution({
    ...exec,
    status: hasPendingApproval ? 'Aguardando aprovação' : 'Em execução',
    activities: [
      {
        id: `act-${Date.now()}`,
        timestamp: ts,
        whatHappened: 'Execução retomada pelo usuário',
        executor: 'Controle do Usuário',
        sourceUsed: 'Painel da execução',
        result: 'Fluxo retomado a partir da última etapa salva',
        needsHumanDecision: hasPendingApproval,
      },
      ...exec.activities,
    ],
  });
}

export function updateExecutionArtifact(
  executionId: string,
  artifactId: string,
  newContent: string,
  note = 'Edição manual do entregável',
): SolutionExecution | null {
  const exec = getExecutionById(executionId);
  if (!exec) return null;
  const ts = nowIso();

  const nextDeliverables = exec.deliverables.map((art) => {
    if (art.id !== artifactId) return art;
    const nextVersion = art.version + 1;
    return {
      ...art,
      version: nextVersion,
      content: newContent,
      history: [{ version: nextVersion, updatedAt: ts, note, content: newContent }, ...art.history],
    };
  });

  return saveExecution({
    ...exec,
    deliverables: nextDeliverables,
    activities: [
      {
        id: `act-${Date.now()}`,
        timestamp: ts,
        whatHappened: `Artefato atualizado manualmente (nova versão salva)`,
        executor: 'Usuário',
        sourceUsed: `Artefato ${artifactId}`,
        result: note,
        needsHumanDecision: false,
      },
      ...exec.activities,
    ],
  });
}

export function addExecutionComment(executionId: string, text: string): SolutionExecution | null {
  const exec = getExecutionById(executionId);
  if (!exec || !text.trim()) return null;
  const ts = nowIso();
  return saveExecution({
    ...exec,
    comments: [
      ...exec.comments,
      {
        id: `cmt-${Date.now()}`,
        author: 'Você',
        createdAt: ts,
        text: text.trim(),
      },
    ],
  });
}
