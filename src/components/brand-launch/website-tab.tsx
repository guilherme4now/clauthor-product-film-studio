import { PublishSiteModal } from './publish-site-modal';
import { ImportedSiteGallery } from '@/components/templates/imported-site-gallery';
import { NativeSiteTemplateGallery } from '@/components/templates/native-site-template-gallery';
import type { NativeSitePreset } from '@/lib/brand-launch/website-presets';
import { BrandingSegmentOptions } from '@/components/brand-launch/branding-segment-options';
import { useEffect, useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  Laptop,
  Loader2,
  Lock,
  RefreshCw,
  Rocket,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
} from 'lucide-react';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import type { BrandRun } from '@/lib/brand-launch/domain';
import type { BrandMockup } from '@/lib/brand-launch/mockups';
import type { VisualIdentity } from '@/lib/brand-launch/visual-identity';
import {
  WEBSITE_THEMES,
  WEBSITE_THEME_LABELS,
  exportWebsiteHtml,
  publishedSiteUrl,
  type WebsiteBlock,
  type WebsiteProject,
  type WebsiteTheme,
} from '@/lib/brand-launch/website';
import {
  enhanceWebsiteWithAiFn,
  generateWebsiteFn,
  publishWebsiteFn,
  updateWebsiteFn,
} from '@/lib/brand-launch/brand-launch.functions';
import { authorizeBrandingDownloadFn } from '@/lib/branding/branding-entitlements.functions';
import {
  BRANDING_SEGMENT_PROFILES,
  resolveBrandingSegmentProfile,
  type BrandingSegmentId,
} from '@/lib/branding/segment-intelligence';
import { BrandSegmentTemplatesSection } from './brand-segment-templates';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5484D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#d13b40] disabled:cursor-not-allowed disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/10 disabled:opacity-50';
const field =
  'w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#E5484D]';

type Viewport = 'desktop' | 'tablet' | 'mobile';
const VIEWPORT_WIDTH: Record<Viewport, string> = {
  desktop: 'w-full',
  tablet: 'mx-auto w-full max-w-[768px]',
  mobile: 'mx-auto w-full max-w-[390px]',
};

function readProjectReferenceSummary(projectId: string): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.localStorage.getItem(`clauthor:branding:ref-summary:${projectId}`) || undefined;
  } catch {
    return undefined;
  }
}

export function WebsiteTab({
  run,
  dna,
  identity,
  mockups,
  website,
  refresh,
  onError,
}: {
  run: BrandRun;
  dna: BrandDNA | null;
  identity: VisualIdentity | null;
  mockups: BrandMockup[];
  website: WebsiteProject | null;
  refresh: () => Promise<void>;
  onError: (m: string) => void;
}) {
  const genFn = useServerFn(generateWebsiteFn);
  const updateFn = useServerFn(updateWebsiteFn);
  const publishFn = useServerFn(publishWebsiteFn);
  const enhanceFn = useServerFn(enhanceWebsiteWithAiFn);
  const authorizeDownload = useServerFn(authorizeBrandingDownloadFn);

  const initialSegment = useMemo<BrandingSegmentId>(
    () =>
      resolveBrandingSegmentProfile(
        website?.segment || dna?.segment || dna?.category || run.brief.segment || run.brief.brief,
      ).id,
    [website?.segment, dna?.segment, dna?.category, run.brief.segment, run.brief.brief],
  );

  const [viewport, setViewport] = useState<Viewport>('desktop');
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [draftBlocks, setDraftBlocks] = useState<WebsiteBlock[]>(website?.blocks ?? []);
  const [subdomain, setSubdomain] = useState(website?.subdomain ?? '');
  const [customDomain, setCustomDomain] = useState(website?.customDomain ?? '');
  const [segment, setSegment] = useState<BrandingSegmentId>(initialSegment);
  const [location, setLocation] = useState(website?.location || run.brief.region || '');
  const [servicesRaw, setServicesRaw] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [publishOpen, setPublishOpen] = useState(false);
  const [upgradePrompt, setUpgradePrompt] = useState<string | null>(null);

  useEffect(() => {
    if (website) {
      setDraftBlocks(website.blocks);
      setSubdomain(website.subdomain);
      setCustomDomain(website.customDomain);
      if (website.segment) setSegment(website.segment);
      if (website.location) setLocation(website.location);
    }
  }, [website]);

  const parsedServices = useMemo(
    () =>
      servicesRaw
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6),
    [servicesRaw],
  );

  const activeProfile = BRANDING_SEGMENT_PROFILES[segment];

  const handleEnhanceWithAi = async () => {
    setBusy('enhance');
    setNotice('');
    onError('');
    try {
      const updated = await enhanceFn({
        data: {
          id: run.id,
          segment,
          location: location.trim() || undefined,
          services: parsedServices.length > 0 ? parsedServices : undefined,
          referenceSummary: readProjectReferenceSummary(run.projectId),
          desiredStructure: activeProfile.siteStructure,
        },
      });
      await refresh();
      setNotice(
        updated?.heroImageUrl
          ? `Site aprimorado para o segmento "${activeProfile.label}" com copy adaptada e imagem coerente.`
          : `Copy editorial adaptada para o segmento "${activeProfile.label}".`,
      );
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao aprimorar site com IA.');
    } finally {
      setBusy(null);
    }
  };

  const handleGenerate = async (theme?: WebsiteTheme) => {
    setBusy('gen');
    setNotice('');
    onError('');
    try {
      await genFn({
        data: {
          id: run.id,
          theme: theme ?? activeProfile.recommendedTheme,
          segment,
          location: location.trim() || undefined,
          services: parsedServices.length > 0 ? parsedServices : undefined,
          referenceSummary: readProjectReferenceSummary(run.projectId),
          desiredStructure: activeProfile.siteStructure,
        },
      });
      await refresh();
      setNotice(`Site gerado com sucesso para o segmento "${activeProfile.label}".`);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao montar site.');
    } finally {
      setBusy(null);
    }
  };

  const handleThemeSwitch = async (theme: WebsiteTheme) => {
    setBusy('theme');
    onError('');
    try {
      await updateFn({ data: { id: run.id, theme, layoutPreset:null } });
      await refresh();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao trocar tema.');
    } finally {
      setBusy(null);
    }
  };

  const handleApplyNative = async (preset: NativeSitePreset) => {
    if (busy) throw new Error('Aguarde a operação atual.');
    setBusy('theme');
    onError('');
    try {
      if (website) await updateFn({data:{id:run.id,theme:preset.theme,layoutPreset:preset.id}});
      else await genFn({data:{id:run.id,theme:preset.theme,layoutPreset:preset.id,segment,location:location.trim()||undefined,services:parsedServices.length?parsedServices:undefined}});
      await refresh();
      setNotice(`Site "${preset.name}" aplicado e salvo.`);
    } finally { setBusy(null); }
  };

  const handleSaveBlocks = async () => {
    setBusy('save');
    setNotice('');
    onError('');
    try {
      await updateFn({ data: { id: run.id, blocks: draftBlocks, subdomain, customDomain } });
      await refresh();
      setNotice('Alterações do site salvas (edição gratuita — 0 créditos consumidos).');
      setMode('preview');
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao salvar alterações.');
    } finally {
      setBusy(null);
    }
  };

  const handlePublish = async (opts: { subdomain: string; customDomain: string }) => {
    setBusy('publish');
    setNotice('');
    onError('');
    try {
      const pub = await publishFn({ data: { id: run.id, ...opts } });
      await refresh();
      setNotice(
        `Site publicado e disponível ao vivo em /site/${pub.subdomain} (endereço de exibição: ${publishedSiteUrl(pub.subdomain, pub.customDomain)}).`,
      );
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao publicar site.');
      throw e;
    } finally {
      setBusy(null);
    }
  };

  const handleExportHtml = async () => {
    if (!website) return;
    setUpgradePrompt(null);
    onError('');
    try {
      const auth = await authorizeDownload({
        data: {
          projectId: run.projectId,
          assetType: 'website_html',
          filename: `${website.subdomain || 'marca'}-site.html`,
        },
      });
      if (!auth.allowed) {
        setUpgradePrompt(
          auth.message ||
            'Você pode visualizar seu site gratuitamente. Assine um plano para baixar o arquivo HTML.',
        );
        return;
      }
      const html = exportWebsiteHtml({ ...website, blocks: draftBlocks }, identity, mockups);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${website.subdomain || 'marca'}-site.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao exportar HTML do site.');
    }
  };

  const liveSite = useMemo(
    () => (website ? { ...website, segment, location: location || website.location, blocks: draftBlocks } : null),
    [website, segment, location, draftBlocks],
  );

  const previewHtml = useMemo(() => {
    if (!liveSite) return '';
    return exportWebsiteHtml(liveSite, identity, mockups);
  }, [liveSite, identity, mockups]);

  if (!dna) {
    return (
      <div className={`${card} p-8 text-center`}>
        <Globe className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
        <h2 className="text-base font-semibold">Gere o Brand DNA primeiro</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
          O site por blocos usa automaticamente o nome aprovado, segmento, paleta, tipografia, referências visuais e mockups.
        </p>
      </div>
    );
  }

  const brandSegmentContext = [activeProfile.label, dna.category, run.brief.brief, dna.positioning]
    .filter(Boolean)
    .join(' ');

  const importedEditorBrand = {
    scope: run.userId + ":" + run.projectId,
    name: dna.name,
    color: dna.colorPalette.find(c => c.role === "primary")?.hex ?? dna.colorPalette[0]?.hex,
    logo: identity?.logos?.primary?.svg ? "data:image/svg+xml;base64," + btoa(Array.from(new TextEncoder().encode(identity.logos.primary.svg), b => String.fromCharCode(b)).join("")) : undefined,
  };

  if (!website) {
    return (
      <div className="space-y-4">
        <ImportedSiteGallery segmentContext={brandSegmentContext} editorBrand={importedEditorBrand} />
        <NativeSiteTemplateGallery brandName={dna.name} segmentContext={brandSegmentContext} onApply={handleApplyNative}/>
        <div className={`${card} space-y-4 p-6`}>
          <div className="text-center">
            <Globe className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
            <h2 className="text-lg font-semibold">Montar site sob medida para {dna.name}</h2>
            <p className="mx-auto mt-1 max-w-xl text-sm text-white/65">
              O site se adapta automaticamente ao segmento escolhido — cores, ícones, serviços, cardápio/agendamento,
              imagens curadas, HTML semântico acessível e preview real em Desktop, Tablet e Celular.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="ws-init-seg" className="mb-1 block text-xs text-white/70">
                Segmento principal (regra mestra)
              </label>
              <select
                id="ws-init-seg"
                className={field}
                value={segment}
                onChange={(e) => setSegment(e.target.value as BrandingSegmentId)}
              >
                <BrandingSegmentOptions optionClassName="bg-[#141418] text-white" />
              </select>
            </div>
            <div>
              <label htmlFor="ws-init-loc" className="mb-1 block text-xs text-white/70">
                Cidade / Localização (opcional)
              </label>
              <input
                id="ws-init-loc"
                className={field}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ex.: São Paulo · Pinheiros"
              />
            </div>
            <div>
              <label htmlFor="ws-init-svc" className="mb-1 block text-xs text-white/70">
                Serviços principais (separados por vírgula)
              </label>
              <input
                id="ws-init-svc"
                className={field}
                value={servicesRaw}
                onChange={(e) => setServicesRaw(e.target.value)}
                placeholder={activeProfile.defaultServices.map((s) => s.title).join(', ')}
              />
            </div>
          </div>

          <div className="text-center">
            <button
              type="button"
              className={btnPrimary}
              disabled={busy !== null}
              onClick={() => void handleGenerate()}
            >
              {busy === 'gen' ? (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles size={16} aria-hidden="true" />
              )}
              Montar site adaptado para {activeProfile.label}
            </button>
          </div>
        </div>
        <BrandSegmentTemplatesSection brandName={dna.name} segmentContext={brandSegmentContext} />
      </div>
    );
  }

  const patchBlock = (id: string, patch: Partial<WebsiteBlock>) => {
    setDraftBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  return (
    <div className="space-y-4">
      {/* Contexto por Segmento (Segmento como Regra Principal) */}
      <div className={`${card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-white">
              Segmento ativo do site: <span className="text-[#F87171]">{activeProfile.label}</span>
            </p>
            <p className="text-[11px] text-white/55">
              Estrutura sugerida: {activeProfile.siteStructure.slice(0, 5).join(' · ')}
            </p>
          </div>
          <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-200">
            Visualização e edição de texto: 0 créditos
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
          <div>
            <label htmlFor="ws-seg" className="mb-1 block text-[11px] text-white/65">
              Segmento do negócio
            </label>
            <select
              id="ws-seg"
              className={field}
              value={segment}
              onChange={(e) => setSegment(e.target.value as BrandingSegmentId)}
            >
              <BrandingSegmentOptions optionClassName="bg-[#141418] text-white" />
            </select>
          </div>
          <div>
            <label htmlFor="ws-loc" className="mb-1 block text-[11px] text-white/65">
              Localização / Bairro / Cidade
            </label>
            <input
              id="ws-loc"
              className={field}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ex.: Curitiba · Batel"
            />
          </div>
          <div>
            <label htmlFor="ws-svc" className="mb-1 block text-[11px] text-white/65">
              Serviços / Ofertas (vírgula)
            </label>
            <input
              id="ws-svc"
              className={field}
              value={servicesRaw}
              onChange={(e) => setServicesRaw(e.target.value)}
              placeholder={activeProfile.defaultServices.map((s) => s.title).join(', ')}
            />
          </div>
        </div>
      </div>

      {/* Barra de controle */}
      <div className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-white/55">Estilo ({WEBSITE_THEMES.length}):</span>
          {WEBSITE_THEMES.map((t) => (
            <button
              key={t}
              type="button"
              disabled={busy !== null}
              aria-pressed={website.theme === t}
              onClick={() => void handleThemeSwitch(t)}
              className={`rounded-full border px-3 py-1 text-xs ${
                website.theme === t
                  ? 'border-[#E5484D] bg-[#E5484D]/20 font-medium text-white'
                  : 'border-white/15 text-white/70 hover:bg-white/10'
              }`}
            >
              {WEBSITE_THEME_LABELS[t]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className={btnGhost}
            disabled={busy !== null}
            onClick={() => void handleEnhanceWithAi()}
          >
            {busy === 'enhance' ? (
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={12} aria-hidden="true" />
            )}
            Aprimorar textos com IA
          </button>
          <button
            type="button"
            className={btnGhost}
            onClick={() => setMode(mode === 'preview' ? 'edit' : 'preview')}
          >
            {mode === 'preview' ? 'Editar blocos (Grátis)' : 'Voltar para preview ao vivo'}
          </button>
          <button type="button" className={btnGhost} onClick={() => void handleExportHtml()}>
            <Download size={12} aria-hidden="true" /> Exportar HTML
          </button>
          <button
            type="button"
            className={btnGhost}
            disabled={busy !== null}
            onClick={() => void handleGenerate(website.theme)}
          >
            <RefreshCw size={12} aria-hidden="true" /> Regerar pelo segmento
          </button>
        </div>
      </div>

      {upgradePrompt && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/15 p-3.5 text-xs text-amber-100"
        >
          <div className="flex items-center gap-2">
            <Lock size={14} aria-hidden="true" />
            <span>{upgradePrompt}</span>
          </div>
          <a
            href="/pricing"
            className="rounded-full bg-amber-400 px-3.5 py-1 font-semibold text-black hover:bg-amber-300"
          >
            Assinar plano para baixar
          </a>
        </div>
      )}

      {/* Publicação / Subdomínio / Domínio próprio */}
      <div className={`${card} space-y-3 p-4`}>
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <div>
            <label htmlFor="ws-sub" className="mb-1 block text-xs text-white/70">
              Subdomínio inicial (.clauthor.site)
            </label>
            <div className="flex items-center gap-1">
              <input
                id="ws-sub"
                className={field}
                value={subdomain}
                onChange={(e) => setSubdomain(e.target.value)}
                placeholder="nomedamarca"
              />
              <span className="shrink-0 text-xs text-white/55">.clauthor.site</span>
            </div>
          </div>
          <div>
            <label htmlFor="ws-dom" className="mb-1 block text-xs text-white/70">
              Domínio próprio (opcional — futuro CNAME)
            </label>
            <input
              id="ws-dom"
              className={field}
              value={customDomain}
              onChange={(e) => setCustomDomain(e.target.value)}
              placeholder="www.suamarca.com.br"
            />
          </div>
          <button
            type="button"
            className={btnPrimary}
            disabled={busy !== null}
            onClick={() => setPublishOpen(true)}
          >
            {busy === 'publish' ? (
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
            ) : (
              <Rocket size={15} aria-hidden="true" />
            )}
            {website.published ? 'Atualizar publicação' : 'Publicar site'}
          </button>
        </div>
        {website.published && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-300">
            <p className="flex items-center gap-1.5">
              <CheckCircle2 size={14} aria-hidden="true" />
              Site ativo em: <strong>/site/{website.subdomain}</strong> (
              {publishedSiteUrl(website.subdomain, website.customDomain)})
            </p>
            <a
              href={`/site/${website.subdomain}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 font-semibold text-emerald-100 hover:bg-emerald-500/25"
            >
              Abrir site ao vivo <ExternalLink size={11} aria-hidden="true" />
            </a>
          </div>
        )}
        {notice && (
          <p className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
            {notice}
          </p>
        )}
      </div>

      {mode === 'edit' ? (
        <div className={`${card} space-y-4 p-4`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Editar blocos do site</h3>
            <button
              type="button"
              className={btnPrimary}
              disabled={busy !== null}
              onClick={() => void handleSaveBlocks()}
            >
              {busy === 'save' ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Save size={14} aria-hidden="true" />
              )}
              Salvar alterações
            </button>
          </div>
          <div className="space-y-3">
            {draftBlocks.map((b) => (
              <div key={b.id} className="rounded-xl border border-white/10 bg-black/25 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <strong className="text-xs uppercase tracking-wider text-white/80">{b.label}</strong>
                  <label className="flex items-center gap-1.5 text-xs text-white/70">
                    <input
                      type="checkbox"
                      checked={b.enabled}
                      onChange={(e) => patchBlock(b.id, { enabled: e.target.checked })}
                      className="accent-[#E5484D]"
                    />
                    Exibir bloco
                  </label>
                </div>
                {b.enabled && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {b.title !== undefined && (
                      <input
                        className={field}
                        value={b.title}
                        onChange={(e) => patchBlock(b.id, { title: e.target.value })}
                        placeholder="Título"
                      />
                    )}
                    {b.subtitle !== undefined && (
                      <input
                        className={field}
                        value={b.subtitle}
                        onChange={(e) => patchBlock(b.id, { subtitle: e.target.value })}
                        placeholder="Subtítulo"
                      />
                    )}
                    {b.ctaLabel !== undefined && (
                      <input
                        className={field}
                        value={b.ctaLabel}
                        onChange={(e) => patchBlock(b.id, { ctaLabel: e.target.value })}
                        placeholder="Texto do botão"
                      />
                    )}
                    {b.body !== undefined && (
                      <textarea
                        rows={3}
                        className={`${field} sm:col-span-2`}
                        value={b.body}
                        onChange={(e) => patchBlock(b.id, { body: e.target.value })}
                        placeholder="Texto da seção"
                      />
                    )}
                    {b.kind === 'contact' && (
                      <>
                        <input
                          className={field}
                          value={b.whatsappNumber ?? ''}
                          onChange={(e) => patchBlock(b.id, { whatsappNumber: e.target.value })}
                          placeholder="WhatsApp (ex.: 5511999999999)"
                        />
                        <input
                          className={field}
                          value={b.contactEmail ?? ''}
                          onChange={(e) => patchBlock(b.id, { contactEmail: e.target.value })}
                          placeholder="E-mail de contato"
                        />
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Seletor responsivo */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {(
              [
                ['desktop', 'Desktop', Laptop],
                ['tablet', 'Tablet (768px)', Tablet],
                ['mobile', 'Celular (390px)', Smartphone],
              ] as const
            ).map(([k, l, Icon]) => (
              <button
                key={k}
                type="button"
                aria-pressed={viewport === k}
                onClick={() => setViewport(k)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs ${
                  viewport === k
                    ? 'border-[#E5484D] bg-[#E5484D]/20 font-medium text-white'
                    : 'border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/10'
                }`}
              >
                <Icon size={13} aria-hidden="true" /> {l}
              </button>
            ))}
          </div>

          {/* Preview HTML5 REAL (fiel ao site publicado e exportado em todos os 9 temas) */}
          <div className={`${VIEWPORT_WIDTH[viewport]} transition-all duration-300`}>
            <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#09090B] shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 bg-black/60 px-4 py-2 text-[11px] text-white/60">
                <span className="truncate font-mono">
                  /site/{website.subdomain} · Tema: {WEBSITE_THEME_LABELS[website.theme]} · {activeProfile.label}
                </span>
                <span className="text-emerald-300">HTML5 fiel ao vivo</span>
              </div>
              <iframe
                title={`Prévia interativa do site ${website.brandName}`}
                srcDoc={previewHtml}
                sandbox="allow-scripts allow-forms allow-popups"
                className="h-[680px] w-full border-0 bg-white"
              />
            </div>
          </div>
        </div>
      )}

      {publishOpen && <PublishSiteModal open={true} website={{ ...website, subdomain, customDomain }} onClose={() => setPublishOpen(false)} onConfirmPublish={handlePublish} />}
      <ImportedSiteGallery segmentContext={brandSegmentContext} editorBrand={importedEditorBrand} />
      <BrandSegmentTemplatesSection
        brandName={dna.name}
        segmentContext={brandSegmentContext}
        appliedNativeId={website.layoutPreset}
        onApplyNative={handleApplyNative}
        onApplyTemplate={async (_item, suggestedTheme) => {
          await handleThemeSwitch(suggestedTheme);
        }}
      />
    </div>
  );
}
