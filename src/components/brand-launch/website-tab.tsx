import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  CheckCircle2,
  Download,
  Globe,
  Laptop,
  Loader2,
  MessageCircle,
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
import { contrastInk, type VisualIdentity } from '@/lib/brand-launch/visual-identity';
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
import { BrandSegmentTemplatesSection } from './brand-segment-templates';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5484D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#d13b40] disabled:cursor-not-allowed disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/10 disabled:opacity-50';
const field =
  'w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#E5484D]';

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

type Viewport = 'desktop' | 'tablet' | 'mobile';
const VIEWPORT_WIDTH: Record<Viewport, string> = {
  desktop: 'w-full',
  tablet: 'mx-auto w-full max-w-[768px]',
  mobile: 'mx-auto w-full max-w-[390px]',
};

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

  const [viewport, setViewport] = useState<Viewport>('desktop');
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [draftBlocks, setDraftBlocks] = useState<WebsiteBlock[]>(website?.blocks ?? []);
  const [subdomain, setSubdomain] = useState(website?.subdomain ?? '');
  const [customDomain, setCustomDomain] = useState(website?.customDomain ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (website) {
      setDraftBlocks(website.blocks);
      setSubdomain(website.subdomain);
      setCustomDomain(website.customDomain);
    }
  }, [website]);

  // Dynamically load the brand's real Google Fonts so the preview looks agency-grade.
  useEffect(() => {
    if (!website?.googleFontsUrl || typeof document === 'undefined') return;
    const id = 'bl-site-google-fonts';
    let link = document.getElementById(id) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = website.googleFontsUrl;
  }, [website?.googleFontsUrl]);

  const handleEnhanceWithAi = async () => {
    setBusy('enhance');
    setNotice('');
    onError('');
    try {
      const updated = await enhanceFn({ data: { id: run.id } });
      await refresh();
      setNotice(
        updated?.heroImageUrl
          ? 'Copy editorial aprimorada com IA e fotografia editorial aplicada no Hero.'
          : 'Copy editorial aprimorada com IA. (Configure PEXELS_API_KEY ou UNSPLASH_ACCESS_KEY no servidor para fotos editoriais automáticas.)',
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
      await genFn({ data: { id: run.id, theme } });
      await refresh();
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
      await updateFn({ data: { id: run.id, theme } });
      await refresh();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao trocar tema.');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveBlocks = async () => {
    setBusy('save');
    setNotice('');
    onError('');
    try {
      await updateFn({ data: { id: run.id, blocks: draftBlocks, subdomain, customDomain } });
      await refresh();
      setNotice('Alterações do site salvas.');
      setMode('preview');
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao salvar alterações.');
    } finally {
      setBusy(null);
    }
  };

  const handlePublish = async () => {
    setBusy('publish');
    setNotice('');
    onError('');
    try {
      const pub = await publishFn({ data: { id: run.id, subdomain, customDomain } });
      await refresh();
      setNotice(
        `Site publicado em ${publishedSiteUrl(pub.subdomain, pub.customDomain)}. (Observação: o roteamento DNS real de *.clauthor.site depende da configuração de wildcard no servidor.)`,
      );
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao publicar site.');
    } finally {
      setBusy(null);
    }
  };

  const handleExportHtml = () => {
    if (!website) return;
    const html = exportWebsiteHtml({ ...website, blocks: draftBlocks }, identity);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${website.subdomain || 'marca'}-site.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!dna) {
    return (
      <div className={`${card} p-8 text-center`}>
        <Globe className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
        <h2 className="text-base font-semibold">Gere o Brand DNA primeiro</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
          O site por blocos usa automaticamente o nome aprovado, paleta, tipografia, slogan, posicionamento e mockups.
        </p>
      </div>
    );
  }

  const brandSegmentContext = [dna.category, run.brief.brief, dna.positioning]
    .filter(Boolean)
    .join(' ');

  if (!website) {
    return (
      <div className="space-y-4">
        <div className={`${card} p-8 text-center`}>
          <Globe className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
          <h2 className="text-lg font-semibold">Montar site automático para {dna.name}</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
            Criamos um site estruturado por blocos editáveis (Hero, Sobre, Benefícios, Produtos, Diferenciais, Galeria,
            Depoimentos, FAQ, Contato com WhatsApp e Rodapé) com 3 estilos visuais e preview Desktop, Tablet e Celular.
          </p>
          <button type="button" className={`${btnPrimary} mt-5`} disabled={busy !== null} onClick={() => void handleGenerate()}>
            {busy === 'gen' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
            Montar site agora
          </button>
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
      {/* Barra de controle */}
      <div className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-white/55">Estilo:</span>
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
          <button type="button" className={btnGhost} disabled={busy !== null} onClick={() => void handleEnhanceWithAi()}>
            {busy === 'enhance' ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <Sparkles size={12} aria-hidden="true" />}
            Aprimorar com IA Editorial
          </button>
          <button type="button" className={btnGhost} onClick={() => setMode(mode === 'preview' ? 'edit' : 'preview')}>
            {mode === 'preview' ? 'Editar blocos' : 'Ver preview'}
          </button>
          <button type="button" className={btnGhost} onClick={handleExportHtml}>
            <Download size={12} aria-hidden="true" /> Exportar HTML
          </button>
          <button type="button" className={btnGhost} disabled={busy !== null} onClick={() => void handleGenerate(website.theme)}>
            <RefreshCw size={12} aria-hidden="true" /> Regenerar
          </button>
        </div>
      </div>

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
          <button type="button" className={btnPrimary} disabled={busy !== null} onClick={() => void handlePublish()}>
            {busy === 'publish' ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Rocket size={15} aria-hidden="true" />}
            {website.published ? 'Atualizar publicação' : 'Publicar site'}
          </button>
        </div>
        {website.published && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-300">
            <p className="flex items-center gap-1.5">
              <CheckCircle2 size={14} aria-hidden="true" />
              Site ativo em: <strong>/site/{website.subdomain}</strong> ({publishedSiteUrl(website.subdomain, website.customDomain)})
            </p>
            <a
              href={`/site/${website.subdomain}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 font-semibold text-emerald-100 hover:bg-emerald-500/25"
            >
              Abrir site ao vivo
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
            <button type="button" className={btnPrimary} disabled={busy !== null} onClick={() => void handleSaveBlocks()}>
              {busy === 'save' ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Save size={14} aria-hidden="true" />}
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
          <div className="flex items-center justify-center gap-2">
            {(
              [
                ['desktop', 'Desktop', Laptop],
                ['tablet', 'Tablet', Tablet],
                ['mobile', 'Celular', Smartphone],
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

          {/* Preview responsivo */}
          <div className={`${VIEWPORT_WIDTH[viewport]} transition-all duration-300`}>
            <SitePreviewFrame
              site={{ ...website, blocks: draftBlocks }}
              identity={identity}
              mockups={mockups}
              compact={viewport === 'mobile'}
            />
          </div>
        </div>
      )}

      <BrandSegmentTemplatesSection
        brandName={dna.name}
        segmentContext={brandSegmentContext}
        onApplyTemplate={async (_item, suggestedTheme) => {
          await handleThemeSwitch(suggestedTheme);
        }}
      />
    </div>
  );
}

function SitePreviewFrame({
  site,
  identity,
  mockups,
  compact,
}: {
  site: WebsiteProject;
  identity: VisualIdentity | null;
  mockups: BrandMockup[];
  compact: boolean;
}) {
  const isDark = site.theme === 'dark_luxury';
  const isBold = site.theme === 'modern_bold';
  const bg = isDark ? '#0D0D12' : isBold ? '#FFFFFF' : '#FAF9F6';
  const ink = isDark ? '#F4F4F5' : '#141418';
  const muted = isDark ? 'rgba(244,244,245,0.68)' : 'rgba(20,20,24,0.68)';
  const cardBg = isDark ? '#171720' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(20,20,24,0.1)';
  const accentInk = contrastInk(site.accentColor);
  const enabled = site.blocks.filter((b) => b.enabled);

  return (
    <div
      className="overflow-hidden rounded-2xl border border-white/15 shadow-2xl"
      style={{ backgroundColor: bg, color: ink, fontFamily: `${site.bodyFont}, system-ui, sans-serif` }}
    >
      {/* Top nav */}
      <div
        className="flex items-center justify-between px-5 py-3.5"
        style={{ borderBottom: `1px solid ${border}` }}
      >
        {identity ? (
          <img src={svgToDataUri(identity.logos.horizontal.svg)} alt={site.brandName} className="h-7 w-auto" />
        ) : (
          <strong className="text-sm font-bold">{site.brandName}</strong>
        )}
        <span
          className="rounded-full px-3 py-1 text-[11px] font-semibold"
          style={{ backgroundColor: site.accentColor, color: accentInk }}
        >
          Contato
        </span>
      </div>

      {/* Blocks */}
      <div className="divide-y" style={{ borderColor: border }}>
        {enabled.map((b) => {
          if (b.kind === 'hero') {
            return (
              <div
                key={b.id}
                className="px-6 py-12 text-center"
                style={
                  isBold
                    ? { background: `linear-gradient(135deg, ${site.primaryColor}, ${site.accentColor})`, color: '#FFFFFF' }
                    : undefined
                }
              >
                {b.eyebrow && (
                  <p
                    className="text-[11px] font-bold uppercase tracking-[0.18em]"
                    style={{ color: isBold ? 'rgba(255,255,255,0.85)' : site.accentColor }}
                  >
                    {b.eyebrow}
                  </p>
                )}
                <h2
                  className={`mx-auto mt-2 max-w-2xl font-bold leading-tight ${compact ? 'text-2xl' : 'text-4xl'}`}
                  style={{ fontFamily: `${site.headingsFont}, system-ui, sans-serif` }}
                >
                  {b.title}
                </h2>
                <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed" style={{ color: isBold ? 'rgba(255,255,255,0.88)' : muted }}>
                  {b.subtitle}
                </p>
                <span
                  className="mt-6 inline-block rounded-full px-6 py-2.5 text-xs font-bold shadow"
                  style={{
                    backgroundColor: isBold ? '#FFFFFF' : site.accentColor,
                    color: isBold ? site.primaryColor : accentInk,
                  }}
                >
                  {b.ctaLabel || 'Começar'}
                </span>
                {site.heroImageUrl && (
                  <div className="mx-auto mt-8 max-w-3xl overflow-hidden rounded-2xl shadow-xl">
                    <img src={site.heroImageUrl} alt={site.brandName} className="aspect-[16/9] w-full object-cover" />
                    {site.heroImageCredit && (
                      <p className="py-1.5 text-[10px] opacity-60">{site.heroImageCredit}</p>
                    )}
                  </div>
                )}
              </div>
            );
          }

          if (b.kind === 'about') {
            return (
              <div key={b.id} className="px-6 py-10">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: site.accentColor }}>
                  {b.eyebrow}
                </p>
                <h3 className="mt-1 text-2xl font-bold" style={{ fontFamily: `${site.headingsFont}, system-ui, sans-serif` }}>
                  {b.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed" style={{ color: muted }}>
                  {b.body}
                </p>
              </div>
            );
          }

          if (b.kind === 'gallery') {
            const shown = mockups.slice(0, 4);
            if (shown.length === 0) return null;
            return (
              <div key={b.id} className="px-6 py-10">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: site.accentColor }}>
                  {b.eyebrow}
                </p>
                <h3 className="mt-1 text-2xl font-bold" style={{ fontFamily: `${site.headingsFont}, system-ui, sans-serif` }}>
                  {b.title}
                </h3>
                <div className={`mt-4 grid gap-3 ${compact ? 'grid-cols-1' : 'grid-cols-2'}`}>
                  {shown.map((m) => (
                    <img
                      key={m.id}
                      src={svgToDataUri(m.svg)}
                      alt={m.label}
                      className="aspect-[3/2] w-full rounded-xl object-cover"
                      style={{ border: `1px solid ${border}` }}
                    />
                  ))}
                </div>
              </div>
            );
          }

          if (b.items && b.items.length > 0) {
            return (
              <div key={b.id} className="px-6 py-10">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: site.accentColor }}>
                  {b.eyebrow}
                </p>
                <h3 className="mt-1 text-2xl font-bold" style={{ fontFamily: `${site.headingsFont}, system-ui, sans-serif` }}>
                  {b.title}
                </h3>
                <div className={`mt-4 grid gap-3 ${compact ? 'grid-cols-1' : b.items.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {b.items.map((it, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl p-4"
                      style={{ backgroundColor: cardBg, border: `1px solid ${border}` }}
                    >
                      <h4 className="text-sm font-semibold">{it.title}</h4>
                      <p className="mt-1 text-xs leading-relaxed" style={{ color: muted }}>
                        {it.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          }

          if (b.kind === 'faq' && b.faqs) {
            return (
              <div key={b.id} className="px-6 py-10">
                <h3 className="text-2xl font-bold" style={{ fontFamily: `${site.headingsFont}, system-ui, sans-serif` }}>
                  {b.title}
                </h3>
                <div className="mt-4 space-y-2">
                  {b.faqs.map((f, idx) => (
                    <details
                      key={idx}
                      className="rounded-xl p-3.5"
                      style={{ backgroundColor: cardBg, border: `1px solid ${border}` }}
                    >
                      <summary className="cursor-pointer text-xs font-semibold">{f.question}</summary>
                      <p className="mt-2 text-xs leading-relaxed" style={{ color: muted }}>
                        {f.answer}
                      </p>
                    </details>
                  ))}
                </div>
              </div>
            );
          }

          if (b.kind === 'contact') {
            return (
              <div key={b.id} className="px-6 py-10 text-center">
                <h3 className="text-2xl font-bold" style={{ fontFamily: `${site.headingsFont}, system-ui, sans-serif` }}>
                  {b.title}
                </h3>
                <p className="mt-1 text-xs" style={{ color: muted }}>
                  {b.subtitle}
                </p>
                <div className="mx-auto mt-4 max-w-md space-y-2 text-left">
                  <div className="rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: cardBg, border: `1px solid ${border}`, color: muted }}>
                    Seu nome
                  </div>
                  <div className="rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: cardBg, border: `1px solid ${border}`, color: muted }}>
                    Seu e-mail ou WhatsApp
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    <span
                      className="rounded-full px-5 py-2 text-xs font-bold"
                      style={{ backgroundColor: site.accentColor, color: accentInk }}
                    >
                      {b.ctaLabel || 'Enviar mensagem'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#25D366] px-4 py-2 text-xs font-bold text-white">
                      <MessageCircle size={13} aria-hidden="true" /> WhatsApp
                    </span>
                  </div>
                </div>
              </div>
            );
          }

          if (b.kind === 'footer') {
            return (
              <div key={b.id} className="px-6 py-6 text-center text-xs" style={{ color: muted }}>
                <strong style={{ color: ink }}>{b.title}</strong> · {b.subtitle}
              </div>
            );
          }
          return null;
        })}
      </div>
    </div>
  );
}
