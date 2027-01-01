import { useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  Download,
  History,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  Palette,
  RefreshCw,
  Send,
  Aperture,
  SquarePen,
  X,
} from 'lucide-react';
import {
  generateLogoProposalsFn,
  propagateBrandSystemFn,
  refineLogoFn,
  selectLogoProposalFn,
} from '@/lib/brand-launch/brand-launch.functions';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import type { BrandMockup } from '@/lib/brand-launch/mockups';
import type { LogoProposal, VisualIdentity } from '@/lib/brand-launch/visual-identity';
import type { WebsiteProject } from '@/lib/brand-launch/website';
import {
  MAX_IMAGE_VARIATIONS,
  TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE,
  VARIATION_LIMIT_REACHED_MESSAGE,
  getBrandingVariationStatus,
  type BrandingEntitlementState,
} from '@/lib/branding/branding-entitlements';
import { authorizeBrandingDownloadFn } from '@/lib/branding/branding-entitlements.functions';

type Props = {
  projectId: string;
  brandDna: BrandDNA;
  visualIdentity: VisualIdentity;
  entitlement?: BrandingEntitlementState | null;
  onEntitlementUpdated?: (next: BrandingEntitlementState) => void;
  onRequestAuthorizedDownload?: (input: {
    projectId?: string;
    assetType: 'logo_svg' | 'logo_png' | 'social_art' | 'canvas_export' | 'website_html' | 'brand_kit_zip';
    assetId?: string;
    filename?: string;
    onAuthorized: () => void | Promise<void>;
  }) => Promise<{ allowed: boolean; message: string | null }>;
  onIdentityUpdated: (identity: VisualIdentity) => void;
  onBrandSystemPropagated?: (payload: {
    brandDna: BrandDNA;
    visualIdentity: VisualIdentity;
    mockups: BrandMockup[];
    website: WebsiteProject | null;
  }) => void;
};

const QUICK_REFINEMENTS = [
  'Deixe esse logo mais sofisticado, minimalista e com aparência de marca de luxo',
  'Simplifique o símbolo para um monograma geométrico puro e atemporal',
  'Deixe a tipografia mais marcante, moderna e com excelente leitura em tamanhos pequenos',
  'Crie uma versão editorial contemporânea com acabamento fosco de alto padrão',
];

const FONT_PAIRS = [
  { label: 'Editorial Luxo', headings: 'Cormorant Garamond', body: 'Inter' },
  { label: 'Suíço Minimal', headings: 'Space Grotesk', body: 'Inter' },
  { label: 'Moderno Premium', headings: 'Plus Jakarta Sans', body: 'Inter' },
  { label: 'Clássico Autoral', headings: 'Playfair Display', body: 'DM Sans' },
];

function readSavedReferenceSummary(projectId: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(`clauthor:branding:ref-summary:${projectId}`) || '';
  } catch {
    return '';
  }
}

/**
 * Interactive Nano Banana Logo Studio + Live Brand System Propagator.
 * Supports 3 original conceptual proposals, iterative image-to-image text refinements,
 * user-uploaded visual references, full version history, 2-variation limit, and subscription-gated download.
 */
export function LogoStudioPanel({
  projectId,
  brandDna,
  visualIdentity,
  entitlement,
  onEntitlementUpdated,
  onRequestAuthorizedDownload,
  onIdentityUpdated,
  onBrandSystemPropagated,
}: Props) {
  const runProposals = useServerFn(generateLogoProposalsFn);
  const runRefine = useServerFn(refineLogoFn);
  const runSelect = useServerFn(selectLogoProposalFn);
  const runPropagate = useServerFn(propagateBrandSystemFn);
  const authorizeDownload = useServerFn(authorizeBrandingDownloadFn);

  const [instruction, setInstruction] = useState('');
  const [referencePreview, setReferencePreview] = useState<string | null>(null);
  const [busyMode, setBusyMode] = useState<'proposals' | 'refine' | 'select' | 'propagate' | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [showSystemSync, setShowSystemSync] = useState(false);
  const [localVariations, setLocalVariations] = useState(0);
  const inFlightRef = useRef(false);

  const [primaryHex, setPrimaryHex] = useState(brandDna.colorPalette[0]?.hex || '#111113');
  const [secondaryHex, setSecondaryHex] = useState(brandDna.colorPalette[1]?.hex || '#F5F5F7');
  const [accentHex, setAccentHex] = useState(brandDna.colorPalette[2]?.hex || '#6366F1');
  const [headingsFont, setHeadingsFont] = useState(brandDna.typography.headings || 'Space Grotesk');
  const [bodyFont, setBodyFont] = useState(brandDna.typography.body || 'Inter');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const refineInputRef=useRef<HTMLInputElement>(null);

  const proposals: LogoProposal[] = visualIdentity.logoProposals ?? [];
  const history: LogoProposal[] = visualIdentity.logoHistory ?? [];
  const activeProposal =
    history.find((p) => p.id === visualIdentity.activeLogoProposalId) ??
    proposals.find((p) => p.id === visualIdentity.activeLogoProposalId) ??
    proposals[0];

  const variationAssetKey = activeProposal ? `logo-${activeProposal.id}` : 'primary-logo';
  const serverVarStatus = entitlement
    ? getBrandingVariationStatus(entitlement.variationCounts, projectId, variationAssetKey)
    : null;
  const usedVariations = Math.min(
    MAX_IMAGE_VARIATIONS,
    Math.max(serverVarStatus?.used ?? 0, localVariations),
  );
  const variationLimitReached = usedVariations >= MAX_IMAGE_VARIATIONS;
  const isTrialMode = entitlement ? entitlement.isTrialMode : true;

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Envie um arquivo de imagem (PNG, JPG ou WebP) como referência.');
      return;
    }
    if (file.size > 4_500_000) {
      setError('A imagem de referência deve ter no máximo 4,5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setError('Não foi possível ler a imagem de referência. Tente outra foto.');
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReferencePreview(reader.result);
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate3Proposals = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusyMode('proposals');
    setError('');
    setNotice('');
    try {
      const refSummary = readSavedReferenceSummary(projectId);
      const mergedBrief = [instruction.trim(), refSummary].filter(Boolean).join('\n').slice(0, 1180);
      const res = await runProposals({
        data: {
          projectId,
          customBrief: mergedBrief || undefined,
          referenceImageDataUrl: referencePreview || undefined,
          requestId: `logo-prop-${Date.now().toString(36)}`,
        },
      });
      onIdentityUpdated(res.visualIdentity);
      if (res.entitlement) onEntitlementUpdated?.(res.entitlement);
      setNotice(`${res.proposals.length} propostas originais criadas com Nano Banana.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao gerar propostas no Nano Banana.');
    } finally {
      inFlightRef.current = false;
      setBusyMode(null);
    }
  };

  const handleRefine = async (customCmd?: string) => {
    if (inFlightRef.current) return;
    if (variationLimitReached) {
      setError(VARIATION_LIMIT_REACHED_MESSAGE);
      return;
    }
    const cmd = (customCmd ?? instruction).trim();
    if (cmd.length < 3) {
      setError('Escreva o que deseja ajustar no logotipo (ex.: "Deixe mais luxuoso e minimalista").');
      return;
    }
    inFlightRef.current = true;
    setBusyMode('refine');
    setError('');
    setNotice('');
    try {
      const res = await runRefine({
        data: {
          projectId,
          instruction: cmd,
          baseProposalId: activeProposal?.id,
          referenceImageDataUrl: referencePreview || undefined,
          requestId: `logo-ref-${Date.now().toString(36)}`,
        },
      });
      onIdentityUpdated(res.visualIdentity);
      if (res.entitlement) onEntitlementUpdated?.(res.entitlement);
      setLocalVariations((v) => Math.min(MAX_IMAGE_VARIATIONS, v + 1));
      setInstruction('');
      setNotice(`Versão v${res.proposal.versionNumber} criada preservando a identidade da ${brandDna.name}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao refinar logotipo.');
    } finally {
      inFlightRef.current = false;
      setBusyMode(null);
    }
  };

  const handleDownloadProposal = async (prop: LogoProposal) => {
    const filename = `${brandDna.name.toLowerCase().replace(/\s+/g, '-')}-logo-v${prop.versionNumber}.png`;
    const runFileDownload = () => {
      const a = document.createElement('a');
      a.href = prop.imageUrl;
      a.download = filename;
      a.target = '_blank';
      a.rel = 'noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };

    if (onRequestAuthorizedDownload) {
      const res = await onRequestAuthorizedDownload({
        projectId,
        assetType: 'logo_png',
        assetId: prop.id,
        filename,
        onAuthorized: runFileDownload,
      });
      if (!res.allowed) {
        setError(res.message || TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE);
      }
      return;
    }

    try {
      const auth = await authorizeDownload({
        data: { projectId, assetType: 'logo_png', assetId: prop.id, filename },
      });
      if (auth.state) onEntitlementUpdated?.(auth.state);
      if (!auth.allowed) {
        setError(auth.message || TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE);
        return;
      }
      runFileDownload();
    } catch {
      setError(TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE);
    }
  };

  const handleSelectVersion = async (proposalId: string) => {
    setBusyMode('select');
    setError('');
    try {
      const res = await runSelect({ data: { projectId, proposalId } });
      onIdentityUpdated(res.visualIdentity);
      setNotice('Versão selecionada como logotipo principal da marca.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao selecionar versão.');
    } finally {
      setBusyMode(null);
    }
  };

  const handlePropagateSystem = async () => {
    setBusyMode('propagate');
    setError('');
    setNotice('');
    try {
      const res = await runPropagate({
        data: {
          projectId,
          primaryHex,
          secondaryHex,
          accentHex,
          headingsFont,
          bodyFont,
        },
      });
      onIdentityUpdated(res.visualIdentity);
      onBrandSystemPropagated?.(res);
      setNotice('Identidade, mockups e website atualizados automaticamente com as novas cores e fontes!');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao propagar sistema de marca.');
    } finally {
      setBusyMode(null);
    }
  };

  const busy = busyMode !== null;

  return (
    <div className="space-y-4 rounded-[22px] bg-white/[0.03] p-4 text-white ring-1 ring-white/[0.08]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/[0.07] ring-1 ring-white/[0.1]">
            <SquarePen size={15} strokeWidth={1.7} />
          </span>
          <div>
            <strong className="block text-[13.5px] font-semibold tracking-[-0.015em]">
              Crie ou refine seu logo
            </strong>
            <span className="text-[11px] text-white/50">
              Crie três opções, escolha a favorita e ajuste os detalhes.
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => setShowSystemSync((v) => !v)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white/[0.06] px-3 py-2 text-xs font-medium text-white/80 ring-1 ring-white/[0.1] transition hover:bg-white/[0.12] hover:text-white"
          >
            <Palette size={12} /> Cores e fontes
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGenerate3Proposals()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-[#0A0A0C] transition hover:bg-white/90 active:scale-[0.98] disabled:opacity-45"
          >
            {busyMode === 'proposals' ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <Aperture size={12} />
            )}
            {busyMode === 'proposals' ? 'Criando 3 propostas…' : 'Gerar 3 propostas de logo'}
          </button>
        </div>
      </div>

      {/* Live Brand System Propagator (Colors + Typography -> Logos + Mockups + Website) */}
      {showSystemSync && (
        <div className="space-y-3 rounded-[18px] bg-black/35 p-3.5 ring-1 ring-white/[0.09]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="block text-xs font-semibold">Sincronização Viva da Marca</strong>
              <span className="text-[11px] text-white/50">
                Altere cores ou tipografia uma única vez — atualiza identidade, mockups e website sem recomeçar.
              </span>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePropagateSystem()}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-1.5 text-[11px] font-semibold text-black transition hover:bg-emerald-400 disabled:opacity-45"
            >
              {busyMode === 'propagate' ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <Layers size={12} />
              )}
              Aplicar em toda a marca
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3">
            {[
              { label: 'Cor primária', value: primaryHex, set: setPrimaryHex },
              { label: 'Cor secundária', value: secondaryHex, set: setSecondaryHex },
              { label: 'Cor destaque', value: accentHex, set: setAccentHex },
            ].map((c) => (
              <label
                key={c.label}
                className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-[11.5px] ring-1 ring-white/[0.08]"
              >
                <span className="text-white/75">{c.label}</span>
                <span className="flex items-center gap-1.5">
                  <code className="text-[10.5px] text-white/60">{c.value}</code>
                  <input
                    type="color"
                    value={c.value}
                    onChange={(e) => c.set(e.target.value.toUpperCase())}
                    className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </span>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FONT_PAIRS.map((pair) => {
              const selected = headingsFont === pair.headings && bodyFont === pair.body;
              return (
                <button
                  key={pair.label}
                  type="button"
                  onClick={() => {
                    setHeadingsFont(pair.headings);
                    setBodyFont(pair.body);
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] transition ${
                    selected
                      ? 'bg-white font-semibold text-[#0A0A0C]'
                      : 'bg-white/[0.05] text-white/70 ring-1 ring-white/[0.08] hover:bg-white/[0.1]'
                  }`}
                >
                  {pair.label} · {pair.headings}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-200 ring-1 ring-red-400/25">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200 ring-1 ring-emerald-400/25">
          {notice}
        </p>
      )}

      {/* Proposals Grid (when 3 proposals exist) */}
      {proposals.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {proposals.slice(-3).map((prop) => {
            const isActive = prop.id === visualIdentity.activeLogoProposalId;
            return (
              <div
                key={prop.id}
                className={`group flex flex-col justify-between overflow-hidden rounded-[18px] bg-black/35 ring-1 transition ${
                  isActive ? 'ring-white/60' : 'ring-white/[0.08] hover:ring-white/25'
                }`}
              >
                <div className="relative aspect-square w-full overflow-hidden bg-black/50">
                  <img
                    src={prop.imageUrl}
                    alt={`${prop.conceptTitle} — ${brandDna.name}`}
                    className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.03]"
                  />
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-md">
                    v{prop.versionNumber} · {prop.conceptTitle}
                  </span>
                  {isActive && (
                    <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-semibold text-black">
                      <Check size={10} /> Ativo
                    </span>
                  )}
                </div>
                <div className="space-y-2 p-3">
                  <p className="line-clamp-2 text-[11px] leading-relaxed text-white/60">{prop.rationale}</p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy || isActive}
                      onClick={() => void handleSelectVersion(prop.id)}
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                        isActive
                          ? 'bg-white/10 text-white/50'
                          : 'bg-white text-[#0A0A0C] hover:bg-white/90'
                      }`}
                    >
                      {isActive ? 'Logo principal' : 'Escolher esta'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadProposal(prop)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-white/80 hover:bg-white/[0.15]"
                      title={isTrialMode ? TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE : 'Baixar PNG em alta resolução'}
                      aria-label={isTrialMode ? 'Download bloqueado no teste gratuito' : 'Baixar PNG em alta resolução'}
                    >
                      {isTrialMode ? <Lock size={11} /> : <Download size={12} />}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Iterative Refinement Bar (Text Command + Optional Reference Image Upload) */}
      <div className="space-y-2.5 rounded-[18px] bg-black/30 p-3.5 ring-1 ring-white/[0.08]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11.5px] font-medium text-white/80">
              Refinar logotipo atual por comando (1 crédito por versão)
            </span>
            <span
              data-testid="logo-variation-counter"
              className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                variationLimitReached
                  ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/35'
                  : 'bg-white/[0.08] text-white/75'
              }`}
            >
              Variações utilizadas: {usedVariations} de {MAX_IMAGE_VARIATIONS}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => { handleFileUpload(e.target.files?.[0]); e.target.value = ""; }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-white/[0.07] px-3 py-2 text-xs text-white/80 ring-1 ring-white/[0.1] hover:bg-white/[0.14]"
            >
              <ImagePlus size={12} />
              {referencePreview ? 'Trocar referência' : 'Enviar imagem de referência'}
            </button>
          </div>
        </div>
        {activeProposal&&<div className="flex items-center gap-3 rounded-lg bg-white/[0.04] p-2">
          <img src={activeProposal.imageUrl} alt="Logo selecionado para refinamento" className="h-16 w-16 rounded-lg bg-black/30 object-contain"/>
          <div className="min-w-0"><p className="text-xs font-semibold">Editar versão v{activeProposal.versionNumber}</p><p className="text-xs text-white/60">Uma nova versão será criada. A anterior permanece no histórico.</p></div>
        </div>}
        {variationLimitReached && (
          <p role="status" className="rounded-lg border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-[11px] text-amber-100">
            {VARIATION_LIMIT_REACHED_MESSAGE}
          </p>
        )}

        {referencePreview && (
          <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.04] p-2 ring-1 ring-white/[0.08]">
            <img
              src={referencePreview}
              alt="Referência visual enviada"
              className="h-10 w-10 rounded-lg object-cover"
            />
            <span className="flex-1 text-[11px] text-white/70">
              Imagem de referência anexada — o Nano Banana usará esta estética preservando a identidade da {brandDna.name}.
            </span>
            <button
              type="button"
              onClick={() => setReferencePreview(null)}
              className="rounded-full p-1 text-white/50 hover:bg-white/10 hover:text-white"
              aria-label="Remover referência"
            >
              <X size={13} />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleRefine();
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            ref={refineInputRef}
            value={instruction}
            maxLength={600}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder='Ex.: "Deixe esse logo mais sofisticado, minimalista e com aparência de marca de luxo"'
            aria-label="O que você quer ajustar no logo?"
            className="min-h-11 min-w-0 basis-[220px] flex-1 rounded-xl bg-white/[0.05] px-4 py-2 text-sm text-white placeholder:text-white/35 ring-1 ring-white/[0.1] focus:outline-none focus:ring-white/30"
          />
          <button
            type="submit"
            disabled={busy || variationLimitReached || instruction.trim().length < 3}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#0A0A0C] transition hover:bg-white/90 disabled:opacity-40"
          >
            {busyMode === 'refine' ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
            {busyMode === 'refine' ? 'Refinando…' : 'Gerar nova versão (1 crédito)'}
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_REFINEMENTS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={busy || variationLimitReached}
              onClick={() => {setInstruction(chip);refineInputRef.current?.focus();}}
              className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[10.5px] text-white/65 ring-1 ring-white/[0.07] transition hover:bg-white/[0.1] hover:text-white"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Version History Strip */}
      {history.length > 1 && (
        <div className="space-y-2 border-t border-white/[0.07] pt-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/55">
            <History size={12} /> Histórico de versões ({history.length}) — clique para restaurar
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {[...history].reverse().map((ver) => {
              const active = ver.id === visualIdentity.activeLogoProposalId;
              return (
                <button
                  key={ver.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSelectVersion(ver.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-xl p-1.5 pr-3 text-left ring-1 transition ${
                    active
                      ? 'bg-white/[0.12] ring-white/50'
                      : 'bg-white/[0.03] ring-white/[0.08] hover:bg-white/[0.07]'
                  }`}
                >
                  <img
                    src={ver.imageUrl}
                    alt={`Versão ${ver.versionNumber}`}
                    className="h-9 w-9 rounded-lg object-cover"
                  />
                  <div>
                    <strong className="block text-[11px] font-semibold">v{ver.versionNumber}</strong>
                    <span className="block max-w-[130px] truncate text-[10px] text-white/50">
                      {ver.refinementInstruction || ver.conceptTitle}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
