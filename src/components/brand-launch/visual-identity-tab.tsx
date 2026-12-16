import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Check, Copy, Download, Loader2, Palette, RefreshCw, Sparkles } from 'lucide-react';
import type { BrandColorSwatch, BrandDNA } from '@/lib/brand-launch/brand-dna';
import type { BrandRun } from '@/lib/brand-launch/domain';
import {
  SYMBOL_STYLES,
  SYMBOL_STYLE_LABELS,
  contrastInk,
  type LogoVariant,
  type LogoVariantKey,
  type SymbolStyle,
  type VisualIdentity,
} from '@/lib/brand-launch/visual-identity';
import { generateVisualIdentityFn } from '@/lib/brand-launch/brand-launch.functions';
import { LogoStudioPanel } from './logo-studio-panel';
import { LogoTwoPhasePanel } from './logo-two-phase-panel';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5484D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#d13b40] disabled:cursor-not-allowed disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/10 disabled:opacity-50';

const LOGO_ORDER: LogoVariantKey[] = ['primary', 'secondary', 'icon', 'horizontal', 'vertical', 'monochrome'];

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function slugify(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'marca'
  );
}

function triggerDownload(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function downloadSvg(brandName: string, variant: LogoVariant) {
  const blob = new Blob([variant.svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${slugify(brandName)}-logo-${variant.key}.svg`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadPng(brandName: string, variant: LogoVariant, scale = 3): Promise<void> {
  const img = new Image();
  const dataUri = svgToDataUri(variant.svg);
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Não foi possível renderizar o PNG.'));
    img.src = dataUri;
  });
  const canvas = document.createElement('canvas');
  canvas.width = variant.width * scale;
  canvas.height = variant.height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível neste navegador.');
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, variant.width, variant.height);
  const pngUrl = canvas.toDataURL('image/png');
  triggerDownload(pngUrl, `${slugify(brandName)}-logo-${variant.key}.png`);
}

export function VisualIdentityTab({
  run,
  dna,
  identity,
  refresh,
  onError,
}: {
  run: BrandRun;
  dna: BrandDNA | null;
  identity: VisualIdentity | null;
  refresh: () => Promise<void>;
  onError: (m: string) => void;
}) {
  const gen = useServerFn(generateVisualIdentityFn);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const runGenerate = async (opts: { symbolStyle?: SymbolStyle; cycleStyle?: boolean } = {}) => {
    setBusy(true);
    onError('');
    try {
      await gen({ data: { id: run.id, ...opts } });
      await refresh();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao gerar identidade visual.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      setTimeout(() => setCopiedHex((c) => (c === hex ? null : c)), 1500);
    } catch {
      // Clipboard may be unavailable in non-HTTPS contexts
    }
  };

  if (!dna) {
    return (
      <div className={`${card} p-8 text-center`}>
        <Palette className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
        <h2 className="text-base font-semibold">Gere o Brand DNA primeiro</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
          A identidade visual usa o nome aprovado, a paleta, a tipografia e o arquétipo do Brand DNA para criar logos
          vetoriais em SVG sem letras deformadas.
        </p>
      </div>
    );
  }

  if (!identity) {
    return (
      <div className={`${card} p-8 text-center`}>
        <Palette className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
        <h2 className="text-lg font-semibold">Criar identidade visual de {dna.name}</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
          Geramos 6 versões vetoriais da logo (principal, secundária, ícone, horizontal, vertical e monocromática),
          paleta principal e secundária, tipografia e exemplos de aplicação, tudo exportável em SVG e PNG.
        </p>
        <button type="button" className={`${btnPrimary} mt-5`} disabled={busy} onClick={() => void runGenerate()}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
          Gerar identidade visual
        </button>
      </div>
    );
  }

  const primaryHex = identity.primaryPalette[0]?.hex ?? '#18181B';
  const accentHex = identity.primaryPalette[2]?.hex ?? '#E5484D';
  const inkOnPrimary = contrastInk(primaryHex);

  return (
    <div className="space-y-5">
      {/* Cabeçalho + seletor de estilo */}
      <div className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div>
          <p className="text-xs text-white/55">
            Identidade Visual · v{identity.version} · Vetorial SVG (sem texto deformado por IA)
          </p>
          <h2 className="text-lg font-semibold">
            {identity.brandName} · {SYMBOL_STYLE_LABELS[identity.symbolStyle]}
          </h2>
        </div>
        <button
          type="button"
          className={btnGhost}
          disabled={busy}
          onClick={() => void runGenerate({ cycleStyle: true })}
        >
          {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={13} aria-hidden="true" />}
          Testar outro símbolo
        </button>
      </div>

      {/* Estúdio de Logotipos Nano Banana Iterativo + Propagação Viva */}
      <LogoStudioPanel
        projectId={run.projectId}
        brandDna={dna}
        visualIdentity={identity}
        onIdentityUpdated={() => void refresh()}
        onBrandSystemPropagated={() => void refresh()}
      />

      {/* Fluxo guiado em 2 fases: Fase A (4-8 símbolos sem texto) → Fase B (refinamento + 11 derivações) */}
      <LogoTwoPhasePanel projectId={run.projectId} dna={dna} />

      {/* Chips de estilo */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-white/55">Estilo do símbolo:</span>
        {SYMBOL_STYLES.map((style) => {
          const active = identity.symbolStyle === style;
          return (
            <button
              key={style}
              type="button"
              disabled={busy}
              aria-pressed={active}
              onClick={() => void runGenerate({ symbolStyle: style })}
              className={`rounded-full border px-3 py-1 text-xs transition ${
                active
                  ? 'border-[#E5484D] bg-[#E5484D]/20 font-medium text-white'
                  : 'border-white/15 text-white/70 hover:bg-white/10'
              }`}
            >
              {SYMBOL_STYLE_LABELS[style]}
            </button>
          );
        })}
      </div>

      {/* 6 versões da logo */}
      <div>
        <h3 className="mb-3 text-sm font-semibold">Logotipos vetoriais (SVG e PNG)</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {LOGO_ORDER.map((key) => {
            const v = identity.logos[key];
            const isLightCanvas = v.recommendedBg === 'light';
            return (
              <div key={key} className={`${card} flex flex-col gap-3 p-4`}>
                <div
                  className={`flex h-40 items-center justify-center rounded-xl border border-white/10 p-4 ${
                    isLightCanvas ? 'bg-white' : 'bg-[#0F0F12]'
                  }`}
                >
                  <img
                    src={svgToDataUri(v.svg)}
                    alt={`${v.label} — ${identity.brandName}`}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{v.label}</p>
                    <p className="text-xs text-white/55">{v.description}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => downloadSvg(identity.brandName, v)}
                    >
                      <Download size={12} aria-hidden="true" /> SVG
                    </button>
                    <button
                      type="button"
                      className={btnGhost}
                      disabled={exporting === key}
                      onClick={async () => {
                        setExporting(key);
                        try {
                          await downloadPng(identity.brandName, v);
                        } catch (e) {
                          onError(e instanceof Error ? e.message : 'Erro ao exportar PNG.');
                        } finally {
                          setExporting(null);
                        }
                      }}
                    >
                      {exporting === key ? (
                        <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Download size={12} aria-hidden="true" />
                      )}{' '}
                      PNG
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Paletas */}
      <div className="grid gap-3 md:grid-cols-2">
        <PaletteCard title="Paleta principal" swatches={identity.primaryPalette} copiedHex={copiedHex} onCopy={handleCopyHex} />
        <PaletteCard title="Paleta secundária (apoio e superfícies)" swatches={identity.secondaryPalette} copiedHex={copiedHex} onCopy={handleCopyHex} />
      </div>

      {/* Tipografia */}
      <div className={`${card} space-y-3 p-4`}>
        <h3 className="text-sm font-semibold">Tipografia</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl bg-black/25 p-4">
            <p className="text-[11px] uppercase tracking-wider text-white/50">Tipografia de títulos</p>
            <p className="mt-1 text-2xl font-bold">{identity.typography.headings}</p>
            <p className="mt-1 text-sm text-white/75">{dna.name} — {dna.slogan || dna.category}</p>
          </div>
          <div className="rounded-xl bg-black/25 p-4">
            <p className="text-[11px] uppercase tracking-wider text-white/50">Tipografia de textos</p>
            <p className="mt-1 text-lg font-semibold">{identity.typography.body}</p>
            <p className="mt-1 text-xs leading-relaxed text-white/70">{dna.description.slice(0, 160)}</p>
          </div>
        </div>
        <p className="text-xs text-white/55">{identity.typography.notes}</p>
      </div>

      {/* Exemplos de aplicação */}
      <div className={`${card} space-y-3 p-4`}>
        <h3 className="text-sm font-semibold">Exemplos de aplicação</h3>
        <div className="grid gap-3 md:grid-cols-3">
          {/* Header web */}
          <div className="overflow-hidden rounded-xl border border-white/10 bg-white text-[#111113]">
            <div className="flex items-center justify-between border-b border-black/10 px-3 py-2">
              <img src={svgToDataUri(identity.logos.horizontal.svg)} alt="" className="h-6 w-auto" />
              <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: accentHex, color: contrastInk(accentHex) }}>
                Começar
              </span>
            </div>
            <div className="p-3">
              <p className="text-xs font-bold">{dna.slogan || dna.name}</p>
              <p className="mt-1 line-clamp-2 text-[10px] text-black/60">{dna.valueProposition || dna.description}</p>
            </div>
          </div>

          {/* Cartão / assinatura */}
          <div
            className="flex flex-col justify-between rounded-xl border border-white/10 p-4"
            style={{ backgroundColor: primaryHex, color: inkOnPrimary }}
          >
            <img src={svgToDataUri(identity.logos.icon.svg)} alt="" className="h-9 w-9" />
            <div className="mt-4">
              <p className="text-sm font-bold">{dna.name}</p>
              <p className="text-[11px] opacity-75">{dna.category}</p>
              <div className="mt-2 h-0.5 w-10 rounded" style={{ backgroundColor: accentHex }} />
            </div>
          </div>

          {/* Avatar social */}
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 p-4">
            <img src={svgToDataUri(identity.logos.icon.svg)} alt="" className="h-14 w-14 shrink-0 rounded-full border border-white/15" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">@{slugify(dna.name)}</p>
              <p className="line-clamp-2 text-[11px] text-white/60">{dna.slogan || dna.positioning}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PaletteCard({
  title,
  swatches,
  copiedHex,
  onCopy,
}: {
  title: string;
  swatches: BrandColorSwatch[];
  copiedHex: string | null;
  onCopy: (hex: string) => void;
}) {
  return (
    <div className={`${card} p-4`}>
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <div className="grid grid-cols-2 gap-2.5">
        {swatches.map((s) => (
          <button
            key={`${s.name}-${s.hex}`}
            type="button"
            onClick={() => onCopy(s.hex)}
            className="flex items-center gap-2.5 rounded-xl bg-black/25 p-2 text-left transition hover:bg-black/40"
            title={`Copiar ${s.hex}`}
          >
            <span
              className="h-9 w-9 shrink-0 rounded-lg border border-white/15"
              style={{ backgroundColor: s.hex }}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 text-xs">
              <p className="truncate font-semibold">{s.name}</p>
              <p className="flex items-center gap-1 font-mono text-[11px] text-white/65">
                {s.hex}
                {copiedHex === s.hex ? (
                  <Check size={11} className="text-emerald-300" aria-hidden="true" />
                ) : (
                  <Copy size={10} className="opacity-50" aria-hidden="true" />
                )}
              </p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
