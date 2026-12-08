import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  Database,
  Edit3,
  Layers,
  Play,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type {
  ExecutionPlanData,
  SolutionDefinition,
  StructuredBriefing,
} from '@/lib/solutions/solutions-catalog';

export interface ExecutionPlanProps {
  solution: SolutionDefinition;
  briefing: StructuredBriefing;
  plan: ExecutionPlanData;
  onExecute: () => void;
  onEditBriefing: () => void;
  onSaveForLater: () => void;
}

export function ExecutionPlan({
  solution,
  briefing,
  plan,
  onExecute,
  onEditBriefing,
  onSaveForLater,
}: ExecutionPlanProps) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-5 sm:p-7 text-zinc-100 shadow-2xl">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            Passo 2 de 2 · Plano pronto antes da execução
          </span>
          <h3 className="mt-2 font-[family-name:var(--font-sora)] text-xl font-semibold text-white sm:text-2xl">
            Plano de execução · {solution.name}
          </h3>
          <p className="mt-1 text-sm text-zinc-400">
            Revise exatamente o que será feito, quais dados serão usados e quais ações exigem sua aprovação antes de iniciar.
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-right">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
            <Clock className="h-3.5 w-3.5 text-[#E5484D]" /> {plan.estimatedTime}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-400">Prazo alvo: {briefing.deadline}</div>
        </div>
      </div>

      {/* Expected outcome */}
      <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Resultado esperado</div>
        <p className="mt-1 text-sm font-medium text-white">{plan.expectedOutcome}</p>
        <p className="mt-1 text-xs text-zinc-400">Objetivo confirmado: {briefing.objective}</p>
      </div>

      {/* Steps */}
      <div className="mt-6">
        <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
          <Layers className="h-3.5 w-3.5 text-[#E5484D]" /> Etapas do trabalho ({plan.steps.length})
        </h4>
        <ol className="mt-3 space-y-2.5">
          {plan.steps.map((step, index) => (
            <li
              key={step.id}
              className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-[#07070A] p-3.5"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-sm font-medium text-white">{step.title}</strong>
                  {step.requiresApproval && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-200">
                      <ShieldAlert className="h-3 w-3" /> Exige aprovação humana
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-zinc-400">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* 3-column metadata grid */}
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#07070A] p-4">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Entregáveis
          </h4>
          <ul className="mt-2.5 space-y-1.5 text-xs text-zinc-200">
            {plan.deliverables.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#07070A] p-4">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <Wrench className="h-3.5 w-3.5 text-zinc-300" /> Ferramentas e dados
          </h4>
          <ul className="mt-2.5 space-y-1.5 text-xs text-zinc-200">
            {plan.toolsUsed.map((tool) => (
              <li key={tool} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-400" />
                <span>{tool}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 border-t border-white/[0.07] pt-2.5">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-zinc-400">
              <Database className="h-3 w-3" /> Dados acessados
            </div>
            <ul className="mt-1 space-y-1 text-[11.5px] text-zinc-400">
              {plan.dataAccessed.map((d) => (
                <li key={d}>• {d}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.05] p-4">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-200">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" /> Ações com aprovação obrigatória
          </h4>
          <ul className="mt-2.5 space-y-1.5 text-xs text-amber-100/90">
            {plan.approvalRequiredActions.map((act) => (
              <li key={act} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                <span>{act}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-zinc-400">{plan.consumptionNote}</p>
        </div>
      </div>

      {/* Risks / missing info */}
      {plan.risksOrMissingInfo.length > 0 && (
        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.025] p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" /> Pontos de atenção e transparência
          </div>
          <ul className="mt-2 space-y-1 text-xs text-zinc-400">
            {plan.risksOrMissingInfo.map((risk) => (
              <li key={risk}>• {risk}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Primary actions */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onEditBriefing}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-white/35 hover:text-white"
          >
            <Edit3 className="h-3.5 w-3.5" /> Editar briefing
          </button>
          <button
            type="button"
            onClick={onSaveForLater}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-white/35 hover:text-white"
          >
            <Bookmark className="h-3.5 w-3.5" /> Salvar para depois
          </button>
        </div>

        <button
          type="button"
          onClick={onExecute}
          className="inline-flex items-center gap-2 rounded-full bg-[#E5484D] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#E5484D]/25 transition-all hover:bg-[#d33a40]"
        >
          <Play className="h-4 w-4 fill-current" /> Executar plano
        </button>
      </div>
    </div>
  );
}
