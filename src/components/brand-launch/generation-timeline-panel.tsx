import { useCallback, useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  Coins,
  Database,
  History,
  Loader2,
  RotateCcw,
  CircleCheck,
  X,
} from 'lucide-react';
import type { CostTelemetrySummary } from '@/lib/branding/generation-cache';
import type { GenerationRecord } from '@/lib/branding/generation-history';
import {
  getProjectGenerationTimelineFn,
  restoreGenerationVersionFn,
  reviewGenerationRecordFn,
  toggleGenerationConsentFn,
} from '@/lib/branding/cost-and-history.functions';
import { GenerationCacheBadge } from './generation-cost-banner';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/80 transition hover:bg-white/10 disabled:opacity-50';

export function GenerationTimelinePanel({ projectId }: { projectId: string }) {
  const fetchTimeline = useServerFn(getProjectGenerationTimelineFn);
  const runReview = useServerFn(reviewGenerationRecordFn);
  const runRestore = useServerFn(restoreGenerationVersionFn);
  const runConsent = useServerFn(toggleGenerationConsentFn);

  const [records, setRecords] = useState<GenerationRecord[]>([]);
  const [telemetry, setTelemetry] = useState<CostTelemetrySummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedbackDraft, setFeedbackDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchTimeline({ data: { projectId } });
      setRecords(res.records);
      setTelemetry(res.telemetry);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar histórico de gerações.');
    } finally {
      setLoading(false);
    }
  }, [fetchTimeline, projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (id: string, fn: () => Promise<unknown>) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível atualizar o registro.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {telemetry && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Metric
            icon={<CircleCheck size={14} className="text-amber-300" />}
            label="Novas gerações"
            value={String(telemetry.newGenerationCount)}
          />
          <Metric
            icon={<Database size={14} className="text-emerald-300" />}
            label="Cache / Reuso"
            value={`${telemetry.cachedCount + telemetry.reusedCount} (${telemetry.cacheSavingsRatePercent}%)`}
          />
          <Metric
            icon={<Coins size={14} className="text-white/70" />}
            label="Custo estimado"
            value={`US$ ${telemetry.totalEstimatedCostUsd.toFixed(3)}`}
          />
          <Metric
            icon={<Check size={14} className="text-emerald-300" />}
            label="Economia pelo cache"
            value={`US$ ${telemetry.totalSavedCostUsd.toFixed(3)}`}
          />
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200">
          {error}
        </p>
      )}

      <div className={`${card} p-4`}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
            <History size={15} /> Timeline de gerações, versões e aprovações ({records.length})
          </p>
        </div>

        {loading ? (
          <p className="flex items-center gap-2 text-xs text-white/60">
            <Loader2 size={13} className="animate-spin" /> Carregando timeline…
          </p>
        ) : records.length === 0 ? (
          <p className="text-xs text-white/55">
            Nenhuma geração registrada ainda para este projeto. Toda geração de logo, arte ou legenda aparecerá aqui com
            versão, provedor, custo estimado e restauração.
          </p>
        ) : (
          <ol className="space-y-3">
            {records.map((rec) => (
              <li key={rec.id} className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                      v{rec.version}
                    </span>
                    <strong className="text-white">{rec.title}</strong>
                    <GenerationCacheBadge state={rec.cacheState} />
                    <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-white/65">
                      {rec.approvalStatus}
                    </span>
                  </div>
                  <span className="text-[11px] text-white/50">
                    DNA v{rec.brandDnaVersion} · {rec.provider}/{rec.model} · US$ {rec.estimatedCostUsd.toFixed(3)}
                    {rec.savedCostUsd > 0 ? ` (economizou US$ ${rec.savedCostUsd.toFixed(3)})` : ''}
                  </span>
                </div>

                {rec.files.length > 0 && rec.files[0]?.url && (
                  <img
                    src={rec.files[0].url}
                    alt={rec.title}
                    className="h-28 w-28 rounded-lg border border-white/10 object-cover"
                  />
                )}

                {rec.feedback && <p className="text-[11px] text-amber-200/85">Feedback: {rec.feedback}</p>}

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={feedbackDraft[rec.id] ?? ''}
                    onChange={(e) => setFeedbackDraft((p) => ({ ...p, [rec.id]: e.target.value }))}
                    placeholder="Feedback opcional..."
                    className="min-w-[180px] flex-1 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 text-[11px] text-white"
                  />
                  <button
                    type="button"
                    className={btnGhost}
                    disabled={busyId === rec.id}
                    onClick={() =>
                      void act(rec.id, () =>
                        runReview({
                          data: {
                            recordId: rec.id,
                            approvalStatus: 'approved',
                            feedback: feedbackDraft[rec.id] || undefined,
                          },
                        }),
                      )
                    }
                  >
                    <Check size={11} /> Aprovar
                  </button>
                  <button
                    type="button"
                    className={btnGhost}
                    disabled={busyId === rec.id}
                    onClick={() =>
                      void act(rec.id, () =>
                        runReview({
                          data: {
                            recordId: rec.id,
                            approvalStatus: 'rejected',
                            feedback: feedbackDraft[rec.id] || undefined,
                          },
                        }),
                      )
                    }
                  >
                    <X size={11} /> Rejeitar
                  </button>
                  <button
                    type="button"
                    className={btnGhost}
                    disabled={busyId === rec.id}
                    onClick={() =>
                      void act(rec.id, () => runRestore({ data: { recordId: rec.id } }))
                    }
                  >
                    <RotateCcw size={11} /> Restaurar v{rec.version}
                  </button>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-white/70">
                  <input
                    type="checkbox"
                    checked={rec.consentForPlatformLibrary}
                    disabled={busyId === rec.id}
                    onChange={(e) =>
                      void act(rec.id, () =>
                        runConsent({
                          data: {
                            recordId: rec.id,
                            consentForPlatformLibrary: e.target.checked,
                          },
                        }),
                      )
                    }
                    className="h-3.5 w-3.5 accent-[#E5484D]"
                  />
                  Permitir que este resultado seja usado como referência geral do Clauthor
                </label>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className={`${card} p-3`}>
      <div className="flex items-center gap-1.5 text-[11px] text-white/55">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-1 text-base font-semibold text-white">{value}</p>
    </div>
  );
}
