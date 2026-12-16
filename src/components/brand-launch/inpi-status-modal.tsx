import { createPortal } from 'react-dom';
import { ExternalLink, Globe, Loader2, RefreshCw, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { TRADEMARK_DISCLAIMER } from '@/lib/brand-launch/domain';
import type { NameTrademarkReport } from '@/lib/brand-launch/trademark-search';
import {
  INPI_RISK_EXPLANATIONS,
  InpiRiskHelpButton,
  formatInpiBaseVersionForUser,
  formatInpiSourceForUser,
} from './inpi-risk-help';
import { riskBadgeClass, riskText } from './trademark-tab';

export { INPI_RISK_EXPLANATIONS, InpiRiskHelpButton, formatInpiSourceForUser, formatInpiBaseVersionForUser };

export type InpiInspectorDeepData = {
  inpi: NameTrademarkReport;
  domains?: Array<{ domain: string; status: 'available' | 'registered' | 'unknown'; source: string; detail?: string }>;
  aiAnalysis?: {
    summary: string;
    conflictHighlights: string[];
    segmentNotes: string;
    recommendations: string[];
    model: string;
  };
  officialLinks?: { inpi: string; wipo: string };
};

export interface InpiStatusModalProps {
  open: boolean;
  brandName: string;
  loading: boolean;
  error: string;
  report: NameTrademarkReport | null;
  deepData: InpiInspectorDeepData | null;
  onClose: () => void;
  onRefresh: () => void;
  onOpenFullTrademarkTab: () => void;
}

/**
 * Interactive INPI Status & Conflict Inspector rendered via body portal
 * so nested chat overflow and mobile scrolling never clip or block buttons.
 */
export function InpiStatusModal({
  open,
  brandName,
  loading,
  error,
  report,
  deepData,
  onClose,
  onRefresh,
  onOpenFullTrademarkTab,
}: InpiStatusModalProps) {
  if (!open || typeof document === 'undefined') return null;

  const activeReport = deepData?.inpi ?? report;
  const baseLoaded = activeReport?.baseLoaded ?? false;
  const risk = activeReport?.risk ?? null;
  const inpiOfficialUrl = deepData?.officialLinks?.inpi ?? 'https://busca.inpi.gov.br/pePI/';

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inpi-inspector-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[26px] bg-[#101016] text-white shadow-2xl ring-1 ring-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="inpi-inspector-title" className="truncate text-base font-semibold tracking-tight text-white">
                Status INPI · {brandName}
              </h2>
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${riskBadgeClass(risk)}`}>
                {riskText(risk, baseLoaded)}
              </span>
            </div>
            <p className="mt-1 text-xs text-white/55">
              {activeReport
                ? `${formatInpiSourceForUser(activeReport.source)} · ${formatInpiBaseVersionForUser(activeReport.baseVersion)}`
                : 'Consulta individual sob demanda na base oficial do INPI Brasil.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do INPI"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white/70 transition hover:bg-white/15 hover:text-white"
          >
            <X size={15} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          {loading && (
            <div className="flex items-center gap-3 rounded-2xl bg-white/[0.04] p-4 text-white/80 ring-1 ring-white/10">
              <Loader2 size={16} className="shrink-0 animate-spin text-emerald-400" />
              <div>
                <p className="font-medium text-white">Consultando INPI Brasil ao vivo para “{brandName}”…</p>
                <p className="mt-0.5 text-[11px] text-white/55">
                  Verificando registros na base do INPI Brasil, domínios e análise de conflitos por IA.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-2xl bg-red-500/10 p-3.5 text-red-200 ring-1 ring-red-400/25">
              {error}
            </div>
          )}

          {!loading && activeReport && (
            <>
              {/* Summary Status Box */}
              <div className="rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/[0.08]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {baseLoaded && activeReport.matches.length === 0 ? (
                      <ShieldCheck size={16} className="text-emerald-400" />
                    ) : (
                      <ShieldAlert size={16} className="text-amber-300" />
                    )}
                    <strong className="text-[13px] text-white">
                      {!baseLoaded
                        ? 'Consulta automática indisponível no momento'
                        : activeReport.matches.length === 0
                          ? 'Nenhuma colidência encontrada na busca preliminar'
                          : `${activeReport.matches.length} registro(s) semelhante(s) encontrado(s) no INPI`}
                    </strong>
                  </div>
                  {activeReport.classesSearched.length > 0 && (
                    <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10.5px] text-white/70">
                      Classes NCL: {activeReport.classesSearched.join(', ')}
                    </span>
                  )}
                </div>

                {baseLoaded && risk && (
                  <p className="mt-2 leading-relaxed text-white/75">
                    {INPI_RISK_EXPLANATIONS[risk].explanation}
                  </p>
                )}

                {!baseLoaded && (
                  <p className="mt-2 leading-relaxed text-white/65">
                    Não foi possível completar a consulta automática agora. Tente novamente em instantes ou confira
                    diretamente no portal oficial do INPI pelo botão abaixo.
                  </p>
                )}

                {baseLoaded && activeReport.matches.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {activeReport.matches.slice(0, 12).map((m, idx) => (
                      <li
                        key={`${m.mark}-${m.processNumber ?? idx}`}
                        className="rounded-xl bg-black/35 p-3 ring-1 ring-white/[0.07]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-white">
                            {m.mark}
                            {m.processNumber ? (
                              <span className="ml-1.5 font-normal text-white/55">Processo #{m.processNumber}</span>
                            ) : null}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                            {m.niceClasses.length > 0 && (
                              <span className="rounded-full bg-white/10 px-2 py-0.5 text-white/80">
                                NCL {m.niceClasses.join(', ')}
                              </span>
                            )}
                            {m.status && (
                              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-200">
                                {m.status}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/60">
                          <span>{m.holder ? `Titular: ${m.holder}` : 'Titular não informado'}</span>
                          <span>{m.reasonText}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* AI Conflict Analysis (when deep data loaded) */}
              {deepData?.aiAnalysis && (
                <div className="space-y-2 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/[0.08]">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">
                    Análise preliminar de conflitos
                  </p>
                  <p className="leading-relaxed text-white/85">{deepData.aiAnalysis.summary}</p>
                  {deepData.aiAnalysis.conflictHighlights.length > 0 && (
                    <ul className="list-disc space-y-1 pl-4 text-white/70">
                      {deepData.aiAnalysis.conflictHighlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  )}
                  {deepData.aiAnalysis.recommendations.length > 0 && (
                    <div className="pt-1 text-[11px] text-emerald-200/90">
                      <strong>Próximos passos:</strong> {deepData.aiAnalysis.recommendations[0]}
                    </div>
                  )}
                </div>
              )}

              {/* Live Domains from the same check */}
              {deepData?.domains && deepData.domains.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] text-white/50">
                    <Globe size={12} /> Domínios:
                  </span>
                  {deepData.domains.map((d) => (
                    <span
                      key={d.domain}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                        d.status === 'available'
                          ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
                          : d.status === 'registered'
                            ? 'border-red-400/30 bg-red-500/15 text-red-200'
                            : 'border-white/15 bg-white/10 text-white/65'
                      }`}
                    >
                      {d.domain} · {d.status === 'available' ? 'Livre' : d.status === 'registered' ? 'Registrado' : 'Sem resposta'}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}

          <p className="rounded-xl bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100/90 ring-1 ring-amber-400/20">
            {TRADEMARK_DISCLAIMER}
          </p>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/25 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0C] transition hover:bg-white/90 disabled:opacity-50"
            >
              {loading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
              {activeReport?.baseLoaded ? 'Reconsultar ao vivo' : 'Consultar INPI agora'}
            </button>
            <a
              href={inpiOfficialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/85 ring-1 ring-white/15 transition hover:bg-white/15"
            >
              Portal Oficial INPI <ExternalLink size={12} />
            </a>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullTrademarkTab();
            }}
            className="rounded-full bg-emerald-500/12 px-3 py-1.5 text-xs font-medium text-emerald-200 ring-1 ring-emerald-400/25 transition hover:bg-emerald-500/20"
          >
            Abrir aba Análise INPI completa
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
