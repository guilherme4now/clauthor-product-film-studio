import { BrandMarkIcon } from '@/components/brand-launch/brand-mark-icon';
import { useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  Filter,
  Globe,
  Layers,
  LoaderCircle,
  Monitor,
  Scale,
  Search,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';
import {
  TEMPLATES_CATALOG,
  filterTemplatesCatalog,
  formatArchiveSize,
  getEffectiveAttributionText,
  getTemplateProviders,
  getTemplateSegments,
  type TemplateCatalogItem,
} from '@/lib/templates/templates-catalog';
import { getTemplateDownloadUrl } from '@/lib/templates/templates-catalog.functions';
import { buildTemplateLivePreviewHtml } from '@/lib/templates/template-live-preview';

function triggerSignedDownload(url: string, filename: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function TemplatesCatalogPage() {
  const requestDownloadUrl = useServerFn(getTemplateDownloadUrl);

  const [query, setQuery] = useState('');
  const [selectedSegment, setSelectedSegment] = useState<string>('all');
  const [selectedProvider, setSelectedProvider] = useState<string>('all');
  const [onlyWithPreview, setOnlyWithPreview] = useState(false);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<
    Record<string, { type: 'ok' | 'error'; message: string }>
  >({});
  const [copiedAttrId, setCopiedAttrId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<TemplateCatalogItem | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');

  const previewHtml = useMemo(() => {
    if (!previewItem) return '';
    return buildTemplateLivePreviewHtml(previewItem);
  }, [previewItem]);

  const segments = useMemo(() => getTemplateSegments(TEMPLATES_CATALOG), []);
  const providers = useMemo(() => getTemplateProviders(TEMPLATES_CATALOG), []);

  const filteredTemplates = useMemo(
    () =>
      filterTemplatesCatalog(TEMPLATES_CATALOG, {
        query,
        segment: selectedSegment,
        provider: selectedProvider,
        onlyWithPreview,
      }),
    [query, selectedSegment, selectedProvider, onlyWithPreview],
  );

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedSegment !== 'all' ||
    selectedProvider !== 'all' ||
    onlyWithPreview;

  const resetFilters = () => {
    setQuery('');
    setSelectedSegment('all');
    setSelectedProvider('all');
    setOnlyWithPreview(false);
  };

  const handleDownload = async (item: TemplateCatalogItem) => {
    if (downloadingId) return;
    setDownloadingId(item.collection_id);
    setDownloadFeedback((prev) => {
      const next = { ...prev };
      delete next[item.collection_id];
      return next;
    });

    try {
      const res = await requestDownloadUrl({
        data: { collectionId: item.collection_id },
      });

      if (!res.ok) {
        setDownloadFeedback((prev) => ({
          ...prev,
          [item.collection_id]: {
            type: 'error',
            message: res.message,
          },
        }));
        return;
      }

      triggerSignedDownload(res.downloadUrl, res.filename);
      setDownloadFeedback((prev) => ({
        ...prev,
        [item.collection_id]: {
          type: 'ok',
          message: `Download iniciado (${res.filename}).`,
        },
      }));
    } catch {
      setDownloadFeedback((prev) => ({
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
    setCopiedAttrId(item.collection_id);
    window.setTimeout(() => {
      setCopiedAttrId((cur) => (cur === item.collection_id ? null : cur));
    }, 2400);
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-white">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 pb-20 pt-24 sm:px-6 lg:px-8">
        {/* Hero Header */}
        <header className="mb-8 rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#FCA5A5]">
            <Sparkles size={14} aria-hidden="true" />
            <span>Catálogo Oficial de Templates · Clauthor</span>
          </div>
          <h1 className="mt-3 font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-tight text-white sm:text-4xl">
            Templates de sites prontos para baixar e personalizar
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-300 sm:text-base">
            Explore {TEMPLATES_CATALOG.length} templates estáticos responsivos organizados por segmento.
            Todos os pacotes ZIP são entregues diretamente pelo Supabase Storage com licenças oficiais preservadas.
          </p>

          <div className="mt-5 flex flex-wrap gap-2 text-xs text-zinc-300">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1">
              <Layers size={13} aria-hidden="true" />
              {TEMPLATES_CATALOG.length} templates · {segments.length} segmentos
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1">
              <FileArchive size={13} aria-hidden="true" />
              Entrega via Supabase Storage (URLs assinadas)
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-amber-200">
              <Scale size={13} aria-hidden="true" />
              Templates HTML5 UP exigem atribuição visível (CC BY 3.0)
            </span>
          </div>
        </header>

        {/* Search & Filter Controls */}
        <section
          aria-label="Busca e filtros de templates"
          className="mb-8 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_280px]">
            <label className="relative block">
              <span className="sr-only">Buscar templates por nome, segmento ou descrição</span>
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nome, segmento, licença ou tecnologia (ex.: restaurante, SaaS, HTML5 UP)…"
                data-testid="templates-search-input"
                className="w-full rounded-xl border border-white/15 bg-black/50 py-2.5 pl-10 pr-9 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <X size={14} />
                </button>
              )}
            </label>

            <label className="relative block">
              <span className="sr-only">Filtrar por segmento</span>
              <Filter
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
              />
              <select
                aria-label="Filtrar por segmento"
                data-testid="templates-segment-select"
                value={selectedSegment}
                onChange={(e) => setSelectedSegment(e.target.value)}
                className="w-full appearance-none rounded-xl border border-white/15 bg-black/60 py-2.5 pl-10 pr-8 text-sm text-white focus:border-white/40 focus:outline-none"
              >
                <option value="all">Todos os segmentos ({TEMPLATES_CATALOG.length})</option>
                {segments.map((s) => (
                  <option key={s.segment} value={s.segment}>
                    {s.segment} ({s.count})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Provider pills + Preview toggle + Active count */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por fornecedor">
              <button
                type="button"
                onClick={() => setSelectedProvider('all')}
                aria-pressed={selectedProvider === 'all'}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  selectedProvider === 'all'
                    ? 'border-white bg-white text-black'
                    : 'border-white/15 bg-white/[0.04] text-zinc-300 hover:bg-white/10'
                }`}
              >
                Todos ({TEMPLATES_CATALOG.length})
              </button>
              {providers.map((p) => (
                <button
                  key={p.provider}
                  type="button"
                  onClick={() => setSelectedProvider(p.provider)}
                  aria-pressed={selectedProvider === p.provider}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    selectedProvider === p.provider
                      ? 'border-white bg-white text-black'
                      : 'border-white/15 bg-white/[0.04] text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  {p.provider} ({p.count})
                </button>
              ))}
              <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-3 py-1 text-xs text-zinc-300 hover:bg-white/[0.08]">
                <input
                  type="checkbox"
                  checked={onlyWithPreview}
                  onChange={(e) => setOnlyWithPreview(e.target.checked)}
                  className="accent-white"
                />
                <span>Com prévia ao vivo</span>
              </label>
            </div>

            <div className="flex items-center gap-3 text-xs text-zinc-400">
              <span data-testid="templates-results-count">
                Exibindo <strong className="text-white">{filteredTemplates.length}</strong> de{' '}
                {TEMPLATES_CATALOG.length} templates
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-full border border-white/20 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/10"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>

          {/* Quick segment chips */}
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" aria-label="Atalhos de segmentos">
            <button
              type="button"
              onClick={() => setSelectedSegment('all')}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                selectedSegment === 'all'
                  ? 'bg-white/20 text-white'
                  : 'bg-white/[0.04] text-zinc-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              Todos
            </button>
            {segments.map((s) => (
              <button
                key={`chip-${s.segment}`}
                type="button"
                onClick={() => setSelectedSegment(s.segment)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                  selectedSegment === s.segment
                    ? 'bg-white text-black'
                    : 'bg-white/[0.04] text-zinc-400 hover:bg-white/10 hover:text-white'
                }`}
              >
                {s.segment}
              </button>
            ))}
          </div>
        </section>

        {/* Results Grid */}
        {filteredTemplates.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] px-6 py-16 text-center">
            <p className="text-base font-semibold text-white">
              Nenhum template encontrado para os filtros atuais.
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              Tente outro termo de busca ou selecione outro segmento.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black hover:bg-white/90"
            >
              Mostrar todos os templates
            </button>
          </div>
        ) : (
          <section
            aria-label="Lista de templates"
            data-testid="templates-grid"
            className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
          >
            {filteredTemplates.map((item) => {
              const isDownloading = downloadingId === item.collection_id;
              const feedback = downloadFeedback[item.collection_id];
              const attributionText = getEffectiveAttributionText(item);

              return (
                <article
                  key={item.collection_id}
                  data-testid={`template-card-${item.collection_id}`}
                  className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition-colors hover:border-white/25"
                >
                  {/* Visual Preview Header */}
                  <div className="relative border-b border-white/10 bg-gradient-to-br from-white/[0.07] via-white/[0.02] to-transparent p-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex rounded-full border border-white/15 bg-black/50 px-2.5 py-0.5 text-[11px] font-medium text-zinc-200">
                        {item.category}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {formatArchiveSize(item.archive_size_bytes)} · {item.files_in_archive} arquivos
                      </span>
                    </div>

                    <div className="mt-4 flex items-end justify-between gap-2">
                      <div>
                        <h2 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                          {item.name}
                        </h2>
                      </div>

                      <button
                        type="button"
                        data-testid={`preview-link-${item.collection_id}`}
                        onClick={() => {
                          setPreviewDevice('desktop');
                          setPreviewItem(item);
                        }}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-white/20"
                      >
                        <Eye size={12} aria-hidden="true" />
                        Ver site ao vivo
                      </button>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <p className="text-sm leading-relaxed text-zinc-300">{item.description_pt_br}</p>

                    {/* Mandatory HTML5 UP Attribution Block ONLY when legally required (no MIT box) */}
                    {attributionText && (
                      <div
                        data-testid={`attribution-notice-${item.collection_id}`}
                        className="rounded-lg border border-amber-400/40 bg-amber-950/40 p-2.5 text-[11px] text-amber-100"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong className="font-semibold text-amber-200">
                            Atribuição obrigatória ({item.provider})
                          </strong>
                          <button
                            type="button"
                            onClick={() => handleCopyAttribution(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300/35 bg-amber-400/10 px-2 py-0.5 text-[10.5px] font-medium text-amber-100 hover:bg-amber-400/20"
                          >
                            {copiedAttrId === item.collection_id ? (
                              <>
                                <Check size={10} /> Copiado
                              </>
                            ) : (
                              <>
                                <Copy size={10} /> Copiar
                              </>
                            )}
                          </button>
                        </div>
                        <p className="mt-1 leading-snug text-amber-50/95">{attributionText}</p>
                        {item.source_license_page && (
                          <a
                            href={item.source_license_page}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-[10.5px] text-amber-200 underline underline-offset-2 hover:text-white"
                          >
                            Termos HTML5 UP
                            <ExternalLink size={10} aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="mt-auto space-y-2 pt-1">
                      <a
                        href="/space?view=brand-launch"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E5484D] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#dc3b40]"
                      >
                        <Sparkles size={14} aria-hidden="true" />
                        Usar na minha marca
                      </a>

                      <button
                        type="button"
                        disabled={isDownloading}
                        data-testid={`download-btn-${item.collection_id}`}
                        onClick={() => void handleDownload(item)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-black transition-colors hover:bg-white/90 disabled:opacity-60"
                      >
                        {isDownloading ? (
                          <>
                            <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
                            Gerando link seguro…
                          </>
                        ) : (
                          <>
                            <Download size={14} aria-hidden="true" />
                            Baixar site (.ZIP)
                          </>
                        )}
                      </button>

                      {feedback && (
                        <p
                          role={feedback.type === 'error' ? 'alert' : 'status'}
                          className={`mt-2 rounded-lg px-2.5 py-1.5 text-[11px] ${
                            feedback.type === 'error'
                              ? 'border border-red-400/35 bg-red-950/40 text-red-200'
                              : 'border border-emerald-400/35 bg-emerald-950/40 text-emerald-200'
                          }`}
                        >
                          {feedback.message}
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Legal & Attribution Footer Notice */}
        <section
          aria-label="Avisos de licença e atribuição"
          className="mt-10 rounded-2xl border border-white/10 bg-white/[0.02] p-5 text-xs leading-relaxed text-zinc-400"
        >
          <p className="text-amber-200/90">
            <strong>Atribuição HTML5 UP (CC BY 3.0):</strong> Modelos marcados com crédito obrigatório do{' '}
            <a
              href="https://html5up.net/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-white"
            >
              HTML5 UP
            </a>{' '}
            exigem crédito visível no site publicado (consulte{' '}
            <a
              href="https://html5up.net/license"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-white"
            >
              html5up.net/license
            </a>
            ).
          </p>
        </section>
      </main>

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
                <h3 className="text-sm font-semibold text-white">
                  {previewItem.name} · <span className="text-white/60">{previewItem.category}</span>
                </h3>
                <p className="text-[11px] text-white/55">{previewItem.description_pt_br}</p>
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

                <a
                  href="/space?view=brand-launch"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#E5484D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#dc3b40]"
                >
                  <BrandMarkIcon size={12} /> Usar na minha marca
                </a>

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

      <Footer />
    </div>
  );
}
