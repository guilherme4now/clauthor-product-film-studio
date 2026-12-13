import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { AlertTriangle, ExternalLink, Globe, Loader2, RefreshCw, ShieldAlert, Sparkles, Upload } from 'lucide-react';
import { TRADEMARK_DISCLAIMER, type BrandNameOption, type BrandRun, type TrademarkRisk } from '@/lib/brand-launch/domain';
import { describeNiceClasses, inferNiceClassesFromBrief } from '@/lib/brand-launch/nice-classes';
import { RISK_LABEL, type InpiDatasetStatus, type NameTrademarkReport } from '@/lib/brand-launch/trademark-search';
import {
  analyzeBrandConflictsFn,
  importInpiDatasetFn,
  runTrademarkSearchFn,
} from '@/lib/brand-launch/brand-launch.functions';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5484D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#d13b40] disabled:cursor-not-allowed disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/10 disabled:opacity-50';
const field =
  'w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#E5484D]';

export function riskBadgeClass(risk: TrademarkRisk | null): string {
  switch (risk) {
    case 'low':
      return 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200';
    case 'attention':
      return 'border-amber-400/30 bg-amber-500/15 text-amber-200';
    case 'high':
      return 'border-orange-400/40 bg-orange-500/20 text-orange-200';
    case 'not_recommended':
      return 'border-red-400/40 bg-red-500/20 text-red-200';
    default:
      return 'border-white/15 bg-white/10 text-white/70';
  }
}

export function riskText(risk: TrademarkRisk | null, baseLoaded: boolean): string {
  if (!baseLoaded || !risk) return 'Base INPI não importada';
  return RISK_LABEL[risk];
}

export function TrademarkTab({
  run,
  names,
  reports,
  inpiStatus,
  refresh,
  onError,
}: {
  run: BrandRun;
  names: BrandNameOption[];
  reports: NameTrademarkReport[];
  inpiStatus: InpiDatasetStatus;
  refresh: () => Promise<void>;
  onError: (m: string) => void;
}) {
  const importFn = useServerFn(importInpiDatasetFn);
  const searchFn = useServerFn(runTrademarkSearchFn);
  const analyzeFn = useServerFn(analyzeBrandConflictsFn);

  const [baseVersion, setBaseVersion] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [deepReports, setDeepReports] = useState<
    Record<
      string,
      {
        international: {
          source: string;
          status: 'ok' | 'requires_credentials' | 'unavailable';
          matches: Array<{ mark: string; country: string; processNumber?: string; niceClasses: number[]; status?: string; holder?: string; reasonText: string }>;
          officialUrl: string;
          message?: string;
        };
        domains: Array<{ domain: string; status: 'available' | 'registered' | 'unknown'; source: string; detail?: string }>;
        aiAnalysis: {
          summary: string;
          conflictHighlights: string[];
          segmentNotes: string;
          recommendations: string[];
          model: string;
        };
      }
    >
  >({});

  const handleAnalyzeOne = async (nameId: string) => {
    setBusy(`deep-${nameId}`);
    setNotice('');
    onError('');
    try {
      const res = await analyzeFn({ data: { runId: run.id, nameId } });
      setDeepReports((prev) => ({
        ...prev,
        [nameId]: {
          international: res.international,
          domains: res.domains,
          aiAnalysis: res.aiAnalysis,
        },
      }));
      await refresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erro ao consultar fontes e analisar conflitos.');
    } finally {
      setBusy(null);
    }
  };

  const inferredClasses = describeNiceClasses(
    inferNiceClassesFromBrief([run.brief.brief, run.brief.audience, ...run.brief.style].filter(Boolean).join(' ')),
  );
  const reportByName = new Map(reports.map((r) => [r.nameOptionId, r]));

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5_000_000) {
      onError('Arquivo muito grande para envio direto (limite de 5 MB por arquivo). Envie uma amostra ou recorte por classe/RPI.');
      return;
    }
    setBusy('import');
    setNotice('');
    onError('');
    try {
      const content = await file.text();
      const res = await importFn({
        data: {
          content,
          fileName: file.name,
          baseVersion: baseVersion.trim() || new Date().toISOString().slice(0, 10),
        },
      });
      await searchFn({ data: { id: run.id } });
      await refresh();
      setNotice(
        `Base importada (${res.recordCount} marcas, formato ${res.format === 'rpi_xml' ? 'RPI XML' : 'CSV'}, versão ${res.baseVersion}). Relatórios atualizados.`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Não foi possível importar o arquivo do INPI.');
    } finally {
      setBusy(null);
    }
  };

  const handleResearch = async () => {
    setBusy('search');
    setNotice('');
    onError('');
    try {
      await searchFn({ data: { id: run.id } });
      await refresh();
      setNotice('Análise preliminar atualizada com a base atual.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erro ao executar busca preliminar.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-xs text-amber-100">
        <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
        <p>{TRADEMARK_DISCLAIMER}</p>
      </div>

      {/* Base oficial do INPI */}
      <div className={`${card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Base oficial de dados abertos do INPI</h2>
            <p className="mt-0.5 text-xs text-white/60">
              Fonte: {inpiStatus.source} · Versão: <strong className="text-white/85">{inpiStatus.baseVersion}</strong> ·{' '}
              {inpiStatus.loaded ? `${inpiStatus.recordCount} marcas carregadas` : 'Nenhuma base importada ainda'}
            </p>
            {inpiStatus.importedAt && (
              <p className="text-[11px] text-white/45">
                Última importação: {new Date(inpiStatus.importedAt).toLocaleString('pt-BR')}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="https://dadosabertos.inpi.gov.br/"
              target="_blank"
              rel="noopener noreferrer"
              className={btnGhost}
            >
              Dados Abertos INPI <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="https://busca.inpi.gov.br/pePI/"
              target="_blank"
              rel="noopener noreferrer"
              className={btnGhost}
            >
              Portal pePI <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="grid gap-3 pt-1 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <div>
            <label htmlFor="inpi-version" className="mb-1 block text-xs text-white/70">
              Data ou versão da base (aparece nos relatórios)
            </label>
            <input
              id="inpi-version"
              className={field}
              value={baseVersion}
              onChange={(e) => setBaseVersion(e.target.value)}
              placeholder="Ex.: 2026-12-13 ou RPI 2867"
            />
          </div>
          <label className={`${btnPrimary} cursor-pointer`}>
            {busy === 'import' ? (
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
            ) : (
              <Upload size={15} aria-hidden="true" />
            )}
            Importar CSV / XML do INPI
            <input
              type="file"
              accept=".csv,.tsv,.txt,.xml"
              className="sr-only"
              disabled={busy !== null}
              onChange={(e) => void handleFileImport(e)}
            />
          </label>
          <button type="button" className={btnGhost} disabled={busy !== null} onClick={() => void handleResearch()}>
            {busy === 'search' ? (
              <Loader2 size={13} className="animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw size={13} aria-hidden="true" />
            )}
            Reanalisar nomes
          </button>
        </div>

        <div className="text-xs text-white/60">
          <span className="font-medium text-white/80">Classes de Nice sugeridas para o segmento:</span>{' '}
          {inferredClasses.map((c) => `NCL ${c.code} (${c.label})`).join(' · ')}
        </div>

        {notice && (
          <p className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
            {notice}
          </p>
        )}
      </div>

      {/* Relatórios por nome */}
      {names.length === 0 ? (
        <div className={`${card} p-6 text-center text-sm text-white/60`}>
          Os relatórios preliminares aparecem assim que os nomes forem gerados.
        </div>
      ) : (
        <ul className="space-y-3">
          {names.map((n) => {
            const report = reportByName.get(n.id);
            const baseLoaded = report?.baseLoaded ?? false;
            const risk = report?.risk ?? null;
            return (
              <li key={n.id} className={`${card} space-y-3 p-4 ${n.approved ? 'ring-1 ring-[#E5484D]/60' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold">
                      {n.name}{' '}
                      {n.approved && (
                        <span className="ml-1 rounded-full bg-[#E5484D]/20 px-2 py-0.5 text-[10px] font-medium text-[#F87171]">
                          Aprovado
                        </span>
                      )}
                    </h3>
                    {report && (
                      <p className="mt-0.5 text-[11px] text-white/50">
                        Classes consultadas: {report.classesSearched.map((c) => `NCL ${c}`).join(', ') || 'Todas'} ·
                        Base: {report.baseVersion} · Consulta: {new Date(report.searchedAt).toLocaleString('pt-BR')}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${riskBadgeClass(risk)}`}>
                      {riskText(risk, baseLoaded)}
                    </span>
                    <button
                      type="button"
                      className={btnGhost}
                      disabled={busy !== null}
                      onClick={() => void handleAnalyzeOne(n.id)}
                    >
                      {busy === `deep-${n.id}` ? (
                        <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles size={12} aria-hidden="true" />
                      )}
                      Analisar (INPI + WIPO + Domínios + IA)
                    </button>
                    <a
                      href={`https://branddb.wipo.int/en/quicksearch/results?by=brandName&v=${encodeURIComponent(n.name)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={btnGhost}
                    >
                      WIPO <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  </div>
                </div>

                {!baseLoaded ? (
                  <p className="flex items-center gap-1.5 text-xs text-white/60">
                    <AlertTriangle size={13} className="text-amber-300" aria-hidden="true" />
                    Importe o arquivo oficial de dados abertos do INPI acima para comparar este nome com processos registrados.
                  </p>
                ) : report && report.matches.length === 0 ? (
                  <p className="text-xs text-white/65">
                    Nenhuma marca semelhante encontrada na base importada ({report.baseVersion}). Isso indica baixo risco
                    preliminar nos dados consultados, mas não garante o registro.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/10 text-white/55">
                        <tr>
                          <th className="py-1.5 pr-3">Marca semelhante</th>
                          <th className="py-1.5 pr-3">Processo</th>
                          <th className="py-1.5 pr-3">Classe</th>
                          <th className="py-1.5 pr-3">Situação</th>
                          <th className="py-1.5 pr-3">Titular</th>
                          <th className="py-1.5">Motivo da similaridade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 text-white/80">
                        {report?.matches.map((m, idx) => (
                          <tr key={`${m.processNumber ?? m.mark}-${idx}`}>
                            <td className="py-1.5 pr-3 font-medium">{m.mark}</td>
                            <td className="py-1.5 pr-3 font-mono text-[11px]">{m.processNumber ?? '—'}</td>
                            <td className="py-1.5 pr-3">
                              {m.niceClasses.length ? m.niceClasses.map((c) => `NCL ${c}`).join(', ') : '—'}
                              {m.sameClass && (
                                <span className="ml-1 rounded bg-red-500/20 px-1 text-[10px] text-red-200">
                                  mesma classe
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 pr-3">{m.status ?? '—'}</td>
                            <td className="py-1.5 pr-3">{m.holder ?? '—'}</td>
                            <td className="py-1.5 text-white/65">{m.reasonText}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {deepReports[n.id] && (
                  <div className="space-y-3 border-t border-white/10 pt-3 text-xs">
                    {/* Fonte: WIPO Internacional */}
                    <div>
                      <p className="font-semibold text-white/85">
                        Fonte internacional: {deepReports[n.id].international.source}
                      </p>
                      {deepReports[n.id].international.status === 'ok' ? (
                        deepReports[n.id].international.matches.length === 0 ? (
                          <p className="mt-1 text-white/60">Nenhuma marca semelhante retornada na consulta internacional.</p>
                        ) : (
                          <ul className="mt-1 space-y-1 text-white/75">
                            {deepReports[n.id].international.matches.slice(0, 6).map((m, idx) => (
                              <li key={idx}>
                                <strong>{m.mark}</strong> ({m.country}) · Proc. {m.processNumber ?? '—'} ·{' '}
                                {m.niceClasses.length ? `NCL ${m.niceClasses.join(', ')}` : 'Sem classe'} · {m.status ?? '—'} ·{' '}
                                {m.holder ?? '—'}
                              </li>
                            ))}
                          </ul>
                        )
                      ) : (
                        <p className="mt-1 text-amber-200/85">{deepReports[n.id].international.message}</p>
                      )}
                    </div>

                    {/* Fonte: Domínios RDAP */}
                    <div>
                      <p className="flex items-center gap-1.5 font-semibold text-white/85">
                        <Globe size={12} aria-hidden="true" /> Domínios (.com.br e .com via RDAP)
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {deepReports[n.id].domains.map((d) => (
                          <span
                            key={d.domain}
                            title={`${d.source}${d.detail ? ` · ${d.detail}` : ''}`}
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                              d.status === 'available'
                                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                                : d.status === 'registered'
                                  ? 'border-red-400/35 bg-red-500/15 text-red-200'
                                  : 'border-white/15 bg-white/10 text-white/70'
                            }`}
                          >
                            {d.domain} ·{' '}
                            {d.status === 'available'
                              ? 'Disponível'
                              : d.status === 'registered'
                                ? 'Registrado'
                                : 'Sem resposta'}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Análise de IA sobre os resultados reais */}
                    <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                      <p className="font-semibold text-white/90">Análise inteligente (IA baseada nos dados reais)</p>
                      <p className="mt-1 text-white/80">{deepReports[n.id].aiAnalysis.summary}</p>
                      {deepReports[n.id].aiAnalysis.conflictHighlights.length > 0 && (
                        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-white/70">
                          {deepReports[n.id].aiAnalysis.conflictHighlights.map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                        </ul>
                      )}
                      {deepReports[n.id].aiAnalysis.segmentNotes && (
                        <p className="mt-1.5 text-white/65">{deepReports[n.id].aiAnalysis.segmentNotes}</p>
                      )}
                      {deepReports[n.id].aiAnalysis.recommendations.length > 0 && (
                        <p className="mt-1.5 text-white/75">
                          <strong>Recomendações:</strong> {deepReports[n.id].aiAnalysis.recommendations.join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
