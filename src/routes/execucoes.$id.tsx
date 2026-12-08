import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  FastForward,
  MessageSquare,
  Pause,
  Play,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';
import { ApprovalCard } from '@/components/solutions/approval-card';
import { ArtifactCard } from '@/components/solutions/artifact-card';
import Link from '@/lib/next-compat/link';
import {
  addExecutionComment,
  advanceMockExecution,
  decideExecutionApproval,
  getExecutionById,
  setExecutionControlState,
  updateExecutionArtifact,
  type SolutionExecution,
} from '@/lib/solutions/execution-store';
import { recordGovernanceAuditEvent } from '@/lib/solutions/solutions-backend.functions';

export const Route = createFileRoute('/execucoes/$id')({
  head: () => ({
    meta: [
      { title: 'Execução — CLauthor' },
      { name: 'description', content: 'Acompanhe etapas, aprovações, entregáveis e histórico da execução.' },
    ],
  }),
  component: ExecutionDetailPage,
});

function statusBadgeTone(status: SolutionExecution['status']): string {
  if (status === 'Aguardando aprovação' || status === 'Plano aguardando aprovação') {
    return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
  }
  if (status === 'Entregáveis prontos' || status === 'Concluída') {
    return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
  }
  if (status === 'Pausada') {
    return 'border-zinc-500/40 bg-zinc-500/15 text-zinc-200';
  }
  if (status === 'Falhou e precisa de atenção') {
    return 'border-red-500/40 bg-red-500/15 text-red-200';
  }
  return 'border-[#E5484D]/40 bg-[#E5484D]/15 text-[#ff9a9e]';
}

function ExecutionDetailPage() {
  const { id } = Route.useParams();
  const logAudit = useServerFn(recordGovernanceAuditEvent);
  const [execution, setExecution] = useState<SolutionExecution | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAgentDetails, setShowAgentDetails] = useState(false);
  const [commentText, setCommentText] = useState('');

  useEffect(() => {
    setExecution(getExecutionById(id));
    setLoading(false);
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050507] text-white">
        <Navbar />
        <div className="mx-auto max-w-4xl px-5 pt-36 text-center text-sm text-zinc-400">
          Carregando execução…
        </div>
      </div>
    );
  }

  if (!execution) {
    return (
      <div className="min-h-screen bg-[#050507] text-white">
        <Navbar />
        <div className="mx-auto max-w-xl px-5 pt-36 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-zinc-400" />
          <h1 className="mt-4 font-[family-name:var(--font-sora)] text-2xl font-semibold">
            Execução não encontrada
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Esta execução pode estar salva apenas em outro navegador ou ter sido removida.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/solucoes"
              className="rounded-full bg-[#E5484D] px-5 py-2.5 text-xs font-bold text-white"
            >
              Ir para Soluções
            </Link>
            <Link
              href="/execucoes/demo-conteudo-30-dias"
              className="rounded-full border border-white/15 px-5 py-2.5 text-xs font-semibold text-zinc-200"
            >
              Ver execução demonstrativa
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const pendingApprovals = execution.approvals.filter((a) => a.status === 'pendente');
  const canAdvance =
    execution.isMockEngine &&
    (execution.status === 'Em execução' || execution.status === 'Plano aguardando aprovação');

  const handleControl = (action: 'pause' | 'resume' | 'cancel') => {
    const next = setExecutionControlState(execution.id, action);
    if (next) setExecution(next);
    const auditAction = action === 'pause' ? 'paused' : action === 'resume' ? 'resumed' : 'canceled';
    void logAudit({
      data: { executionId: execution.id, action: auditAction, detail: `Controle manual: ${action}` },
    }).catch(() => {});
  };

  const handleAdvanceDemo = () => {
    const next = advanceMockExecution(execution.id);
    if (next) setExecution(next);
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    const next = addExecutionComment(execution.id, commentText);
    if (next) {
      setExecution(next);
      setCommentText('');
    }
  };

  return (
    <div className="min-h-screen bg-[#050507] text-[#F5F5F7]">
      <Navbar />

      <main className="mx-auto max-w-7xl px-5 pb-24 pt-28 sm:px-8">
        {/* Top bar */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/solucoes"
            className="text-xs font-medium text-zinc-400 underline underline-offset-4 hover:text-white"
          >
            ← Voltar para Soluções
          </Link>
          {execution.isMockEngine ? (
            <span className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[11px] text-zinc-300">
              Modo demonstração (faça login para executar com IA real e auditoria no servidor)
            </span>
          ) : (
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
              Execução real com IA{execution.aiProvider ? ` · ${execution.aiProvider}` : ''}
            </span>
          )}
        </div>

        {/* Execution Header Card */}
        <section className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-6 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusBadgeTone(
                    execution.status,
                  )}`}
                >
                  {execution.status}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                  <Clock className="h-3.5 w-3.5" /> Prazo: {execution.deadline}
                </span>
              </div>
              <h1 className="mt-3 font-[family-name:var(--font-sora)] text-2xl font-semibold text-white sm:text-3xl">
                {execution.name}
              </h1>
              <p className="mt-1.5 text-sm text-zinc-300">{execution.objective}</p>
            </div>

            {/* Governance controls */}
            <div className="flex flex-wrap items-center gap-2">
              {canAdvance && (
                <button
                  type="button"
                  onClick={handleAdvanceDemo}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#E5484D] px-4 py-2 text-xs font-bold text-white hover:bg-[#d33a40]"
                >
                  <FastForward className="h-3.5 w-3.5" /> Simular próxima etapa
                </button>
              )}
              {execution.status === 'Pausada' || execution.status === 'Falhou e precisa de atenção' ? (
                <button
                  type="button"
                  onClick={() => handleControl('resume')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Play className="h-3.5 w-3.5" /> Retomar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleControl('pause')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-white/35 hover:text-white"
                >
                  <Pause className="h-3.5 w-3.5" /> Pausar
                </button>
              )}
              <button
                type="button"
                onClick={() => handleControl('cancel')}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/20"
              >
                <XCircle className="h-3.5 w-3.5" /> Cancelar
              </button>
            </div>
          </div>

          {/* Progress bar with clear explanation */}
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Progresso da execução</span>
              <strong className="text-white">{execution.progress}%</strong>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#E5484D] transition-all duration-300"
                style={{ width: `${execution.progress}%` }}
              />
            </div>
          </div>
        </section>

        {/* Main 2-column workspace */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left column: Approvals + Deliverables */}
          <div className="space-y-6 lg:col-span-8">
            {/* Approvals section */}
            {execution.approvals.length > 0 && (
              <section aria-label="Aprovações pendentes">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                    <ShieldAlert className="h-5 w-5 text-amber-400" />
                    Aprovações ({pendingApprovals.length} pendente{pendingApprovals.length === 1 ? '' : 's'})
                  </h2>
                </div>
                <div className="space-y-4">
                  {execution.approvals.map((apr) => (
                    <ApprovalCard
                      key={apr.id}
                      approval={apr}
                      onApprove={(approvalId) => {
                        const next = decideExecutionApproval({
                          executionId: execution.id,
                          approvalId,
                          decision: 'aprovada',
                        });
                        if (next) setExecution(next);
                        void logAudit({
                          data: {
                            executionId: execution.id,
                            action: 'approved',
                            detail: `Aprovado: ${apr.exactAction}`,
                          },
                        }).catch(() => {});
                      }}
                      onEditAndApprove={(approvalId, editedContent) => {
                        const next = decideExecutionApproval({
                          executionId: execution.id,
                          approvalId,
                          decision: 'editada_e_aprovada',
                          editedContent,
                        });
                        if (next) setExecution(next);
                        void logAudit({
                          data: {
                            executionId: execution.id,
                            action: 'edited_and_approved',
                            detail: `Editado e aprovado: ${apr.exactAction}`,
                          },
                        }).catch(() => {});
                      }}
                      onReject={(approvalId, reason) => {
                        const next = decideExecutionApproval({
                          executionId: execution.id,
                          approvalId,
                          decision: 'recusada',
                          note: reason,
                        });
                        if (next) setExecution(next);
                        void logAudit({
                          data: {
                            executionId: execution.id,
                            action: 'rejected',
                            detail: `Recusado: ${apr.exactAction}${reason ? ` (${reason})` : ''}`,
                          },
                        }).catch(() => {});
                      }}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Deliverables section */}
            <section aria-label="Entregáveis da execução">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                  Entregáveis ({execution.deliverables.length})
                </h2>
              </div>
              {execution.deliverables.length > 0 ? (
                <div className="space-y-4">
                  {execution.deliverables.map((art) => (
                    <ArtifactCard
                      key={art.id}
                      artifact={art}
                      onSaveEdit={(artifactId, newContent) => {
                        const next = updateExecutionArtifact(execution.id, artifactId, newContent);
                        if (next) setExecution(next);
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-white/15 bg-[#0B0B0F] p-8 text-center text-sm text-zinc-400">
                  Os entregáveis aparecerão aqui assim que o plano entrar em execução.
                </div>
              )}
            </section>

            {/* Audit activity timeline */}
            <section className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-5 sm:p-6">
              <h2 className="flex items-center gap-2 font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                <Activity className="h-4 w-4 text-[#E5484D]" />
                Histórico de atividades
              </h2>
              <div className="mt-4 space-y-3">
                {execution.activities.map((act) => (
                  <div
                    key={act.id}
                    className="rounded-xl border border-white/[0.07] bg-[#07070A] p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm text-white">{act.whatHappened}</strong>
                      <span className="text-zinc-500">
                        {new Date(act.timestamp).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-1.5 text-zinc-400 sm:grid-cols-2">
                      <span>
                        <strong className="text-zinc-300">Executado por:</strong> {act.executor}
                      </span>
                      <span>
                        <strong className="text-zinc-300">Fonte:</strong> {act.sourceUsed}
                      </span>
                      <span className="sm:col-span-2">
                        <strong className="text-zinc-300">Resultado:</strong> {act.result}
                      </span>
                    </div>
                    {act.needsHumanDecision && (
                      <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-200">
                        <ShieldAlert className="h-3 w-3" /> Requer decisão humana
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right column: Steps, Sources, Collapsible Agents Detail, Comments */}
          <aside className="space-y-6 lg:col-span-4">
            {/* Steps */}
            <section className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-5">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
                Etapas ({execution.steps.length})
              </h2>
              <ol className="mt-4 space-y-3">
                {execution.steps.map((step, idx) => (
                  <li key={step.id} className="flex items-start gap-2.5 text-xs">
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                        step.status === 'concluida'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : step.status === 'aguardando_aprovacao'
                            ? 'bg-amber-500/20 text-amber-200'
                            : step.status === 'em_andamento'
                              ? 'bg-[#E5484D]/25 text-[#ff868b]'
                              : 'bg-white/10 text-zinc-400'
                      }`}
                    >
                      {step.status === 'concluida' ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
                    </span>
                    <div>
                      <strong className="text-zinc-100">{step.title}</strong>
                      <p className="mt-0.5 text-zinc-400">{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>

              {/* Behind-the-scenes agents only shown on explicit demand */}
              <div className="mt-5 border-t border-white/[0.08] pt-4">
                <button
                  type="button"
                  onClick={() => setShowAgentDetails((prev) => !prev)}
                  className="flex w-full items-center justify-between text-xs font-semibold text-zinc-300 hover:text-white"
                >
                  <span>Ver detalhes da execução (bastidores)</span>
                  {showAgentDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                {showAgentDetails && (
                  <ul className="mt-3 space-y-2 text-xs">
                    {execution.agentsInvolved.map((ag) => (
                      <li
                        key={`${ag.role}-${ag.responsibility}`}
                        className="rounded-lg border border-white/[0.07] bg-[#07070A] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-zinc-200">{ag.role}</strong>
                          <span className="text-[10.5px] text-zinc-400">{ag.status}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-zinc-500">{ag.responsibility}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            {/* Sources */}
            <section className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-5">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-zinc-400">
                <Database className="h-3.5 w-3.5" /> Fontes utilizadas
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-zinc-300">
                {execution.sourcesUsed.map((src) => (
                  <li key={src} className="rounded-lg border border-white/[0.06] bg-[#07070A] px-3 py-2">
                    {src}
                  </li>
                ))}
              </ul>
            </section>

            {/* Comments */}
            <section className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-5">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-zinc-400">
                <MessageSquare className="h-3.5 w-3.5" /> Comentários ({execution.comments.length})
              </h2>
              <div className="mt-3 space-y-2.5">
                {execution.comments.map((c) => (
                  <div key={c.id} className="rounded-xl border border-white/[0.07] bg-[#07070A] p-3 text-xs">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <strong className="text-zinc-200">{c.author}</strong>
                      <span>{new Date(c.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <p className="mt-1 text-zinc-300">{c.text}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddComment} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Adicionar orientação ou observação…"
                  className="min-w-0 flex-1 rounded-xl border border-white/12 bg-[#060609] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-white/35 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#070709] hover:bg-zinc-200"
                >
                  Enviar
                </button>
              </form>
            </section>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
