import { NativeSiteTemplateGallery } from '@/components/templates/native-site-template-gallery';
import type { NativeSitePreset, NativeSitePresetId } from '@/lib/brand-launch/website-presets';
import { useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Filter,
  Loader2,
  Monitor,
  Search,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  VISIBLE_TEMPLATES_CATALOG,
  filterTemplatesCatalog,
  formatArchiveSize,
  getEffectiveAttributionText,
  getTemplateSegments,
  recommendTemplatesForBrandSegment,
  type TemplateCatalogItem,
} from '@/lib/templates/templates-catalog';
import { getTemplateDownloadUrl } from '@/lib/templates/templates-catalog.functions';
import {
  buildTemplateLivePreviewHtml,
  mapTemplateToWebsiteTheme,
} from '@/lib/templates/template-live-preview';
import type { WebsiteTheme } from '@/lib/brand-launch/website';

export { mapTemplateToWebsiteTheme };

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export interface BrandSegmentTemplatesSectionProps {
  brandName?: string;
  /** Free-text brand brief, niche, positioning, or segment chosen during Brand Launch. */
  segmentContext: string;
  /** Optional handler to apply/preview the template live in the Brand Launch website preview. */
  onApplyTemplate?: (item: TemplateCatalogItem, suggestedTheme: WebsiteTheme) => void | Promise<void>;
  appliedTemplateId?: string | null;
  applyingTemplateId?: string | null;
  appliedNativeId?: NativeSitePresetId;
  onApplyNative?: (preset: NativeSitePreset) => Promise<void>;
}

export function BrandSegmentTemplatesSection({
  brandName,
  segmentContext,
  onApplyTemplate,
  appliedTemplateId,
  applyingTemplateId,
  appliedNativeId,
  onApplyNative,
}: BrandSegmentTemplatesSectionProps) {
  const requestDownload = useServerFn(getTemplateDownloadUrl);

  const recommendation = useMemo(
    () => recommendTemplatesForBrandSegment(segmentContext, 6),
    [segmentContext],
  );
  const allSegments = useMemo(() => getTemplateSegments(VISIBLE_TEMPLATES_CATALOG), []);

  const [viewMode, setViewMode] = useState<'recommended' | 'all'>('recommended');
  const [query, setQuery] = useState('');
  const [selectedSegment, setSelectedSegment] = useState<string>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [feedbackById, setFeedbackById] = useState<
    Record<string, { type: 'ok' | 'error'; message: string }>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<TemplateCatalogItem | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');

  const visibleTemplates = useMemo(() => {
    if (viewMode === 'recommended' && !query.trim() && selectedSegment === 'all') {
      return recommendation.templates;
    }
    return filterTemplatesCatalog(VISIBLE_TEMPLATES_CATALOG, {
      query,
      segment: selectedSegment,
    });
  }, [viewMode, query, selectedSegment, recommendation.templates]);

  const previewHtml = useMemo(() => {
    if (!previewItem) return '';
    return buildTemplateLivePreviewHtml(previewItem, brandName);
  }, [previewItem, brandName]);

  const handleDownload = async (item: TemplateCatalogItem) => {
    if (downloadingId) return;
    setDownloadingId(item.collection_id);
    setFeedbackById((prev) => {
      const next = { ...prev };
      delete next[item.collection_id];
      return next;
    });

    try {
      const res = await requestDownload({ data: { collectionId: item.collection_id } });
      if (!res.ok) {
        setFeedbackById((prev) => ({
          ...prev,
          [item.collection_id]: { type: 'error', message: res.message },
        }));
        return;
      }
      triggerDownload(res.downloadUrl, res.filename);
      setFeedbackById((prev) => ({
        ...prev,
        [item.collection_id]: {
          type: 'ok',
          message: `Download iniciado (${res.filename}).`,
        },
      }));
    } catch {
      setFeedbackById((prev) => ({
        ...prev,
        [item.collection_id]: {
          type: 'error',
          message: 'Não foi possível gerar o link de download agora. Tente novamente.',
        },
      }));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCopyAttribution = (item: TemplateCatalogItem) => {
    const text = getEffectiveAttributionText(item);
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(item.collection_id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === item.collection_id ? null : cur));
    }, 2200);
  };

  return (
    <section
      data-testid="brand-segment-templates"
      aria-label="Templates de sites recomendados para o segmento da marca"
      className="mt-4 rounded-[22px] border border-white/10 bg-white/[0.03] p-4 sm:p-5"
    >
      <NativeSiteTemplateGallery brandName={brandName} segmentContext={segmentContext} appliedId={appliedNativeId} onApply={onApplyNative} />
      <div className="mt-8 border-t border-white/10 pt-5" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FCA5A5]">
            <Sparkles size={12} aria-hidden="true" />
            <span>Biblioteca externa de arquivos ZIP</span>
          </div>
          <h4 className="mt-1 text-sm font-semibold text-white sm:text-base">
            {brandName
              ? `Modelos de site recomendados para ${brandName}`
              : 'Modelos de site recomendados para sua marca'}
          </h4>
          <p className="mt-0.5 text-xs text-white/60">
            {recommendation.isFallback
              ? 'Prévia ilustrativa e download do arquivo original. O tema é apenas uma adaptação visual.'
              : `Selecionados automaticamente para: ${recommendation.matchedSegments.join(' · ')}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-white/[0.06] p-0.5 ring-1 ring-white/[0.08]">
            <button
              type="button"
              data-testid="brand-templates-mode-recommended"
              onClick={() => {
                setViewMode('recommended');
                setSelectedSegment('all');
                setQuery('');
              }}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                viewMode === 'recommended' && !query && selectedSegment === 'all'
                  ? 'bg-white text-[#0A0A0C]'
                  : 'text-white/65 hover:text-white'
              }`}
            >
              Do segmento ({recommendation.templates.length})
            </button>
            <button
              type="button"
              data-testid="brand-templates-mode-all"
              onClick={() => setViewMode('all')}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                viewMode === 'all' || Boolean(query) || selectedSegment !== 'all'
                  ? 'bg-white text-[#0A0A0C]'
                  : 'text-white/65 hover:text-white'
              }`}
            >
              Todos ({VISIBLE_TEMPLATES_CATALOG.length})
            </button>
          </div>
          <a
            href="/templates"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-white/80 hover:bg-white/10 hover:text-white"
          >
            Catálogo completo
            <ExternalLink size={11} aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Compact search + segment filter */}
      {(viewMode === 'all' || Boolean(query) || selectedSegment !== 'all') && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_220px]">
          <label className="relative block">
            <span className="sr-only">Buscar templates</span>
            <Search
              size={13}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/45"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setViewMode('all');
              }}
              placeholder="Buscar por segmento ou nome do modelo…"
              data-testid="brand-templates-search"
              className="w-full rounded-xl border border-white/12 bg-black/40 py-2 pl-8 pr-3 text-xs text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
            />
          </label>
          <label className="relative block">
            <span className="sr-only">Escolher segmento</span>
            <Filter
              size={13}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/45"
            />
            <select
              aria-label="Escolher segmento de template"
              data-testid="brand-templates-segment-select"
              value={selectedSegment}
              onChange={(e) => {
                setSelectedSegment(e.target.value);
                setViewMode('all');
              }}
              className="w-full appearance-none rounded-xl border border-white/12 bg-black/50 py-2 pl-8 pr-6 text-xs text-white focus:border-white/35 focus:outline-none"
            >
              <option value="all">Todos os segmentos ({VISIBLE_TEMPLATES_CATALOG.length})</option>
              {allSegments.map((s) => (
                <option key={s.segment} value={s.segment}>
                  {s.segment} ({s.count})
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {/* Template Cards */}
      {visibleTemplates.length === 0 ? (
        <div className="mt-4 rounded-xl border border-white/10 bg-black/25 p-5 text-center text-xs text-white/65">
          Nenhum modelo encontrado para essa busca.
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {visibleTemplates.map((item) => {
            const isBusy = downloadingId === item.collection_id;
            const fb = feedbackById[item.collection_id];
            const attribution = getEffectiveAttributionText(item);

            return (
              <article
                key={item.collection_id}
                data-testid={`brand-template-card-${item.collection_id}`}
                className="flex flex-col rounded-xl border border-white/10 bg-black/35 p-3.5 transition hover:border-white/25"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-full border border-white/12 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-white/80">
                    {item.category}
                  </span>
                  <span className="text-[10px] text-white/45">
                    {formatArchiveSize(item.archive_size_bytes)} · {item.files_in_archive} arquivos
                  </span>
                </div>

                <h5 className="mt-2.5 text-sm font-semibold text-white">{item.name}</h5>
                <p className="mt-1 text-xs leading-relaxed text-white/65">{item.description_pt_br}</p>

                {/* Mandatory HTML5 UP attribution notice ONLY when legally required (no MIT labels) */}
                {attribution && (
                  <div
                    data-testid={`brand-template-attribution-${item.collection_id}`}
                    className="mt-2.5 rounded-md border border-amber-400/35 bg-amber-950/35 p-2 text-[10px] text-amber-100"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <strong className="text-amber-200">Crédito obrigatório (HTML5 UP)</strong>
                      <button
                        type="button"
                        onClick={() => handleCopyAttribution(item)}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-amber-100 hover:bg-amber-400/20"
                      >
                        {copiedId === item.collection_id ? (
                          <>
                            <Check size={9} /> Copiado
                          </>
                        ) : (
                          <>
                            <Copy size={9} /> Copiar
                          </>
                        )}
                      </button>
                    </div>
                    <p className="mt-0.5 leading-snug">{attribution}</p>
                  </div>
                )}

                <div className="mt-auto space-y-2 pt-3">
                  <button
                    type="button"
                    data-testid={`brand-template-preview-${item.collection_id}`}
                    onClick={() => {
                      setPreviewDevice('desktop');
                      setPreviewItem(item);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-[11.5px] font-semibold text-white transition hover:bg-white/[0.12]"
                  >
                    <Eye size={12} />
                    Prévia ilustrativa
                  </button>

                  {onApplyTemplate && (
                    <button
                      type="button"
                      disabled={applyingTemplateId === item.collection_id}
                      data-testid={`brand-template-apply-${item.collection_id}`}
                      onClick={() => void onApplyTemplate(item, mapTemplateToWebsiteTheme(item))}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[11.5px] font-semibold transition disabled:opacity-50 ${
                        appliedTemplateId === item.collection_id
                          ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                          : 'bg-[#E5484D] text-white hover:bg-[#dc3b40]'
                      }`}
                    >
                      {applyingTemplateId === item.collection_id ? (
                        <>
                          <Loader2 size={12} className="animate-spin" />
                          Aplicando no seu site…
                        </>
                      ) : appliedTemplateId === item.collection_id ? (
                        <>
                          <Check size={12} />
                          Tema aplicado
                        </>
                      ) : (
                        <>
                          <Sparkles size={12} />
                          Usar tema semelhante
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    data-testid={`brand-template-download-${item.collection_id}`}
                    onClick={() => void handleDownload(item)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[11.5px] font-semibold text-[#0A0A0C] transition hover:bg-white/90 disabled:opacity-50"
                  >
                    {isBusy ? (
                      <>
                        <Loader2 size={12} className="animate-spin" />
                        Gerando link…
                      </>
                    ) : (
                      <>
                        <Download size={12} />
                        Baixar site (.ZIP)
                      </>
                    )}
                  </button>

                  {fb && (
                    <p
                      role={fb.type === 'error' ? 'alert' : 'status'}
                      className={`mt-1.5 rounded-md px-2 py-1 text-[10.5px] ${
                        fb.type === 'error'
                          ? 'bg-red-950/50 text-red-200'
                          : 'bg-emerald-950/50 text-emerald-200'
                      }`}
                    >
                      {fb.message}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Interactive Live Site Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Prévia ao vivo do modelo ${previewItem.name}`}
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
        >
          <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b0c10] shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/60 px-4 py-3">
              <div>
                <h5 className="text-sm font-semibold text-white">
                  {previewItem.name} · <span className="text-white/60">{previewItem.category}</span>
                </h5>
                <p className="text-[11px] text-white/55">Prévia ilustrativa, não o arquivo original.</p>
                {previewItem.preview_url && <a href={previewItem.preview_url} target="_blank" rel="noopener noreferrer" className="text-[11px] text-white underline">Abrir demonstração oficial</a>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-full bg-white/[0.08] p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('desktop')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      previewDevice === 'desktop' ? 'bg-white text-black' : 'text-white/70'
                    }`}
                  >
                    <Monitor size={12} /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('mobile')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      previewDevice === 'mobile' ? 'bg-white text-black' : 'text-white/70'
                    }`}
                  >
                    <Smartphone size={12} /> Celular
                  </button>
                </div>

                {onApplyTemplate && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = previewItem;
                      setPreviewItem(null);
                      void onApplyTemplate(target, mapTemplateToWebsiteTheme(target));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#E5484D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#dc3b40]"
                  >
                    <Sparkles size={12} /> Usar tema semelhante
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleDownload(previewItem)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-white/90"
                >
                  <Download size={12} /> Baixar .ZIP
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  aria-label="Fechar prévia"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-auto bg-[#06070a] p-3">
              <iframe
                title={`Site ao vivo ${previewItem.name}`}
                srcDoc={previewHtml}
                sandbox="allow-scripts"
                className={`h-full rounded-xl bg-white ring-1 ring-white/15 transition-all ${
                  previewDevice === 'mobile' ? 'w-[375px]' : 'w-full'
                }`}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
