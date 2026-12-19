import { ALBUM_LAUNCH_ONLY } from '@/lib/billing/album-only-access';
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
import { ClayReveal, ClayScrollProgress } from '@/components/landing/clay-motion';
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
    if (solParam && !ALBUM_LAUNCH_ONLY) {
      setActiveSolution(getSolutionById(solParam));
    }
  }, []);

  const prioritySolutions = SOLUTIONS_CATALOG.filter((s) => s.priority);
  const secondarySolutions = SOLUTIONS_CATALOG.filter((s) => !s.priority);

  const handleStartSolution = (sol: SolutionDefinition) => {
    if (ALBUM_LAUNCH_ONLY) return;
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
    if (ALBUM_LAUNCH_ONLY || !activeSolution || !briefing || !plan) return;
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
    <div className="public-site is-clay min-h-screen bg-[#FAF9F6] text-[#111111]">
      <ClayScrollProgress />
      <Navbar />

      <main className="mx-auto max-w-6xl px-5 pb-24 pt-20 sm:px-8 sm:pt-24">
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
                className="text-xs font-semibold text-[#52525B] underline underline-offset-4 hover:text-[#111111]"
              >
                ← Voltar para todas as soluções
              </button>
              <span className="rounded-full border border-[#E7E5DF] bg-white px-3 py-1 text-[11px] text-[#52525B]">
                Execução assistida · aprovação humana em cada etapa
              </span>
            </div>

            <div className="rounded-[28px] border border-black/10 bg-[#09090D] p-5 text-[#F5F5F7] shadow-[0_28px_72px_-28px_rgba(17,17,17,0.28)] sm:p-8">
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
          </div>
        ) : (
          <>
            {/* Clay Editorial Header */}
            <ClayReveal className="max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#E7E5DF] bg-white px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#52525B] shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-[#E5484D]" />
                Área de Soluções
              </span>
              <h1 className="mt-5 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.06] tracking-[-0.04em] text-[#111111] sm:text-5xl">
                Escolha o resultado. O CLauthor coordena o resto
                <span className="text-[#E5484D]">.</span>
              </h1>
              <p className="mt-4 text-base leading-relaxed text-[#52525B]">
                {ALBUM_LAUNCH_ONLY ? 'Veja os recursos que estão em preparação. Nesta fase apenas os álbuns de fotos estão disponíveis.' : 'Cada solução pede no máximo 3 respostas iniciais, monta um plano transparente e solicita sua aprovação antes de qualquer ação externa.'}
              </p>
            </ClayReveal>

            <ClayReveal delay={0.08} className="mt-8 rounded-2xl bg-[#0B0B0F] p-1 text-[#F5F5F7] shadow-sm">
              <OutcomeMetricsBar executions={recentExecutions} />
            </ClayReveal>

            {/* 3 Priority Solutions — Crisp Clay white editorial cards */}
            <section className="mt-12 space-y-6" aria-label="Soluções prioritárias">
              {prioritySolutions.map((sol, idx) => (
                <ClayReveal key={sol.id} delay={idx * 0.06} y={24}>
                  <article className="rounded-[24px] border border-[#E7E5DF] bg-white p-6 shadow-[0_18px_46px_-28px_rgba(17,17,17,0.14)] transition-colors hover:border-[#D6D3CB] sm:p-8">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E7E5DF] pb-5">
                      <div className="max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#E5484D]/10 px-3 py-0.5 text-[11px] font-semibold text-[#C82D32]">
                            Solução {idx + 1} · Prioritária
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#E7E5DF] bg-[#FAF9F6] px-2.5 py-0.5 text-[11px] text-[#52525B]">
                            <Clock className="h-3 w-3" /> {sol.estimatedTime}
                          </span>
                        </div>
                        <h2 className="mt-3 font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-[-0.025em] text-[#111111]">
                          {sol.name}
                        </h2>
                        <p className="mt-2 text-sm text-[#52525B]">{sol.problemSolved}</p>
                        <p className="mt-1 text-xs text-[#71717A]">
                          <strong className="text-[#111111]">Para quem é:</strong> {sol.targetAudience}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={ALBUM_LAUNCH_ONLY}
                        onClick={() => handleStartSolution(sol)}
                        className="inline-flex items-center gap-2 rounded-full bg-[#111111] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-black"
                      >
                        {ALBUM_LAUNCH_ONLY ? 'Em breve' : 'Começar esta solução'}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] p-4">
                        <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#71717A]">
                          Dados necessários
                        </h3>
                        <ul className="mt-2.5 space-y-1.5 text-xs text-[#27272A]">
                          {sol.requiredInputs.map((item) => (
                            <li key={item}>• {item}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] p-4">
                        <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#71717A]">
                          Etapas executadas
                        </h3>
                        <ol className="mt-2.5 space-y-1.5 text-xs text-[#27272A]">
                          {sol.steps.map((s, i) => (
                            <li key={s.id}>
                              {i + 1}. {s.title}
                            </li>
                          ))}
                        </ol>
                      </div>

                      <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4">
                        <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-emerald-700">
                          Entregáveis
                        </h3>
                        <ul className="mt-2.5 space-y-1.5 text-xs text-[#111111]">
                          {sol.deliverables.map((d) => (
                            <li key={d} className="flex items-start gap-1.5">
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              <span>{d}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-4">
                        <h3 className="flex items-center gap-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-amber-800">
                          <ShieldAlert className="h-3.5 w-3.5" /> Exigem aprovação
                        </h3>
                        <ul className="mt-2.5 space-y-1.5 text-xs text-amber-950/90">
                          {sol.approvalActions.map((a) => (
                            <li key={a}>• {a}</li>
                          ))}
                        </ul>
                        <div className="mt-3 border-t border-amber-200/70 pt-2.5">
                          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                            Integrações
                          </div>
                          <ul className="mt-1 space-y-1 text-[11px] text-[#52525B]">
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
                    <div className="mt-5 rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] p-4">
                      <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#71717A]">
                        Exemplo de resultado · {sol.sampleResult.title}
                      </div>
                      <p className="mt-1 text-xs text-[#52525B]">{sol.sampleResult.summary}</p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {sol.sampleResult.highlights.map((h) => (
                          <span
                            key={h}
                            className="rounded-full border border-[#E7E5DF] bg-white px-3 py-1 text-[11px] font-medium text-[#111111]"
                          >
                            {h}
                          </span>
                        ))}
                      </div>
                    </div>
                  </article>
                </ClayReveal>
              ))}
            </section>

            {/* Other Solutions */}
            <section className="mt-16">
              <ClayReveal>
                <h2 className="font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-[-0.03em] text-[#111111]">
                  {ALBUM_LAUNCH_ONLY ? 'Outras soluções em breve' : 'Outras soluções disponíveis'}
                </h2>
              </ClayReveal>
              <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                {secondarySolutions.map((sol, idx) => (
                  <ClayReveal key={sol.id} delay={idx * 0.07} y={20}>
                    <div className="flex h-full flex-col justify-between rounded-[22px] border border-[#E7E5DF] bg-white p-6 shadow-sm transition-colors hover:border-[#111111]">
                      <div>
                        <span className="font-mono text-[11px] text-[#71717A]">{sol.estimatedTime}</span>
                        <h3 className="mt-2 font-[family-name:var(--font-sora)] text-base font-semibold text-[#111111]">
                          {sol.name}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-[#52525B]">{sol.shortDescription}</p>
                      </div>
                      <button
                        type="button"
                        disabled={ALBUM_LAUNCH_ONLY}
                        onClick={() => handleStartSolution(sol)}
                        className="mt-6 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#D6D3CB] bg-[#FAF9F6] px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#111111] hover:text-white"
                      >
                        {ALBUM_LAUNCH_ONLY ? 'Em breve' : 'Começar esta solução'} <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </ClayReveal>
                ))}
              </div>
            </section>

            {/* Recent Executions */}
            {recentExecutions.length > 0 && (
              <ClayReveal className="mt-16 rounded-[24px] border border-[#E7E5DF] bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-[family-name:var(--font-sora)] text-lg font-semibold text-[#111111]">
                    <FolderOpen className="h-4 w-4 text-[#E5484D]" />
                    Execuções recentes
                  </h2>
                  <span className="text-xs text-[#71717A]">Clique para acompanhar progresso, aprovar ou exportar</span>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {recentExecutions.slice(0, 4).map((exec) => (
                    <Link
                      key={exec.id}
                      href={`/execucoes/${exec.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 transition-colors hover:border-[#111111]"
                    >
                      <div className="min-w-0">
                        <strong className="block truncate text-sm text-[#111111]">{exec.name}</strong>
                        <span className="block truncate text-xs text-[#52525B]">{exec.objective}</span>
                      </div>
                      <span className="shrink-0 rounded-full border border-[#E7E5DF] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#111111]">
                        {exec.status}
                      </span>
                    </Link>
                  ))}
                </div>
              </ClayReveal>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
