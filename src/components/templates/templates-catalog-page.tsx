import { useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  Filter,
  Globe,
  Info,
  Layers,
  LoaderCircle,
  Scale,
  Search,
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
  const [expandedNotesId, setExpandedNotesId] = useState<string | null>(null);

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
              const isNotesOpen = expandedNotesId === item.collection_id;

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
                      <span
                        className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
                          item.attribution_required
                            ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                            : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                        }`}
                      >
                        {item.provider}
                      </span>
                    </div>

                    <div className="mt-4 flex items-end justify-between gap-2">
                      <div>
                        <h2 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                          {item.name}
                        </h2>
                        <p className="mt-0.5 text-[11px] text-zinc-400">
                          {formatArchiveSize(item.archive_size_bytes)} · {item.files_in_archive} arquivos
                        </p>
                      </div>

                      {item.preview_url ? (
                        <a
                          href={item.preview_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`preview-link-${item.collection_id}`}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-white/20"
                        >
                          <Globe size={12} aria-hidden="true" />
                          Prévia ao vivo
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      ) : (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`source-preview-link-${item.collection_id}`}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/10"
                        >
                          Ver prévia/fonte
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <p className="text-sm leading-relaxed text-zinc-300">{item.description_pt_br}</p>

                    <div className="text-[11px] text-zinc-400">
                      <span className="font-medium text-zinc-300">Tecnologia:</span> {item.technology}
                    </div>

                    {item.technical_warning && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-500/[0.07] p-2.5 text-[11px] text-amber-100/90">
                        <AlertTriangle size={13} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
                        <span>{item.technical_warning}</span>
                      </div>
                    )}

                    {/* License Box */}
                    <div className="rounded-xl border border-white/10 bg-black/35 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                          <Scale size={12} aria-hidden="true" />
                          Licença
                        </span>
                        <a
                          href={item.license_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-zinc-300 underline underline-offset-2 hover:text-white"
                        >
                          Ver texto oficial
                          <ExternalLink size={10} aria-hidden="true" />
                        </a>
                      </div>
                      <p className="mt-1 text-[11.5px] text-zinc-300">{item.license}</p>

                      {/* Mandatory HTML5 UP Attribution Block */}
                      {attributionText && (
                        <div
                          data-testid={`attribution-notice-${item.collection_id}`}
                          className="mt-2.5 rounded-lg border border-amber-400/40 bg-amber-950/40 p-2.5 text-[11px] text-amber-100"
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
                              Termos de licença HTML5 UP
                              <ExternalLink size={10} aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedNotesId((cur) =>
                            cur === item.collection_id ? null : item.collection_id,
                          )
                        }
                        className="mt-2 inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200"
                      >
                        <Info size={11} aria-hidden="true" />
                        {isNotesOpen ? 'Ocultar avisos do pacote' : 'Ver avisos e caminho no Storage'}
                      </button>

                      {isNotesOpen && (
                        <div className="mt-2 space-y-1.5 border-t border-white/10 pt-2 text-[11px] text-zinc-400">
                          <p>{item.notes_pt_br}</p>
                          {item.included_notices && (
                            <p>
                              <strong className="text-zinc-300">Avisos incluídos:</strong>{' '}
                              {item.included_notices}
                            </p>
                          )}
                          <p className="font-mono text-[10.5px] text-zinc-300">
                            Storage: {item.archive_path}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Download Action */}
                    <div className="mt-auto pt-1">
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
                            Baixar template (.ZIP)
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
          <h2 className="text-sm font-semibold text-white">Avisos de licença e atribuição</h2>
          <p className="mt-1.5">
            Os templates disponibilizados neste catálogo são projetos front-end estáticos de terceiros e não
            incluem backend de produção, CMS ou hospedagem. Preserve sempre os arquivos de licença incluídos
            em cada pacote ZIP (<code>LICENSE-MIT.txt</code>, <code>CREDITS.txt</code> ou{' '}
            <code>ATTRIBUTION-REQUIRED.txt</code>).
          </p>
          <p className="mt-1.5 text-amber-200/90">
            <strong>Atribuição HTML5 UP (CC BY 3.0):</strong> Todos os templates do fornecedor{' '}
            <a
              href="https://html5up.net/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-white"
            >
              HTML5 UP
            </a>{' '}
            são licenciados sob Creative Commons Attribution 3.0 e exigem crédito visível no site publicado
            (consulte{' '}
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

      <Footer />
    </div>
  );
}
