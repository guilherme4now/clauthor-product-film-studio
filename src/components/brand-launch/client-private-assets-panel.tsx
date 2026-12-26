/**
 * Client Private Visual References Panel (up to 10 images per project/campaign/segment).
 *
 * Features:
 *  - Multi-image upload (up to 10 references), thumbnails, remove & replace individually
 *  - Per-image segment classification + automatic mixed-segment warning & user confirmation
 *  - Consolidated Visual Summary (colors, composition, style, lighting, typography, elements)
 *    persisted for automatic reuse in Logo, Social Media Arts (up to 15), and Website prompts
 *  - Anti-copy guardrail (style/direction only, never copying third-party logos/text)
 *  - Built-in Curated Licensed Reference Repository filterable by segment & format
 */
import { BrandingSegmentOptions } from '@/components/brand-launch/branding-segment-options';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { listPublishedBrandingCatalogFn } from '@/lib/branding/admin-branding-catalog.functions';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ImagePlus,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  searchBrandReferencesFn,
  uploadClientPrivateAssetFn,
} from '@/lib/branding/reference-library.functions';
import type { BrandReferenceAsset } from '@/lib/branding/reference-library';
import {
  BRANDING_SEGMENT_PROFILES,
  MAX_VISUAL_REFERENCES,
  buildConsolidatedReferenceSummary,
  detectSegmentFromFilenameOrText,
  filterCuratedReferences,
  resolveBrandingSegmentProfile,
  validateVisualReferencesBatch,
  type BrandingSegmentId,
  type ConsolidatedReferenceVisualSummary,
  type ProjectVisualReference,
  type ReferenceFormat,
  type CuratedReferenceEntry,
} from '@/lib/branding/segment-intelligence';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
}

function storageKey(projectId: string) {
  return `clauthor:branding:refs:${projectId}`;
}

function summaryStorageKey(projectId: string) {
  return `clauthor:branding:ref-summary:${projectId}`;
}

export function ClientPrivateAssetsPanel({
  projectId,
  segment,
  onSelectForGeneration,
  onSummaryChange,
}: {
  projectId: string;
  segment?: string;
  onSelectForGeneration?: (asset: { id: string; title: string; imageUrl: string }) => void;
  onSummaryChange?: (summary: ConsolidatedReferenceVisualSummary) => void;
}) {
  const searchFn = useServerFn(searchBrandReferencesFn);
  const uploadFn = useServerFn(uploadClientPrivateAssetFn);
  const listPublished = useServerFn(listPublishedBrandingCatalogFn);

  const defaultSegment = useMemo<BrandingSegmentId>(
    () => resolveBrandingSegmentProfile(segment).id,
    [segment],
  );

  const [targetSegment, setTargetSegment] = useState<BrandingSegmentId>(defaultSegment);
  const [references, setReferences] = useState<ProjectVisualReference[]>([]);
  const [confirmedMixed, setConfirmedMixed] = useState(false);
  const [serverAssets, setServerAssets] = useState<BrandReferenceAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [consentForPlatformLibrary, setConsentForPlatformLibrary] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [activeTab, setActiveTab] = useState<'uploads' | 'repository'>('uploads');
  const [repoFormat, setRepoFormat] = useState<ReferenceFormat | 'all'>('all');
  const [repoSearch, setRepoSearch] = useState('');
  const [publishedRepo, setPublishedRepo] = useState<CuratedReferenceEntry[]>([]);
  const [repoLoading, setRepoLoading] = useState(false);
  const [repoError, setRepoError] = useState(false);

  useEffect(() => {
    if (activeTab !== 'repository') return;
    let current = true;
    setPublishedRepo([]);
    setRepoLoading(true);
    setRepoError(false);
    void listPublished({ data: { segment: targetSegment, surface: 'branding' } })
      .then(collections => {
        if (!current) return;
        setPublishedRepo(collections.flatMap(collection => collection.items)
          .filter(item => item.segment === targetSegment && item.isPublished && item.src && item.license && item.usageAuthorization &&
            (item.kind === 'reference' || item.kind === 'visual_art' || item.kind === 'logo') &&
            ['feed','story','reels','carrossel','logo','site'].includes(item.format))
          .map(item => ({
            id: item.id, name: item.title, segment: item.segment, format: item.format as ReferenceFormat,
            campaign: item.campaign, style: item.style, theme: item.theme, source: item.sourceName,
            url: item.src, license: item.license, usageAuthorization: item.usageAuthorization, observation: item.observation || item.description,
          })));
      }).catch(() => { if (current) setRepoError(true); })
      .finally(() => { if (current) setRepoLoading(false); });
    return () => { current = false; };
  }, [activeTab, targetSegment, listPublished]);

  const multiInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);

  useEffect(() => {
    setTargetSegment(defaultSegment);
  }, [defaultSegment]);

  // Load saved local references + server private assets
  const load = useCallback(async () => {
    setLoading(true);
    try {
      let localRefs: ProjectVisualReference[] = [];
      if (typeof window !== 'undefined') {
        try {
          const raw = window.localStorage.getItem(storageKey(projectId));
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) localRefs = parsed.slice(0, MAX_VISUAL_REFERENCES);
          }
        } catch {
          /* ignore corrupted storage */
        }
      }

      const res = await searchFn({
        data: { projectId, includeClientPrivate: true, limit: MAX_VISUAL_REFERENCES },
      }).catch(() => ({ items: [] as Array<{ asset: BrandReferenceAsset }>, totalAccessible: 0 }));
      const rawAssets: BrandReferenceAsset[] = (res.items ?? []).map((r) => r.asset);
      const privateOnly = rawAssets.filter(
        (a: BrandReferenceAsset) => a.visibility === 'client_private',
      );
      setServerAssets(privateOnly);

      if (localRefs.length === 0 && privateOnly.length > 0) {
        localRefs = privateOnly.slice(0, MAX_VISUAL_REFERENCES).map((a: BrandReferenceAsset) => ({
          id: a.id,
          name: a.title,
          segment: resolveBrandingSegmentProfile(a.segment || segment).id,
          format: 'geral',
          imageUrl: a.previewUrl ?? undefined,
          dominantColors: a.analysis?.palette ?? a.predominantColors,
          composition: a.analysis?.structure,
          style: a.analysis?.photographicStyle ?? a.style,
          lighting: a.analysis?.lighting,
          typographyStyle: a.analysis?.approximateTypography,
          uploadedAt: a.createdAt,
        }));
      }
      setReferences(localRefs);
    } finally {
      setLoading(false);
    }
  }, [searchFn, projectId, segment]);

  useEffect(() => {
    void load();
  }, [load]);

  const batchValidation = useMemo(
    () => validateVisualReferencesBatch(references, targetSegment, confirmedMixed),
    [references, targetSegment, confirmedMixed],
  );

  const summary = useMemo(
    () =>
      buildConsolidatedReferenceSummary(references, targetSegment, {
        allowMixedSegments: confirmedMixed,
      }),
    [references, targetSegment, confirmedMixed],
  );

  // Persist references + consolidated visual summary so Logo, Social Arts & Website reuse it automatically
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(storageKey(projectId), JSON.stringify(references));
        window.localStorage.setItem(summaryStorageKey(projectId), summary.promptSummary);
      } catch {
        /* storage quota full — keep in memory */
      }
    }
    onSummaryChange?.(summary);
  }, [projectId, references, summary, onSummaryChange]);

  const handleMultiFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError('');
    setNotice('');

    const availableSlots = MAX_VISUAL_REFERENCES - references.length;
    if (availableSlots <= 0) {
      setError(`Limite atingido: você já enviou ${MAX_VISUAL_REFERENCES} de ${MAX_VISUAL_REFERENCES} referências. Remova ou substitua uma imagem.`);
      return;
    }

    const picked = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, availableSlots);
    if (picked.length === 0) {
      setError('Selecione apenas arquivos de imagem (PNG, JPG ou WebP).');
      return;
    }

    setUploading(true);
    try {
      const added: ProjectVisualReference[] = [];
      for (const file of picked) {
        const dataUrl = await readFileAsDataUrl(file);
        const detected = detectSegmentFromFilenameOrText(file.name) ?? targetSegment;
        const segProfile = BRANDING_SEGMENT_PROFILES[detected];

        let serverId = `ref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        let uploadedUrl = dataUrl;
        let analysisPalette: string[] | undefined;
        let analysisComp: string | undefined;
        let analysisStyle: string | undefined;
        let analysisMood: string | undefined;
        let analysisTypo: string | undefined;

        try {
          const res = await uploadFn({
            data: {
              projectId,
              title: file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Referência visual',
              type: 'social_post',
              segment: segProfile.label,
              imageDataUrl: dataUrl,
              predominantColors: [segProfile.palette.primary, segProfile.palette.accent],
            },
          });
          if (res?.asset) {
            serverId = res.asset.id;
            uploadedUrl = res.asset.previewUrl || dataUrl;
            analysisPalette = res.asset.analysis?.palette ?? res.asset.predominantColors;
            analysisComp = res.asset.analysis?.structure;
            analysisStyle = res.asset.analysis?.photographicStyle ?? res.asset.style;
            analysisMood = res.asset.analysis?.lighting;
            analysisTypo = res.asset.analysis?.approximateTypography;
          }
        } catch {
          // Keep local dataUrl reference even if backend storage is offline/mocked
        }

        added.push({
          id: serverId,
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 60),
          segment: detected,
          format: 'geral',
          dataUrl,
          imageUrl: uploadedUrl,
          dominantColors: analysisPalette?.length
            ? analysisPalette
            : [segProfile.palette.primary, segProfile.palette.secondary, segProfile.palette.accent],
          composition: analysisComp || 'Enquadramento limpo com foco principal e respiro visual',
          style: analysisStyle || `Direção visual para ${segProfile.label}`,
          lighting: analysisMood || 'Iluminação natural equilibrada',
          typographyStyle: analysisTypo || `${segProfile.typography.headings} + ${segProfile.typography.body}`,
          visualElements: segProfile.visualMotifs.slice(0, 4),
          uploadedAt: new Date().toISOString(),
        });
      }

      setReferences((prev) => [...prev, ...added].slice(0, MAX_VISUAL_REFERENCES));
      setConfirmedMixed(false);
      setNotice(
        `${added.length} referência(s) adicionada(s) e analisada(s) sem consumo de créditos. Resumo visual pronto para Logo, Artes e Site.`,
      );
      if (files.length > availableSlots) {
        setError(`Apenas as primeiras ${availableSlots} imagens foram adicionadas (limite de ${MAX_VISUAL_REFERENCES} por projeto).`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao processar imagens de referência.');
    } finally {
      setUploading(false);
      if (multiInputRef.current) multiInputRef.current.value = '';
    }
  };

  const handleReplaceFile = async (file: File | undefined) => {
    if (!file || !replacingId) return;
    setError('');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const detected = detectSegmentFromFilenameOrText(file.name);
      setReferences((prev) =>
        prev.map((r) =>
          r.id === replacingId
            ? {
                ...r,
                name: file.name.replace(/\.[^.]+$/, '').slice(0, 60),
                dataUrl,
                imageUrl: dataUrl,
                segment: detected ?? r.segment,
                uploadedAt: new Date().toISOString(),
              }
            : r,
        ),
      );
      setNotice('Referência substituída com sucesso.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao substituir referência.');
    } finally {
      setReplacingId(null);
      if (replaceInputRef.current) replaceInputRef.current.value = '';
    }
  };

  const handleRemove = (id: string) => {
    setReferences((prev) => prev.filter((r) => r.id !== id));
    setNotice('Referência removida.');
  };

  const handleUpdateSegment = (id: string, nextSeg: BrandingSegmentId) => {
    setReferences((prev) => prev.map((r) => (r.id === id ? { ...r, segment: nextSeg } : r)));
  };

  const handleAlignAllToTargetSegment = () => {
    setReferences((prev) => prev.map((r) => ({ ...r, segment: targetSegment })));
    setConfirmedMixed(false);
    setNotice(`Todas as referências foram classificadas em "${BRANDING_SEGMENT_PROFILES[targetSegment].label}".`);
  };

  const handleAddCuratedReference = (entry: CuratedReferenceEntry) => {
    if (references.length >= MAX_VISUAL_REFERENCES) {
      setError(`Você já atingiu o limite de ${MAX_VISUAL_REFERENCES} referências.`);
      return;
    }
    if (references.some((r) => r.imageUrl === entry.url)) {
      setNotice('Esta referência já está na sua lista do projeto.');
      return;
    }
    const segProfile = BRANDING_SEGMENT_PROFILES[entry.segment];
    setReferences((prev) => [
      ...prev,
      {
        id: `${entry.id}-${Date.now().toString(36)}`,
        name: entry.name,
        segment: entry.segment,
        format: entry.format,
        imageUrl: entry.url,
        dominantColors: [segProfile.palette.primary, segProfile.palette.secondary, segProfile.palette.accent],
        composition: entry.observation,
        style: entry.style,
        lighting: 'Iluminação coerente com o segmento',
        typographyStyle: `${segProfile.typography.headings} + ${segProfile.typography.body}`,
        visualElements: segProfile.visualMotifs.slice(0, 4),
        notes: `${entry.source} · ${entry.license}`,
        uploadedAt: new Date().toISOString(),
      },
    ]);
    setNotice(`Referência "${entry.name}" adicionada ao projeto.`);
    setActiveTab('uploads');
  };

  const filteredRepo = useMemo(() => {
    const legacy = filterCuratedReferences({ segment: targetSegment, format: repoFormat, query: repoSearch });
    const query = repoSearch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const published = publishedRepo.filter(item => item.segment === targetSegment &&
      (repoFormat === 'all' || item.format === repoFormat) &&
      (!query || `${item.name} ${item.style} ${item.campaign} ${item.theme}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(query)));
    return [...published, ...legacy.filter(item => !published.some(entry => entry.url === item.url))];
  }, [publishedRepo, targetSegment, repoFormat, repoSearch]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Lock size={14} className="text-emerald-400" aria-hidden="true" />
              Referências Visuais do Projeto ({references.length} / {MAX_VISUAL_REFERENCES})
            </h3>
            <p className="mt-0.5 text-xs text-white/60">
              Envie até {MAX_VISUAL_REFERENCES} referências para orientar <strong>Logo, Artes Sociais e Site</strong>.
              Uso exclusivo como direção de estilo — nunca copiamos textos ou logotipos de terceiros.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('uploads')}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                activeTab === 'uploads'
                  ? 'bg-white text-black'
                  : 'border border-white/15 text-white/70 hover:bg-white/10'
              }`}
            >
              Minhas referências ({references.length}/{MAX_VISUAL_REFERENCES})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('repository')}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${
                activeTab === 'repository'
                  ? 'bg-white text-black'
                  : 'border border-white/15 text-white/70 hover:bg-white/10'
              }`}
            >
              <BookOpen size={12} aria-hidden="true" /> Repositório Licenciado
            </button>
          </div>
        </div>

        {/* Segmento principal */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ref-target-seg" className="text-xs font-medium text-white/75">
              Segmento principal:
            </label>
            <select
              id="ref-target-seg"
              value={targetSegment}
              onChange={(e) => {
                setTargetSegment(e.target.value as BrandingSegmentId);
                setConfirmedMixed(false);
              }}
              className="rounded-lg border border-white/15 bg-[#121216] px-2.5 py-1.5 text-xs text-white"
            >
              <BrandingSegmentOptions />
            </select>
          </div>
          <span className="text-[11px] text-emerald-300">
            Enviar e organizar referências consome 0 créditos
          </span>
        </div>

        {activeTab === 'uploads' ? (
          <>
            {/* Multi-upload bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-white/20 bg-black/20 p-3.5">
              <div>
                <p className="text-xs font-medium text-white">
                  Envie até {MAX_VISUAL_REFERENCES} imagens de referência (PNG, JPG ou WebP)
                </p>
                <label className="mt-1.5 flex items-center gap-2 text-[11px] text-white/55">
                  <input
                    type="checkbox"
                    checked={consentForPlatformLibrary}
                    onChange={(e) => setConsentForPlatformLibrary(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-400"
                  />
                  Manter privado apenas neste projeto (desmarque somente se desejar compartilhar)
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={multiInputRef}
                  data-testid="references-multi-upload-input"
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleMultiFiles(e.target.files)}
                />
                <input
                  ref={replaceInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleReplaceFile(e.target.files?.[0])}
                />
                <button
                  type="button"
                  disabled={uploading || references.length >= MAX_VISUAL_REFERENCES}
                  onClick={() => multiInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#E5484D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d13b40] disabled:opacity-45"
                >
                  {uploading ? (
                    <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload size={13} aria-hidden="true" />
                  )}
                  {references.length >= MAX_VISUAL_REFERENCES
                    ? 'Limite de 10 atingido'
                    : `Enviar imagens (${MAX_VISUAL_REFERENCES - references.length} restante(s))`}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-2.5 text-xs text-red-200">
                {error}
              </p>
            )}
            {notice && (
              <p className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
                {notice}
              </p>
            )}

            {/* Mixed-segment guardrail banner */}
            {batchValidation.requiresUserConfirmation && (
              <div
                role="alert"
                data-testid="mixed-segment-warning"
                className="space-y-2 rounded-xl border border-amber-400/35 bg-amber-500/15 p-3 text-xs text-amber-100"
              >
                <p className="flex items-start gap-2 font-medium">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                  {batchValidation.warningMessage}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleAlignAllToTargetSegment}
                    className="rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-semibold text-black hover:bg-amber-300"
                  >
                    Classificar todas em {BRANDING_SEGMENT_PROFILES[targetSegment].label}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmedMixed(true)}
                    className="rounded-lg border border-amber-300/40 bg-black/25 px-3 py-1 text-[11px] font-medium text-amber-100 hover:bg-black/40"
                  >
                    Confirmar uso combinado dos segmentos
                  </button>
                </div>
              </div>
            )}

            {/* Thumbnails grid */}
            {loading ? (
              <p className="text-xs text-white/50">Carregando referências…</p>
            ) : references.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-black/20 p-5 text-center text-xs text-white/55">
                <ImagePlus size={20} className="mx-auto mb-2 text-white/40" aria-hidden="true" />
                Nenhuma referência enviada ainda. Suba até {MAX_VISUAL_REFERENCES} imagens ou escolha no{' '}
                <button
                  type="button"
                  onClick={() => setActiveTab('repository')}
                  className="font-semibold text-white underline"
                >
                  Repositório Licenciado
                </button>
                .
              </div>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {references.map((ref) => {
                  const isMismatch = ref.segment !== targetSegment;
                  return (
                    <div
                      key={ref.id}
                      data-testid={`reference-card-${ref.id}`}
                      className={`overflow-hidden rounded-xl border bg-black/35 ${
                        isMismatch && !confirmedMixed ? 'border-amber-400/50' : 'border-white/10'
                      }`}
                    >
                      <div className="relative aspect-square bg-black/50">
                        <img
                          src={ref.imageUrl || ref.dataUrl}
                          alt={ref.name}
                          className="h-full w-full object-cover"
                        />
                        {isMismatch && !confirmedMixed && (
                          <span className="absolute left-1.5 top-1.5 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-black">
                            Outro segmento
                          </span>
                        )}
                      </div>
                      <div className="space-y-1.5 p-2">
                        <p className="truncate text-[11px] font-medium text-white" title={ref.name}>
                          {ref.name}
                        </p>
                        <select
                          aria-label={`Segmento da referência ${ref.name}`}
                          value={ref.segment}
                          onChange={(e) => handleUpdateSegment(ref.id, e.target.value as BrandingSegmentId)}
                          className="w-full rounded-lg border border-white/10 bg-black/40 px-1.5 py-1 text-[10.5px] text-white/85"
                        >
                          <BrandingSegmentOptions optionClassName="bg-[#121216]" />
                        </select>
                        <div className="flex items-center justify-between gap-1 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setReplacingId(ref.id);
                              replaceInputRef.current?.click();
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-white/80 hover:bg-white/15"
                          >
                            <RefreshCw size={10} aria-hidden="true" /> Substituir
                          </button>
                          <button
                            type="button"
                            aria-label={`Remover referência ${ref.name}`}
                            onClick={() => handleRemove(ref.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-400/25 bg-red-500/10 px-2 py-1 text-[10px] text-red-200 hover:bg-red-500/20"
                          >
                            <Trash2 size={10} aria-hidden="true" /> Remover
                          </button>
                        </div>
                        {onSelectForGeneration && (ref.imageUrl || ref.dataUrl) && (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectForGeneration({
                                id: ref.id,
                                title: ref.name,
                                imageUrl: (ref.imageUrl || ref.dataUrl)!,
                              })
                            }
                            className="w-full rounded-md bg-emerald-500/15 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                          >
                            Aplicar na geração atual
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Consolidated Visual Summary reused in Logo, Social Arts & Website */}
            <div
              data-testid="consolidated-reference-summary"
              className="rounded-xl border border-emerald-400/20 bg-emerald-500/[0.06] p-3.5 text-xs space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold text-emerald-200">
                  <Sparkles size={13} aria-hidden="true" />
                  Resumo Visual Consolidado (aplicado automaticamente em Logo, Artes e Site)
                </span>
                <span className="text-[11px] text-emerald-200/80">
                  {summary.activeCount} ativa(s) · {summary.segmentLabel}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 text-[11px] text-white/80">
                <p>
                  <strong className="text-white">Paleta:</strong> {summary.colors.join(', ')}
                </p>
                <p>
                  <strong className="text-white">Tipografia:</strong> {summary.typography}
                </p>
                <p>
                  <strong className="text-white">Composição:</strong> {summary.composition}
                </p>
                <p>
                  <strong className="text-white">Iluminação & Estilo:</strong> {summary.lighting} · {summary.style}
                </p>
              </div>
              <p className="flex items-center gap-1.5 text-[10.5px] text-white/60">
                <ShieldCheck size={12} className="shrink-0 text-emerald-400" aria-hidden="true" />
                {summary.antiCopyRule}
              </p>
            </div>

            {serverAssets.length > 0 && (
              <p className="text-[11px] text-white/45">
                {serverAssets.length} arquivo(s) privado(s) sincronizado(s) na nuvem deste projeto.
              </p>
            )}
          </>
        ) : (
          /* Curated Licensed Reference Repository */
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={repoFormat}
                onChange={(e) => setRepoFormat(e.target.value as ReferenceFormat | 'all')}
                className="rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="all">Todos os formatos</option>
                <option value="feed">Feed</option>
                <option value="story">Story</option>
                <option value="reels">Reels</option>
                <option value="carrossel">Carrossel</option>
                <option value="logo">Logo</option>
                <option value="site">Site</option>
              </select>
              <input
                value={repoSearch}
                onChange={(e) => setRepoSearch(e.target.value)}
                placeholder="Filtrar por segmento, estilo ou campanha…"
                className="min-w-[220px] flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-white placeholder:text-white/40"
              />
            </div>

            {repoLoading && <p role="status" className="text-xs text-white/65">Carregando referências do segmento…</p>}
            {repoError && <p role="alert" className="text-xs text-amber-300">Não foi possível carregar o acervo do Admin. Tente abrir a aba novamente.</p>}
            {!repoLoading && filteredRepo.length === 0 && <p className="text-xs text-white/60">Nenhuma referência encontrada para este segmento.</p>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRepo.map((item) => {
                const alreadyAdded = references.some((r) => r.imageUrl === item.url);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-black/30"
                  >
                    <img src={item.url} alt={item.name} loading="lazy" className="h-52 w-full object-contain bg-black/20" />
                    <div className="flex flex-1 flex-col gap-1.5 p-3 text-[11px]">
                      <div className="flex flex-wrap gap-1">
                        <span className="rounded-full bg-white/10 px-2 py-0.5 font-semibold text-white">
                          {BRANDING_SEGMENT_PROFILES[item.segment].label}
                        </span>
                        <span className="rounded-full bg-sky-500/15 px-2 py-0.5 uppercase text-sky-200">
                          {item.format}
                        </span>
                      </div>
                      <p className="font-semibold text-white">{item.name}</p>
                      <p className="text-white/65">{item.observation}</p>
                      <p className="text-[10px] text-white/45">
                        <strong>Fonte:</strong> {item.source} · <strong>Licença:</strong> {item.license}
                      </p>
                      <button
                        type="button"
                        disabled={alreadyAdded || references.length >= MAX_VISUAL_REFERENCES}
                        onClick={() => handleAddCuratedReference(item)}
                        className="mt-auto inline-flex items-center justify-center gap-1 rounded-lg bg-white/10 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20 disabled:opacity-45"
                      >
                        {alreadyAdded ? (
                          <>
                            <Check size={12} aria-hidden="true" /> Adicionada ao projeto
                          </>
                        ) : (
                          'Usar como referência do projeto'
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
