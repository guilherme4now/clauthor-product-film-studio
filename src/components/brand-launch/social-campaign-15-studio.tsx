import { BrandCompleteOfferPreview } from './brand-project-media-panel';
import { buildSocialCampaignDownload, buildSocialArtDownload } from '@/lib/branding/social-campaign-download';
import { downloadZipArchive } from '@/lib/studio/zip-export';
import { BrandingSegmentOptions } from '@/components/brand-launch/branding-segment-options';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Calendar,
  Check,
  Columns2,
  Copy,
  Download,
  FileJson,
  Image as ImageIcon,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Aperture,
  SquarePen,
  X,
} from 'lucide-react';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import { evaluateBrandConsistency } from '@/lib/branding/brand-consistency-checker';
import { loadSocialCampaignDraftFn, saveSocialCampaignDraftFn } from '@/lib/branding/social-campaign-draft.functions';
import { mergePendingSocialMatrix, serializeSocialCampaignDraft, type SocialCampaignDraft, type ArtVersionRecord } from '@/lib/branding/social-campaign-draft';
import {
  SOCIAL_CAMPAIGN_FORMATS,
  SOCIAL_FORMAT_LABELS,
  SOCIAL_TONES_OF_VOICE,
  SOCIAL_TONE_LABELS,
  buildEditable15SocialMatrix,
  buildSocialArtVisualPrompt,
  buildEditorialCalendar15,
  exportCampaignCalendarCsv,
  exportCampaignJson,
  type SocialCampaignFormat,
  type SocialCampaignPostItem,
  type SocialToneOfVoice,
} from '@/lib/branding/social-campaign-15';
import type { BrandReferenceCollection } from '@/lib/branding/reference-library';
import { premiumPostDirection, PREMIUM_SOCIAL_PREFIX } from '@/lib/branding/premium-social-directions';
import { listReferenceCollectionsFn } from '@/lib/branding/reference-library.functions';
import {
  enhanceSocialPostCopyFn,
  planSocialEditorialCampaignFn,
  generateSocialCampaignArtFn,
} from '@/lib/branding/branding-studio.functions';
import {
  MAX_IMAGE_VARIATIONS,
  VARIATION_LIMIT_REACHED_MESSAGE,
  getBrandingVariationStatus,
} from '@/lib/branding/branding-entitlements';
import {
  BRANDING_SEGMENT_PROFILES,
  resolveBrandingSegmentProfile,
  type BrandingSegmentId,
} from '@/lib/branding/segment-intelligence';
import { BrandingEntitlementBar, useBrandingEntitlement } from './branding-entitlement-bar';
import { BrandCanvasEditor } from './brand-canvas-editor';
import { GenerationCacheBadge } from './generation-cost-banner';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E5484D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#d13b40] disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/80 hover:bg-white/10 disabled:opacity-50';

type CampaignChannelPreset = 'all' | 'feed' | 'story' | 'reels' | 'carrossel';

// A remount in the same browser tab must wait for the previous component's
// in-flight art and draft writes. Only promises are retained, never credentials.
const pendingArtByProject = new Map<string, Promise<string | null>>();
const pendingSaveByProject = new Map<string, Promise<boolean>>();
const normalizeBusinessFacts = (raw: string) => raw.split('\n').map(f => f.trim().slice(0, 240)).filter(Boolean).slice(0, 12);
function formatForChannel(channel: CampaignChannelPreset): SocialCampaignFormat | null {
  return channel === 'feed' ? 'feed-4-5' : channel === 'story' ? 'story-9-16'
    : channel === 'reels' ? 'reel-cover-9-16' : channel === 'carrossel' ? 'feed-1-1' : null;
}

function triggerDownload(content: string, mime: string, fileName: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

function readSavedReferenceSummary(projectId: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(`clauthor:branding:ref-summary:${projectId}`) || '';
  } catch {
    return '';
  }
}

// Remount project-scoped state (including private reference photos) when switching brands.
export function SocialCampaign15Studio(props: {
  projectId: string;
  dna: BrandDNA;
  brandLogoUrl?: string;
  chatRequest?: { id: number; text: string };
  focusGeneration?: boolean;
  onContinueTo?: (target: 'mockups' | 'website' | 'influencer') => void;
  influencerEnabled?: boolean;
  onActivityChange?: (activity: 'idle' | 'single' | 'batch') => void;
}) {
  return <SocialCampaign15StudioSession key={props.projectId} {...props} />;
}

function SocialCampaign15StudioSession({
  projectId,
  dna,
  brandLogoUrl,
  chatRequest,
  focusGeneration,
  onContinueTo,
  influencerEnabled,
  onActivityChange,
}: {
  projectId: string;
  dna: BrandDNA;
  brandLogoUrl?: string;
  chatRequest?: { id: number; text: string };
  focusGeneration?: boolean;
  onContinueTo?: (target: 'mockups' | 'website' | 'influencer') => void;
  influencerEnabled?: boolean;
  onActivityChange?: (activity: 'idle' | 'single' | 'batch') => void;
}) {
  const fetchCollections = useServerFn(listReferenceCollectionsFn);
  const runGenerateArt = useServerFn(generateSocialCampaignArtFn);
  const runPlanEditorial = useServerFn(planSocialEditorialCampaignFn);
  const planningLock = useRef(false);
  const runEnhanceCopy = useServerFn(enhanceSocialPostCopyFn);
  const loadDraft = useServerFn(loadSocialCampaignDraftFn);
  const saveDraft = useServerFn(saveSocialCampaignDraftFn);
  const draftApi = useRef({ loadDraft, saveDraft });
  draftApi.current = { loadDraft, saveDraft };
  const [draftStatus, setDraftStatus] = useState<'loading'|'ready'|'saving'|'saved'|'error'|'load_error'>('loading');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const savedSnapshot = useRef('');
  const queuedSnapshot = useRef<string | null>(null);
  const saveQueue = useRef<Promise<boolean>>(Promise.resolve(true));
  const [draftDnaVersion, setDraftDnaVersion] = useState(dna.version);
  const { entitlement, setEntitlement, loading: creditsLoading, refresh: refreshCredits, downloadLockError, requestAuthorizedDownload } =
    useBrandingEntitlement();

  const initialSegment = useMemo<BrandingSegmentId>(
    () => resolveBrandingSegmentProfile(dna.segment || dna.category || dna.description).id,
    [dna.segment, dna.category, dna.description],
  );

  const [segment, setSegment] = useState<BrandingSegmentId>(initialSegment);
  const [campaignTheme, setCampaignTheme] = useState(
    () => dna.specialty?.trim() || BRANDING_SEGMENT_PROFILES[initialSegment].socialCampaignThemes[0] || '',
  );
  const [channelPreset, setChannelPreset] = useState<CampaignChannelPreset>('all');
  const artQuantity = 15;
  const [campaignPhoto, setCampaignPhoto] = useState<string>();
  const [customerPhotos, setCustomerPhotos] = useState<Record<string, string>>({});
  const [toneOfVoice, setToneOfVoice] = useState<SocialToneOfVoice>('premium');
  const [includeHashtags, setIncludeHashtags] = useState(true);
  const [collections, setCollections] = useState<BrandReferenceCollection[]>([]);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('');
  const [businessFactsRaw, setBusinessFactsRaw] = useState('');
  const [appliedChatRequest, setAppliedChatRequest] = useState<number | null>(null);
  const [consentForLibrary, setConsentForLibrary] = useState(false);
  const [viewMode, setViewMode] = useState<'matrix' | 'calendar'>('matrix');
  const [galleryFilter, setGalleryFilter] = useState<'all' | 'ready' | 'pending' | 'unavailable'>('all');

  const [variationCounts, setVariationCounts] = useState<Record<string, number>>({});
  const [versionHistory, setVersionHistory] = useState<Record<string, ArtVersionRecord[]>>({});
  const [comparingId, setComparingId] = useState<string | null>(null);
  const [canvasArtId, setCanvasArtId] = useState<string | null>(null);
  const inFlightIds = useRef<Set<string>>(new Set());
  const batchInFlight = useRef(false);
  const [batchRunning,setBatchRunning] = useState(false);
  const generationRef = useRef<HTMLDivElement>(null);
  const [stopRequested, setStopRequested] = useState(false);
  const stopAfterCurrent = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; stopAfterCurrent.current = true; };
  }, [projectId]);

  const segmentProfile = BRANDING_SEGMENT_PROFILES[segment];

  const selectedCollection = useMemo(
    () => collections.find((c) => c.id === selectedCollectionId) ?? null,
    [collections, selectedCollectionId],
  );

  const [items, setItems] = useState<SocialCampaignPostItem[]>(() =>
    buildEditable15SocialMatrix({ dna, toneOfVoice: 'premium', includeHashtags: true }),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  useEffect(() => {
    onActivityChange?.(batchRunning ? 'batch' : busyId ? 'single' : 'idle');
  }, [batchRunning, busyId, onActivityChange]);
  useEffect(() => () => { onActivityChange?.('idle'); }, [onActivityChange]);
  const [editCommands, setEditCommands] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [downloadingCampaign, setDownloadingCampaign] = useState(false);
  const [downloadingArt, setDownloadingArt] = useState<string | null>(null);
  const downloadInFlight = useRef(false);
  const [research, setResearch] = useState<SocialCampaignDraft['research']>();

  useEffect(() => {
    let active = true;
    setDraftStatus('loading');
    // Returning quickly after closing an in-progress campaign must not load
    // a snapshot older than the art that is currently being saved.
    void (async () => {
      await pendingArtByProject.get(projectId)?.catch(() => null);
      await pendingSaveByProject.get(projectId)?.catch(() => false);
      if (!active) return null;
      return draftApi.current.loadDraft({ data: { projectId } });
    })().then(draft => {
      if (!active) return;
      if (draft) {
        setSegment(draft.segment);
        setCampaignTheme(draft.campaignTheme);
        setChannelPreset(draft.channelPreset);
        setToneOfVoice(draft.toneOfVoice);
        setIncludeHashtags(draft.includeHashtags);
        setSelectedCollectionId(draft.selectedCollectionId);
        setBusinessFactsRaw(draft.businessFactsRaw);
        setDraftDnaVersion(draft.dnaVersion);
        setResearch(draft.research);
        // Older drafts allowed partial campaigns. Keep already generated or edited posts, fill missing slots.
        const profile = BRANDING_SEGMENT_PROFILES[draft.segment];
        const fullMatrix = buildEditable15SocialMatrix({
          dna: { ...dna, segment: profile.label, category: profile.label },
          toneOfVoice: draft.toneOfVoice, includeHashtags: draft.includeHashtags,
          knownBusinessFacts: normalizeBusinessFacts(draft.businessFactsRaw),
          premiumCollectionId: draft.selectedCollectionId,
        });
        const byIndex = new Map(draft.items.map(item => [item.index, item]));
        setItems(fullMatrix.map(item => byIndex.get(item.index) ?? {
          ...item, format: formatForChannel(draft.channelPreset) ?? item.format,
        }));
        setVersionHistory(Object.fromEntries(Object.entries(draft.versionHistory).map(([id, versions]) =>
          [id, versions.map(version => ({ ...version, imageUrl: version.imageUrl ?? '' }))])));
      }
      setDraftStatus('ready');
    }).catch(() => { if (active) setDraftStatus('load_error'); });
    return () => { active = false; };
  }, [projectId, loadAttempt]);

  const draft = useMemo<SocialCampaignDraft>(() => ({
    schemaVersion: 1, dnaVersion: draftDnaVersion, segment, campaignTheme,
    channelPreset, artQuantity, toneOfVoice, includeHashtags, selectedCollectionId,
    businessFactsRaw, items, versionHistory, research,
  }), [draftDnaVersion, segment, campaignTheme, channelPreset, artQuantity, toneOfVoice,
    includeHashtags, selectedCollectionId, businessFactsRaw, items, versionHistory, research]);

  const persistDraft = useCallback((snapshot: SocialCampaignDraft): Promise<boolean> => {
    let normalized: SocialCampaignDraft;
    try { normalized = serializeSocialCampaignDraft(snapshot); }
    catch { if (mounted.current) setDraftStatus('error'); return Promise.resolve(false); }
    const serialized = JSON.stringify(normalized);
    if (serialized === queuedSnapshot.current) return saveQueue.current;
    if (queuedSnapshot.current === null && serialized === savedSnapshot.current) return Promise.resolve(true);
    queuedSnapshot.current = serialized;
    if (mounted.current) setDraftStatus('saving');
    const previous = pendingSaveByProject.get(projectId) ?? Promise.resolve(true);
    const work = previous.catch(() => false).then(async () => {
      try {
        if (serialized !== savedSnapshot.current) {
          const result = await draftApi.current.saveDraft({ data: { projectId, draft: normalized } });
          if (!result.saved) throw new Error('Salvamento não confirmado.');
          savedSnapshot.current = serialized;
        }
        if (queuedSnapshot.current === serialized) {
          queuedSnapshot.current = null;
          if (mounted.current) setDraftStatus('saved');
        }
        return true;
      } catch {
        if (queuedSnapshot.current === serialized) {
          queuedSnapshot.current = null;
          if (mounted.current) setDraftStatus('error');
        }
        return false;
      }
    });
    saveQueue.current = work;
    pendingSaveByProject.set(projectId, work);
    void work.then(() => { if (pendingSaveByProject.get(projectId) === work) pendingSaveByProject.delete(projectId); });
    return work;
  }, [projectId]);

  useEffect(() => {
    if (!batchRunning && !busyId) return;
    const onUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [batchRunning, busyId]);

  const canEditDraft = draftStatus !== 'loading' && draftStatus !== 'load_error';
  useEffect(() => {
    if (!canEditDraft || !focusGeneration) return;
    const frame = requestAnimationFrame(() => generationRef.current?.scrollIntoView?.({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [canEditDraft, focusGeneration]);
  useEffect(() => {
    if (!canEditDraft || !chatRequest || appliedChatRequest === chatRequest.id || batchRunning || busyId) return;
    setCampaignTheme(chatRequest.text.slice(0, 600));
    setAppliedChatRequest(chatRequest.id);
    setNotice('Pedido do chat aplicado ao tema. Revise o planejamento antes de gerar. As artes prontas foram preservadas.');
  }, [canEditDraft, chatRequest, appliedChatRequest, batchRunning, busyId]);

  const latestDraft = useRef({ canEditDraft, draft });
  latestDraft.current = { canEditDraft, draft };
  useEffect(() => () => {
    if (latestDraft.current.canEditDraft) void persistDraft(latestDraft.current.draft);
  }, [persistDraft]);
  useEffect(() => {
    if (!canEditDraft) return;
    // Read at execution time: a timer created before a generation must never
    // overwrite the newly checkpointed asset with an older render snapshot.
    const timeout = window.setTimeout(() => {
      if (latestDraft.current.canEditDraft) void persistDraft(latestDraft.current.draft);
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [canEditDraft, draft, persistDraft]);

  useEffect(() => {
    if (!canEditDraft) return;
    let active = true;
    void fetchCollections({ data: { segment: segmentProfile.label } })
      .then((res) => {
        if (!active) return;
        setCollections(res.collections);
        setSelectedCollectionId(current => current || res.collections[0]?.id || '');
      })
      .catch(() => { if (active) { setCollections([]); } });
    return () => { active = false; };
  }, [fetchCollections, segmentProfile.label, canEditDraft]);

  const effectiveVisualDirection = useMemo(() => {
    const savedRefs = readSavedReferenceSummary(projectId);
    return [
      `SEGMENTO: ${segmentProfile.label}`,
      campaignTheme.trim() ? `TEMA DA CAMPANHA: ${campaignTheme.trim()}` : '',
      `MOTIVOS VISUAIS DO SEGMENTO: ${segmentProfile.visualMotifs.join(', ')}`,
      `PROIBIDO USAR ELEMENTOS FORA DO SEGMENTO: ${segmentProfile.forbiddenElements.join(', ')}`,
      selectedCollection?.visualDirectionDoc || '',
      savedRefs,
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 2350);
  }, [projectId, segmentProfile, campaignTheme, selectedCollection?.visualDirectionDoc]);

  const rebuildMatrix = useCallback(
    (
      nextTone = toneOfVoice,
      nextHashtags = includeHashtags,
      dirDoc = effectiveVisualDirection,
      nextChannel: CampaignChannelPreset = channelPreset,
      nextSegment = segment,
      nextCollectionId = selectedCollectionId,
    ) => {
      const nextProfile = BRANDING_SEGMENT_PROFILES[nextSegment];
      const facts = businessFactsRaw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const base = buildEditable15SocialMatrix({
        dna: { ...dna, segment: nextProfile.label, category: nextProfile.label },
        toneOfVoice: nextTone,
        includeHashtags: nextHashtags,
        visualDirectionDoc: dirDoc,
        knownBusinessFacts: facts,
        premiumCollectionId: nextCollectionId,
      });
      const formatOverride = formatForChannel(nextChannel);
      setItems(current => mergePendingSocialMatrix(current,
        base.map((it) => ({ ...it, format: formatOverride ?? it.format }))));
      setDraftDnaVersion(dna.version);
    },
    [dna, segment, selectedCollectionId, toneOfVoice, includeHashtags, effectiveVisualDirection, channelPreset, businessFactsRaw],
  );

  const visibleItems = useMemo(() => items.slice(0, Math.max(1, Math.min(15, artQuantity))), [items, artQuantity]);

  const getItemVariationCount = useCallback(
    (postId: string): number => {
      const serverCount = entitlement
        ? getBrandingVariationStatus(entitlement.variationCounts, projectId, `social-art-${postId}`).used
        : 0;
      return Math.min(MAX_IMAGE_VARIATIONS, Math.max(serverCount, variationCounts[postId] ?? 0));
    },
    [entitlement, projectId, variationCounts],
  );

  const mergeItemPatch = (item: SocialCampaignPostItem, patch: Partial<SocialCampaignPostItem>): SocialCampaignPostItem => {
    const changed = Object.entries(patch).some(([key, value]) =>
      key !== 'approvalStatus' && key !== 'consistencyReport' && key !== 'brandAdherenceScore' &&
      item[key as keyof SocialCampaignPostItem] !== value);
    const merged = { ...item, ...patch, ...(changed ? { approvalStatus: 'pending' as const } : {}) };
    const report = patch.consistencyReport ?? evaluateBrandConsistency({
      dna,
      usedColors: dna.colorPalette.map((c) => c.hex),
      backgroundColor: dna.colors?.background || dna.colorPalette[1]?.hex,
      textColor: dna.colors?.text || dna.colorPalette[0]?.hex,
      usedFonts: [dna.typography.headings, dna.typography.body],
      hasLogo: Boolean(brandLogoUrl),
      format: merged.format,
      artText: [merged.artText, merged.subtitle].join(' '),
      captionText: [merged.caption, merged.cta, merged.hook, merged.shortVariation, merged.storyVariation, ...merged.hashtags].join(' '),
      visualDirectionUsed: effectiveVisualDirection || dna.visualDirection,
      knownBusinessFacts: normalizeBusinessFacts(businessFactsRaw),
    });
    return {
      ...merged,
      approvalStatus: merged.approvalStatus === 'approved' && (!merged.imageUrl || !report.passed) ? 'pending' : merged.approvalStatus,
      brandAdherenceScore: report.score,
      consistencyReport: report,
    };
  };

  const updateItem = (id: string, patch: Partial<SocialCampaignPostItem>, expected?: SocialCampaignPostItem) => {
    setItems(prev => prev.map(item => item.id !== id || (expected && item !== expected) ? item : mergeItemPatch(item, patch)));
  };

  const handleDuplicateItem = (source: SocialCampaignPostItem) => {
    if (items.length >= 15) {
      setNotice('Você já possui 15 artes na campanha (limite máximo de 15 artes).');
      return;
    }
    const copyId = `${source.id}-copy-${Date.now().toString(36)}`;
    const copy: SocialCampaignPostItem = {
      ...source,
      id: copyId,
      index: items.length + 1,
      title: `${source.title} (Cópia)`,
      approvalStatus: 'pending',
    };
    setItems((prev) => [...prev, copy]);
    setNotice(`Arte #${source.index} duplicada como #${copy.index} (0 créditos).`);
  };

  const selectCustomerPhoto = async (id: string | null, file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Escolha uma imagem JPG, PNG ou WebP de até 5 MB.');
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Imagem inválida.'));
        reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
        reader.readAsDataURL(file);
      });
      if (!mounted.current) return;
      if (id === null) setCampaignPhoto(dataUrl);
      else setCustomerPhotos(current => ({ ...current, [id]: dataUrl }));
      setError('');
    } catch {
      setError('Não foi possível abrir a foto. Tente outro arquivo.');
    }
  };

  const performGenerateOne = async (
    item: SocialCampaignPostItem,
    isRegeneration = false,
    editInstruction?: string,
  ): Promise<string | null> => {
    if (!mounted.current || stopAfterCurrent.current || planningLock.current || inFlightIds.current.size > 0) return null;
    if (draftDnaVersion !== dna.version) { setError('O DNA mudou. Atualize o planejamento antes de gerar novas artes.'); return null; }
    if (item.generatedAssetId && !item.imageUrl) { setError('A imagem salva está indisponível. Recarregue a campanha antes de gerar novamente.'); return null; }

    if (editInstruction && !item.generatedAssetId) { setError('Esta versão não tem uma imagem original disponível para edição por IA. Use o Canvas.'); return null; }

    const currentVarCount = getItemVariationCount(item.id);
    if (isRegeneration && currentVarCount >= MAX_IMAGE_VARIATIONS) {
      setError(VARIATION_LIMIT_REACHED_MESSAGE);
      return null;
    }

    inFlightIds.current.add(item.id);
    setBusyId(item.id);
    setError('');
    setNotice('');
    try {
      // Persist the exact briefing before spending a credit. Failure blocks
      // generation; after success, checkpoint the result before the next art.
      if (!await persistDraft(latestDraft.current.draft)) {
        if (mounted.current) setError('Não foi possível salvar a campanha. Salve antes de gerar.');
        return null;
      }
      if (!mounted.current || stopAfterCurrent.current) return null;
      const res = await runGenerateArt({
        data: {
          projectId,
          expectedDnaVersion: draftDnaVersion,
          campaignSegment: segment,
          collectionId: selectedCollection?.id,
          visualDirectionDoc: effectiveVisualDirection,
          referenceIds: editInstruction ? undefined : selectedCollection?.assetIds.length
            ? [selectedCollection.assetIds.includes(item.referenceAssetId ?? '') ? item.referenceAssetId! : selectedCollection.assetIds[(item.index - 1) % selectedCollection.assetIds.length]!]
            : item.referenceAssetId ? [item.referenceAssetId] : undefined,
          editInstruction,
          sourceAssetId: editInstruction ? item.generatedAssetId ?? undefined : undefined,
          clientReferenceImageDataUrl: editInstruction ? undefined : (customerPhotos[item.id] ?? campaignPhoto),
          knownBusinessFacts: normalizeBusinessFacts(businessFactsRaw),
          forceNewGeneration: isRegeneration,
          isVariation: isRegeneration,
          requestId: `social-${item.id}-${Date.now().toString(36)}`,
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
            visualPrompt: `${item.visualPrompt}\n${effectiveVisualDirection}`.slice(0, 2390),
          },
        },
      });
      if (res.entitlement && mounted.current) setEntitlement(res.entitlement);
      if (!res.ok || !res.imageUrl) {
        if (mounted.current) setError(res.error || 'Falha técnica ao gerar esta arte — seu crédito e limite de variações foram preservados.');
        return null;
      }

      // The HTTP request may finish after navigation. Checkpoint the actual
      // returned asset even when this component is no longer mounted.
      const current = latestDraft.current.draft;
      const previous = current.items.find(post => post.id === item.id);
      if (!previous) return null;
      const list = current.versionHistory[item.id] ?? (previous.imageUrl
        ? [{ version: 0, imageUrl: previous.imageUrl, assetId: previous.generatedAssetId, at: new Date().toISOString() }] : []);
      const next: SocialCampaignDraft = {
        ...current,
        versionHistory: {
          ...current.versionHistory,
          [item.id]: [...list, { version: list.length, imageUrl: res.imageUrl, assetId: res.assetId, at: new Date().toISOString() }].slice(-5),
        },
        items: current.items.map(post => post.id !== item.id ? post : {
          ...post,
          imageUrl: res.imageUrl,
          generatedAssetId: res.assetId,
          approvalStatus: 'pending' as const,
          generationStatus: res.cacheState,
          provider: res.providerId,
          model: res.model,
          estimatedCostUsd: res.estimatedCostUsd,
          savedCostUsd: res.savedCostUsd,
          brandAdherenceScore: res.consistencyReport.score,
          consistencyReport: res.consistencyReport,
        }),
      };
      latestDraft.current = { canEditDraft: true, draft: next };
      if (mounted.current) {
        setItems(next.items);
        setVersionHistory(Object.fromEntries(Object.entries(next.versionHistory).map(([id, versions]) =>
          [id, versions.map(version => ({ ...version, imageUrl: version.imageUrl ?? '' }))])));
        if (isRegeneration) setVariationCounts(prev => ({
          ...prev, [item.id]: Math.min(MAX_IMAGE_VARIATIONS, (prev[item.id] ?? 0) + 1),
        }));
        if (editInstruction) setEditCommands(prev => ({ ...prev, [item.id]: '' }));
      }
      if (!await persistDraft(next)) {
        if (mounted.current) setError('Não foi possível salvar a arte. Ela está na tela; salve a campanha antes de gerar outra.');
        return null;
      }
      if (mounted.current) setNotice(`Arte #${item.index} salva no projeto sem alterar as demais artes.`);
      return res.imageUrl;
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : 'Erro ao gerar arte.');
      return null;
    } finally {
      inFlightIds.current.delete(item.id);
      if (mounted.current) setBusyId(null);
    }
  };

  const handleGenerateOne = async (item: SocialCampaignPostItem, isRegeneration = false, editInstruction?: string): Promise<string | null> => {
    if (pendingArtByProject.has(projectId)) return null;
    // The stop flag belongs to a batch, not to a later explicit individual request.
    if (!batchInFlight.current) stopAfterCurrent.current = false;
    const work = performGenerateOne(item, isRegeneration, editInstruction);
    pendingArtByProject.set(projectId, work);
    try { return await work; }
    finally { if (pendingArtByProject.get(projectId) === work) pendingArtByProject.delete(projectId); }
  };

  const handleEnhanceCopy = async (item: SocialCampaignPostItem) => {
    setBusyId(`copy-${item.id}`);
    setError('');
    try {
      const res = await runEnhanceCopy({
        data: {
          projectId,
          campaignSegment: segment,
          toneOfVoice,
          knownBusinessFacts: normalizeBusinessFacts(businessFactsRaw),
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

  const handlePlanEditorial = async (): Promise<SocialCampaignPostItem[] | null> => {
    if (planningLock.current || batchInFlight.current || inFlightIds.current.size || busyId || draftDnaVersion !== dna.version) return null;
    planningLock.current = true;
    setBusyId('editorial-plan');
    setError('');
    setNotice('');
    const snapshot = items;
    try {
      const plan = await runPlanEditorial({ data: {
        projectId, expectedDnaVersion: draftDnaVersion, campaignSegment: segment, toneOfVoice,
        includeHashtags, theme: campaignTheme.slice(0, 600), direction: effectiveVisualDirection.slice(0, 2400),
        knownBusinessFacts: normalizeBusinessFacts(businessFactsRaw),
        posts: snapshot.map(({ index, pillar, objective, format, title }) => ({ index, pillar, objective, format, title })),
      } });
      if (!mounted.current) return null;
      setResearch(plan.research);
      const planned: SocialCampaignPostItem[] = [];
      for (const { index, ...patch } of plan.posts) {
        const original = snapshot.find(item => item.index === index);
        if (!original || original.imageUrl || original.generatedAssetId || original.approvalStatus === 'approved') continue;
        const visualPrompt = buildSocialArtVisualPrompt({ item: { ...original, ...patch }, dna: { ...dna, segment: segmentProfile.label, category: segmentProfile.label }, visualDirectionDoc: effectiveVisualDirection }).slice(0, 2390);
        planned.push(mergeItemPatch(original, { ...patch, visualPrompt, toneOfVoice }));
      }
      // Persist the exact approved briefing/research before a single image credit is spent.
      const current = latestDraft.current.draft;
      const byId = new Map(planned.map(item => [item.id, item]));
      const next = { ...current, research: plan.research, items: current.items.map(item => byId.get(item.id) ?? item) };
      latestDraft.current = { canEditDraft: true, draft: next };
      setItems(next.items);
      if (!await persistDraft(next)) {
        if (mounted.current) setError('Não foi possível salvar o planejamento. Nenhuma arte foi gerada.');
        return null;
      }
      if (!mounted.current) return null;
      setNotice('Planejamento de 15 conteúdos concluído. As artes já geradas ou aprovadas foram preservadas. Revise antes de gerar.');
      return planned;
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Não foi possível planejar os conteúdos.');
      return null;
    } finally {
      planningLock.current = false;
      setBusyId(null);
    }
  };

  const missingItems = visibleItems.filter(item => !item.imageUrl && !item.generatedAssetId);
  const handleGenerateMissing = async (pending = missingItems) => {
    if (planningLock.current || batchInFlight.current || inFlightIds.current.size || !pending.length || !entitlement || entitlement.availableCredits < pending.length || draftDnaVersion !== dna.version) return;
    batchInFlight.current = true;
    stopAfterCurrent.current = false;
    setStopRequested(false);
    setBatchRunning(true);
    let completed = 0;
    try {
      for (const item of pending) {
        if (!mounted.current || stopAfterCurrent.current) break;
        const image = await handleGenerateOne(item, false);
        if (!image) break;
        completed++;
      }
      if (mounted.current) {
        if (completed === pending.length) setNotice(`${completed} artes geradas e salvas. Revise a ortografia, o conteúdo e a identidade de cada peça antes de publicar.`);
        else if (stopAfterCurrent.current) setNotice('Lote interrompido. As artes concluídas foram preservadas.');
        else setNotice('Lote pausado. As artes concluídas foram preservadas. Consulte o erro e retome somente as pendentes.');
      }
    } finally {
      batchInFlight.current = false;
      if (mounted.current) { setBatchRunning(false); setStopRequested(false); }
    }
  };

  const calendar = useMemo(() => buildEditorialCalendar15(visibleItems), [visibleItems]);
  const totals = useMemo(
    () =>
      visibleItems.reduce(
        (acc, it) => ({
          spent: acc.spent + it.estimatedCostUsd,
          saved: acc.saved + it.savedCostUsd,
          approved: acc.approved + (it.imageUrl && it.approvalStatus === 'approved' ? 1 : 0),
        }),
        { spent: 0, saved: 0, approved: 0 },
      ),
    [visibleItems],
  );
  const slug = (dna.brandName || dna.name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const readyCount = visibleItems.filter(item => item.imageUrl && item.generatedAssetId).length;
  const unavailableCount = visibleItems.filter(item => item.generatedAssetId && !item.imageUrl).length;
  const canDownloadCampaign = visibleItems.length === 15 && readyCount === 15;
  const galleryItems = visibleItems.filter(item => galleryFilter === 'all' || (galleryFilter === 'ready' ? Boolean(item.imageUrl && item.generatedAssetId) : galleryFilter === 'unavailable' ? Boolean(item.generatedAssetId && !item.imageUrl) : !item.generatedAssetId && !item.imageUrl));
  const downloadCampaign = async () => {
    if (!canDownloadCampaign || downloadInFlight.current) return;
    downloadInFlight.current = true;
    setDownloadingCampaign(true);
    setError('');
    try {
      const filename = `${slug || 'marca'}-15-postagens.zip`;
      await requestAuthorizedDownload({
        projectId, assetType: 'social_art', filename,
        onAuthorized: async () => {
          try {
            const entries = await buildSocialCampaignDownload(visibleItems);
            if (!mounted.current) return;
            downloadZipArchive(entries, filename);
            setNotice('ZIP com 15 artes e calendário preparado para download.');
          } catch (error) {
            if (mounted.current) setError(error instanceof Error ? error.message : 'Não foi possível preparar o ZIP.');
          }
        },
      });
    } finally {
      downloadInFlight.current = false;
      if (mounted.current) setDownloadingCampaign(false);
    }
  };
  const downloadSingleArt = async (item: SocialCampaignPostItem) => {
    if (!item.imageUrl || !item.generatedAssetId || downloadInFlight.current) return;
    downloadInFlight.current = true; setDownloadingArt(item.id); setError('');
    try {
      await requestAuthorizedDownload({
        projectId, assetType: 'social_art', assetId: item.generatedAssetId,
        filename: `post-${String(item.index).padStart(2,'0')}`,
        onAuthorized: async () => {
          try {
            const entry = await buildSocialArtDownload(item);
            if (!mounted.current) return;
            const url = URL.createObjectURL(new Blob([new Uint8Array(entry.data)]));
            const anchor = document.createElement('a'); anchor.href = url; anchor.download = entry.filename.split('/').at(-1)!; anchor.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            setNotice(`Arte ${item.index} preparada para download.`);
          } catch (error) { if (mounted.current) setError(error instanceof Error ? error.message : 'Não foi possível baixar a arte.'); }
        },
      });
    } finally { downloadInFlight.current = false; if (mounted.current) setDownloadingArt(null); }
  };
  const activeCanvasItem = canvasArtId ? items.find((i) => i.id === canvasArtId) ?? null : null;

  if (!canEditDraft) return (
    <div className="rounded-xl border border-white/10 p-4 text-sm text-white/80" role="status">
      {draftStatus === 'loading' ? 'Recuperando campanha salva…' : <>
        Não foi possível recuperar a campanha. Nenhuma arte foi substituída.
        <button type="button" className={btnGhost + ' ml-2'} onClick={() => setLoadAttempt(n => n + 1)}>Tentar novamente</button>
      </>}
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/75" role="status">
        <span>{draftStatus === 'saving' ? 'Salvando campanha…' : draftStatus === 'saved' ? 'Campanha salva no projeto' : draftStatus === 'error' ? 'Não foi possível salvar. Tente novamente antes de sair.' : 'Campanha em edição'}</span>
        <button type="button" className={btnGhost + ' min-h-11'} disabled={draftStatus === 'saving' || batchRunning || Boolean(busyId)} onClick={() => void persistDraft(latestDraft.current.draft)}>Salvar campanha</button>
      </div>
      {draftDnaVersion !== dna.version && <p className="rounded-lg bg-amber-500/10 p-3 text-xs text-amber-200">O DNA da marca foi atualizado. As artes existentes foram preservadas. Atualize o planejamento antes de gerar outras artes.
        <button type="button" className={btnGhost + ' ml-2'} disabled={Boolean(busyId) || batchRunning} onClick={() => rebuildMatrix()}>Atualizar planejamento</button>
      </p>}
      <BrandingEntitlementBar
        entitlement={entitlement}
        operationCost={missingItems.length || 1}
        actionLabel={missingItems.length ? `Gerar ${missingItems.length} artes` : "Refazer 1 arte"}
        downloadLockError={downloadLockError}
      />

      {/* Controls */}
      <div ref={generationRef} className={`${card} scroll-mt-32 space-y-4 p-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              15 postagens para {dna.brandName || dna.name}
            </h2>
            <p className="mt-1 text-sm font-medium text-white/75">{segmentProfile.label}</p>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-white/70">Crie as 15 imagens da sua marca. Adicione uma foto ou personalize a campanha se quiser.</p>
          </div>
        </div>

        <div className="grid items-start gap-3 lg:grid-cols-2">
          <label className="block space-y-2 text-sm">
            <span className="font-medium text-white">O que você quer divulgar?</span>
            <input
              value={campaignTheme}
              disabled={batchRunning || Boolean(busyId)}
              onChange={(e) => setCampaignTheme(e.target.value)}
              placeholder="Ex.: Lançamento de cardápio"
              maxLength={600}
              className="min-h-12 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-base text-white"
            />
          </label>

        <div className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-3 text-xs text-white/75">
          <label className="block space-y-2">
            <span className="font-semibold text-white">Foto do produto, loja ou equipe (opcional)</span>
            <input type="file" accept="image/jpeg,image/png,image/webp"
              aria-label="Foto própria para toda a campanha"
              disabled={batchRunning || Boolean(busyId)}
              onChange={event => { void selectCustomerPhoto(null, event.target.files?.[0]); event.target.value = ''; }}
              className="peer sr-only" />
            <span className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-white/25 px-3 text-sm font-medium text-white peer-focus-visible:outline-2 peer-focus-visible:outline-red-400 ${batchRunning || busyId ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-white/5'}`}><ImageIcon size={18} className="text-red-300" aria-hidden="true"/>{campaignPhoto ? 'Trocar foto' : 'Enviar foto'}</span>
          </label>
          {campaignPhoto && <div className="flex flex-wrap items-center gap-3">
            <img src={campaignPhoto} alt="Foto da campanha selecionada" className="h-16 w-16 rounded object-cover" />
            <span className="min-w-0 flex-1">Foto aplicada às próximas artes, salvo quando houver foto individual.</span>
            <button type="button" disabled={batchRunning || Boolean(busyId)}
              onClick={() => setCampaignPhoto(undefined)} className="underline">Remover foto da campanha</button>
          </div>}
          <p className="text-white/65">JPG, PNG ou WebP até 5 MB. Use fotos autorizadas; a seleção fica nesta sessão.</p>
        </div>
        </div>

        <section aria-label="Geração e entrega da campanha" className="space-y-3 rounded-xl border border-white/15 bg-black/30 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm" role="status">
            <strong className="text-base text-white">{readyCount} de 15 artes prontas</strong>
            <span className="text-xs text-white/65">{batchRunning ? (busyId ? 'Gerando a próxima arte…' : 'Salvando e preparando…') : canDownloadCampaign ? 'Campanha concluída' : missingItems.length ? 'Próximo passo: gerar imagens' : 'Recupere as imagens salvas'}</span>
          </div>
          <progress aria-label="Progresso de geração das 15 artes" value={readyCount} max={15} className="h-2 w-full overflow-hidden rounded-full accent-[#E5484D]" />
          {unavailableCount > 0 && <p className="text-xs text-amber-200">{unavailableCount} imagens salvas estão indisponíveis para visualização. Reabra a campanha para recuperá-las; não serão cobradas novamente pelo lote.</p>}
          {missingItems.length > 0 && <button type="button" className={btnPrimary + ' min-h-12 w-full px-4 text-sm'} disabled={batchRunning || Boolean(busyId) || !entitlement || entitlement.availableCredits < missingItems.length || draftDnaVersion !== dna.version}
            onClick={() => void handleGenerateMissing()}>
            {batchRunning ? <Loader2 size={16} className="animate-spin" /> : <Aperture size={16} />}
            {batchRunning ? 'Gerando artes pendentes…' : `Gerar ${missingItems.length} artes${readyCount ? ' restantes' : ''} · ${missingItems.length} créditos`}
          </button>}
          {batchRunning && <button type="button" className={btnGhost} disabled={stopRequested} onClick={() => {
            stopAfterCurrent.current = true;
            setStopRequested(true);
          }}>{stopRequested ? 'Interrompendo após a arte atual…' : 'Parar após a arte atual'}</button>}
          {!entitlement && !creditsLoading && <div className="flex flex-wrap items-center gap-2 text-xs text-amber-200">Não foi possível consultar seu saldo. <button type="button" className={btnGhost} onClick={() => void refreshCredits()}>Consultar saldo novamente</button></div>}
          {entitlement && missingItems.length > entitlement.availableCredits && <p className="text-xs text-amber-300">São necessários {missingItems.length} créditos para concluir. Você tem {entitlement.availableCredits}. Adicione créditos ou gere uma arte individualmente.</p>}
          {!batchRunning && missingItems.length > 0 && <p className="text-xs text-white/70">1 crédito por imagem. Ao clicar, você confirma a geração das artes pendentes. As já prontas são preservadas.</p>}
          {canDownloadCampaign && <button type="button" className={btnPrimary + ' min-h-12 w-full text-sm'} disabled={downloadingCampaign || Boolean(downloadingArt) || batchRunning || Boolean(busyId)}
              onClick={() => void downloadCampaign()}>
              {downloadingCampaign ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
              {downloadingCampaign ? 'Preparando ZIP…' : 'Baixar 15 artes (ZIP)'}
            </button>}
        </section>
        {canDownloadCampaign && onContinueTo && <section className="space-y-3 rounded-xl border border-white/15 p-4">
          <h3 className="text-sm font-semibold">Continue criando com a mesma marca</h3>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnGhost + ' min-h-11'} onClick={() => onContinueTo('mockups')}>Criar mockups</button>
            <button type="button" className={btnGhost + ' min-h-11'} onClick={() => onContinueTo('website')}>Criar site</button>
            {influencerEnabled && <button type="button" className={btnGhost + ' min-h-11'} onClick={() => onContinueTo('influencer')}>Criar UGC</button>}
          </div>
          <BrandCompleteOfferPreview />
        </section>}
        <details className="space-y-4 rounded-xl border border-white/10 p-3">
          <summary className="min-h-8 cursor-pointer py-1 text-sm font-semibold text-white/80 focus-visible:outline-2 focus-visible:outline-white">Personalizar campanha, referências e fotos</summary>
        <button type="button" className={btnGhost + ' min-h-10'} disabled={batchRunning || Boolean(busyId) || !missingItems.length || draftDnaVersion !== dna.version} onClick={() => void handlePlanEditorial()}>
          {busyId === 'editorial-plan' ? <Loader2 size={14} className="animate-spin" /> : <SquarePen size={14} />}
          {busyId === 'editorial-plan' ? 'Planejando os 15 conteúdos…' : 'Revisar ideias com IA (opcional)'}
        </button>
        {/* Segment, Campaign Theme, Channel Preset & Quantity */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-xs">
            <span className="text-white/65">Segmento (regra principal)</span>
            <select
              value={segment}
              disabled={batchRunning || Boolean(busyId)}
              onChange={(e) => {
                const nextSeg = e.target.value as BrandingSegmentId;
                if (nextSeg === segment) return;
                if (items.some(item => item.imageUrl || item.generatedAssetId)) { setError('Esta campanha contém artes prontas. Preserve-as antes de trocar o segmento.'); return; }
                const profile = BRANDING_SEGMENT_PROFILES[nextSeg];
                setSegment(nextSeg);
                setCollections([]);
                setSelectedCollectionId('');
                setCampaignTheme(profile.socialCampaignThemes[0] || '');
                setVariationCounts({}); setVersionHistory({}); setComparingId(null); setCanvasArtId(null);
                rebuildMatrix(toneOfVoice,includeHashtags,`SEGMENTO: ${profile.label}. ${profile.visualMotifs.join(', ')}`,channelPreset,nextSeg,'');
              }}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
            >
              <BrandingSegmentOptions optionClassName="bg-[#121216]" />
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="text-white/65">Formato principal</span>
            <select
              value={channelPreset}
              disabled={batchRunning || Boolean(busyId)}
              onChange={(e) => {
                const next = e.target.value as CampaignChannelPreset;
                setChannelPreset(next);
                rebuildMatrix(toneOfVoice, includeHashtags, effectiveVisualDirection, next);
              }}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
            >
              <option value="all" className="bg-[#121216]">Misto (Feed, Story, Reels e Carrossel)</option>
              <option value="feed" className="bg-[#121216]">Feed (4:5)</option>
              <option value="story" className="bg-[#121216]">Story (9:16)</option>
              <option value="reels" className="bg-[#121216]">Reels (9:16)</option>
              <option value="carrossel" className="bg-[#121216]">Carrossel (1:1)</option>
            </select>
          </label>

          <div className="space-y-1 text-xs">
            <span className="text-white/65">Quantidade de artes</span>
            <p className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white">15 artes por campanha</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="text-white/65">Tom de comunicação</span>
            <select
              value={toneOfVoice}
              disabled={batchRunning || Boolean(busyId)}
              onChange={(e) => {
                const next = e.target.value as SocialToneOfVoice;
                setToneOfVoice(next);
                rebuildMatrix(next, includeHashtags);
              }}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
            >
              {SOCIAL_TONES_OF_VOICE.map((t) => (
                <option key={t} value={t} className="bg-[#121216]">
                  {SOCIAL_TONE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="text-white/65">Direção visual da biblioteca</span>
            <select
              value={selectedCollectionId}
              disabled={batchRunning || Boolean(busyId)}
              onChange={(e) => {
                if (items.some(item => item.imageUrl || item.generatedAssetId)) { setError('Esta campanha contém artes prontas. A direção visual foi preservada.'); return; }
                setSelectedCollectionId(e.target.value);
                const col = collections.find((c) => c.id === e.target.value);
                rebuildMatrix(toneOfVoice, includeHashtags, col?.visualDirectionDoc, channelPreset, segment, e.target.value);
              }}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
            >
              <option value="" className="bg-[#121216]">Direção automática do segmento</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#121216]">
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
                disabled={batchRunning || Boolean(busyId)}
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
                disabled={batchRunning || Boolean(busyId)}
                onChange={(e) => setConsentForLibrary(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#E5484D]"
              />
              Permitir uso anônimo como referência geral
            </label>
          </div>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-white/65">
            Fatos reais do negócio (opcional — até 12 linhas de 240 caracteres)
          </span>
          <textarea
            rows={2}
            maxLength={4000}
            value={businessFactsRaw}
            disabled={batchRunning || Boolean(busyId)}
            onChange={(e) => setBusinessFactsRaw(e.target.value)}
            placeholder={`Ex.: ${segmentProfile.defaultServices[0]?.title}. Atendimento com agendamento.`}
            className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
          />
        </label>



        {selectedCollection?.id.startsWith(PREMIUM_SOCIAL_PREFIX) && (
          <div className="rounded-xl border border-white/10 bg-black/20 p-3">
            <p className="text-sm font-semibold text-white">{selectedCollection.title} · {selectedCollection.assetIds.length} referências originais</p>
            <p className="mb-2 text-xs text-white/60">As referências orientam a composição. Cada arte será criada com conteúdo do segmento e a identidade aprovada do projeto.</p>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-9">
              {Array.from({length:15},(_,i)=>premiumPostDirection(segment,i+1,selectedCollection.id))
                .filter((entry,i,all)=>entry && selectedCollection.assetIds.includes(entry.referenceId) && all.findIndex(other=>other?.referenceId===entry.referenceId)===i)
                .map(entry=><img key={entry!.referenceId} src={entry!.previewUrl} alt={entry!.concept.title} loading="lazy" className="aspect-[4/5] w-full rounded-md object-cover"/>)}
            </div>
          </div>
        )}
        {research && <div className="rounded-xl border border-white/10 bg-black/20 p-3 text-xs text-white/65">
          {research.status === 'researched' ? <>
            <strong className="text-white">Pesquisa editorial · fontes públicas consultadas</strong>
            <ul className="mt-1 space-y-1">{research.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{source.title || source.url}</a></li>)}</ul>
          </> : 'Pesquisa web indisponível neste planejamento. Usamos o briefing, conhecimento editorial e referências internas; nenhuma consulta externa foi simulada.'}
        </div>}
        </details>

      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {notice}
        </p>
      )}

      <section aria-label="Visualização da campanha" className="space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h3 className="text-base font-semibold text-white">Sua campanha</h3><p className="mt-1 text-xs text-white/70">Aprovadas: <strong className="text-emerald-300">{totals.approved}/{visibleItems.length}</strong></p></div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={viewMode === 'matrix'} className={(viewMode === 'matrix' ? btnPrimary : btnGhost) + ' min-h-11'}
              onClick={() => setViewMode('matrix')}
            >
              Galeria ({readyCount}/15)
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'calendar'} className={(viewMode === 'calendar' ? btnPrimary : btnGhost) + ' min-h-11'}
              onClick={() => setViewMode('calendar')}
            >
              <Calendar size={12} /> Calendário Editorial
            </button>
            <details className="self-center">
              <summary className="min-h-11 cursor-pointer rounded-lg border border-white/15 px-3 py-2.5 text-xs font-medium text-white/80">Exportar planejamento</summary>
              <div className="mt-1 flex flex-wrap gap-1.5">
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                void requestAuthorizedDownload({
                  projectId,
                  assetType: 'social_art',
                  filename: `${slug}-calendario-posts.csv`,
                  onAuthorized: () =>
                    triggerDownload(
                      exportCampaignCalendarCsv(visibleItems),
                      'text/csv;charset=utf-8',
                      `${slug}-calendario-posts.csv`,
                    ),
                })
              }
            >
              <Download size={12} /> Exportar CSV
            </button>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                void requestAuthorizedDownload({
                  projectId,
                  assetType: 'social_art',
                  filename: `${slug}-campanha-posts.json`,
                  onAuthorized: () =>
                    triggerDownload(
                      exportCampaignJson({
                        brandName: dna.brandName || dna.name,
                        brandDnaVersion: dna.version,
                        toneOfVoice,
                        visualDirectionDoc: effectiveVisualDirection,
                        items: visibleItems,
                      }),
                      'application/json;charset=utf-8',
                      `${slug}-campanha-posts.json`,
                    ),
                })
              }
            >
              <FileJson size={12} /> Exportar JSON
            </button>
              </div>
            </details>
          </div>
        </div>
        {viewMode === 'matrix' && <div role="group" aria-label="Filtrar artes" className="flex flex-wrap gap-1.5">
          {([['all', 'Todas', visibleItems.length], ['ready', 'Prontas', readyCount], ['pending', 'Pendentes', missingItems.length], ['unavailable', 'Indisponíveis', unavailableCount]] as const).filter(([id]) => id !== 'unavailable' || unavailableCount > 0 || galleryFilter === id).map(([id,label,count]) =>
            <button key={id} type="button" aria-pressed={galleryFilter === id} className={`min-h-11 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-white ${galleryFilter === id ? 'border-white/50 bg-white/10 text-white' : 'border-white/10 text-white/70 hover:bg-white/5'}`} onClick={() => setGalleryFilter(id)}>{label} ({count})</button>)}
        </div>}
      </section>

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
        <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {galleryItems.length === 0 && <p role="status" className="rounded-xl border border-white/10 p-5 text-sm text-white/75 sm:col-span-2 xl:col-span-3">{galleryFilter === 'ready' ? 'Nenhuma arte pronta ainda. Gere as imagens para vê-las aqui.' : galleryFilter === 'unavailable' ? 'Nenhuma imagem salva indisponível.' : 'Nenhuma arte pendente de geração.'}</p>}
          {galleryItems.map((item) => {
            const usedVariations = getItemVariationCount(item.id);
            const limitReached = usedVariations >= MAX_IMAGE_VARIATIONS;
            const history = (versionHistory[item.id] ?? []).filter(version => Boolean(version.imageUrl));
            const isComparing = comparingId === item.id && history.length >= 2;
            const prevVersion = history.length >= 2 ? history[history.length - 2] : null;

            return (
              <fieldset key={item.id} disabled={batchRunning || Boolean(busyId)} data-testid={`social-art-card-${item.id}`} className={`${card} min-w-0 p-3 text-xs sm:p-4`}>
                {item.imageUrl ? <img src={item.imageUrl} alt={item.title} className="mb-3 aspect-[4/5] w-full rounded-xl border border-white/10 bg-black/30 object-contain" loading="lazy" decoding="async" /> : (
                  <div className="relative mb-3 flex aspect-[4/5] flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-white/10 bg-black/20 text-center text-white/65">
                    {!item.generatedAssetId && item.referencePreviewUrl && <img src={item.referencePreviewUrl} alt="Referência de composição, não é arte gerada" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover opacity-70"/>}
                    <span className="relative flex items-center gap-1.5 rounded-lg bg-black/85 px-3 py-2 text-xs font-medium text-white">{busyId === item.id ? <Loader2 size={15} className="animate-spin" /> : <ImageIcon size={15} strokeWidth={1.5} />}{busyId === item.id ? 'Gerando imagem…' : item.generatedAssetId ? 'Imagem salva indisponível' : item.referencePreviewUrl ? 'Referência · aguardando geração' : 'Aguardando geração'}</span>
                  </div>
                )}
                {item.imageUrl&&item.generatedAssetId&&<div className="mb-3 grid grid-cols-2 gap-2"><button type="button" data-testid={`btn-edit-canvas-${item.id}`} className={btnGhost+' min-h-11 justify-center'} onClick={()=>setCanvasArtId(item.id)} aria-label="Editar imagem no Canvas"><Pencil size={14}/> Editar</button><button type="button" className={btnGhost+' min-h-11 justify-center'} aria-label={`Baixar arte ${item.index}`} disabled={Boolean(downloadingArt)||downloadingCampaign} onClick={()=>void downloadSingleArt(item)}><Download size={14}/> {downloadingArt===item.id?'Preparando…':'Baixar'}</button></div>}
                {!item.imageUrl && !item.generatedAssetId && <button type="button" className={btnGhost+' mb-3 min-h-11 w-full justify-center'} aria-label={`Gerar arte ${item.index} (1 crédito)`} disabled={batchRunning || Boolean(busyId)} onClick={()=>void handleGenerateOne(item,false)}><Aperture size={14}/> Gerar arte · 1 crédito</button>}
                <details className="space-y-3">
                  <summary className="cursor-pointer list-none rounded-xl focus-visible:outline-2 focus-visible:outline-white">
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[11px] text-white/55">Postagem {item.index} · {SOCIAL_FORMAT_LABELS[item.format]}</p>
                        <h3 className="break-words text-sm font-semibold text-white sm:text-base">{item.title}</h3>
                        <p className="line-clamp-2 text-xs leading-relaxed text-white/65">{item.subtitle}</p>
                      </div>
                      <span className="flex shrink-0 items-center gap-1 text-xs text-white/75"><Pencil size={14} /> <span>Editar</span></span>
                    </div>
                  </summary>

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
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      data-testid={`variation-counter-${item.id}`}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        limitReached
                          ? 'border border-amber-400/35 bg-amber-500/15 text-amber-200'
                          : 'border border-white/15 bg-white/5 text-white/75'
                      }`}
                    >
                      Variações utilizadas: {usedVariations} de {MAX_IMAGE_VARIATIONS}
                    </span>
                    {item.generationStatus !== 'idle' && (
                      <GenerationCacheBadge state={item.generationStatus} />
                    )}
                    <span
                      title={'Validação do briefing, não da imagem final. ' + item.consistencyReport.plainLanguageSummary}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        item.consistencyReport.passed
                          ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                          : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      <ShieldCheck size={11} /> Briefing {item.brandAdherenceScore}/100
                    </span>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={item.title}
                    maxLength={160}
                    disabled={batchRunning || Boolean(busyId)}
                    onChange={(e) => updateItem(item.id, { title: e.target.value })}
                    placeholder="Título"
                    className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-white"
                  />
                  <select
                    value={item.format}
                    disabled={Boolean(item.imageUrl || item.generatedAssetId) || batchRunning || Boolean(busyId)}
                    onChange={(e) =>
                      updateItem(item.id, { format: e.target.value as SocialCampaignFormat })
                    }
                    className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-white"
                  >
                    {SOCIAL_CAMPAIGN_FORMATS.map((f) => (
                      <option key={f} value={f} className="bg-[#121216]">
                        {SOCIAL_FORMAT_LABELS[f]}
                      </option>
                    ))}
                  </select>
                  <input
                    value={item.artText}
                    maxLength={240}
                    disabled={batchRunning || Boolean(busyId)}
                    onChange={(e) => updateItem(item.id, { artText: e.target.value })}
                    placeholder="Texto curto na arte"
                    className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-white sm:col-span-2"
                  />
                  <input
                    value={item.cta}
                    maxLength={140}
                    disabled={batchRunning || Boolean(busyId)}
                    onChange={(e) => updateItem(item.id, { cta: e.target.value })}
                    placeholder="CTA da arte"
                    className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-white sm:col-span-2"
                  />
                </div>

                {!item.imageUrl && !item.generatedAssetId && (
                  <div className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-3 text-xs text-white/75">
                    <label className="block space-y-2">
                      <span>{campaignPhoto ? "Substituir foto da campanha nesta arte (opcional)" : "Foto real do produto ou da pessoa (opcional)"}</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp"
                        aria-label={`Foto própria para arte ${item.index}`}
                        disabled={batchRunning || Boolean(busyId)}
                        onChange={event => { void selectCustomerPhoto(item.id, event.target.files?.[0]); event.target.value = ''; }}
                        className="block w-full text-xs text-white/70 file:mr-2 file:rounded file:border-0 file:bg-white/10 file:px-2 file:py-1 file:text-white" />
                    </label>
                    {customerPhotos[item.id] && <div className="flex items-center gap-2">
                      <img src={customerPhotos[item.id]} alt="Foto própria selecionada" className="h-12 w-12 rounded object-cover" />
                      <button type="button" disabled={batchRunning || Boolean(busyId)}
                        onClick={() => setCustomerPhotos(current => { const next = { ...current }; delete next[item.id]; return next; })}
                        className="underline">Remover foto</button>
                    </div>}
                    {campaignPhoto && !customerPhotos[item.id] && <p className="text-white/65">Usando a foto da campanha.</p>}
                    <p className="text-white/45">JPG, PNG ou WebP · até 5 MB. A seleção fica nesta sessão; utilize somente fotos autorizadas.</p>
                  </div>
                )}

                {!item.imageUrl && item.referencePreviewUrl && selectedCollection?.assetIds.includes(item.referenceAssetId ?? '') && (
                  <figure className="rounded-xl border border-white/10 bg-black/20 p-2">
                    <img src={item.referencePreviewUrl} alt="Referência de composição — não é a arte gerada" className="h-48 w-full rounded-lg object-contain" loading="lazy"/>
                    <figcaption className="mt-1 text-[10px] text-white/55">Referência visual · a arte será gerada com novo conteúdo e composição.</figcaption>
                  </figure>
                )}
                {isComparing && prevVersion && item.imageUrl ? (
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/15 bg-black/40 p-2">
                    <div className="space-y-1">
                      <span className="block text-center text-[10px] text-white/60">Versão anterior</span>
                      <img src={prevVersion.imageUrl} alt="Versão anterior" className="h-40 w-full rounded-lg object-contain" />
                      <button
                        type="button"
                        onClick={() => {
                          updateItem(item.id, { imageUrl: prevVersion.imageUrl, generatedAssetId: prevVersion.assetId });
                          setComparingId(null);
                        }}
                        className="w-full rounded-lg border border-white/15 bg-white/10 py-1 text-[10.5px] font-semibold text-white hover:bg-white/20"
                      >
                        Usar versão anterior
                      </button>
                    </div>
                    <div className="space-y-1">
                      <span className="block text-center text-[10px] text-emerald-300">Nova versão</span>
                      <img src={item.imageUrl} alt="Nova versão" className="h-40 w-full rounded-lg object-contain" />
                      <button
                        type="button"
                        onClick={() => setComparingId(null)}
                        className="w-full rounded-lg bg-emerald-500 py-1 text-[10.5px] font-semibold text-black hover:bg-emerald-400"
                      >
                        Manter nova versão
                      </button>
                    </div>
                  </div>
                ) : null}

                {limitReached && (
                  <p role="status" className="rounded-lg border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-[11px] text-amber-100">
                    {VARIATION_LIMIT_REACHED_MESSAGE}
                  </p>
                )}

                <div className="space-y-1.5 rounded-xl bg-black/25 p-2.5">
                  <p className="text-[11px] text-white/55">
                    <strong className="text-white/80">Gancho:</strong> {item.hook}
                  </p>
                  <textarea
                    rows={3}
                    value={item.caption}
                    maxLength={1400}
                    disabled={batchRunning || Boolean(busyId)}
                    onChange={(e) => updateItem(item.id, { caption: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-black/30 p-2 text-[11px] text-white/85"
                  />
                  <p className="text-[10.5px] text-white/55">
                    <strong>Curta:</strong> {item.shortVariation} · <strong>Story:</strong> {item.storyVariation}
                  </p>
                </div>

                {item.imageUrl && item.generatedAssetId && (
                  <form className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-2.5" onSubmit={(event) => {
                    event.preventDefault();
                    const command = (editCommands[item.id] || '').trim();
                    if (command.length >= 3 && !limitReached && !busyId) void handleGenerateOne(item, true, command);
                  }}>
                    <label className="block text-xs font-semibold text-white" htmlFor={`art-edit-${item.id}`}>Editar esta arte com IA</label>
                    <textarea id={`art-edit-${item.id}`} rows={2} maxLength={600}
                      value={editCommands[item.id] || ''}
                      onChange={(event) => setEditCommands((prev) => ({ ...prev, [item.id]: event.target.value }))}
                      placeholder="Ex.: altere o preço para R$ 29,90 e mantenha o restante"
                      className="w-full rounded-lg border border-white/10 bg-black/30 p-2 text-xs text-white" />
                    <button type="submit" className={btnPrimary} disabled={Boolean(busyId) || limitReached || (editCommands[item.id] || '').trim().length < 3}>
                      {busyId === item.id ? 'Processando esta arte…' : 'Aplicar alteração (1 crédito)'}
                    </button>
                    <p className="text-[10px] text-white/55">Para adicionar texto, logo e formas, use o Canvas. Texto já incorporado à imagem requer edição por IA.</p>
                  </form>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    {item.imageUrl && (
                      <button
                        type="button"
                        data-testid={`btn-regenerate-art-${item.id}`}
                        className={btnPrimary}
                        disabled={batchRunning || Boolean(busyId) || limitReached}
                        onClick={() => void handleGenerateOne(item, true)}
                      >
                        {busyId === item.id ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                        {limitReached ? 'Limite de 2 variações' : 'Refazer somente esta arte (1 crédito)'}
                      </button>
                    )}



                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => handleDuplicateItem(item)}
                    >
                      <Copy size={11} /> Duplicar
                    </button>

                    {history.length >= 2 && (
                      <button
                        type="button"
                        className={btnGhost}
                        onClick={() => setComparingId(isComparing ? null : item.id)}
                      >
                        <Columns2 size={11} /> {isComparing ? 'Fechar comparação' : `Comparar (${history.length})`}
                      </button>
                    )}

                    <button
                      type="button"
                      className={btnGhost}
                      disabled={Boolean(busyId) || batchRunning}
                      onClick={() => void handleEnhanceCopy(item)}
                    >
                      {busyId === `copy-${item.id}` ? <Loader2 size={11} className="animate-spin" /> : <SquarePen size={11} />}
                      Legenda IA
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      className={`${btnGhost} ${item.approvalStatus === 'approved' ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100' : ''}`}
                      disabled={!item.imageUrl || !item.consistencyReport.passed || Boolean(busyId) || batchRunning}
                      onClick={() => updateItem(item.id, { approvalStatus: 'approved' })}
                    >
                      <Check size={11} className="text-emerald-300" /> Aprovar
                    </button>
                    <button
                      type="button"
                      className={`${btnGhost} ${item.approvalStatus === 'rejected' ? 'border-red-400/50 bg-red-500/20 text-red-100' : ''}`}
                      onClick={() => updateItem(item.id, { approvalStatus: 'rejected' })}
                    >
                      <X size={11} className="text-red-300" /> Rejeitar
                    </button>
                  </div>
                </div>
                </details>
              </fieldset>
            );
          })}
        </div>
      )}

      {/* Per-Art Canvas Editor Modal (never regenerates the other 14 arts!) */}
      {activeCanvasItem && (
        <BrandCanvasEditor
          open={Boolean(activeCanvasItem)}
          onClose={() => setCanvasArtId(null)}
          projectId={projectId}
          campaignAssetId={activeCanvasItem.generatedAssetId??undefined}
          title={`Arte #${activeCanvasItem.index} · ${activeCanvasItem.title}`}
          brandName={dna.brandName || dna.name}
          initialHeadline={activeCanvasItem.referenceAssetId ? activeCanvasItem.artText : undefined}
          preserveFinishedArtwork={Boolean(activeCanvasItem.imageUrl)}
          brandSlogan={activeCanvasItem.referenceAssetId ? activeCanvasItem.subtitle : activeCanvasItem.artText}
          initialCta={activeCanvasItem.cta}
          brandPalette={dna.colorPalette.map((c) => c.hex)}
          brandLogoUrl={brandLogoUrl}
          initialBackgroundUrl={activeCanvasItem.imageUrl ?? undefined}
          previousImageUrl={
            (versionHistory[activeCanvasItem.id]?.length ?? 0) >= 2
              ? versionHistory[activeCanvasItem.id]?.[versionHistory[activeCanvasItem.id]!.length - 2]?.imageUrl
              : undefined
          }
          aspectRatio={
            activeCanvasItem.format === 'story-9-16' || activeCanvasItem.format === 'reel-cover-9-16'
              ? '9:16'
              : activeCanvasItem.format === 'feed-4-5' ? '4:5' : '1:1'
          }
          variationCount={getItemVariationCount(activeCanvasItem.id)}
          approvalStatus={
            activeCanvasItem.approvalStatus === 'needs_revision'
              ? 'pending'
              : activeCanvasItem.approvalStatus
          }
          onSaved={async (newUrl,assetId) => {
            if(!assetId) throw new Error('A edição não recebeu uma identificação de armazenamento.');
            const current=latestDraft.current.draft;
            const previous=current.items.find(post=>post.id===activeCanvasItem.id);
            if(!previous) throw new Error('Esta arte não está mais na campanha.');
            const list=current.versionHistory[previous.id]??(previous.imageUrl?[{version:0,imageUrl:previous.imageUrl,assetId:previous.generatedAssetId,at:new Date().toISOString()}]:[]);
            const versions=[...list,{version:(list.at(-1)?.version??-1)+1,imageUrl:newUrl,assetId,at:new Date().toISOString()}].slice(-5);
            const next:SocialCampaignDraft={...current,items:current.items.map(post=>post.id===previous.id?{...post,imageUrl:newUrl,generatedAssetId:assetId,approvalStatus:'pending',provider:'canvas',model:'manual'}:post),versionHistory:{...current.versionHistory,[previous.id]:versions}};
            if(!await persistDraft(next)) throw new Error('A versão foi criada, mas a campanha não foi atualizada. Tente salvar novamente.');
            latestDraft.current={canEditDraft:true,draft:next};
            if(mounted.current){setItems(next.items);setVersionHistory(Object.fromEntries(Object.entries(next.versionHistory).map(([id, entries])=>[id,entries.map(entry=>({...entry,imageUrl:entry.imageUrl??''}))])));setNotice(`Arte #${previous.index} atualizada sem alterar as demais.`);}
          }}
          onDuplicateArt={() => handleDuplicateItem(activeCanvasItem)}
          onRegenerateArt={() => handleGenerateOne(activeCanvasItem, true)}
          onApprovalChange={(status) => updateItem(activeCanvasItem.id, { approvalStatus: status })}
        />
      )}
    </div>
  );
}
