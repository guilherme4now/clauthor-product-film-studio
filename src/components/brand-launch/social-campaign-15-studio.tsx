import { useCallback, useEffect, useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Calendar,
  Check,
  Download,
  FileJson,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import { evaluateBrandConsistency } from '@/lib/branding/brand-consistency-checker';
import {
  SOCIAL_CAMPAIGN_FORMATS,
  SOCIAL_FORMAT_LABELS,
  SOCIAL_TONES_OF_VOICE,
  SOCIAL_TONE_LABELS,
  buildEditable15SocialMatrix,
  buildEditorialCalendar15,
  exportCampaignCalendarCsv,
  exportCampaignJson,
  type SocialCampaignFormat,
  type SocialCampaignPostItem,
  type SocialToneOfVoice,
} from '@/lib/branding/social-campaign-15';
import type { BrandReferenceCollection } from '@/lib/branding/reference-library';
import { listReferenceCollectionsFn } from '@/lib/branding/reference-library.functions';
import {
  enhanceSocialPostCopyFn,
  generateSocialCampaignArtFn,
} from '@/lib/branding/branding-studio.functions';
import { GenerationCacheBadge } from './generation-cost-banner';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E5484D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#d13b40] disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/80 hover:bg-white/10 disabled:opacity-50';

function triggerDownload(content: string, mime: string, fileName: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function SocialCampaign15Studio({
  projectId,
  dna,
}: {
  projectId: string;
  dna: BrandDNA;
}) {
  const fetchCollections = useServerFn(listReferenceCollectionsFn);
  const runGenerateArt = useServerFn(generateSocialCampaignArtFn);
  const runEnhanceCopy = useServerFn(enhanceSocialPostCopyFn);

  const [toneOfVoice, setToneOfVoice] = useState<SocialToneOfVoice>('premium');
  const [includeHashtags, setIncludeHashtags] = useState(true);
  const [collections, setCollections] = useState<BrandReferenceCollection[]>([]);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('');
  const [businessFactsRaw, setBusinessFactsRaw] = useState('');
  const [consentForLibrary, setConsentForLibrary] = useState(false);
  const [viewMode, setViewMode] = useState<'matrix' | 'calendar'>('matrix');

  const selectedCollection = useMemo(
    () => collections.find((c) => c.id === selectedCollectionId) ?? null,
    [collections, selectedCollectionId],
  );

  const [items, setItems] = useState<SocialCampaignPostItem[]>(() =>
    buildEditable15SocialMatrix({ dna, toneOfVoice: 'premium', includeHashtags: true }),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void fetchCollections({ data: { segment: dna.segment || dna.category } })
      .then((res) => {
        setCollections(res.collections);
        if (res.collections[0]) setSelectedCollectionId(res.collections[0].id);
      })
      .catch(() => {});
  }, [fetchCollections, dna.segment, dna.category]);

  const rebuildMatrix = useCallback(
    (nextTone = toneOfVoice, nextHashtags = includeHashtags, dirDoc = selectedCollection?.visualDirectionDoc) => {
      const facts = businessFactsRaw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      setItems(
        buildEditable15SocialMatrix({
          dna,
          toneOfVoice: nextTone,
          includeHashtags: nextHashtags,
          visualDirectionDoc: dirDoc,
          knownBusinessFacts: facts,
        }),
      );
    },
    [dna, toneOfVoice, includeHashtags, selectedCollection?.visualDirectionDoc, businessFactsRaw],
  );

  const updateItem = (id: string, patch: Partial<SocialCampaignPostItem>) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const merged = { ...item, ...patch };
        const report = evaluateBrandConsistency({
          dna,
          usedColors: dna.colorPalette.map((c) => c.hex),
          backgroundColor: dna.colors?.background || dna.colorPalette[1]?.hex,
          textColor: dna.colors?.text || dna.colorPalette[0]?.hex,
          usedFonts: [dna.typography.headings, dna.typography.body],
          hasLogo: true,
          format: merged.format,
          artText: merged.artText,
          captionText: merged.caption,
          visualDirectionUsed: selectedCollection?.visualDirectionDoc || dna.visualDirection,
          knownBusinessFacts: businessFactsRaw
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        });
        return {
          ...merged,
          brandAdherenceScore: report.score,
          consistencyReport: report,
        };
      }),
    );
  };

  const handleGenerateOne = async (item: SocialCampaignPostItem, forceNew = false) => {
    setBusyId(item.id);
    setError('');
    try {
      const res = await runGenerateArt({
        data: {
          projectId,
          visualDirectionDoc: selectedCollection?.visualDirectionDoc,
          referenceIds: selectedCollection?.assetIds.slice(0, 4),
          knownBusinessFacts: businessFactsRaw
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          forceNewGeneration: forceNew,
          consentForPlatformLibrary: consentForLibrary,
          post: {
            index: item.index,
            id: item.id,
            pillar: item.pillar,
            objective: item.objective,
            format: item.format,
            title: item.title,
            subtitle: item.subtitle,
            artText: item.artText,
            cta: item.cta,
            hook: item.hook,
            caption: item.caption,
            shortVariation: item.shortVariation,
            storyVariation: item.storyVariation,
            hashtags: item.hashtags,
            includeHashtags: item.includeHashtags,
            calendarDay: item.calendarDay,
            calendarStage: item.calendarStage,
            toneOfVoice: item.toneOfVoice,
            imageSuggestion: item.imageSuggestion,
            visualPrompt: item.visualPrompt,
          },
        },
      });
      if (!res.ok) {
        setError(res.error || 'Falha ao gerar arte.');
      }
      updateItem(item.id, {
        imageUrl: res.imageUrl,
        generationStatus: res.cacheState,
        provider: res.providerId,
        model: res.model,
        estimatedCostUsd: res.estimatedCostUsd,
        savedCostUsd: res.savedCostUsd,
        brandAdherenceScore: res.consistencyReport.score,
        consistencyReport: res.consistencyReport,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao gerar arte.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEnhanceCopy = async (item: SocialCampaignPostItem) => {
    setBusyId(`copy-${item.id}`);
    setError('');
    try {
      const res = await runEnhanceCopy({
        data: {
          projectId,
          toneOfVoice,
          knownBusinessFacts: businessFactsRaw
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          post: {
            title: item.title,
            subtitle: item.subtitle,
            pillar: item.pillar,
            objective: item.objective,
            artText: item.artText,
            cta: item.cta,
            hook: item.hook,
            caption: item.caption,
            shortVariation: item.shortVariation,
            storyVariation: item.storyVariation,
            hashtags: item.hashtags,
            includeHashtags: item.includeHashtags,
          },
        },
      });
      updateItem(item.id, {
        hook: res.hook,
        caption: res.caption,
        cta: res.cta,
        shortVariation: res.shortVariation,
        storyVariation: res.storyVariation,
        hashtags: res.hashtags,
        toneOfVoice,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao atualizar legenda.');
    } finally {
      setBusyId(null);
    }
  };

  const calendar = useMemo(() => buildEditorialCalendar15(items), [items]);
  const totals = useMemo(
    () =>
      items.reduce(
        (acc, it) => ({
          spent: acc.spent + it.estimatedCostUsd,
          saved: acc.saved + it.savedCostUsd,
          approved: acc.approved + (it.approvalStatus === 'approved' ? 1 : 0),
        }),
        { spent: 0, saved: 0, approved: 0 },
      ),
    [items],
  );
  const slug = (dna.brandName || dna.name).toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className={`${card} space-y-4 p-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              Matriz Editável de 15 Artes + Legendas + Calendário Editorial
            </h2>
            <p className="mt-0.5 text-xs text-white/60">
              3 institucionais · 3 educativos · 3 produto/serviço · 2 provas sociais · 2 CTAs · 2 promocionais. Edite os
              temas antes de gerar; o sistema consulta cache e o Brand Consistency Checker automaticamente.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className={viewMode === 'matrix' ? btnPrimary : btnGhost}
              onClick={() => setViewMode('matrix')}
            >
              Matriz (15)
            </button>
            <button
              type="button"
              className={viewMode === 'calendar' ? btnPrimary : btnGhost}
              onClick={() => setViewMode('calendar')}
            >
              <Calendar size={12} /> Calendário Editorial
            </button>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                triggerDownload(
                  exportCampaignCalendarCsv(items),
                  'text/csv;charset=utf-8',
                  `${slug}-calendario-15-posts.csv`,
                )
              }
            >
              <Download size={12} /> CSV
            </button>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                triggerDownload(
                  exportCampaignJson({
                    brandName: dna.brandName || dna.name,
                    brandDnaVersion: dna.version,
                    toneOfVoice,
                    visualDirectionDoc: selectedCollection?.visualDirectionDoc,
                    items,
                  }),
                  'application/json;charset=utf-8',
                  `${slug}-campanha-15-posts.json`,
                )
              }
            >
              <FileJson size={12} /> JSON
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="text-white/65">Tom de voz das postagens</span>
            <select
              value={toneOfVoice}
              onChange={(e) => {
                const next = e.target.value as SocialToneOfVoice;
                setToneOfVoice(next);
                rebuildMatrix(next, includeHashtags);
              }}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
            >
              {SOCIAL_TONES_OF_VOICE.map((t) => (
                <option key={t} value={t}>
                  {SOCIAL_TONE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="text-white/65">Direção visual da biblioteca Clauthor</span>
            <select
              value={selectedCollectionId}
              onChange={(e) => {
                setSelectedCollectionId(e.target.value);
                const col = collections.find((c) => c.id === e.target.value);
                rebuildMatrix(toneOfVoice, includeHashtags, col?.visualDirectionDoc);
              }}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
            >
              <option value="">Direção padrão do Brand DNA</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.segment})
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col justify-end gap-1.5 text-xs">
            <label className="flex items-center gap-2 text-white/80">
              <input
                type="checkbox"
                checked={includeHashtags}
                onChange={(e) => {
                  setIncludeHashtags(e.target.checked);
                  rebuildMatrix(toneOfVoice, e.target.checked);
                }}
                className="h-3.5 w-3.5 accent-[#E5484D]"
              />
              Incluir hashtags nas legendas
            </label>
            <label className="flex items-center gap-2 text-white/70">
              <input
                type="checkbox"
                checked={consentForLibrary}
                onChange={(e) => setConsentForLibrary(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#E5484D]"
              />
              Permitir que resultados sejam usados como referência geral do Clauthor
            </label>
          </div>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-white/65">
            Fatos reais do negócio (opcional — 1 por linha; nunca inventamos preços, descontos ou depoimentos)
          </span>
          <textarea
            rows={2}
            value={businessFactsRaw}
            onChange={(e) => setBusinessFactsRaw(e.target.value)}
            placeholder="Ex.: Atendimento em São Paulo com hora marcada. Avaliação inicial personalizada."
            className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
          />
        </label>

        <div className="flex flex-wrap items-center gap-4 text-[11px] text-white/65">
          <span>Aprovados: <strong className="text-emerald-300">{totals.approved}/15</strong></span>
          <span>Custo estimado: <strong className="text-white">US$ {totals.spent.toFixed(3)}</strong></span>
          <span>Economia pelo cache: <strong className="text-emerald-300">US$ {totals.saved.toFixed(3)}</strong></span>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200">
          {error}
        </p>
      )}

      {viewMode === 'calendar' ? (
        <div className={`${card} overflow-x-auto p-4`}>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-white/55">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Dia / Semana</th>
                <th className="py-2 pr-3">Pilar</th>
                <th className="py-2 pr-3">Formato</th>
                <th className="py-2 pr-3">Título</th>
                <th className="py-2 pr-3">Objetivo</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {calendar.map((entry) => (
                <tr key={entry.postId} className="text-white/80">
                  <td className="py-2 pr-3 font-mono">{entry.postIndex}</td>
                  <td className="py-2 pr-3">
                    <span className="font-medium text-white">{entry.dayLabel}</span>
                    <span className="block text-[10px] text-white/50">{entry.stage}</span>
                  </td>
                  <td className="py-2 pr-3">{entry.pillar}</td>
                  <td className="py-2 pr-3">{SOCIAL_FORMAT_LABELS[entry.format]}</td>
                  <td className="py-2 pr-3 font-medium text-white">{entry.title}</td>
                  <td className="py-2 pr-3 text-white/65">{entry.objective}</td>
                  <td className="py-2">{entry.approvalStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((item) => (
            <div key={item.id} className={`${card} space-y-3 p-4 text-xs`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                    #{item.index}
                  </span>
                  <span className="rounded-full bg-[#E5484D]/20 px-2 py-0.5 text-[10px] text-red-200">
                    {item.pillar}
                  </span>
                  <span className="text-[11px] text-white/50">{item.calendarDay}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {item.generationStatus !== 'idle' && (
                    <GenerationCacheBadge state={item.generationStatus} />
                  )}
                  <span
                    title={item.consistencyReport.plainLanguageSummary}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      item.consistencyReport.passed
                        ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                        : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    <ShieldCheck size={11} /> Marca {item.brandAdherenceScore}/100
                  </span>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  value={item.title}
                  onChange={(e) => updateItem(item.id, { title: e.target.value })}
                  placeholder="Título"
                  className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-white"
                />
                <select
                  value={item.format}
                  onChange={(e) =>
                    updateItem(item.id, { format: e.target.value as SocialCampaignFormat })
                  }
                  className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-white"
                >
                  {SOCIAL_CAMPAIGN_FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {SOCIAL_FORMAT_LABELS[f]}
                    </option>
                  ))}
                </select>
                <input
                  value={item.artText}
                  onChange={(e) => updateItem(item.id, { artText: e.target.value })}
                  placeholder="Texto curto na arte"
                  className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-white sm:col-span-2"
                />
                <input
                  value={item.cta}
                  onChange={(e) => updateItem(item.id, { cta: e.target.value })}
                  placeholder="CTA"
                  className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-white sm:col-span-2"
                />
              </div>

              {item.imageUrl && (
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  className="h-48 w-full rounded-xl border border-white/10 bg-black/40 object-contain"
                />
              )}

              <div className="space-y-1.5 rounded-xl bg-black/25 p-2.5">
                <p className="text-[11px] text-white/55">
                  <strong className="text-white/80">Gancho:</strong> {item.hook}
                </p>
                <textarea
                  rows={3}
                  value={item.caption}
                  onChange={(e) => updateItem(item.id, { caption: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-black/30 p-2 text-[11px] text-white/85"
                />
                <p className="text-[10.5px] text-white/55">
                  <strong>Curta:</strong> {item.shortVariation} · <strong>Story:</strong> {item.storyVariation}
                </p>
              </div>

              <p className="text-[11px] text-white/60">{item.consistencyReport.plainLanguageSummary}</p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    className={btnPrimary}
                    disabled={busyId === item.id}
                    onClick={() => void handleGenerateOne(item, false)}
                  >
                    {busyId === item.id ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    {item.imageUrl ? 'Regerar / Cache' : 'Gerar arte'}
                  </button>
                  <button
                    type="button"
                    className={btnGhost}
                    disabled={busyId === `copy-${item.id}`}
                    onClick={() => void handleEnhanceCopy(item)}
                  >
                    {busyId === `copy-${item.id}` ? <Loader2 size={11} className="animate-spin" /> : <Wand2 size={11} />}
                    Legenda IA
                  </button>
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => updateItem(item.id, { approvalStatus: 'approved' })}
                  >
                    <Check size={11} className="text-emerald-300" /> Aprovar
                  </button>
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => updateItem(item.id, { approvalStatus: 'rejected' })}
                  >
                    <X size={11} className="text-red-300" /> Rejeitar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
