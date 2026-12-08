import { useState } from 'react';
import { ArrowRight, CheckCircle2, Edit3, FileText, Sparkles } from 'lucide-react';
import {
  buildBriefingFromAnswers,
  type SolutionDefinition,
  type StructuredBriefing,
} from '@/lib/solutions/solutions-catalog';

export interface SmartBriefingProps {
  solution: SolutionDefinition;
  initialBriefing?: StructuredBriefing | null;
  onComplete: (briefing: StructuredBriefing) => void;
  onCancel?: () => void;
}

export function SmartBriefing({
  solution,
  initialBriefing,
  onComplete,
  onCancel,
}: SmartBriefingProps) {
  const [step, setStep] = useState<'questions' | 'structured'>(
    initialBriefing ? 'structured' : 'questions',
  );
  const [answers, setAnswers] = useState({
    goal: initialBriefing?.objective ?? '',
    audienceChannel: initialBriefing
      ? `${initialBriefing.audience} · ${initialBriefing.channel}`
      : '',
    deadline: initialBriefing?.deadline ?? '',
  });
  const [briefing, setBriefing] = useState<StructuredBriefing | null>(initialBriefing ?? null);
  const [deliverablesText, setDeliverablesText] = useState<string>(
    (initialBriefing?.deliverables ?? solution.deliverables).join('\n'),
  );
  const [formError, setFormError] = useState('');

  const handleGenerateBriefing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!answers.goal.trim()) {
      setFormError('Descreva o resultado que você quer alcançar na pergunta 1.');
      return;
    }
    setFormError('');
    const structured = buildBriefingFromAnswers(solution, answers);
    setBriefing(structured);
    setDeliverablesText(structured.deliverables.join('\n'));
    setStep('structured');
  };

  const handleConfirmBriefing = () => {
    if (!briefing) return;
    if (!briefing.objective.trim()) {
      setFormError('O campo Objetivo não pode ficar vazio.');
      return;
    }
    const parsedDeliverables = deliverablesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    onComplete({
      ...briefing,
      deliverables: parsedDeliverables.length > 0 ? parsedDeliverables : solution.deliverables,
    });
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-5 sm:p-7 text-zinc-100 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
            <Sparkles className="h-3.5 w-3.5 text-[#E5484D]" />
            {step === 'questions' ? 'Passo 1 de 2 · Briefing rápido (3 perguntas)' : 'Passo 1 de 2 · Briefing estruturado'}
          </span>
          <h3 className="mt-2 font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
            {solution.name}
          </h3>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-white/35 hover:text-white"
          >
            Trocar solução
          </button>
        )}
      </div>

      {step === 'questions' ? (
        <form onSubmit={handleGenerateBriefing} className="mt-6 space-y-5">
          <p className="text-sm text-zinc-400">
            Responda apenas o essencial. O CLauthor monta automaticamente o briefing estruturado para você revisar antes de criar o plano.
          </p>

          {solution.initialQuestions.map((q) => (
            <label key={q.id} className="block">
              <span className="block text-sm font-medium text-white">{q.label}</span>
              <span className="mt-0.5 block text-xs text-zinc-400">{q.helper}</span>
              <textarea
                rows={q.id === 'goal' ? 3 : 2}
                value={answers[q.id]}
                onChange={(e) => {
                  setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }));
                  if (formError) setFormError('');
                }}
                placeholder={q.placeholder}
                className="mt-2 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#E5484D] focus:outline-none"
              />
            </label>
          ))}

          {formError && (
            <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs text-zinc-500">
              Você poderá editar qualquer campo do briefing antes de executar.
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-full bg-[#E5484D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#d33a40]"
            >
              Gerar briefing estruturado
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      ) : (
        briefing && (
          <div className="mt-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-4 py-3 text-xs text-emerald-200">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                Briefing estruturado criado. Revise ou edite qualquer campo abaixo antes de montar o plano.
              </span>
              <button
                type="button"
                onClick={() => setStep('questions')}
                className="inline-flex items-center gap-1 font-semibold text-white underline underline-offset-2"
              >
                <Edit3 className="h-3.5 w-3.5" /> Refazer 3 perguntas
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="block md:col-span-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Objetivo</span>
                <input
                  type="text"
                  value={briefing.objective}
                  onChange={(e) => setBriefing({ ...briefing, objective: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Público</span>
                <input
                  type="text"
                  value={briefing.audience}
                  onChange={(e) => setBriefing({ ...briefing, audience: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Oferta</span>
                <input
                  type="text"
                  value={briefing.offer}
                  onChange={(e) => setBriefing({ ...briefing, offer: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Canal</span>
                <input
                  type="text"
                  value={briefing.channel}
                  onChange={(e) => setBriefing({ ...briefing, channel: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Prazo</span>
                <input
                  type="text"
                  value={briefing.deadline}
                  onChange={(e) => setBriefing({ ...briefing, deadline: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Tom de voz</span>
                <input
                  type="text"
                  value={briefing.toneOfVoice}
                  onChange={(e) => setBriefing({ ...briefing, toneOfVoice: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Restrições</span>
                <input
                  type="text"
                  value={briefing.restrictions}
                  onChange={(e) => setBriefing({ ...briefing, restrictions: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>

              <label className="block md:col-span-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Fontes utilizadas</span>
                <input
                  type="text"
                  value={briefing.sources}
                  onChange={(e) => setBriefing({ ...briefing, sources: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Entregáveis (1 por linha)
                </span>
                <textarea
                  rows={4}
                  value={deliverablesText}
                  onChange={(e) => setDeliverablesText(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Critério de sucesso</span>
                <textarea
                  rows={4}
                  value={briefing.successCriteria}
                  onChange={(e) => setBriefing({ ...briefing, successCriteria: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>
            </div>

            {formError && (
              <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                onClick={handleConfirmBriefing}
                className="inline-flex items-center gap-2 rounded-full bg-[#E5484D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#d33a40]"
              >
                <FileText className="h-4 w-4" />
                Montar plano de execução
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
}
