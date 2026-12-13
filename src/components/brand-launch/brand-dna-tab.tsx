import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Loader2, RefreshCw, Sparkles } from 'lucide-react';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import type { BrandNameOption, BrandRun } from '@/lib/brand-launch/domain';
import { generateBrandDnaFn } from '@/lib/brand-launch/brand-launch.functions';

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
  refresh,
  onError,
}: {
  run: BrandRun;
  approvedName: BrandNameOption | undefined;
  dna: BrandDNA | null;
  refresh: () => Promise<void>;
  onError: (m: string) => void;
}) {
  const gen = useServerFn(generateBrandDnaFn);
  const [busy, setBusy] = useState(false);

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

  if (!approvedName) {
    return (
      <div className={`${card} p-8 text-center`}>
        <Sparkles className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
        <h2 className="text-base font-semibold">Aprove um nome primeiro</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
          Vá até a aba <strong>Nomes</strong>, escolha o nome da sua marca e clique em “Aprovar este nome”. Depois
          disso, geramos o Brand DNA completo para guiar logo, mockups e site.
        </p>
      </div>
    );
  }

  if (!dna) {
    return (
      <div className={`${card} p-8 text-center`}>
        <Sparkles className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
        <h2 className="text-lg font-semibold">Pronto para criar o DNA da marca {approvedName.name}</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
          Vamos estruturar posicionamento, tom de voz, arquétipo, slogan, manifesto, paleta, tipografia e regras de uso
          para reutilizar na identidade visual, mockups e site.
        </p>
        <button type="button" className={`${btnPrimary} mt-5`} disabled={busy} onClick={() => void handleGenerate()}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
          Gerar DNA da marca
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div>
          <p className="text-xs text-white/55">Brand DNA · versão {dna.version}</p>
          <h2 className="text-xl font-semibold">
            {dna.name} <span className="text-sm font-normal text-white/60">· {dna.category}</span>
          </h2>
          {dna.slogan && <p className="mt-0.5 text-sm italic text-white/80">“{dna.slogan}”</p>}
        </div>
        <button type="button" className={btnGhost} disabled={busy} onClick={() => void handleGenerate()}>
          {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={13} aria-hidden="true" />}
          Regenerar DNA
        </button>
      </div>

      {/* Estratégia */}
      <div className="grid gap-3 md:grid-cols-2">
        <Block title="Descrição" text={dna.description} />
        <Block title="Público-alvo" text={dna.audience} />
        <Block title="Posicionamento" text={dna.positioning} />
        <Block title="Proposta de valor" text={dna.valueProposition} />
      </div>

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
        </div>

        <div className={`${card} space-y-2 p-4`}>
          <p className="text-xs font-medium text-white/55">Tipografia</p>
          <p className="text-sm">
            <span className="text-white/60">Títulos:</span> <strong>{dna.typography.headings}</strong>
          </p>
          <p className="text-sm">
            <span className="text-white/60">Textos:</span> <strong>{dna.typography.body}</strong>
          </p>
          <p className="text-xs text-white/65">{dna.typography.notes}</p>
        </div>
      </div>

      {/* Direção visual */}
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
