import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { AlertCircle, Check, Download, Loader2, Aperture, SquarePen } from 'lucide-react';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import {
  LOGO_VECTORIZATION_DISCLAIMER,
  buildLogoSystemDerivations,
  type LogoDerivationAsset,
} from '@/lib/branding/logo-workflow';
import type { LogoPhaseAConceptResult } from '@/lib/branding/logo-workflow.server';
import {
  runLogoExplorationPhaseAFn,
  runLogoRefinementPhaseBFn,
} from '@/lib/branding/branding-studio.functions';
import { TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE } from '@/lib/branding/branding-entitlements';
import { authorizeBrandingDownloadFn } from '@/lib/branding/branding-entitlements.functions';
import { GenerationCacheBadge } from './generation-cost-banner';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5484D] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#d13b40] disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10 disabled:opacity-50';

function downloadSvg(svg: string, fileName: string) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function LogoTwoPhasePanel({
  projectId,
  dna,
}: {
  projectId: string;
  dna: BrandDNA;
}) {
  const runPhaseA = useServerFn(runLogoExplorationPhaseAFn);
  const runPhaseB = useServerFn(runLogoRefinementPhaseBFn);
  const authorizeDownload = useServerFn(authorizeBrandingDownloadFn);

  const [count, setCount] = useState(4);
  const [desiredRaw, setDesiredRaw] = useState('');
  const [forbiddenRaw, setForbiddenRaw] = useState('');
  const [extraInstruction, setExtraInstruction] = useState('');

  const [concepts, setConcepts] = useState<LogoPhaseAConceptResult[]>([]);
  const [selectedConcept, setSelectedConcept] = useState<LogoPhaseAConceptResult | null>(null);
  const [derivations, setDerivations] = useState<LogoDerivationAsset[]>(() =>
    buildLogoSystemDerivations({ dna }),
  );
  const [costInfo, setCostInfo] = useState<{ spent: number; saved: number } | null>(null);
  const [busyPhase, setBusyPhase] = useState<'A' | 'B' | null>(null);
  const [error, setError] = useState('');

  const handleAuthorizedDerivationDownload = async (svg: string, fileName: string, key: string) => {
    setError('');
    try {
      const auth = await authorizeDownload({
        data: { projectId, assetType: 'logo_svg', assetId: key, filename: fileName },
      });
      if (!auth.allowed) {
        setError(auth.message || TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE);
        return;
      }
      downloadSvg(svg, fileName);
    } catch {
      setError(TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE);
    }
  };

  const handlePhaseA = async () => {
    setBusyPhase('A');
    setError('');
    try {
      const res = await runPhaseA({
        data: {
          projectId,
          count,
          desiredElements: desiredRaw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          forbiddenElements: forbiddenRaw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        },
      });
      setConcepts(res.concepts);
      setSelectedConcept(res.concepts[0] ?? null);
      setCostInfo({ spent: res.totalEstimatedCostUsd, saved: res.totalSavedCostUsd });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao executar Fase A de exploração.');
    } finally {
      setBusyPhase(null);
    }
  };

  const handlePhaseB = async () => {
    if (!selectedConcept) return;
    setBusyPhase('B');
    setError('');
    try {
      const res = await runPhaseB({
        data: {
          projectId,
          approvedConceptNumber: selectedConcept.conceptNumber,
          approvedConceptImageUrl: selectedConcept.imageUrl ?? undefined,
          extraInstruction: extraInstruction.trim() || undefined,
        },
      });
      setDerivations(res.derivations);
      setCostInfo((prev) => ({
        spent: Number(((prev?.spent ?? 0) + res.estimatedCostUsd).toFixed(4)),
        saved: Number(((prev?.saved ?? 0) + res.savedCostUsd).toFixed(4)),
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao refinar o símbolo na Fase B.');
    } finally {
      setBusyPhase(null);
    }
  };

  const slug = (dna.brandName || dna.name).toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return (
    <div className="space-y-4">
      {/* Phase A: Symbol Exploration */}
      <div className={`${card} space-y-4 p-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E5484D]">
              Fase A · Exploração de Símbolo (4 a 8 conceitos sem texto)
            </p>
            <p className="mt-0.5 text-xs text-white/65">
              Prioriza silhueta original, leitura em tamanho pequeno e aplicação em preto e branco. A tipografia final é
              aplicada separadamente na Fase B.
            </p>
          </div>
          {costInfo && (
            <span className="rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[11px] text-white/75">
              Custo est.: US$ {costInfo.spent.toFixed(3)} · Economizado: US$ {costInfo.saved.toFixed(3)}
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <label className="space-y-1 text-xs">
            <span className="text-white/65">Quantidade de conceitos</span>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
            >
              {[4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n} conceitos distintos
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-white/65">Elementos desejados (opcional)</span>
            <input
              value={desiredRaw}
              onChange={(e) => setDesiredRaw(e.target.value)}
              placeholder="Ex.: folha, arco, prisma"
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-white/65">Elementos proibidos (opcional)</span>
            <input
              value={forbiddenRaw}
              onChange={(e) => setForbiddenRaw(e.target.value)}
              placeholder="Ex.: coroa, coração, 3D"
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              disabled={busyPhase !== null}
              onClick={() => void handlePhaseA()}
              className={`${btnPrimary} w-full`}
            >
              {busyPhase === 'A' ? <Loader2 size={14} className="animate-spin" /> : <Aperture size={14} />}
              Explorar {count} símbolos
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200">
            {error}
          </p>
        )}

        {concepts.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {concepts.map((c) => {
              const chosen = selectedConcept?.conceptNumber === c.conceptNumber;
              return (
                <button
                  key={c.conceptNumber}
                  type="button"
                  onClick={() => setSelectedConcept(c)}
                  className={`flex flex-col gap-2 rounded-xl border p-3 text-left transition ${
                    chosen
                      ? 'border-[#E5484D] bg-[#E5484D]/15'
                      : 'border-white/10 bg-black/25 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-white">#{c.conceptNumber} · {c.title}</span>
                    {chosen && <Check size={13} className="text-[#E5484D]" />}
                  </div>
                  {c.imageUrl ? (
                    <img
                      src={c.imageUrl}
                      alt={c.title}
                      className="h-32 w-full rounded-lg border border-white/10 bg-white/5 object-contain"
                    />
                  ) : (
                    <div className="flex h-32 items-center justify-center rounded-lg border border-white/10 bg-black/40 p-2 text-center text-[11px] text-white/50">
                      {c.error || 'Sem preview de imagem'}
                    </div>
                  )}
                  <GenerationCacheBadge state={c.cacheState} />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Phase B: Refinement & 11 Derivations */}
      <div className={`${card} space-y-4 p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Fase B · Refinamento & Sistema com 11 Derivações
            </p>
            <p className="mt-0.5 text-xs text-white/65">
              Refina apenas o conceito aprovado preservando silhueta e paleta, e aplica a tipografia separadamente nas
              11 versões de uso da marca.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={extraInstruction}
              onChange={(e) => setExtraInstruction(e.target.value)}
              placeholder="Ajuste opcional de refinamento..."
              className="w-56 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-white"
            />
            <button
              type="button"
              disabled={!selectedConcept || busyPhase !== null}
              onClick={() => void handlePhaseB()}
              className={btnPrimary}
            >
              {busyPhase === 'B' ? <Loader2 size={14} className="animate-spin" /> : <SquarePen size={14} />}
              Refinar conceito #{selectedConcept?.conceptNumber ?? '—'}
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100">
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <p>{LOGO_VECTORIZATION_DISCLAIMER}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {derivations.map((d) => (
            <div key={d.key} className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/25 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">{d.label}</p>
                <button
                  type="button"
                  className={btnGhost}
                  onClick={() => void handleAuthorizedDerivationDownload(d.svg, `${slug}-${d.key}.svg`, d.key)}
                >
                  <Download size={11} /> Baixar SVG
                </button>
              </div>
              <div
                onContextMenu={(e) => e.preventDefault()}
                className={`flex h-28 items-center justify-center overflow-hidden rounded-lg border border-white/10 p-2 select-none ${
                  d.recommendedBg === 'dark' ? 'bg-[#111114]' : 'bg-[#F6F3EC]'
                }`}
                dangerouslySetInnerHTML={{ __html: d.svg }}
              />
              <p className="text-[11px] text-white/55">{d.description}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
