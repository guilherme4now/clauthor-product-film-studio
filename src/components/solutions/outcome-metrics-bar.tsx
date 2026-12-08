import { CheckCircle2, Clock, FileCheck2, PauseCircle, ShieldCheck } from 'lucide-react';
import type { SolutionExecution } from '@/lib/solutions/execution-store';

export function OutcomeMetricsBar({ executions }: { executions: SolutionExecution[] }) {
  const realOrActive = executions.filter((e) => e.id !== 'demo-conteudo-30-dias');
  const source = realOrActive.length > 0 ? realOrActive : executions;

  const completed = source.filter(
    (e) => e.status === 'Entregáveis prontos' || e.status === 'Concluída',
  ).length;
  const paused = source.filter((e) => e.status === 'Pausada').length;
  const deliverablesCount = source.reduce((acc, e) => acc + e.deliverables.length, 0);

  const allApprovals = source.flatMap((e) => e.approvals);
  const decidedApprovals = allApprovals.filter((a) => a.status !== 'pendente');
  const approvedCount = decidedApprovals.filter(
    (a) => a.status === 'aprovada' || a.status === 'editada_e_aprovada',
  ).length;
  const approvalRate =
    decidedApprovals.length > 0
      ? `${Math.round((approvedCount / decidedApprovals.length) * 100)}%`
      : '—';

  const estimatedHoursSaved = completed * 4 + deliverablesCount * 1.5;

  const metrics = [
    {
      icon: CheckCircle2,
      label: 'Execuções prontas',
      value: String(completed),
      note: `${source.length} no total`,
    },
    {
      icon: PauseCircle,
      label: 'Pausadas',
      value: String(paused),
      note: 'Controle manual',
    },
    {
      icon: Clock,
      label: 'Horas estimadas economizadas',
      value: `${estimatedHoursSaved.toFixed(0)}h`,
      note: 'Baseado nas entregas criadas',
    },
    {
      icon: ShieldCheck,
      label: 'Taxa de aprovação',
      value: approvalRate,
      note: `${decidedApprovals.length} decisão(ões) registrada(s)`,
    },
    {
      icon: FileCheck2,
      label: 'Entregáveis prontos',
      value: String(deliverablesCount),
      note: 'Exportáveis e versionados',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {metrics.map((m) => {
        const Icon = m.icon;
        return (
          <div
            key={m.label}
            className="rounded-2xl border border-white/[0.08] bg-[#0B0B0F] px-4 py-3.5"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
              <Icon className="h-3.5 w-3.5 text-[#E5484D]" />
              <span>{m.label}</span>
            </div>
            <div className="mt-2 font-[family-name:var(--font-sora)] text-2xl font-semibold text-white">
              {m.value}
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-500">{m.note}</div>
          </div>
        );
      })}
    </div>
  );
}
