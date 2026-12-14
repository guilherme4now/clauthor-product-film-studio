import { useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Filter,
  Globe,
  Loader2,
  Scale,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  TEMPLATES_CATALOG,
  filterTemplatesCatalog,
  formatArchiveSize,
  getEffectiveAttributionText,
  getTemplateSegments,
  recommendTemplatesForBrandSegment,
  type TemplateCatalogItem,
} from '@/lib/templates/templates-catalog';
import { getTemplateDownloadUrl } from '@/lib/templates/templates-catalog.functions';
import type { WebsiteTheme } from '@/lib/brand-launch/website';

export function mapTemplateToWebsiteTheme(item: TemplateCatalogItem): WebsiteTheme {
  const haystack = `${item.segment} ${item.name} ${item.description} ${(item.tags ?? []).join(' ')}`.toLowerCase();
  if (/restaurante|hamburgu|grill|burger|food|café|gastronomia|pizza|lanchonete/.test(haystack)) return 'burger_grill';
  if (/pet|veterin|cachorro|gato|animal/.test(haystack)) return 'pet_care';
  if (/barbear|barber|masculin|salon|estética masculina/.test(haystack)) return 'barber_club';
  if (/saúde|clínica|clinic|médic|odonto|health|hospital|terapia|bem-estar/.test(haystack)) return 'clinic_clean';
  if (/tech|saas|software|startup|app|ia|ai|dev|agência digital|dashboard/.test(haystack)) return 'tech_bento';
  if (/luxo|luxury|joia|imobili|arquitet|hotel|resort|premium|dark|black/.test(haystack)) return 'dark_luxury';
  if (/artesanal|artesanato|padaria|confeitaria|orgânic|flor|decoração|cafeteria/.test(haystack)) return 'artisan_warm';
  if (/moda|fashion|editorial|portfólio|portfolio|fotografia|revista|blog|estúdio/.test(haystack)) return 'editorial';
  return 'modern_bold';
}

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
}

export function BrandSegmentTemplatesSection({
  brandName,
  segmentContext,
  onApplyTemplate,
  appliedTemplateId,
  applyingTemplateId,
}: BrandSegmentTemplatesSectionProps) {
  const requestDownload = useServerFn(getTemplateDownloadUrl);

  const recommendation = useMemo(
    () => recommendTemplatesForBrandSegment(segmentContext, 6),
    [segmentContext],
  );
  const allSegments = useMemo(() => getTemplateSegments(TEMPLATES_CATALOG), []);

  const [viewMode, setViewMode] = useState<'recommended' | 'all'>('recommended');
  const [query, setQuery] = useState('');
  const [selectedSegment, setSelectedSegment] = useState<string>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [feedbackById, setFeedbackById] = useState<
    Record<string, { type: 'ok' | 'error'; message: string }>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visibleTemplates = useMemo(() => {
    if (viewMode === 'recommended' && !query.trim() && selectedSegment === 'all') {
      return recommendation.templates;
    }
    return filterTemplatesCatalog(TEMPLATES_CATALOG, {
      query,
      segment: selectedSegment,
    });
  }, [viewMode, query, selectedSegment, recommendation.templates]);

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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FCA5A5]">
            <Sparkles size={12} aria-hidden="true" />
            <span>Sites prontos para o seu segmento</span>
          </div>
          <h4 className="mt-1 text-sm font-semibold text-white sm:text-base">
            {brandName
              ? `Templates recomendados para ${brandName}`
              : 'Templates de sites recomendados para sua marca'}
          </h4>
          <p className="mt-0.5 text-xs text-white/60">
            {recommendation.isFallback
              ? 'Modelos versáteis prontos para baixar (.ZIP) e publicar. Use o filtro abaixo para escolher qualquer segmento.'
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
              Todos ({TEMPLATES_CATALOG.length})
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
              placeholder="Buscar por segmento, nome ou licença…"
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
              <option value="all">Todos os segmentos ({TEMPLATES_CATALOG.length})</option>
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
          Nenhum template encontrado para essa busca.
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
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      item.attribution_required
                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                        : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                    }`}
                  >
                    {item.provider}
                  </span>
                </div>

                <h5 className="mt-2.5 text-sm font-semibold text-white">{item.name}</h5>
                <p className="mt-1 text-xs leading-relaxed text-white/65">{item.description_pt_br}</p>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-white/50">
                  <span>
                    {formatArchiveSize(item.archive_size_bytes)} · {item.files_in_archive} arquivos
                  </span>
                  <a
                    href={item.preview_url || item.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-white/85 underline-offset-2 hover:underline"
                  >
                    <Globe size={11} aria-hidden="true" />
                    {item.preview_url ? 'Prévia ao vivo' : 'Ver prévia/fonte'}
                    <ExternalLink size={10} aria-hidden="true" />
                  </a>
                </div>

                {/* License & mandatory HTML5 UP attribution */}
                <div className="mt-2.5 rounded-lg border border-white/10 bg-white/[0.03] p-2 text-[10.5px] text-white/65">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 font-medium text-white/85">
                      <Scale size={11} aria-hidden="true" />
                      {item.provider === 'HTML5 UP' ? 'CC BY 3.0' : 'Licença MIT'}
                    </span>
                    <a
                      href={item.license_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] text-white/70 underline underline-offset-2 hover:text-white"
                    >
                      Licença
                    </a>
                  </div>
                  {attribution && (
                    <div
                      data-testid={`brand-template-attribution-${item.collection_id}`}
                      className="mt-1.5 rounded-md border border-amber-400/35 bg-amber-950/35 p-1.5 text-[10px] text-amber-100"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <strong className="text-amber-200">Atribuição obrigatória</strong>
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
                </div>

                <div className="mt-auto space-y-2 pt-3">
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
                          Aplicando no preview…
                        </>
                      ) : appliedTemplateId === item.collection_id ? (
                        <>
                          <Check size={12} />
                          Aplicado no meu site
                        </>
                      ) : (
                        <>
                          <Sparkles size={12} />
                          Testar no meu site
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
    </section>
  );
}
