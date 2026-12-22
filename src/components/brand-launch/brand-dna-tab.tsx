import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Check, Copy, History, Loader2, RefreshCw, RotateCcw, Fingerprint } from 'lucide-react';
import {
  toStructuredBrandDnaJson,
  type BrandDNA,
  type BrandDnaVersionRecord,
} from '@/lib/brand-launch/brand-dna';
import type { BrandNameOption, BrandRun } from '@/lib/brand-launch/domain';
import {
  generateBrandDnaFn,
  restoreBrandDnaVersionFn,
} from '@/lib/brand-launch/brand-launch.functions';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5484D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#d13b40] disabled:cursor-not-allowed disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/10 disabled:opacity-50';

const ROLE_LABEL: Record<string, string> = {
  primary: 'Primária',
  secondary: 'Secundária',
  accent: 'Destaque',
  neutral: 'Neutra',
};

export function BrandDnaTab({
  run,
  approvedName,
  dna,
  versions = [],
  refresh,
  onError,
}: {
  run: BrandRun;
  approvedName: BrandNameOption | undefined;
  dna: BrandDNA | null;
  versions?: BrandDnaVersionRecord[];
  refresh: () => Promise<void>;
  onError: (m: string) => void;
}) {
  const gen = useServerFn(generateBrandDnaFn);
  const restore = useServerFn(restoreBrandDnaVersionFn);
  const [busy, setBusy] = useState(false);
  const [restoringVersion, setRestoringVersion] = useState<number | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const handleGenerate = async () => {
    setBusy(true);
    onError('');
    try {
      await gen({ data: { id: run.id } });
      await refresh();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao gerar o DNA da marca.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (version: number) => {
    setRestoringVersion(version);
    onError('');
    try {
      await restore({ data: { id: run.id, version } });
      await refresh();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao restaurar versão do Brand DNA.');
    } finally {
      setRestoringVersion(null);
    }
  };

  const handleCopyJson = async () => {
    if (!dna) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(toStructuredBrandDnaJson(dna), null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      onError('Não foi possível copiar o JSON do Brand DNA.');
    }
  };

  if (!approvedName) {
    return (
      <div className={`${card} p-8 text-center`}>
        <Fingerprint className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
        <h2 className="text-base font-semibold">Aprove um nome primeiro</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
          Vá até a aba <strong>Nomes</strong>, escolha o nome da sua marca e clique em “Aprovar este nome”. Depois
          disso, geramos o Brand DNA completo para guiar logo, mockups, artes sociais e site.
        </p>
      </div>
    );
  }

  if (!dna) {
    return (
      <div className={`${card} p-8 text-center`}>
        <Fingerprint className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
        <h2 className="text-lg font-semibold">Pronto para criar o DNA da marca {approvedName.name}</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
          Vamos estruturar posicionamento, valores, palavras-chave, tom de voz, arquétipo, slogan, manifesto, paleta,
          tipografia e regras de uso para reutilizar em todas as criações futuras.
        </p>
        <button type="button" className={`${btnPrimary} mt-5`} disabled={busy} onClick={() => void handleGenerate()}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Fingerprint size={16} aria-hidden="true" />}
          Gerar DNA da marca
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div>
          <p className="text-xs text-white/55">
            Brand DNA · versão v{dna.version}
            {dna.restoredFromVersion ? ` (restaurado de v${dna.restoredFromVersion})` : ''}
          </p>
          <h2 className="text-xl font-semibold">
            {dna.brandName || dna.name} <span className="text-sm font-normal text-white/60">· {dna.segment || dna.category}</span>
          </h2>
          {dna.slogan && <p className="mt-0.5 text-sm italic text-white/80">“{dna.slogan}”</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={() => void handleCopyJson()}>
            {copiedJson ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
            {copiedJson ? 'JSON copiado' : 'Copiar JSON'}
          </button>
          <button type="button" className={btnGhost} disabled={busy} onClick={() => void handleGenerate()}>
            {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={13} aria-hidden="true" />}
            Nova versão
          </button>
        </div>
      </div>

      {/* Estratégia */}
      <div className="grid gap-3 md:grid-cols-2">
        <Block title="Descrição" text={dna.description} />
        <Block title="Público-alvo" text={dna.audience} />
        <Block title="Posicionamento" text={dna.positioning} />
        <Block title="Proposta de valor" text={dna.valueProposition} />
      </div>

      {/* Valores & Palavras-chave */}
      {((dna.values && dna.values.length > 0) || (dna.keywords && dna.keywords.length > 0)) && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className={`${card} p-4`}>
            <p className="text-xs font-medium text-white/55">Valores da marca</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(dna.values ?? []).map((val) => (
                <span key={val} className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-xs">
                  {val}
                </span>
              ))}
            </div>
          </div>
          <div className={`${card} p-4`}>
            <p className="text-xs font-medium text-white/55">Palavras-chave estratégicas</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(dna.keywords ?? []).map((kw) => (
                <span key={kw} className="rounded-full border border-sky-400/25 bg-sky-500/15 px-2.5 py-0.5 text-xs text-sky-200">
                  {kw}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Manifesto */}
      {dna.shortManifesto && (
        <div className={`${card} p-4`}>
          <p className="text-xs font-medium text-white/55">Manifesto curto</p>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-white/90">{dna.shortManifesto}</p>
        </div>
      )}

      {/* Personalidade e voz */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className={`${card} space-y-2 p-4`}>
          <p className="text-xs font-medium text-white/55">Arquétipo e personalidade</p>
          <p className="text-sm font-semibold">{dna.archetype}</p>
          <div className="flex flex-wrap gap-1.5">
            {dna.personality.map((p) => (
              <span key={p} className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs">
                {p}
              </span>
            ))}
          </div>
          <p className="pt-1 text-xs text-white/75">
            <strong className="text-white/90">Tom de voz:</strong> {dna.toneOfVoice}
          </p>
        </div>

        <div className={`${card} space-y-3 p-4`}>
          <div>
            <p className="text-xs font-medium text-white/55">Palavras que a marca deve usar</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {dna.wordsToUse.map((w) => (
                <span key={w} className="rounded-full border border-emerald-400/25 bg-emerald-500/15 px-2.5 py-0.5 text-xs text-emerald-200">
                  {w}
                </span>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-medium text-white/55">Palavras que a marca deve evitar</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {dna.wordsToAvoid.map((w) => (
                <span key={w} className="rounded-full border border-red-400/25 bg-red-500/15 px-2.5 py-0.5 text-xs text-red-200">
                  {w}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Paleta e Tipografia */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className={`${card} p-4`}>
          <p className="mb-3 text-xs font-medium text-white/55">Paleta de cores</p>
          <div className="grid grid-cols-2 gap-2.5">
            {dna.colorPalette.map((c) => (
              <div key={`${c.role}-${c.hex}`} className="flex items-center gap-2.5 rounded-xl bg-black/25 p-2">
                <span
                  className="h-9 w-9 shrink-0 rounded-lg border border-white/15"
                  style={{ backgroundColor: c.hex }}
                  aria-hidden="true"
                />
                <div className="min-w-0 text-xs">
                  <p className="truncate font-semibold">{c.name}</p>
                  <p className="font-mono text-[11px] text-white/65">{c.hex}</p>
                  <p className="text-[10px] text-white/45">{ROLE_LABEL[c.role] ?? c.role}</p>
                </div>
              </div>
            ))}
          </div>
          {dna.colors?.forbidden && dna.colors.forbidden.length > 0 && (
            <p className="mt-2.5 text-[11px] text-red-200/80">
              Cores proibidas: {dna.colors.forbidden.join(', ')}
            </p>
          )}
        </div>

        <div className={`${card} space-y-2 p-4`}>
          <p className="text-xs font-medium text-white/55">Tipografia</p>
          <p className="text-sm">
            <span className="text-white/60">Títulos:</span> <strong>{dna.typography.heading || dna.typography.headings}</strong>
          </p>
          <p className="text-sm">
            <span className="text-white/60">Textos:</span> <strong>{dna.typography.body}</strong>
          </p>
          {dna.typography.accent && (
            <p className="text-sm">
              <span className="text-white/60">Destaque:</span> <strong>{dna.typography.accent}</strong>
            </p>
          )}
          <p className="text-xs text-white/65">{dna.typography.notes}</p>
        </div>
      </div>

      {/* Direção visual & Regras de Social/Logo */}
      <div className="grid gap-3 md:grid-cols-2">
        <Block title="Direção visual" text={dna.visualDirection} />
        <Block title="Direção de logo" text={dna.logoDirection} />
        <Block title="Estilo de fotografia" text={dna.photographyStyle} />
        <Block title="Estilo de ilustração" text={dna.illustrationStyle} />
      </div>

      {/* Regras de uso */}
      {dna.usageRules.length > 0 && (
        <div className={`${card} p-4`}>
          <p className="mb-2 text-xs font-medium text-white/55">Regras de uso da marca</p>
          <ul className="list-disc space-y-1 pl-5 text-xs text-white/80">
            {dna.usageRules.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Histórico de versões */}
      {versions.length > 1 && (
        <div className={`${card} p-4`}>
          <div className="mb-2.5 flex items-center gap-2">
            <History size={14} className="text-white/65" aria-hidden="true" />
            <p className="text-xs font-medium text-white/65">Histórico de versões do Brand DNA ({versions.length})</p>
          </div>
          <ul className="space-y-2">
            {versions.map((v) => {
              const isCurrent = v.version === dna.version;
              return (
                <li
                  key={v.version}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/25 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">v{v.version}</span>
                    {isCurrent && (
                      <span className="ml-2 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-200">
                        Ativa
                      </span>
                    )}
                    {v.changeSummary && <span className="ml-2 text-white/65">· {v.changeSummary}</span>}
                  </div>
                  {!isCurrent && (
                    <button
                      type="button"
                      className={btnGhost}
                      disabled={restoringVersion !== null}
                      onClick={() => void handleRestore(v.version)}
                    >
                      {restoringVersion === v.version ? (
                        <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <RotateCcw size={12} aria-hidden="true" />
                      )}
                      Restaurar v{v.version}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function Block({ title, text }: { title: string; text: string }) {
  return (
    <div className={`${card} p-4`}>
      <p className="text-xs font-medium text-white/55">{title}</p>
      <p className="mt-1 text-sm text-white/85">{text || '—'}</p>
    </div>
  );
}
