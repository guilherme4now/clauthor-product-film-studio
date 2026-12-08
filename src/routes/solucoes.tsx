import { useEffect, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderOpen,
  Loader2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';
import { SmartBriefing } from '@/components/solutions/smart-briefing';
import { ExecutionPlan } from '@/components/solutions/execution-plan';
import { OutcomeMetricsBar } from '@/components/solutions/outcome-metrics-bar';
import Link from '@/lib/next-compat/link';
import { supabase } from '@/lib/supabase';
import {
  buildExecutionPlan,
  getSolutionById,
  SOLUTIONS_CATALOG,
  type ExecutionPlanData,
  type SolutionDefinition,
  type StructuredBriefing,
} from '@/lib/solutions/solutions-catalog';
import {
  createExecutionFromPlan,
  listExecutions,
  saveExecution,
  type SolutionExecution,
} from '@/lib/solutions/execution-store';
import {
  loadCompanyContext,
  summarizeCompanyContextForPrompt,
} from '@/lib/solutions/company-context-store';
import { executeSolutionWithAI } from '@/lib/solutions/solutions-backend.functions';

export const Route = createFileRoute('/solucoes')({
  head: () => ({
    meta: [
      { title: 'Soluções — CLauthor' },
      {
        name: 'description',
        content:
          'Escolha um resultado de negócio, responda 3 perguntas e receba um plano executável com aprovação humana.',
      },
    ],
  }),
  component: SolucoesPage,
});

function SolucoesPage() {
  const navigate = useNavigate();
  const runSolutionAI = useServerFn(executeSolutionWithAI);
  const [activeSolution, setActiveSolution] = useState<SolutionDefinition | null>(null);
  const [briefing, setBriefing] = useState<StructuredBriefing | null>(null);
  const [plan, setPlan] = useState<ExecutionPlanData | null>(null);
  const [recentExecutions, setRecentExecutions] = useState<SolutionExecution[]>([]);
  const [executingAI, setExecutingAI] = useState(false);
  const [execError, setExecError] = useState('');

  useEffect(() => {
    setRecentExecutions(listExecutions());
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const solParam = params.get('solucao');
    if (solParam) {
      setActiveSolution(getSolutionById(solParam));
    }
  }, []);

  const prioritySolutions = SOLUTIONS_CATALOG.filter((s) => s.priority);
  const secondarySolutions = SOLUTIONS_CATALOG.filter((s) => !s.priority);

  const handleStartSolution = (sol: SolutionDefinition) => {
    setActiveSolution(sol);
    setBriefing(null);
    setPlan(null);
    setExecError('');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBriefingComplete = (nextBriefing: StructuredBriefing) => {
    if (!activeSolution) return;
    setBriefing(nextBriefing);
    setPlan(buildExecutionPlan(activeSolution, nextBriefing));
  };

  const handleLaunchExecution = async (startImmediately: boolean) => {
    if (!activeSolution || !briefing || !plan) return;
    setExecError('');

    if (!startImmediately) {
      const saved = createExecutionFromPlan({
        solutionId: activeSolution.id,
        briefing,
        plan,
        startImmediately: false,
      });
      void navigate({ to: '/execucoes/$id', params: { id: saved.id } });
      return;
    }

    // If user is signed in, execute with the real AI backend (Lovable AI Gateway + quota + audit)
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session) {
      setExecutingAI(true);
      try {
        const companySummary = summarizeCompanyContextForPrompt(loadCompanyContext());
        const aiRes = await runSolutionAI({
          data: {
            solutionId: activeSolution.id,
            briefing,
            companyContextSummary: companySummary,
          },
        });
        if (aiRes.ok) {
          const base = createExecutionFromPlan({
            solutionId: activeSolution.id,
            briefing,
            plan,
            startImmediately: true,
          });
          const now = new Date().toISOString();
          const validUntil = new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          });
          const realExec = saveExecution({
            ...base,
            isMockEngine: false,
            aiProvider: aiRes.provider,
            status: 'Aguardando aprovação',
            progress: 85,
            steps: base.steps.map((s) => ({
              ...s,
              status: s.requiresApproval ? 'aguardando_aprovacao' : 'concluida',
              completedAt: s.requiresApproval ? undefined : now,
            })),
            deliverables: aiRes.deliverables.map((d, idx) => ({
              id: `${base.id}-ai-${idx + 1}`,
              name: d.name,
              type: d.type,
              createdAt: now,
              executionId: base.id,
              status: 'Pronto para uso',
              version: 1,
              content: d.content,
              history: [{ version: 1, updatedAt: now, note: `Gerado por IA (${aiRes.provider})`, content: d.content }],
            })),
            approvals: [
              {
                id: `${base.id}-apr-ai-1`,
                exactAction: aiRes.approvalProposal.exactAction,
                destination: aiRes.approvalProposal.destination,
                contentPreview: aiRes.approvalProposal.contentPreview,
                dataUsed: companySummary ? 'Briefing estruturado + Memória da empresa (/contexto)' : 'Briefing estruturado da execução',
                permissionRequested: aiRes.approvalProposal.permissionRequested,
                validUntil: `Válida até ${validUntil}`,
                requestedBy: 'Motor de Execução CLauthor',
                status: 'pendente',
              },
            ],
            activities: [
              {
                id: `act-ai-${Date.now()}`,
                timestamp: now,
                whatHappened: aiRes.summary,
                executor: `Motor CLauthor (${aiRes.provider})`,
                sourceUsed: companySummary ? 'Briefing + /contexto' : 'Briefing estruturado',
                result: `${aiRes.deliverables.length} entregável(is) real(is) pronto(s) · aguardando sua aprovação`,
                needsHumanDecision: true,
              },
              ...base.activities,
            ],
          });
          void navigate({ to: '/execucoes/$id', params: { id: realExec.id } });
          return;
        }
        setExecError(aiRes.error || 'Não foi possível executar com IA agora.');
      } catch {
        setExecError('Falha temporária ao conectar ao motor de IA. Você pode tentar novamente.');
      } finally {
        setExecutingAI(false);
      }
      return;
    }

    // Signed-out public visitor: run isolated MVP demo transparently
    const created = createExecutionFromPlan({
      solutionId: activeSolution.id,
      briefing,
      plan,
      startImmediately: true,
    });
    void navigate({ to: '/execucoes/$id', params: { id: created.id } });
  };

  return (
    <div className="min-h-screen bg-[#050507] text-[#F5F5F7]">
      <Navbar />

      <main className="mx-auto max-w-7xl px-5 pb-24 pt-28 sm:px-8">
        {/* Active Briefing -> Plan flow */}
        {activeSolution ? (
          <div className="mx-auto max-w-4xl">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveSolution(null);
                  setBriefing(null);
                  setPlan(null);
                }}
                className="text-xs font-medium text-zinc-400 underline underline-offset-4 hover:text-white"
              >
                ← Voltar para todas as soluções
              </button>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] text-zinc-300">
                MVP de execução · dados salvos localmente neste navegador
              </span>
            </div>

            {!plan ? (
              <SmartBriefing
                solution={activeSolution}
                initialBriefing={briefing}
                onComplete={handleBriefingComplete}
                onCancel={() => {
                  setActiveSolution(null);
                  setBriefing(null);
                  setPlan(null);
                }}
              />
            ) : (
              briefing && (
                <div className="space-y-4">
                  {executingAI && (
                    <div className="flex items-center gap-3 rounded-2xl border border-[#E5484D]/35 bg-[#E5484D]/10 px-5 py-4 text-sm text-white">
                      <Loader2 className="h-5 w-5 animate-spin text-[#E5484D]" />
                      <span>
                        Executando plano com IA usando seu briefing e contexto da empresa… os entregáveis reais serão abertos automaticamente.
                      </span>
                    </div>
                  )}
                  {execError && (
                    <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-200">
                      {execError}
                    </div>
                  )}
                  <ExecutionPlan
                    solution={activeSolution}
                    briefing={briefing}
                    plan={plan}
                    onEditBriefing={() => setPlan(null)}
                    onSaveForLater={() => void handleLaunchExecution(false)}
                    onExecute={() => void handleLaunchExecution(true)}
                  />
                </div>
              )
            )}
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-300">
                <Sparkles className="h-3.5 w-3.5 text-[#E5484D]" />
                Área de Soluções
              </span>
              <h1 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
                Escolha o resultado. O CLauthor coordena o resto.
              </h1>
              <p className="mt-3 text-base leading-relaxed text-zinc-400">
                Cada solução pede no máximo 3 respostas iniciais, monta um plano transparente e solicita sua aprovação antes de qualquer ação externa.
              </p>
            </div>

            <div className="mt-8">
              <OutcomeMetricsBar executions={recentExecutions} />
            </div>

            {/* 3 Priority Solutions — Full detail cards */}
            <section className="mt-12 space-y-6" aria-label="Soluções prioritárias">
              {prioritySolutions.map((sol, idx) => (
                <article
                  key={sol.id}
                  className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-6 sm:p-8"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-5">
                    <div className="max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#E5484D]/15 px-3 py-0.5 text-[11px] font-semibold text-[#ff868b]">
                          Solução {idx + 1} · Prioritária
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-zinc-300">
                          <Clock className="h-3 w-3" /> {sol.estimatedTime}
                        </span>
                      </div>
                      <h2 className="mt-3 font-[family-name:var(--font-sora)] text-2xl font-semibold text-white">
                        {sol.name}
                      </h2>
                      <p className="mt-2 text-sm text-zinc-300">{sol.problemSolved}</p>
                      <p className="mt-1 text-xs text-zinc-400">
                        <strong className="text-zinc-200">Para quem é:</strong> {sol.targetAudience}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleStartSolution(sol)}
                      className="inline-flex items-center gap-2 rounded-full bg-[#E5484D] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#E5484D]/25 transition-colors hover:bg-[#d33a40]"
                    >
                      Começar esta solução
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-white/[0.07] bg-[#07070A] p-4">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        Dados necessários
                      </h3>
                      <ul className="mt-2.5 space-y-1.5 text-xs text-zinc-300">
                        {sol.requiredInputs.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-white/[0.07] bg-[#07070A] p-4">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        Etapas executadas
                      </h3>
                      <ol className="mt-2.5 space-y-1.5 text-xs text-zinc-300">
                        {sol.steps.map((s, i) => (
                          <li key={s.id}>
                            {i + 1}. {s.title}
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="rounded-xl border border-white/[0.07] bg-[#07070A] p-4">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                        Entregáveis
                      </h3>
                      <ul className="mt-2.5 space-y-1.5 text-xs text-zinc-200">
                        {sol.deliverables.map((d) => (
                          <li key={d} className="flex items-start gap-1.5">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{d}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-4">
                      <h3 className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-amber-200">
                        <ShieldAlert className="h-3.5 w-3.5" /> Exigem aprovação
                      </h3>
                      <ul className="mt-2.5 space-y-1.5 text-xs text-amber-100/90">
                        {sol.approvalActions.map((a) => (
                          <li key={a}>• {a}</li>
                        ))}
                      </ul>
                      <div className="mt-3 border-t border-white/[0.08] pt-2.5">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                          Integrações
                        </div>
                        <ul className="mt-1 space-y-1 text-[11px] text-zinc-400">
                          {sol.integrations.map((intg) => (
                            <li key={intg.name}>
                              • {intg.name} (
                              {intg.status === 'disponivel'
                                ? 'disponível'
                                : intg.status === 'opcional'
                                  ? 'opcional'
                                  : 'em breve'}
                              )
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Concrete sample result */}
                  <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Exemplo de resultado · {sol.sampleResult.title}
                    </div>
                    <p className="mt-1 text-xs text-zinc-300">{sol.sampleResult.summary}</p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {sol.sampleResult.highlights.map((h) => (
                        <span
                          key={h}
                          className="rounded-lg border border-white/10 bg-[#07070A] px-2.5 py-1 text-[11px] text-zinc-200"
                        >
                          {h}
                        </span>
                      ))}
                    </div>
                  </div>
                </article>
              ))}
            </section>

            {/* Other Solutions */}
            <section className="mt-14">
              <h2 className="font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
                Outras soluções disponíveis
              </h2>
              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                {secondarySolutions.map((sol) => (
                  <div
                    key={sol.id}
                    className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0B0B0F] p-5"
                  >
                    <div>
                      <span className="text-[11px] text-zinc-400">{sol.estimatedTime}</span>
                      <h3 className="mt-1.5 text-base font-semibold text-white">{sol.name}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-zinc-400">{sol.shortDescription}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartSolution(sol)}
                      className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.1]"
                    >
                      Começar esta solução <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Recent Executions */}
            {recentExecutions.length > 0 && (
              <section className="mt-14 rounded-2xl border border-white/10 bg-[#0B0B0F] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                    <FolderOpen className="h-4 w-4 text-[#E5484D]" />
                    Execuções recentes
                  </h2>
                  <span className="text-xs text-zinc-400">Clique para acompanhar progresso, aprovar ou exportar</span>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {recentExecutions.slice(0, 4).map((exec) => (
                    <Link
                      key={exec.id}
                      href={`/execucoes/${exec.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#07070A] p-4 transition-colors hover:border-white/25"
                    >
                      <div className="min-w-0">
                        <strong className="block truncate text-sm text-white">{exec.name}</strong>
                        <span className="block truncate text-xs text-zinc-400">{exec.objective}</span>
                      </div>
                      <span className="shrink-0 rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-zinc-200">
                        {exec.status}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
