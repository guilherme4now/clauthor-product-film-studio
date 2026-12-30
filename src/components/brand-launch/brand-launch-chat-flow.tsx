import { BrandArtworkLibrary } from './brand-artwork-library';
import { useBrandArtworkLibrary } from './use-brand-artwork-library';
import { latestBrandMaterialUrls, type BrandArtwork } from '@/lib/branding/brand-artwork-history';
import { BrandVideoExample } from './brand-video-example';
import { SavedBrandPicker } from './saved-brand-picker';
import { BrandToolNavigation, type BrandStudioCategory } from './brand-tool-navigation';
import { BRAND_PROJECT_MEDIA_SLOTS, type BrandProjectMedia, type BrandProjectMediaSlot } from '@/lib/branding/brand-project-media';
import { BRAND_ENTRY_TOOLS, BRAND_ENTRY_LABELS, parseBrandEntryTool, brandEntryCategory, brandComposerContext, clearBrandEntryResume, type BrandComposerContext, type BrandComposerTool, type BrandEntryTool } from '@/lib/brand-launch/entry-intent';
import { BrandingSegmentOptions, matchingBrandingSegmentGroups } from './branding-segment-options';
import { BusinessSpecialtyFields } from './business-specialty-fields';
import { buildBusinessSpecialtyBrief } from '@/lib/branding/business-specialty';
import { BRANDING_SEGMENT_IDS, BRANDING_SEGMENT_PROFILES, findExactBrandingSegment, detectSegmentFromFilenameOrText, type BrandingSegmentId } from '@/lib/branding/segment-intelligence';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useServerFn } from '@tanstack/react-start';
import {
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coffee,
  Cpu,
  Download,
  Droplets,
  ExternalLink,
  Globe,
  HeartPulse,
  Loader2,
  LayoutGrid,
  Layers,
  PenTool,
  Video,
  Monitor,
  Package,
  Plus,
  RefreshCw,
  Shirt,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Wand2,
  X,
  Utensils,
} from 'lucide-react';
import { BrandMarkIcon } from './brand-mark-icon';
import { findPremiumBoard, PREMIUM_SOCIAL_BOARDS, premiumAssetUrl } from '@/lib/branding/premium-social-directions';
import {
  CREATIVE_AVAILABILITY_DISCLAIMER,
  STEP_LABELS,
  TRADEMARK_DISCLAIMER,
  brandBriefSchema,
  type BrandBrief,
  type BrandNameOption,
  type BrandProject,
  type BrandRun,
} from '@/lib/brand-launch/domain';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import { MOCKUP_KINDS, type BrandMockup } from '@/lib/brand-launch/mockups';
import { BrandToolReferenceGallery } from './brand-tool-reference-gallery';
import { BRAND_MOCKUP_BOARDS, pendingBrandMockupBoards, type BrandMockupBoardId } from '@/lib/brand-launch/mockup-boards';
import type { InpiDatasetStatus, NameTrademarkReport } from '@/lib/brand-launch/trademark-search';
import type { VisualIdentity } from '@/lib/brand-launch/visual-identity';
import {
  WEBSITE_THEMES,
  WEBSITE_THEME_LABELS,
  exportWebsiteHtml,
  publishedSiteUrl,
  type WebsiteProject,
  type WebsiteTheme,
} from '@/lib/brand-launch/website';
import { downloadBrandKitZip } from '@/lib/brand-launch/brand-kit-zip';
import {
  analyzeBrandConflictsFn,
  applyBrandToMockupBoardFn,
  approveNameFn,
  checkNameDomainsFn,
  createBrandRunFn,
  editWebsiteChatFn,
  executeBrandRunFn,
  generateBrandDigitalArtFn,
  generateBrandDnaFn,
  generateMockupsFn,
  generateLogoProposalsFn,
  generateVisualIdentityFn,
  generateWebsiteFn,
  getBrandRunFn,
  launchDirectBrandNameFn,
  listBrandProjectsFn,
  publishWebsiteFn,
  regenerateMockupFn,
  regenerateNamesFn,
  updateWebsiteFn,
} from '@/lib/brand-launch/brand-launch.functions';
import { openBrandBookPdfPrintWindow } from '@/lib/brand-launch/brand-book-pdf';
import { riskBadgeClass, riskText } from './trademark-tab';
import type { BrandCanvasEditorProps } from './brand-canvas-editor';
import type { BrandWorkspaceTab } from './brand-launch-workspace';
import { EcosystemCrossSellCard } from './ecosystem-cross-sell-card';
import { BRAND_ACTION_LABELS, activeLookupTarget, detectBrandChatActions, isLookupIntent, namedBrandTarget, isContextualEdit, isProjectHistoryCommand, isCancelCommand, isChatQuestion, isPriceQuestion, isBareNewBrandCommand, isBareNamingCommand, explicitNewBrandBrief, normalizeChatCommand, resolveLookupFollowUp, type BrandChatAction, type LookupIntent } from '@/lib/chat/universal-intent';
import { runStandaloneBrandLookup } from '@/lib/chat/brand-lookup.functions';
import { runGeneralChatAssistant } from '@/lib/chat/general-assistant.functions';
import { ChatMessageBody } from '@/components/space/chat-message-renderer';

import {
  InpiRiskHelpButton,
  InpiStatusModal,
  formatInpiBaseVersionForUser,
  formatInpiSourceForUser,
  type InpiInspectorDeepData,
} from './inpi-status-modal';

import type { GraphicMaterialShowcaseItem } from '@/lib/brand-launch/graphic-materials-showcase';
import { TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE } from '@/lib/branding/branding-entitlements';
import { useBrandingEntitlement } from './branding-entitlement-bar';

const BrandLaunchWorkspace = lazy(() => import('./brand-launch-workspace').then(module => ({ default: module.BrandLaunchWorkspace })));
const BrandCanvasEditor = lazy(() => import('./brand-canvas-editor').then(module => ({ default: module.BrandCanvasEditor })));
const LogoStudioPanel = lazy(() => import('./logo-studio-panel').then(module => ({ default: module.LogoStudioPanel })));
const BrandSegmentTemplatesSection = lazy(() => import('./brand-segment-templates').then(module => ({ default: module.BrandSegmentTemplatesSection })));
const BrandProjectMediaPanel = lazy(() => import('./brand-project-media-panel').then(module => ({ default: module.BrandProjectMediaPanel })));
const SocialCampaign15Studio = lazy(() => import('./social-campaign-15-studio').then(module => ({ default: module.SocialCampaign15Studio })));
const BrandCommercialStudio = lazy(() => import('@/components/space/ad-video-studio').then(module => ({ default: module.AdVideoStudio })));
const BrandInfluencerPanel = lazy(() => import('./brand-influencer-panel').then(module => ({ default: module.BrandInfluencerPanel })));
const PublishSiteModal = lazy(() => import('./publish-site-modal').then(module => ({ default: module.PublishSiteModal })));
const GraphicMaterials3DShowcase = lazy(() => import('./graphic-materials-3d-showcase').then(module => ({ default: module.GraphicMaterials3DShowcase })));
const LogoReferencesShowcase = lazy(() => import('./graphic-materials-3d-showcase').then(module => ({ default: module.LogoReferencesShowcase })));
const NamingReferencesShowcase = lazy(() => import('./graphic-materials-3d-showcase').then(module => ({
  default: () => <><module.GraphicMaterials3DShowcase compact /><module.LogoReferencesShowcase compact /></>,
})));

function BrandToolLoading() {
  return <div role="status" className="flex min-h-24 items-center justify-center gap-2 rounded-xl border border-white/10 p-4 text-sm text-white/70"><Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" /> Abrindo ferramenta…</div>;
}

type RunData = {
  run: BrandRun;
  project: BrandProject | null;
  names: BrandNameOption[];
  trademarkReports: NameTrademarkReport[];
  brandDna: BrandDNA | null;
  visualIdentity: VisualIdentity | null;
  mockups: BrandMockup[];
  website: WebsiteProject | null;
  inpiStatus: InpiDatasetStatus;
};

type ProjectItem = { project: BrandProject; run: BrandRun | null; approvedName: string | null };
type SegmentAttempt = {
  prompt: string;
  segmentId?: BrandingSegmentId;
  runId?: string;
  executionCompleted?: boolean;
  brief?: BrandBrief;
};

// A draft is local to this browser and account; visitor drafts stay in the tab.
type StartDraft = {
  entryTool: BrandEntryTool; startMode: 'segment' | 'direct_name'; directName: string; directSegment: string;
  customSegmentOpen: boolean; customSegmentId: BrandingSegmentId | null; customSegmentText: string;
  specialty: string; differential: string; businessAudience: string; quickDetailsOpen: boolean;
  quickAdvancedDetailsOpen: boolean; catalogSearchOpen: boolean; catalogQuery: string; fromChat: boolean;
  handoff?: boolean; routeTool?: string | null; updatedAt: number;
};
const draftKey = (ownerId?: string) => 'clauthor:brand:start:v1:' + (ownerId ?? 'visitor');
function readStartDraft(ownerId?: string): StartDraft | null {
  try {
    const value = JSON.parse((ownerId ? localStorage : sessionStorage).getItem(draftKey(ownerId)) ?? 'null');
    if (!value || !BRAND_ENTRY_TOOLS.includes(value.entryTool) || !['segment','direct_name'].includes(value.startMode)
      || (value.customSegmentId !== null && !BRANDING_SEGMENT_IDS.includes(value.customSegmentId))
      || !Number.isFinite(value.updatedAt)) return null;
    for (const field of ['directName','directSegment','customSegmentText','specialty','differential','businessAudience','catalogQuery']) {
      if (typeof value[field] !== 'string') return null;
    }
    for (const field of ['customSegmentOpen','quickDetailsOpen','quickAdvancedDetailsOpen','catalogSearchOpen','fromChat']) {
      if (typeof value[field] !== 'boolean') return null;
    }
    // Repair drafts recorded by the older flow which treated an empty command as a business.
    if (value.entryTool === 'complete' && value.fromChat && !value.customSegmentId && !value.specialty.trim()
      && (isBareNewBrandCommand(value.customSegmentText) || isBareNamingCommand(value.customSegmentText))) {
      return { ...value, customSegmentText: '', customSegmentOpen: false, fromChat: false };
    }
    return value as StartDraft;
  } catch { return null; }
}
function saveStartDraft(ownerId: string | undefined, draft: StartDraft | null) {
  try {
    const storage = ownerId ? localStorage : sessionStorage;
    if (draft) storage.setItem(draftKey(ownerId), JSON.stringify(draft));
    else storage.removeItem(draftKey(ownerId));
  } catch { /* storage may be unavailable */ }
}

const STARTER_CARDS = [
  {
    icon: Utensils,
    segmentId: 'restaurante' as BrandingSegmentId,
    title: 'Restaurantes e gastronomia',
    desc: 'Árabe, japonesa, italiana e outras cozinhas',
    prompt: 'Restaurante de gastronomia autoral',
  },
  {
    icon: Shirt,
    segmentId: 'moda-fitness' as BrandingSegmentId,
    title: 'Moda e fitness',
    desc: 'Roupas esportivas premium e minimalistas',
    prompt: 'Marca de roupas fitness femininas premium, minimalista e forte para mulheres de 25 a 40 anos',
  },
  {
    icon: Coffee,
    segmentId: 'cafeteria' as BrandingSegmentId,
    title: 'Cafeterias e alimentação',
    desc: 'Torra artesanal e experiência acolhedora',
    prompt: 'Cafeteria artesanal moderna com torra própria e design minimalista',
  },
  {
    icon: Cpu,
    segmentId: 'saas' as BrandingSegmentId,
    title: 'Tecnologia e software',
    desc: 'Software inteligente e plataforma com IA',
    prompt: 'SaaS de gestão financeira com inteligência artificial para pequenas empresas brasileiras',
  },
  {
    icon: Droplets,
    segmentId: 'cosmeticos' as BrandingSegmentId,
    title: 'Beleza e cosméticos',
    desc: 'Cosméticos botânicos e clean beauty',
    prompt: 'Marca de skincare botânico vegano, clean beauty, embalagem sofisticada e minimalista',
  },
  {
    icon: HeartPulse,
    segmentId: 'clinica' as BrandingSegmentId,
    title: 'Saúde e clínicas',
    desc: 'Atendimento humanizado e estética clean',
    prompt: 'Clínica moderna de saúde, estética e bem-estar com atendimento humanizado e visual minimalista',
  },
];

function svgUri(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type BrandLaunchChatFlowProps = {
  embedded?: boolean;
  ownerId?: string;
  requestedTool?: string | null;
  pickExistingBrand?: boolean;
  onExistingBrandPicked?: () => void;
  externalPrompt?: { id: number; text: string; mode?: 'logo' | 'influencer' | 'commercial'; scopeRunId?: string };
  onClose?: () => void;
  onChatReply?: (message: string) => void;
  onPromptConsumed?: (id: number) => void;
  onComposerContextChange?: (context: BrandComposerContext) => void;
  onActiveBusinessChange?: (business: { projectId: string; runId: string; name: string } | null) => void;
  influencerEnabled?: boolean;
  onCreditsChange?: (credits: number) => void;
  initialDirectBrief?: { name: string; segment: string; purpose: string } | null;
  onRequireAuth?: (brief?: { name: string; segment: string; purpose: string }) => void;
};

/**
 * Manus-style 1-click conversational Brand Launch experience.
 * Clean, zero clutter: user drops their brand idea in the chat → AI generates names + domains/INPI →
 * 1 click on any name launches Brand DNA + SVG Logo + Mockups + Website right inside the chat!
 */
export function BrandLaunchChatFlow({ embedded = false, ownerId, requestedTool, pickExistingBrand = false, onExistingBrandPicked, externalPrompt, onClose, onChatReply, onPromptConsumed, onComposerContextChange, onActiveBusinessChange, influencerEnabled = false, onCreditsChange, initialDirectBrief, onRequireAuth }: BrandLaunchChatFlowProps) {
  const createRun = useServerFn(createBrandRunFn);
  const lookupBrand = useServerFn(runStandaloneBrandLookup);
  const researchBrand = useServerFn(runGeneralChatAssistant);
  const [lookupPending, setLookupPending] = useState<{ intent: LookupIntent; actions: BrandChatAction[]; text: string } | null>(null);
  const [chatPlan, setChatPlan] = useState<{ actions: BrandChatAction[]; text: string; target?: string } | null>(null);
  const [chatReply, setChatReply] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const chatLock = useRef(false);
  const reply = useCallback((message: string) => {
    if (onChatReply) onChatReply(message);
    else setChatReply(message);
  }, [onChatReply]);
  const launchDirect = useServerFn(launchDirectBrandNameFn);
  const execRun = useServerFn(executeBrandRunFn);
  const getRun = useServerFn(getBrandRunFn);
  const listProjects = useServerFn(listBrandProjectsFn);
  const regenNames = useServerFn(regenerateNamesFn);
  const checkDomains = useServerFn(checkNameDomainsFn);
  const approveName = useServerFn(approveNameFn);
  const genDna = useServerFn(generateBrandDnaFn);
  const genIdentity = useServerFn(generateVisualIdentityFn);
  const genLogo = useServerFn(generateLogoProposalsFn);
  const genMockups = useServerFn(generateMockupsFn);
  const regenMockup = useServerFn(regenerateMockupFn);
  const applyMockupBoard = useServerFn(applyBrandToMockupBoardFn);
  const genDigitalArt = useServerFn(generateBrandDigitalArtFn);
  const genWebsite = useServerFn(generateWebsiteFn);
  const updateSite = useServerFn(updateWebsiteFn);
  const editSiteChat = useServerFn(editWebsiteChatFn);
  const publishSite = useServerFn(publishWebsiteFn);
  const analyzeConflicts = useServerFn(analyzeBrandConflictsFn);
  const {
    entitlement: brandingEntitlement,
    setEntitlement: setBrandingEntitlement,
    requestAuthorizedDownload: requestChatAuthorizedDownload,
  } = useBrandingEntitlement();

  const [inpiModalTarget, setInpiModalTarget] = useState<{ nameId: string; name: string } | null>(null);
  const [inpiModalLoading, setInpiModalLoading] = useState(false);
  const [inpiModalError, setInpiModalError] = useState('');
  const [inpiDeepCache, setInpiDeepCache] = useState<Record<string, InpiInspectorDeepData>>({});
  const [generatingMaterial3DId, setGeneratingMaterial3DId] = useState<string | null>(null);

  const [advancedMode, setAdvancedMode] = useState(false);
  const [advancedTab, setAdvancedTab] = useState<BrandWorkspaceTab>('overview');
  const [advancedScreen, setAdvancedScreen] = useState<'list' | 'new'>('list');
  const [historyOpen, setHistoryOpen] = useState(pickExistingBrand && requestedTool === 'complete');

  const openWorkspace = useCallback((tab: BrandWorkspaceTab = 'overview', screen: 'list' | 'new' = 'list') => {
    setAdvancedTab(tab);
    setAdvancedScreen(screen);
    setAdvancedMode(true);
  }, []);
  const [entryTool, setEntryTool] = useState<BrandEntryTool>(() => parseBrandEntryTool(initialDirectBrief?.purpose ?? requestedTool));
  const [mediaPanelOpen, setMediaPanelOpen] = useState(false);
  const [mediaFocus, setMediaFocus] = useState<BrandProjectMediaSlot>();
  const brandMediaPanelRef = useRef<HTMLDivElement>(null);
  const [brandMedia, setBrandMedia] = useState<{ projectId: string; media: BrandProjectMedia } | null>(null);
  const [logoOnly, setLogoOnly] = useState((initialDirectBrief?.purpose ?? requestedTool) === 'logo');
  const [startMode, setStartMode] = useState<'segment' | 'direct_name'>(initialDirectBrief || parseBrandEntryTool(requestedTool) !== 'complete' ? 'direct_name' : 'segment');
  const [directName, setDirectName] = useState(initialDirectBrief?.name ?? '');
  const [directSegment, setDirectSegment] = useState(initialDirectBrief?.segment ?? '');
  // The standalone social entry displays actual social references, never the
  // unrelated logo/material boards. Unknown specialties keep their own brief.
  const postPreviewBoard = entryTool === 'posts' && directSegment.trim() ? findPremiumBoard(directSegment) : undefined;
  const postPreviewBoards = postPreviewBoard
    ? [postPreviewBoard, postPreviewBoard, postPreviewBoard]
    : directSegment.trim() ? [] : PREMIUM_SOCIAL_BOARDS.filter(board => ['sushi', 'restaurant', 'fitness'].includes(board.key));
  const [customSegmentOpen, setCustomSegmentOpen] = useState(false);
  const [customSegmentText, setCustomSegmentText] = useState('');
  const [customSegmentId, setCustomSegmentId] = useState<BrandingSegmentId | null>(null);
  const [specialty, setSpecialty] = useState('');
  const [differential, setDifferential] = useState('');
  const [businessAudience, setBusinessAudience] = useState('');
  const [quickDetailsOpen, setQuickDetailsOpen] = useState(false);
  const [quickAdvancedDetailsOpen, setQuickAdvancedDetailsOpen] = useState(false);
  const [namingReferencesOpen, setNamingReferencesOpen] = useState(false);
  const [catalogSearchOpen, setCatalogSearchOpen] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [fromChat, setFromChat] = useState(false);
  const [showAllMatches, setShowAllMatches] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const draftRestored = useRef(false);
  const visitorHandoff = useRef(false);
  const namingFocused = customSegmentOpen && startMode === 'segment';
  const hasQuickDetails = Boolean(customSegmentText.trim() || differential.trim() || businessAudience.trim());
  const specialtyFormRef = useRef<HTMLFormElement>(null);
  const catalogMatches = useMemo(() => catalogSearchOpen && catalogQuery.trim()
    ? matchingBrandingSegmentGroups(catalogQuery).flatMap(group => group.entries)
    : [], [catalogSearchOpen, catalogQuery]);
  useEffect(() => {
    if (!customSegmentOpen) return;
    specialtyFormRef.current?.focus({ preventScroll: true });
    const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    specialtyFormRef.current?.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
  }, [customSegmentOpen]);
  const selectCatalogSegment = (id: BrandingSegmentId | null) => {
    if (id !== customSegmentId) {
      setCustomSegmentId(id);
      setSpecialty('');
      setError('');
    }
    setCatalogQuery('');
    setShowAllMatches(false);
    setCatalogSearchOpen(false);
  };
  const chooseStarterSegment = (id: BrandingSegmentId) => {
    setStartMode('segment');
    setFromChat(false);
    setCustomSegmentOpen(true);
    setCatalogSearchOpen(false);
    setCatalogQuery('');
    if (customSegmentId !== id) {
      setCustomSegmentId(id);
      setCustomSegmentText('');
      setSpecialty('');
      setDifferential('');
      setBusinessAudience('');
      setQuickDetailsOpen(false);
      setQuickAdvancedDetailsOpen(false);
      setError('');
    }
  };
  const [segmentRecovery, setSegmentRecovery] = useState<SegmentAttempt | null>(null);
  const segmentStartLock = useRef(false);
  const [sitePreviewDevice, setSitePreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [siteChatInput, setSiteChatInput] = useState('');
  const [siteEditBusy, setSiteEditBusy] = useState(false);
  const [appliedTemplateId, setAppliedTemplateId] = useState<string | null>(null);
  const [applyingTemplateId, setApplyingTemplateId] = useState<string | null>(null);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [studioCategory, setStudioCategory] = useState<BrandStudioCategory>(brandEntryCategory(parseBrandEntryTool(initialDirectBrief?.purpose ?? requestedTool)));
  const chooseEntryTool = useCallback((tool: BrandEntryTool) => {
    if (tool === 'influencer' && !influencerEnabled) return;
    setEntryTool(tool);
    setLogoOnly(tool === 'logo');
    setStartMode(tool === 'complete' ? 'segment' : 'direct_name');
    setStudioCategory(brandEntryCategory(tool));
    setAdvancedMode(false);
    setError('');
  }, [influencerEnabled]);
  const previousRequestedTool = useRef(requestedTool);
  useEffect(() => {
    if (requestedTool === previousRequestedTool.current) return;
    previousRequestedTool.current = requestedTool;
    if (requestedTool && entryTool !== parseBrandEntryTool(requestedTool)) chooseEntryTool(parseBrandEntryTool(requestedTool));
  }, [requestedTool, chooseEntryTool, entryTool]);
  const [artFormat, setArtFormat] = useState<'instagram_post' | 'stories' | 'ad_banner'>('instagram_post');
  const [commercialDirection, setCommercialDirection] = useState<{ id: number; text: string }>();
  const [artPrompt, setArtPrompt] = useState('');
  const [campaignRequest, setCampaignRequest] = useState<{ projectId: string; text: string; id: number } | null>(null);
  const [artBusy, setArtBusy] = useState(false);
  const artworkGenerationLock = useRef(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [regenMockupId, setRegenMockupId] = useState<string | null>(null);
  const [applyingBoardId, setApplyingBoardId] = useState<BrandMockupBoardId | null>(null);
  const [boardBatchProgress, setBoardBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [showOriginalBoard, setShowOriginalBoard] = useState<Record<string, boolean>>({});
  const [canvasTarget, setCanvasTarget] = useState<Omit<BrandCanvasEditorProps, 'open' | 'onClose'> | null>(null);
  const [selectedSiteBlockId, setSelectedSiteBlockId] = useState<string | null>(null);
  const [visualSiteEdit, setVisualSiteEdit] = useState(true);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [historyStatus, setHistoryStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const historyRequest = useRef(0);
  const projectSelectLock = useRef(false);
  const activeRunRef = useRef<string | null>(null);
  const [runId, setRunIdState] = useState<string | null>(null);
  const setRunId = useCallback((id: string | null) => {
    if (id !== activeRunRef.current) {
      // Transient prompts, editors and results must never appear on another brand.
      setArtPrompt('');
      setCommercialDirection(undefined);
      setSiteChatInput('');
      setAppliedTemplateId(null);
      setSelectedSiteBlockId(null);
      setCanvasTarget(null);
      setPublishModalOpen(false);
      setMediaPanelOpen(false);
      setMediaFocus(undefined);
      setShowOriginalBoard({});
      setInpiModalTarget(null);
    }
    activeRunRef.current = id;
    setRunIdState(id);
  }, []);
  const [data, setData] = useState<RunData | null>(null);
  const projectScope = data?.run.id === runId ? data.run.projectId : undefined;
  const artworkLibrary = useBrandArtworkLibrary(ownerId, projectScope, Boolean(data?.brandDna) && (studioCategory === 'artes' || studioCategory === 'materiais'));
  const material3DGenerated = latestBrandMaterialUrls(artworkLibrary.items);
  const digitalArts = artworkLibrary.items.filter(art => !art.materialId);
  const savedMaterials = artworkLibrary.items.filter(art => !!art.materialId);
  const savedBrands = useMemo(() => projects.flatMap(item => item.run && item.approvedName ? [{
    runId: item.run.id, name: item.approvedName, segment: item.run.brief.segment || item.project.title,
  }] : []), [projects]);
  const currentMedia = brandMedia?.projectId === data?.project?.id ? brandMedia?.media : undefined;
  const mediaCount = currentMedia ? BRAND_PROJECT_MEDIA_SLOTS.filter(slot => Boolean(currentMedia[slot])).length : undefined;
  const officialLogo = currentMedia?.logo;
  const officialLogoUrl = officialLogo?.previewUrl ?? undefined;
  const [campaignActivity, setCampaignActivity] = useState<'idle' | 'single' | 'batch'>('idle');
  const selectStudioCategory = useCallback((category: BrandStudioCategory) => {
    if (category === 'influencer' && !influencerEnabled) return;
    setStudioCategory(category);
    setCommercialDirection(undefined);
    setLogoOnly(category === 'marca');
    setError('');
    setMediaPanelOpen(false);
    if (studioCategory === 'artes' && category !== 'artes' && campaignActivity === 'batch') {
      setNotice('Pausa solicitada na campanha. Volte às 15 postagens para conferir as artes salvas e retomar as pendentes.');
    }
  }, [influencerEnabled, studioCategory, campaignActivity]);

  // Reflect the actual active tool, including changes inside the studio and restored drafts.
  const categoryComposerTool = (data ? ({
    marca: logoOnly ? 'logo' : 'complete',
    identidade: 'identity', materiais: 'materials', artes: 'posts',
    influencer: 'influencer', mockups: 'mockups', website: 'website', commercial: 'commercial',
  } as const)[studioCategory] : entryTool);
  const advancedComposerTool: Partial<Record<BrandWorkspaceTab, BrandComposerTool>> = {
    names: 'complete', dna: 'identity', references: 'identity', identity: 'identity',
    social15: 'posts', influencer: 'influencer', mockups: 'mockups', website: 'website',
  };
  const composerContext = brandComposerContext(
    (advancedMode ? advancedComposerTool[advancedTab] : undefined) ?? categoryComposerTool,
  );
  useEffect(() => {
    onComposerContextChange?.(composerContext);
  }, [onComposerContextChange, composerContext]);


  const activeBusinessName = projectScope && data?.names.find(name => name.approved)?.name;
  const activeBusinessId = activeBusinessName ? projectScope : undefined;
  useEffect(() => {
    onActiveBusinessChange?.(activeBusinessId && runId && activeBusinessName
      ? { projectId: activeBusinessId, runId, name: activeBusinessName } : null);
  }, [onActiveBusinessChange, activeBusinessId, runId, activeBusinessName]);

  const [input, setInput] = useState('');
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const generationActive = Boolean(busyLabel || artBusy || boardBatchProgress || applyingBoardId || generatingMaterial3DId || siteEditBusy || applyingTemplateId || regenMockupId);
  useEffect(() => {
    if (!generationActive) { setElapsedSeconds(0); return; }
    const started = Date.now();
    setElapsedSeconds(0);
    const timer = window.setInterval(() => setElapsedSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [generationActive]);
  const [checkingDomainId, setCheckingDomainId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const studioTopRef = useRef<HTMLDivElement>(null);
  const siteIframeRef = useRef<HTMLIFrameElement>(null);
  const lastExternalPromptId = useRef(0);

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== siteIframeRef.current?.contentWindow) return;
      if (ev.data && typeof ev.data === 'object' && ev.data.type === 'clauthor:select-block' && typeof ev.data.blockId === 'string') {
        setSelectedSiteBlockId(ev.data.blockId);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  useEffect(() => {
    siteIframeRef.current?.contentWindow?.postMessage(
      { type: 'clauthor:highlight-block', blockId: selectedSiteBlockId ?? '' },
      '*',
    );
  }, [selectedSiteBlockId]);

  const sitePreviewHtml = useMemo(() => {
    if (!data?.website) return '';
    return exportWebsiteHtml(data.website, data.visualIdentity, data.mockups, {
      interactiveEdit: visualSiteEdit,
    });
  }, [data?.website, data?.visualIdentity, data?.mockups, visualSiteEdit]);

  const requiresAuth = Boolean(onRequireAuth);
  const loadHistory = useCallback(async () => {
    if (requiresAuth && !ownerId) { setProjects([]); setHistoryStatus('ready'); return; }
    const request = ++historyRequest.current;
    setHistoryStatus('loading');
    try {
      const res = await listProjects();
      if (historyRequest.current !== request) return;
      setProjects(res.items as ProjectItem[]);
      setHistoryStatus('ready');
    } catch {
      if (historyRequest.current === request) setHistoryStatus('error');
    }
  }, [listProjects, ownerId, requiresAuth]);

  const refreshRun = useCallback(
    async (id: string) => {
      const res = (await getRun({ data: { id } })) as RunData;
      if (activeRunRef.current === id) setData(res);
      return res;
    },
    [getRun],
  );

  useEffect(() => {
    void loadHistory();
    return () => { historyRequest.current++; };
  }, [loadHistory]);
  const restoredOwner = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (draftReady) return;
    if (!pickExistingBrand && (ownerId || onRequireAuth) && !initialDirectBrief && !externalPrompt?.text.trim()) {
      const visitor = ownerId ? readStartDraft() : null;
      const draft = visitor?.handoff ? visitor : readStartDraft(ownerId);
      let lastUpdated = 0;
      if (ownerId) {
        try { lastUpdated = JSON.parse(localStorage.getItem(`clauthor:brand:last:${ownerId}`) ?? 'null')?.updatedAt ?? 0; } catch { /* local storage */ }
      }
      if (draft && (visitor?.handoff || draft.updatedAt >= lastUpdated) && (!requestedTool || draft.routeTool === requestedTool || draft.entryTool === parseBrandEntryTool(requestedTool)) && (draft.entryTool !== 'influencer' || influencerEnabled)) {
        draftRestored.current = true;
        setEntryTool(draft.entryTool);
        setLogoOnly(draft.entryTool === 'logo');
        setStudioCategory(brandEntryCategory(draft.entryTool));
        setStartMode(draft.startMode);
        setDirectName(draft.directName);
        setDirectSegment(draft.directSegment);
        setCustomSegmentOpen(draft.customSegmentOpen);
        setCustomSegmentId(draft.customSegmentId);
        setCustomSegmentText(draft.customSegmentText);
        setSpecialty(draft.specialty);
        setDifferential(draft.differential);
        setBusinessAudience(draft.businessAudience);
        setQuickDetailsOpen(draft.quickDetailsOpen);
        setQuickAdvancedDetailsOpen(draft.quickAdvancedDetailsOpen);
        setCatalogSearchOpen(draft.catalogSearchOpen);
        setCatalogQuery(draft.catalogQuery);
        setFromChat(draft.fromChat);
        if (visitor?.handoff) saveStartDraft(undefined, null);
      }
    }
    if (ownerId && initialDirectBrief) saveStartDraft(undefined, null);
    setDraftReady(true);
  }, [draftReady, ownerId, onRequireAuth, requestedTool, initialDirectBrief, externalPrompt, influencerEnabled, pickExistingBrand]);

  const currentDraft = useCallback((): StartDraft => ({
    entryTool, startMode, directName, directSegment, customSegmentOpen, customSegmentId, customSegmentText,
    specialty, differential, businessAudience, quickDetailsOpen, quickAdvancedDetailsOpen, catalogSearchOpen,
    catalogQuery, fromChat, routeTool: requestedTool, handoff: visitorHandoff.current, updatedAt: Date.now(),
  }), [entryTool, startMode, directName, directSegment, customSegmentOpen, customSegmentId, customSegmentText,
    specialty, differential, businessAudience, quickDetailsOpen, quickAdvancedDetailsOpen, catalogSearchOpen, catalogQuery, fromChat, requestedTool]);
  useEffect(() => {
    if (!draftReady || (!ownerId && !onRequireAuth) || busyLabel) return;
    if (runId || data) {
      if (data?.names.length) saveStartDraft(ownerId, null);
      return;
    }
    if (customSegmentOpen || directName.trim() || directSegment.trim() || (entryTool !== parseBrandEntryTool(requestedTool)) || (entryTool === 'complete' && startMode === 'direct_name')) {
      saveStartDraft(ownerId, currentDraft());
    } else if (!pickExistingBrand) saveStartDraft(ownerId, null);
  }, [draftReady, ownerId, onRequireAuth, busyLabel, runId, data, currentDraft, customSegmentOpen, directName, directSegment, entryTool, startMode, requestedTool, pickExistingBrand]);

  useEffect(() => {
    if (!draftReady || !ownerId || restoredOwner.current === ownerId) return;
    restoredOwner.current = ownerId;
    if (pickExistingBrand || draftRestored.current || initialDirectBrief || externalPrompt?.text.trim() || activeRunRef.current) return;
    let saved: { id?: string; category?: typeof studioCategory; purpose?: BrandEntryTool; routeTool?: string | null; attempt?: SegmentAttempt } | null = null;
    try { saved = JSON.parse(localStorage.getItem(`clauthor:brand:last:${ownerId}`) || 'null'); } catch { return; }
    if (!saved?.id || typeof saved.id !== 'string' || (requestedTool && saved.routeTool !== requestedTool && saved.purpose !== parseBrandEntryTool(requestedTool))) return;
    const id = saved.id;
    setRunId(id);
    if (saved.purpose && BRAND_ENTRY_TOOLS.includes(saved.purpose) && (saved.purpose !== 'influencer' || influencerEnabled)) {
      setEntryTool(saved.purpose);
      setLogoOnly(saved.purpose === 'logo');
    }
    setBusyLabel('Recuperando seu projeto…');
    if (saved.category && ['marca','identidade','materiais','artes','mockups','website','commercial', ...(influencerEnabled ? ['influencer'] : [])].includes(saved.category)) setStudioCategory(saved.category);
    void refreshRun(id).then(result => {
      if (activeRunRef.current !== id || result.names.length) return;
      if (saved?.attempt) {
        setSegmentRecovery({ ...saved.attempt, runId: id, executionCompleted: result.run.status !== 'failed' && result.run.status !== 'queued' });
        setError(result.run.error || 'Seu projeto ainda está em preparação. Retome para conferir o resultado.');
      }
    }).catch(() => {
      if (activeRunRef.current === id) {
        if (saved?.attempt) {
          setSegmentRecovery({ ...saved.attempt, runId: id, executionCompleted: true });
          setError('Não foi possível carregar o projeto. Atualize o mesmo projeto para tentar novamente.');
        } else { setData(null); setHistoryOpen(true); setError('Não foi possível carregar o projeto. Recupere o mesmo projeto ou escolha uma marca no histórico.'); }
      }
    }).finally(() => setBusyLabel(null));
  }, [draftReady, ownerId, requestedTool, externalPrompt, initialDirectBrief, refreshRun, setRunId, influencerEnabled, pickExistingBrand]);
  useEffect(() => {
    if (!ownerId || !runId || data?.run.id !== runId || !data.names.length) return;
    try { localStorage.setItem(`clauthor:brand:last:${ownerId}`, JSON.stringify({ id: runId, category: studioCategory, purpose: entryTool, routeTool: requestedTool, updatedAt: Date.now() })); } catch { /* storage disabled */ }
  }, [ownerId, runId, data?.run.id, data?.names.length, studioCategory, entryTool, requestedTool]);


  const pickedRunRef = useRef<string | null>(null);
  useEffect(() => {
    if (!pickExistingBrand || !runId || data?.run.id !== runId || !data.names.some(name => name.approved) || pickedRunRef.current === runId) return;
    pickedRunRef.current = runId;
    onExistingBrandPicked?.();
  }, [pickExistingBrand, runId, data, onExistingBrandPicked]);

  // Anchor cleanly at the TOP of the Brand Creation Center when a brand is ready — never jump to the bottom of the chat
  const approvedIdForScroll = data?.names.find((n) => n.approved)?.id ?? null;
  const lastScrolledBrand = useRef<string | null>(null);
  useEffect(() => {
    if (!approvedIdForScroll) { lastScrolledBrand.current = null; return; }
    const scope = `${runId}:${approvedIdForScroll}`;
    if (!busyLabel && lastScrolledBrand.current !== scope && studioTopRef.current) {
      lastScrolledBrand.current = scope;
      studioTopRef.current.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }
  }, [runId, approvedIdForScroll, busyLabel]);

  const openSavedBrand = useCallback(async (id: string) => {
    if (projectSelectLock.current || busyLabel || artBusy || generatingMaterial3DId || siteEditBusy || applyingTemplateId || applyingBoardId || regenMockupId) return;
    projectSelectLock.current = true;
    setSegmentRecovery(null);
    setError('');
    setNotice('');
    setRunId(id);
    setDirectName('');
    setDirectSegment('');
    if (!data && entryTool !== 'complete') setStudioCategory(brandEntryCategory(entryTool));
    setData(null);
    setHistoryOpen(false);
    setBusyLabel('Carregando sua marca…');
    try {
      const result = await refreshRun(id);
      if (activeRunRef.current !== id) return;
      if (!result.names.some(n => n.approved) && (result.run.status === 'failed' || result.names.length === 0)) {
        setSegmentRecovery({ prompt: result.run.brief.brief, segmentId: findExactBrandingSegment(result.run.brief.segment ?? '') ?? undefined, runId: result.run.id, brief: result.run.brief, executionCompleted: result.run.status === 'running' });
        setError(result.run.error || 'A criação ainda não terminou. Retome este projeto.');
      } else if (result.names.some(n => n.approved) && entryTool !== 'complete') {
        setDirectName(result.names.find(n => n.approved)?.name ?? '');
        setDirectSegment(result.brandDna?.segment || result.run.brief.segment || '');
        setNotice('Marca recuperada. Revise a ferramenta escolhida antes de gerar.');
      }
    } catch (err) {
      if (activeRunRef.current === id) setError(err instanceof Error ? err.message : 'Não foi possível carregar a marca. Recupere o mesmo projeto para tentar novamente.');
    } finally {
      projectSelectLock.current = false;
      if (activeRunRef.current === id) setBusyLabel(null);
    }
  }, [busyLabel, artBusy, generatingMaterial3DId, siteEditBusy, applyingTemplateId, applyingBoardId, regenMockupId, entryTool, data, refreshRun, setRunId]);

  /** Prepare identity only; downstream assets require separate user actions. */
  const buildAllAssetsForRun = useCallback(
    async (targetRunId: string, nameLabel: string) => {
      // Read the current persisted project before each continuation so retries
      // do not regenerate a DNA or identity that is already saved.
      let snapshot = await refreshRun(targetRunId);
      if (!snapshot.brandDna) {
        setBusyLabel(`Preparando Brand DNA de ${nameLabel}…`);
        await genDna({ data: { id: targetRunId } });
        snapshot = await refreshRun(targetRunId);
      }
      if (!snapshot.visualIdentity) {
        setBusyLabel(`Criando propostas de identidade de ${nameLabel}…`);
        await genIdentity({ data: { id: targetRunId } });
        await refreshRun(targetRunId);
      }
      setStudioCategory('marca');
      setNotice('Identidade preparada. Revise as propostas antes de solicitar mockups ou site.');
      void loadHistory();
    },
    [genDna, genIdentity, loadHistory, refreshRun],
  );

  const fullKitLock = useRef(false);
  const prepareFullKit = useCallback(async () => {
    if (!runId || fullKitLock.current || busyLabel || !data?.brandDna || !data.visualIdentity) return;
    fullKitLock.current = true;
    const targetRunId = runId;
    setError('');
    try {
      let snapshot = await refreshRun(targetRunId);
      if (activeRunRef.current !== targetRunId) return;
      if (!MOCKUP_KINDS.every(kind => snapshot.mockups.some(mockup => !mockup.boardId && mockup.kind === kind))) {
        setBusyLabel('Pacote completo · criando mockups…');
        await genMockups({ data: { id: targetRunId } });
        snapshot = await refreshRun(targetRunId);
      }
      if (activeRunRef.current !== targetRunId) return;
      if (!MOCKUP_KINDS.every(kind => snapshot.mockups.some(mockup => !mockup.boardId && mockup.kind === kind))) throw new Error('Alguns mockups ainda não foram salvos. Retome o pacote para concluir.');
      if (!snapshot.website) {
        setBusyLabel('Pacote completo · montando site…');
        await genWebsite({ data: { id: targetRunId } });
        snapshot = await refreshRun(targetRunId);
      }
      if (activeRunRef.current === targetRunId) {
        if (!snapshot.website) throw new Error('O site ainda não foi salvo. Retome o pacote para concluir.');
        setStudioCategory('artes');
        setNotice('Mockups e site preparados. Planeje e gere as 15 artes no próximo passo. O vídeo exige a foto e o roteiro confirmados.');
        void loadHistory();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir o pacote. O progresso salvo foi preservado; tente novamente.');
    } finally {
      fullKitLock.current = false;
      setBusyLabel(null);
    }
  }, [runId, busyLabel, data, genMockups, genWebsite, refreshRun, loadHistory]);

  const generateLogoOnly = useCallback(async (targetRunId: string, projectId: string, hasDna: boolean, instruction?: string) => {
    if (!hasDna) {
      setBusyLabel('Etapa 1/2 · Preparando a direção da marca…');
      await genDna({ data: { id: targetRunId } });
      await refreshRun(targetRunId);
    }
    setBusyLabel('Etapa 2/2 · Criando propostas de logo…');
    const result = await genLogo({ data: { projectId, customBrief: instruction?.slice(0, 1200), requestId: crypto.randomUUID() } });
    if (result.entitlement) setBrandingEntitlement(result.entitlement);
    await refreshRun(targetRunId);
    setStudioCategory('marca');
    void loadHistory();
  }, [genDna, genLogo, refreshRun, setBrandingEntitlement, loadHistory]);

  /** 1-click launch when user already has their own brand name. */
  const directStartLock = useRef(false);
  const startFromDirectName = useCallback(
    async (rawName: string, rawSegment?: string, onlyLogo = false, purpose: BrandEntryTool = entryTool) => {
      const cleanName = rawName.trim();
      if (cleanName.length < 2) {
        setError('Informe o nome da sua marca (pelo menos 2 letras).');
        return;
      }
      if ((purpose === 'posts' || purpose === 'complete') && !rawSegment?.trim()) {
        setError('Informe o segmento ou a especialidade do negócio para personalizar seu projeto.');
        return;
      }
      if (onRequireAuth && !ownerId) {
        setError('');
        onRequireAuth({ name: cleanName, segment: rawSegment?.trim() ?? '', purpose });
        return;
      }
      if (directStartLock.current) return;
      directStartLock.current = true;
      setError('');
      setNotice('');
      setSegmentRecovery(null);
      setBusyLabel(`Preparando ${cleanName} para ${BRAND_ENTRY_LABELS[purpose]}…`);
      try {
        const res = await launchDirect({ data: { brandName: cleanName, segment: rawSegment?.trim() || undefined, logoOnly: onlyLogo, purpose, deferChecks: true } });
        setRunId(res.runId);
        if (ownerId) {
          try { localStorage.setItem(`clauthor:brand:last:${ownerId}`, JSON.stringify({ id: res.runId, category: brandEntryCategory(purpose), purpose, routeTool: requestedTool, updatedAt: Date.now() })); } catch { /* storage unavailable */ }
          saveStartDraft(ownerId, null);
        }
        setHistoryOpen(false);
        void loadHistory();
        await refreshRun(res.runId);
        if (onlyLogo) await generateLogoOnly(res.runId, res.projectId, false, rawSegment);
        else if (purpose === 'complete') await buildAllAssetsForRun(res.runId, res.brandName);
        else {
          await genDna({ data: { id: res.runId } });
          await refreshRun(res.runId);
          setStudioCategory(brandEntryCategory(purpose));
          setNotice(purpose === 'posts' ? 'Marca preparada. Confirme a geração das 15 artes e acompanhe as imagens na galeria.' : 'Briefing preparado. Revise e confirme somente a ferramenta escolhida.');
          void loadHistory();
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Não foi possível criar a marca agora.');
      } finally {
        directStartLock.current = false;
        setBusyLabel(null);
      }
    },
    [buildAllAssetsForRun, generateLogoOnly, launchDirect, refreshRun, entryTool, genDna, loadHistory, onRequireAuth, ownerId, requestedTool],
  );

  /** Start or resume the same owner-scoped naming run. Never discard the selected briefing on failure. */
  const startFromPrompt = useCallback(
    async (rawPrompt: string, selectedSegment?: BrandingSegmentId, retry?: SegmentAttempt, preparedBrief?: BrandBrief) => {
      if (segmentStartLock.current || busyLabel) return;
      const clean = rawPrompt.trim();
      if (clean.length < 2) {
        setError('Digite o nome da marca ou o segmento do negócio para começar.');
        return;
      }
      if (onRequireAuth && !ownerId) {
        setError('');
        visitorHandoff.current = true;
        saveStartDraft(undefined, { ...currentDraft(), handoff: true });
        onRequireAuth();
        return;
      }
      const normalizedBrief =
        clean.length < 10 ? `Marca própria moderna e diferenciada no segmento de ${clean}` : clean;
      const segmentId = selectedSegment ?? findExactBrandingSegment(clean) ?? undefined;
      let attempt: SegmentAttempt = retry ?? (segmentRecovery?.prompt === clean && segmentRecovery.segmentId === segmentId && (!preparedBrief || JSON.stringify(segmentRecovery.brief) === JSON.stringify(preparedBrief)) ? segmentRecovery : { prompt: clean, segmentId, brief: preparedBrief });
      segmentStartLock.current = true;
      setError('');
      setNotice('');
      setSegmentRecovery(null);
      setBusyLabel(attempt.runId ? 'Retomando a criação da sua marca…' : 'Preparando o seu segmento e criando o projeto…');
      try {
        if (!attempt.runId) {
          const brief = attempt.brief ?? brandBriefSchema.parse({ brief: normalizedBrief, ...(segmentId ? { segment: BRANDING_SEGMENT_PROFILES[segmentId].label } : {}) });
          const { runId: createdRunId } = await createRun({ data: brief });
          attempt = { ...attempt, runId: createdRunId };
          setRunId(createdRunId);
          if (ownerId) {
            try { localStorage.setItem(`clauthor:brand:last:${ownerId}`, JSON.stringify({ id: createdRunId, category: 'marca', purpose: 'complete', routeTool: requestedTool, attempt, updatedAt: Date.now() })); } catch { /* storage disabled */ }
            saveStartDraft(ownerId, null);
          }
          setData(null);
          setHistoryOpen(false);
        }
        const target = attempt.runId!;
        // Loading an auxiliary project snapshot must not prevent naming from starting.
        if (!attempt.executionCompleted) {
          setBusyLabel('Criando sugestões de nomes…');
          await execRun({ data: { id: target, namingOnly: true } });
          attempt = { ...attempt, executionCompleted: true };
        }
        const result = await refreshRun(target);
        if (result.run.steps.some(step => ['understand', 'positioning', 'names', 'differentiation'].includes(step.key) && step.status === 'failed') || (result.run.status === 'failed' && result.names.length === 0)) {
          attempt = { ...attempt, executionCompleted: false };
          throw new Error(result.run.steps.find(step => step.status === 'failed')?.error || result.run.error || 'Uma etapa da criação falhou. Retome o mesmo projeto.');
        }
        if (result.names.length === 0) {
          if (result.run.status === 'queued') attempt = { ...attempt, executionCompleted: false };
          throw new Error(result.run.status === 'running' ? 'A criação ainda está em andamento. Atualize o progresso deste projeto.' : 'Nenhum nome foi carregado. Retome o projeto para verificar o resultado.');
        }
        setInput('');
        setCustomSegmentOpen(false);
        setFromChat(false);
        setCustomSegmentText('');
        setCustomSegmentId(null);
        setSpecialty('');
        setDifferential('');
        setBusinessAudience('');
        setQuickDetailsOpen(false);
        setQuickAdvancedDetailsOpen(false);
      } catch (e) {
        setSegmentRecovery(attempt);
        setError(e instanceof Error ? e.message : 'Não foi possível criar a marca agora.');
      } finally {
        if (attempt.runId) void loadHistory();
        segmentStartLock.current = false;
        setBusyLabel(null);
      }
    },
    [busyLabel, createRun, execRun, loadHistory, refreshRun, segmentRecovery, onRequireAuth, ownerId, currentDraft, requestedTool],
  );

  const handleSwitchSiteTheme = useCallback(
    async (theme: WebsiteTheme) => {
      if (!runId || siteEditBusy || busyLabel) return;
      setSiteEditBusy(true);
      setError('');
      try {
        await updateSite({ data: { id: runId, theme, layoutPreset: null } });
        await refreshRun(runId);
        setNotice(`Template alterado para ${WEBSITE_THEME_LABELS[theme]} em 1 clique!`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao trocar template do site.');
      } finally {
        setSiteEditBusy(false);
      }
    },
    [busyLabel, refreshRun, runId, siteEditBusy, updateSite],
  );

  const handleSiteChatEdit = useCallback(
    async (rawInstruction: string) => {
      const instruction = rawInstruction.trim();
      if (!runId || !instruction || siteEditBusy || busyLabel) return;
      setSiteEditBusy(true);
      setError('');
      setSiteChatInput('');
      setInput('');
      try {
        const res = await editSiteChat({ data: { id: runId, instruction } });
        await refreshRun(runId);
        setNotice(res.summary || 'Site atualizado ao vivo!');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Não foi possível editar o site agora.');
      } finally {
        setSiteEditBusy(false);
      }
    },
    [busyLabel, editSiteChat, refreshRun, runId, siteEditBusy],
  );

  const prepareNamingFromChat = useCallback((text: string) => {
    const bare = isBareNewBrandCommand(text) || isBareNamingCommand(text) || !text.trim();
    const named = explicitNewBrandBrief(text);
    setAdvancedMode(false);
    setLogoOnly(false);
    setEntryTool('complete');
    setStartMode(named ? 'direct_name' : 'segment');
    setStudioCategory('marca');
    setDirectName(named?.name ?? '');
    setDirectSegment(named?.segment ?? '');
    setCustomSegmentId(bare || named ? null : detectSegmentFromFilenameOrText(text));
    setCustomSegmentText(bare || named ? '' : text.slice(0, 480));
    setSpecialty('');
    setDifferential('');
    setBusinessAudience('');
    setQuickDetailsOpen(false);
    setQuickAdvancedDetailsOpen(false);
    setCatalogQuery('');
    setCatalogSearchOpen(false);
    setShowAllMatches(false);
    setFromChat(!bare && !named);
    setCustomSegmentOpen(!bare && !named);
    setError('');
    setNotice('');
    if (bare) reply('Vamos criar uma nova marca. Qual é o segmento do seu negócio? Você pode escrever no chat ou escolher uma opção.');
    else if (named) reply(named.segment ? 'Nome e negócio preenchidos. Revise e confirme para continuar.' : 'Nome preenchido. Qual é o segmento do negócio?');
    else reply('Entendi seu negócio. Confira o pedido e confirme para criar os nomes.');
  }, [reply]);

  const openBrandAction = useCallback((action: BrandChatAction, text: string, target?: string) => {
    if (busyLabel || chatLock.current) return;
    const activeName = data?.names.find(n => n.approved)?.name;
    if (action === 'influencer' && !influencerEnabled) {
      setNotice('UGC está temporariamente indisponível.');
      return;
    }
    // A business described in a creation request is not necessarily the active brand.
    // Keep an explicit, different company out of the previous project's assets.
    const entryAction = action === 'monthly' ? 'posts' : action;
    const directTool = (['logo', 'mockups', 'posts', 'website', 'influencer'] as const).find(tool => tool === entryAction);
    if (directTool) {
      const requestedSegment = detectSegmentFromFilenameOrText(text);
      const existingSegment = detectSegmentFromFilenameOrText(data?.brandDna?.segment || data?.run.brief.segment || '');
      const explicitTarget = namedBrandTarget(text);
      const describesOwnBusiness = /\b(?:tenho|possuo|abri|estou abrindo)\s+(?:um|uma|meu|minha)\b/.test(normalizeChatCommand(text));
      const explicitOtherTarget = Boolean(target && activeName && normalizeChatCommand(target) !== normalizeChatCommand(activeName));
      const newBusiness = Boolean(requestedSegment && !explicitTarget && !explicitOtherTarget && (
        (runId && requestedSegment !== existingSegment) || describesOwnBusiness
      ));
      if (!runId || newBusiness) {
        if (runId) {
          clearBrandEntryResume(ownerId);
          setRunId(null);
          setData(null);
          setSegmentRecovery(null);
          setHistoryOpen(false);
          setCampaignRequest(null);
          setCanvasTarget(null);
        }
        chooseEntryTool(directTool);
        const requestedName = explicitTarget ?? (!runId ? target : undefined);
        if (runId || describesOwnBusiness || requestedName) setDirectName(requestedName ?? '');
        // A tool name alone is not the description of a business.
        const bareCommand = /^(?:(?:quero|crie|criar|cria|faca|faz|fazer|gere|gerar|planeje|planejar|um|uma|meu|minha|o|a)\s+)*(?:15\s+)?(?:posts?|postagens?|artes?|logos?|logotipo|logomarca|mockups?|sites?|website|ugc|influencer(?: ia)?)(?:\s+mensais)?[.!]?$/i.test(normalizeChatCommand(text));
        if (!bareCommand) setDirectSegment(text.slice(0, 400));
        else if (runId) setDirectSegment('');
        setNotice(requestedSegment
          ? 'Entendi: ' + BRANDING_SEGMENT_PROFILES[requestedSegment].label + '. Confira o nome e os dados da marca para preparar ' + BRAND_ENTRY_LABELS[directTool] + '. Nenhuma geração foi iniciada.'
          : 'Descreva o negócio e informe o nome da marca para preparar ' + BRAND_ENTRY_LABELS[directTool] + '.');
        return;
      }
    }
    if (action === 'new_brand' || (action === 'names' && !runId)) {
      if (action === 'names' && isBareNamingCommand(text) && (customSegmentId || specialty.trim() || customSegmentText.trim())) {
        setNotice('Seu negócio já está definido. Confirme em Gerar nomes para minha marca.');
        return;
      }
      if (action === 'new_brand') {
        clearBrandEntryResume(ownerId);
        setRunId(null);
        setData(null);
        setSegmentRecovery(null);
        setHistoryOpen(false);
        setCampaignRequest(null);
        setCanvasTarget(null);
        setChatReply('');
      }
      prepareNamingFromChat(text);
      return;
    }
    if (runId && target && (!activeName || normalizeChatCommand(target) !== normalizeChatCommand(activeName))) {
      setNotice('Escolha o projeto da marca ' + target + ' antes de criar ou editar materiais. Nenhum outro projeto será alterado.');
      setAdvancedMode(false);
      setHistoryOpen(true);
      return;
    }
    if (activeName && data && runId) {
      if (action === 'edit_website' && data.website) {
        setAdvancedMode(false);
        setStudioCategory('website');
        setSiteChatInput(text);
        setNotice('Instrução preparada no editor do site. Confirme no botão de edição para aplicar.');
        return;
      }
      if (action === 'logo') {
        setAdvancedMode(false);
        setStudioCategory('marca');
        setLogoOnly(true);
        setNotice('Revise as opções de logo e confirme a geração, se necessário.');
        return;
      }
      if (action === 'mockups') {
        setAdvancedMode(false);
        setLogoOnly(false);
        setStudioCategory('mockups');
        setNotice('Mockups abertos nesta marca. Escolha as peças e confirme antes de gerar.');
        return;
      }
      if (action === 'influencer' && data.brandDna && data.project) {
        setAdvancedMode(false);
        setStudioCategory('influencer');
        setNotice('Estúdio UGC aberto nesta marca. Envie as referências e revise o roteiro antes de gerar.');
        return;
      }
      if (action === 'posts' || action === 'monthly') {
        setAdvancedMode(false);
        setEntryTool('posts');
        setLogoOnly(false);
        setStudioCategory('artes');
        if (data.project) setCampaignRequest(previous => ({ projectId: data.project!.id, text: text.slice(0, 600), id: (previous?.id ?? 0) + 1 }));
        setNotice(action === 'monthly' ? 'Prepare o próximo período e revise o histórico antes de gerar. Não há agendamento automático.' : 'Pedido encaminhado à campanha desta marca. Confira o tema antes de gerar.');
        return;
      }
    }
    const tabs: Partial<Record<BrandChatAction, BrandWorkspaceTab>> = {
      names: 'names', logo: 'identity', identity: 'identity', influencer: 'influencer', posts: 'social15',
      monthly: 'social15', website: 'website', edit_website: 'website', references: 'references',
      mockups: 'mockups', dna: 'dna', brandbook: 'brandbook',
    };
    if (tabs[action]) {
      openWorkspace(tabs[action]!, 'list');
      setNotice(runId ? 'Ferramenta aberta. Revise e confirme antes de gerar.' : 'Escolha uma marca existente ou crie um projeto para continuar.');
    }
  }, [busyLabel, data, runId, influencerEnabled, openWorkspace, chooseEntryTool, prepareNamingFromChat, setRunId, ownerId, customSegmentId, specialty, customSegmentText]);

  const handleResearch = useCallback(async (text: string, target?: string) => {
    if (busyLabel || chatLock.current) return;
    chatLock.current = true;
    setChatBusy(true);
    try {
      const activeName = data?.names.find(n => n.approved)?.name;
      const same = !target || (activeName && normalizeChatCommand(activeName) === normalizeChatCommand(target));
      const brief = same ? data?.run.brief.brief : undefined;
      const result = await researchBrand({ data: {
        webSearch: true,
        brandProjectId: same && data?.project ? data.project.id : undefined,
        expectedOwnerId: ownerId,
        message: ('Pesquise concorrentes reais na internet. Considere somente o negócio solicitado e o contexto abaixo; não confunda com outra marca ou kit salvo. Identifique fontes e links verificados, deixe claras lacunas de segmento/localização e não invente resultados. Não faça afirmações sobre registro de marca ou domínio.\nMarca: ' + (target || activeName || 'não informada') + '\nBriefing: ' + (brief || 'não informado') + '\nPedido: ' + text).slice(0, 6000),
      } });
      if (result.ok && result.usedWebSearch && result.sources?.length) reply(result.reply);
      else reply('Não foi possível confirmar uma pesquisa de concorrentes com fontes da web agora. Nenhum resultado foi considerado verificado.');
    } catch {
      reply('Não foi possível pesquisar concorrentes agora. Tente novamente em instantes.');
    } finally {
      chatLock.current = false;
      setChatBusy(false);
    }
  }, [busyLabel, data, researchBrand, reply, ownerId]);

  const submitPromptText = useCallback(
    async (rawText: string, mode?: 'logo' | 'influencer') => {
      const text = rawText.trim();
      if (!text) return;
      if (busyLabel || chatLock.current) {
        setNotice('Aguarde a operação atual antes de enviar outro comando.');
        return;
      }
      setInput('');
      setNotice('');
      if (isCancelCommand(text)) { setLookupPending(null); setChatPlan(null); reply('Pedido pendente cancelado. Projetos salvos e materiais existentes foram preservados.'); return; }
      if (isProjectHistoryCommand(text)) { setLookupPending(null); setChatPlan(null); setHistoryOpen(true); setAdvancedMode(false); reply('Escolha uma marca no histórico para continuar exatamente no projeto correto.'); return; }
      if (isChatQuestion(text)) { setLookupPending(null); setChatPlan(null); reply(isPriceQuestion(text) ? 'Consulte o valor exibido em cada ferramenta antes de confirmar. Nenhuma geração foi iniciada. A criação no editor de templates é gratuita; hospedagem e domínio são separados.' : 'Posso preparar seu projeto e explicar as etapas sem iniciar uma geração. Escolha logo, campanha, site ou influencer para ver o fluxo antes de confirmar.'); return; }
      const parsed = resolveLookupFollowUp(text, lookupPending?.intent ?? null);
      const actions = detectBrandChatActions(text);
      // In the campaign workspace, a different business description is itself a
      // campaign request. The customer need not repeat "15 postagens".
      if (!actions.length && runId && studioCategory === 'artes' && !advancedMode && !isContextualEdit(text)) {
        const describedSegment = detectSegmentFromFilenameOrText(text);
        const activeSegment = detectSegmentFromFilenameOrText(data?.brandDna?.segment || data?.run.brief.segment || '');
        if (describedSegment && (describedSegment !== activeSegment || /\b(?:tenho|possuo|abri|estou abrindo)\s+(?:um|uma|meu|minha)\b/.test(normalizeChatCommand(text)))) actions.push('posts');
      }
      if (!actions.length && isContextualEdit(text) && data?.website && studioCategory === 'website') actions.push('edit_website');
      if (mode && !actions.includes(mode)) actions.push(mode);
      if (isLookupIntent(parsed)) {
        const isFollowUp = lookupPending && parsed.kind === lookupPending.intent.kind && !isLookupIntent(resolveLookupFollowUp(text, null));
        const combined = isFollowUp ? [...new Set([...lookupPending.actions, ...actions])] : actions;
        const original = isFollowUp ? lookupPending.text + ' · ' + text : text;
        const target = activeLookupTarget(parsed, data?.names.find(n => n.approved)?.name);
        setChatPlan(null);
        if (!target) {
          setLookupPending({ intent: parsed, actions: combined, text: original });
          reply(parsed.kind === 'domain' ? 'Qual domínio ou nome você deseja consultar?' : 'Qual é o nome exato da marca que deseja consultar?');
          return;
        }
        setLookupPending(null);
        chatLock.current = true;
        setChatBusy(true);
        try {
          const result = await lookupBrand({ data: { kind: parsed.kind, target, domainTarget: parsed.domainTarget } });
          reply(result.reply);
        } catch {
          reply('Não consegui concluir a consulta agora. Tente novamente em instantes.');
        } finally {
          chatLock.current = false;
          setChatBusy(false);
        }
        if (combined.length) {
          setChatPlan({ actions: combined, text: original, target });
          reply('Preparei as próximas etapas para ' + target + '. Escolha qual deseja abrir; nenhuma criação foi iniciada.');
        }
        return;
      }
      setLookupPending(null);
      setChatPlan(null);
      if (actions.length) {
        const target = actions.includes('new_brand') ? undefined : namedBrandTarget(text) ?? data?.names.find(n => n.approved)?.name;
        if (actions.length === 1 && actions[0] !== 'research') openBrandAction(actions[0], text, target);
        else {
          setChatPlan({ actions, text, target });
          reply('Entendi seu pedido. Escolha a próxima etapa abaixo. Nenhuma criação foi iniciada.');
        }
        return;
      }
      if (isContextualEdit(text)) { reply('Qual material você quer editar? Abra o logo, o site ou a campanha da marca e confirme a alteração no editor. Nenhuma alteração foi aplicada.'); return; }
      // Free text is a draft, never automatic naming or a paid website edit.
      if (!data && !runId && !/^\s*(como|o que|qual|explique|nao|cancelar|pare|voltar|obrigad[oa]|sim)\b/.test(normalizeChatCommand(text))) {
        setAdvancedMode(false);
        if (entryTool === 'complete' && startMode === 'direct_name') {
          const named = text.match(/^(?:o nome (?:da marca )?[ée]|(?:minha marca|meu restaurante|minha empresa) se chama|se chama)\s+(.+?)[.!]?$/i)?.[1];
          const candidate = (named ?? text).trim().replace(/^["“']|["”']$/g, '');
          if ((named || (!directName.trim() && !detectSegmentFromFilenameOrText(text)
            && candidate.split(/\s+/).length <= 5 && !/\b(?:tenho|quero|preciso|negocio|empresa|loja|vende|vender|crie|gere)\b/.test(normalizeChatCommand(candidate)))) && candidate.length >= 2 && candidate.length <= 60) {
            setDirectName(candidate);
            reply(directSegment.trim() ? 'Nome preenchido. Confira o briefing para continuar.' : 'Nome preenchido. Qual é o segmento do negócio?');
          } else {
            setDirectSegment(text.slice(0, 400));
            reply(directName.trim() ? 'Segmento preenchido. Confira o nome e confirme para preparar a marca.' : 'Segmento preenchido. Qual é o nome da marca?');
          }
          return;
        }
        if (entryTool !== 'complete' && directSegment.trim() && !directName.trim()) {
          // The creative brief already has its description: the next short
          // answer can supply the brand name without erasing the original request.
          const named = text.match(/^(?:o nome (?:da marca )?[ée]|(?:minha marca|meu restaurante|minha empresa) se chama|se chama|chama[- ]se)\s+(.+?)[.!]?$/i)?.[1];
          const candidate = (named ?? text).trim().replace(/^["“']|["”']$/g, '');
          if (candidate.length >= 2 && candidate.length <= 60 && (named || (candidate.split(/\s+/).length <= 5 && !/\b(?:tenho|quero|preciso|restaurante|especializad[oa]|segmento|trabalho|negocio|vende|vender|faça|faca|crie|gere|inclua|troque)\b/.test(normalizeChatCommand(candidate))))) {
            setDirectName(candidate);
            reply('Nome da marca preenchido. Confira o briefing e confirme para preparar ' + BRAND_ENTRY_LABELS[entryTool] + '.');
            return;
          }
        }
        if (entryTool !== 'complete') {
          setStartMode('direct_name');
          setDirectSegment(text.slice(0, 400));
          reply('Preparei a descrição do seu negócio para ' + BRAND_ENTRY_LABELS[entryTool] + '. Informe o nome da marca e confirme para continuar.');
        } else {
          prepareNamingFromChat(text);
        }
      } else if (data?.project && data.names.some(n => n.approved) && studioCategory === 'artes' && !advancedMode) {
        setCampaignRequest(previous => ({ projectId: data.project!.id, text: text.slice(0, 600), id: (previous?.id ?? 0) + 1 }));
        setNotice('Tema atualizado na campanha de 15 postagens. Revise antes de gerar.');
      } else {
        reply('Posso consultar domínio e INPI, criar logo, posts, site, influencer ou pesquisar concorrentes. Qual etapa você deseja abrir?');
      }
    },
    [busyLabel, lookupPending, data, runId, studioCategory, advancedMode, entryTool, startMode, directName, directSegment, lookupBrand, reply, openBrandAction, prepareNamingFromChat],
  );

  const scopedPromptAttempt = useRef<number | null>(null);
  useEffect(() => {
    if (!draftReady || !externalPrompt || externalPrompt.id <= lastExternalPromptId.current || !externalPrompt.text.trim() || busyLabel || chatBusy) return;
    if (externalPrompt.scopeRunId && data?.run.id !== externalPrompt.scopeRunId) {
      if (scopedPromptAttempt.current !== externalPrompt.id) {
        scopedPromptAttempt.current = externalPrompt.id;
        void openSavedBrand(externalPrompt.scopeRunId);
        return;
      }
      lastExternalPromptId.current = externalPrompt.id;
      onPromptConsumed?.(externalPrompt.id);
      reply('Não foi possível recuperar a marca selecionada. Nenhuma criação foi iniciada.');
      return;
    }
    lastExternalPromptId.current = externalPrompt.id;
    onPromptConsumed?.(externalPrompt.id);
    if (externalPrompt.mode === 'commercial' && data?.project) {
      setAdvancedMode(false);
      selectStudioCategory('commercial');
      setCommercialDirection({ id: externalPrompt.id, text: externalPrompt.text });
      return;
    }
    if (studioCategory === 'commercial' && data?.project && !advancedMode) {
      setCommercialDirection({ id: externalPrompt.id, text: externalPrompt.text });
      return;
    }
    void submitPromptText(externalPrompt.text, externalPrompt.mode === 'commercial' ? undefined : externalPrompt.mode);
  }, [draftReady, externalPrompt, submitPromptText, onPromptConsumed, busyLabel, chatBusy, studioCategory, data?.project, data?.run.id, advancedMode, openSavedBrand, reply, selectStudioCategory]);

  const chatCommandPanel = (chatPlan || chatBusy || chatReply || lookupPending) && (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-sm" aria-label="Assistente da marca">
      {chatBusy && <p role="status" className="flex items-center gap-2 text-white/70"><Loader2 size={15} className="animate-spin" /> Consultando fontes…</p>}
      {chatReply && <ChatMessageBody text={chatReply} role="assistant" />}
      {lookupPending && <p className="text-xs text-white/65">Informe o nome na próxima mensagem para concluir a consulta.</p>}
      {chatPlan && (
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2"><p className="font-semibold">Próximas etapas{chatPlan.target ? ' · ' + chatPlan.target : ''}</p><button type="button" onClick={() => setChatPlan(null)} className="text-xs text-white/60">Dispensar</button></div>
          <p className="whitespace-pre-wrap break-words text-xs text-white/60">{chatPlan.text}</p>
          <div className="flex flex-wrap gap-2">
            {chatPlan.actions.map(action => <button key={action} type="button" disabled={chatBusy || Boolean(busyLabel) || (action === 'influencer' && !influencerEnabled)} onClick={() => action === 'research' ? void handleResearch(chatPlan.text, chatPlan.target) : openBrandAction(action, chatPlan.text, chatPlan.target)} className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-semibold hover:bg-white/10 disabled:opacity-40">{BRAND_ACTION_LABELS[action]}{action === 'research' ? ' (confirmar)' : ''}</button>)}
          </div>
        </div>
      )}
    </div>
  );
  const syncWorkspaceSelection = useCallback((id: string | null, tab: BrandWorkspaceTab) => {
    setRunId(id);
    setData(current => current?.run.id === id ? current : null);
    setAdvancedScreen('list');
    setAdvancedTab(tab);
  }, [setRunId]);
  const syncWorkspaceSnapshot = useCallback((snapshot: RunData) => {
    if (snapshot.run.id === activeRunRef.current) setData(snapshot);
  }, []);

  if (advancedMode) {
    return (
      <div className={embedded ? 'dark w-full min-w-0 rounded-2xl bg-[#0A0A0C] px-3 py-3 text-white' : 'dark mx-auto w-full max-w-5xl rounded-2xl bg-[#0A0A0C] px-4 py-3 text-white'}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] text-white/50">
            Estúdio completo
          </span>
          <button
            type="button"
            onClick={() => {
              setAdvancedMode(false);
              void loadHistory();
              if (runId) void refreshRun(runId);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10"
          >
            ← Voltar para o Chat rápido
          </button>
        </div>
        {notice && <p role="status" className="mb-2 text-xs text-white/70">{notice}</p>}
        {chatCommandPanel}
        <Suspense fallback={<BrandToolLoading />}>
          <BrandLaunchWorkspace
          initialRunId={advancedScreen === 'new' ? null : runId}
          initialTab={advancedTab}
          initialScreen={advancedScreen}
          onRunChange={syncWorkspaceSelection}
          onSnapshot={syncWorkspaceSnapshot}
          influencerEnabled={influencerEnabled}
          onCreditsChange={onCreditsChange}
        />
        </Suspense>
      </div>
    );
  }

  /** Conversational follow-up in the chat box when a run is already open. */
  const handleComposerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPromptText(input);
  };

  /** 1-CLICK MAGIC: approves name → generates Brand DNA → Logo SVG → 8 Mockups → Website automatically! */
  const handleOneClickLaunch = async (nameId: string, nameLabel: string) => {
    if (!runId || busyLabel) return;
    setError('');
    setNotice('');
    try {
      setBusyLabel(`Aprovando "${nameLabel}"…`);
      await approveName({ data: { runId, nameId } });
      if (entryTool === 'posts') {
        await genDna({ data: { id: runId } });
        await refreshRun(runId);
        setStudioCategory('artes');
        setNotice('Marca preparada. Confirme a geração das 15 artes na galeria.');
      } else {
        await buildAllAssetsForRun(runId, nameLabel);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro durante a criação automática da marca.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleCheckDomain = async (nameId: string) => {
    if (!runId || checkingDomainId) return;
    setCheckingDomainId(nameId);
    try {
      await checkDomains({ data: { runId, nameId } });
      await refreshRun(runId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível verificar domínios agora.');
    } finally {
      setCheckingDomainId(null);
    }
  };

  /** Opens the INPI inspector modal for a single brand name and queries INPI live on demand when needed. */
  const openInpiInspector = async (nameId: string, nameLabel: string, forceRefresh = false) => {
    if (!runId) return;
    setInpiModalTarget({ nameId, name: nameLabel });
    setInpiModalError('');

    const existingReport = data?.trademarkReports.find((r) => r.nameOptionId === nameId && r.baseLoaded);
    if (!forceRefresh && (inpiDeepCache[nameId] || existingReport)) {
      return;
    }

    setInpiModalLoading(true);
    try {
      const res = await analyzeConflicts({ data: { runId, nameId } });
      setInpiDeepCache((prev) => ({
        ...prev,
        [nameId]: {
          inpi: res.inpi,
          domains: res.domains,
          aiAnalysis: res.aiAnalysis,
          officialLinks: res.officialLinks,
        },
      }));
      await refreshRun(runId);
    } catch (err) {
      setInpiModalError(err instanceof Error ? err.message : 'Não foi possível consultar o INPI agora.');
    } finally {
      setInpiModalLoading(false);
    }
  };

  /** Personalizes any 3D graphic material showcase item with the active brand logo & palette via Nano Banana. */
  const handleGenerate3DMaterial = async (item: GraphicMaterialShowcaseItem) => {
    if (!data?.run.projectId || generatingMaterial3DId || artworkGenerationLock.current) return;
    artworkGenerationLock.current = true;
    setError('');
    setNotice('');
    const sourceRun = data.run.id;
    setGeneratingMaterial3DId(item.id);
    try {
      const res = await genDigitalArt({
        data: {
          projectId: data.run.projectId,
          format: item.aspectRatio === '1:1' ? 'instagram_post' : 'ad_banner',
          instruction: `${item.title}: ${item.nanoBananaInstruction}`,
          materialId: item.id,
        },
      });
      artworkLibrary.add(res);
      if (activeRunRef.current === sourceRun) setNotice(res.saved ? `${item.title} salvo nas criações da marca.` : 'Imagem gerada. Salve-a em Minhas criações antes de sair.');
      window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
    } catch (err) {
      if (activeRunRef.current === sourceRun) setError(err instanceof Error ? err.message : `Erro ao gerar ${item.title} com a sua marca.`);
    } finally {
      artworkGenerationLock.current = false;
      setGeneratingMaterial3DId(null);
    }
  };

  const handlePublish = async (opts?: { subdomain?: string; customDomain?: string }) => {
    if (!runId || busyLabel) return;
    setBusyLabel('Publicando site…');
    try {
      const pub = await publishSite({
        data: { id: runId, subdomain: opts?.subdomain, customDomain: opts?.customDomain },
      });
      await refreshRun(runId);
      setNotice(`Site publicado ao vivo em /site/${pub.subdomain} (${publishedSiteUrl(pub.subdomain, pub.customDomain)})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar.');
    } finally {
      setBusyLabel(null);
    }
  };

  const approved = data?.names.find((n) => n.approved);
  const openArtworkCanvas = (art: BrandArtwork) => {
    if (!data?.brandDna || !art.url || !art.saved || data.run.projectId !== projectScope) return;
    setCanvasTarget({
      projectId: data.run.projectId, artworkId: art.id, title: `Arte ${art.format}`,
      brandName: data.brandDna.name || approved?.name || 'Marca', brandSlogan: data.brandDna.slogan,
      brandPalette: (data.brandDna.colorPalette ?? []).map(color => color.hex),
      brandLogoUrl: officialLogoUrl ?? data.visualIdentity?.aiLogoShowcaseUrl,
      initialBackgroundUrl: art.url,
      aspectRatio: art.format === 'stories' ? '9:16' : art.format === 'ad_banner' ? '16:9' : '1:1',
      preserveFinishedArtwork: true, onArtworkSaved: artworkLibrary.add,
    });
  };
  const renderArtworkLibrary = (items: BrandArtwork[]) => <BrandArtworkLibrary
    key={projectScope} items={items} loading={artworkLibrary.loading} error={artworkLibrary.error}
    nextOffset={artworkLibrary.nextOffset} actionId={artworkLibrary.actionId}
    onLoadMore={artworkLibrary.loadMore} onReload={artworkLibrary.reload}
    onRetrySave={art => void artworkLibrary.retrySave(art)} onRefresh={art => void artworkLibrary.refreshOne(art)}
    onEdit={openArtworkCanvas}
  />;

  const nonHiddenNames = (data?.names ?? []).filter((n) => !n.hidden);
  const availableDomainNames = nonHiddenNames.filter(
    (n) => !n.domainChecks || n.domainChecks.length === 0 || n.domainChecks.some((d) => d.status === 'available'),
  );
  const visibleNames = availableDomainNames.length > 0 ? availableDomainNames : nonHiddenNames;
  const compactEntryHeader = embedded && !data && !busyLabel && draftReady && !namingFocused && !runId;

  return (
    <div
      className={
        embedded
          ? 'dark flex w-full min-w-0 flex-col rounded-2xl bg-[#0A0A0C] p-3 text-white antialiased'
          : 'dark mx-auto flex h-[calc(100dvh-4.5rem)] w-full max-w-4xl flex-col rounded-2xl bg-[#0A0A0C] px-4 py-3 text-white antialiased'
      }
    >
      {/* Apple-style frosted top bar */}
      <div className={`mb-4 flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07] pb-3 ${compactEntryHeader ? 'bl-compact-entry-header' : ''}`}>
        <div className="bl-entry-identity flex min-w-0 items-center gap-2.5">
          <span className={`${compactEntryHeader ? 'hidden sm:inline-flex' : 'inline-flex'} h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.07] text-white ring-1 ring-white/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]`}>
            <BrandMarkIcon size={16} />
          </span>
          <div className="flex min-w-0 items-center gap-2">
            {embedded && !data && !busyLabel && draftReady && !namingFocused ? (
              <select
                aria-label="Ferramenta de criação"
                title="Trocar ferramenta de criação"
                value={entryTool}
                onChange={(event) => chooseEntryTool(parseBrandEntryTool(event.target.value))}
                className="min-h-11 min-w-0 max-w-full cursor-pointer rounded-xl border border-white/20 bg-[#17171b] px-3 text-[15px] font-semibold text-white [color-scheme:dark] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
              >
                {BRAND_ENTRY_TOOLS.filter(tool => tool !== 'influencer' || influencerEnabled).map(tool => (
                  <option key={tool} value={tool}>{BRAND_ENTRY_LABELS[tool]}</option>
                ))}
              </select>
            ) : (
              <strong className="text-[15px] font-semibold tracking-[-0.02em] text-white">{entryTool === 'complete' ? 'Brand Studio' : BRAND_ENTRY_LABELS[entryTool]}</strong>
            )}
          </div>
        </div>

        <div className="bl-entry-actions flex flex-wrap items-center gap-1.5">
          {(projects.length > 0 || historyStatus === 'error') && (
            <button
              type="button"
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen((v) => !v)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
                historyOpen
                  ? 'bg-white text-[#0A0A0C]'
                  : 'bg-white/[0.05] text-white/75 ring-1 ring-white/[0.08] hover:bg-white/[0.1] hover:text-white'
              }`}
            >
              <Clock size={13} strokeWidth={1.65} aria-hidden="true" />
              {historyStatus === 'error' && !projects.length ? 'Minhas marcas' : `Marcas (${projects.length})`}
            </button>
          )}
          {runId && (
            <button
              disabled={generationActive}
              type="button"
              onClick={() => {
                clearBrandEntryResume(ownerId);
                setDirectName('');
                setDirectSegment('');
                setCustomSegmentOpen(false);
                setCustomSegmentId(null);
                setCustomSegmentText('');
                setSpecialty('');
                setDifferential('');
                setBusinessAudience('');
                setQuickDetailsOpen(false);
                setQuickAdvancedDetailsOpen(false);
                setCatalogSearchOpen(false);
                setCatalogQuery('');
                setFromChat(false);
                setRunId(null);
                setData(null);
                setSegmentRecovery(null);
                setCampaignRequest(null);
                chooseEntryTool(studioCategory === 'artes' ? 'posts' : entryTool);
                setCanvasTarget(null);
                setChatPlan(null);
                setLookupPending(null);
                setChatReply('');
                setError('');
                setNotice('');
              }}
              className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white/80 ring-1 ring-white/[0.08] transition hover:bg-white/[0.1] hover:text-white active:scale-[0.98]"
            >
              <Plus size={13} strokeWidth={1.75} aria-hidden="true" />
              Nova marca
            </button>
          )}
          <button
            type="button"
            disabled={Boolean(busyLabel)}
            onClick={() => openWorkspace('overview', 'list')}
            title="Abrir ferramentas e configurações avançadas da marca"
            aria-label="Estúdio Completo"
            className={`inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/85 ring-1 ring-white/[0.12] transition hover:bg-white/[0.12] hover:text-white active:scale-[0.98] ${compactEntryHeader ? 'bl-entry-compact-action' : ''}`}
          >
            <SlidersHorizontal size={compactEntryHeader ? 18 : 12} strokeWidth={1.65} aria-hidden="true" />
            <span className={compactEntryHeader ? 'hidden sm:inline' : ''}>Estúdio Completo</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Fechar Brand Studio"
              aria-label="Fechar"
              className={`inline-flex items-center justify-center rounded-full bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white/65 ring-1 ring-white/[0.08] transition hover:bg-white/[0.1] hover:text-white active:scale-[0.98] ${compactEntryHeader ? 'bl-entry-compact-action' : ''}`}
            >
              {compactEntryHeader && <X size={18} aria-hidden="true" className="sm:hidden" />}
              <span className={compactEntryHeader ? 'hidden sm:inline' : ''}>Fechar</span>
            </button>
          )}
        </div>
      </div>

      {/* Frosted recent projects drawer */}
      {historyOpen && (
        <div className="mb-4 rounded-[22px] bg-white/[0.035] p-3.5 ring-1 ring-white/[0.08] backdrop-blur-md">
          <p className="mb-2.5 text-[11px] font-medium tracking-wide text-white/50">Retomar marca recente</p>
          {historyStatus === 'loading' && <p role="status" className="mb-3 text-xs text-white/65">Consultando suas marcas…</p>}
          {historyStatus === 'ready' && !projects.length && <p className="mb-3 text-sm text-white/70">Você ainda não tem projetos de marca salvos.</p>}
          {historyStatus === 'error' && <div className="mb-3 text-xs text-amber-200" role="status">Não foi possível consultar suas marcas. <button type="button" className="min-h-11 underline" onClick={() => void loadHistory()}>Tentar novamente</button></div>}
          <div className="flex flex-wrap gap-2">
            {projects.map((p) =>
              p.run ? (
                <button
                  key={p.project.id}
                  type="button"
                  disabled={Boolean(busyLabel || artBusy || generatingMaterial3DId || siteEditBusy || applyingTemplateId || applyingBoardId || regenMockupId)}
                  onClick={() => void openSavedBrand(p.run!.id)}
                  className="group flex items-center gap-2.5 rounded-2xl bg-black/30 px-3.5 py-2 text-left text-xs ring-1 ring-white/[0.08] transition hover:bg-white/[0.07] hover:ring-white/[0.18]"
                >
                  <div>
                    <strong className="block font-medium text-white">{p.approvedName ?? 'Rascunho'}</strong>
                    <span className="line-clamp-1 max-w-[180px] text-[11px] text-white/45">{p.project.title}</span>
                  </div>
                  <ChevronRight size={13} strokeWidth={1.65} className="text-white/30 transition group-hover:translate-x-0.5 group-hover:text-white/80" />
                </button>
              ) : null,
            )}
          </div>
        </div>
      )}

      {/* Main chat timeline */}
      <div className={embedded ? 'space-y-5' : 'flex-1 space-y-5 overflow-y-auto pr-1'}>


        {chatCommandPanel}

        {/* Keep errors visible even if the project could not be created or loaded. */}
        {error && (
          <div className="space-y-2 rounded-2xl bg-red-500/10 px-4 py-3 text-xs text-red-200 ring-1 ring-red-400/25">
            <p role="alert">{error}</p>
            {segmentRecovery && !busyLabel && (
              <button type="button" onClick={() => void startFromPrompt(segmentRecovery.prompt, segmentRecovery.segmentId, segmentRecovery)}
                className="rounded-full bg-white px-3 py-1.5 font-semibold text-[#0A0A0C]">
                {segmentRecovery.runId ? (segmentRecovery.executionCompleted ? 'Atualizar projeto' : 'Retomar criação') : 'Tentar novamente'}
              </button>
            )}
          </div>
        )}
        {notice && (
          <p role="status" className="rounded-2xl bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 ring-1 ring-emerald-400/25">
            {notice}
          </p>
        )}

        {runId && !data && !busyLabel && !segmentRecovery && <div className="space-y-3 rounded-xl border border-white/15 p-4 text-sm text-white/80">
          <p>Seu projeto já foi iniciado. Recupere o mesmo projeto em vez de criar outro.</p>
          <button type="button" className="min-h-11 rounded-xl bg-white px-4 text-sm font-semibold text-black" onClick={async () => {
            setBusyLabel('Recuperando seu projeto…');
            setError('');
            try { await refreshRun(runId); }
            catch { setError('Não foi possível recuperar o projeto. Tente novamente.'); }
            finally { setBusyLabel(null); }
          }}>Recuperar projeto</button>
        </div>}
        {!data && !busyLabel && draftReady && (!runId || segmentRecovery) ? (
          <div className={`flex flex-col items-center justify-center ${namingFocused ? 'py-2 sm:py-3' : embedded ? 'py-0 sm:py-2' : 'py-4 sm:py-6'} text-center`}>
            {!namingFocused && <>
            {!embedded && <>
            <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-white sm:text-[26px]">
              {entryTool === 'complete' ? 'O que você quer criar?' : BRAND_ENTRY_LABELS[entryTool]}
            </h1>
            <div className="mt-5 grid w-full max-w-2xl grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Escolha o que criar">
              {BRAND_ENTRY_TOOLS.filter(tool => tool !== 'influencer' || influencerEnabled).map(tool => {
                const Icon = { complete: Sparkles, logo: PenTool, mockups: Layers, posts: LayoutGrid, website: Globe, influencer: Video }[tool];
                const selected = entryTool === tool;
                return (
                  <button key={tool} type="button" aria-pressed={selected} title={BRAND_ENTRY_LABELS[tool]} onClick={() => chooseEntryTool(tool)}
                    className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-safe:active:scale-[0.98] ${selected ? 'border-red-400 bg-red-950 text-white' : 'border-white/25 bg-white/10 text-white hover:border-white/60 hover:bg-white/15'}`}>
                    <Icon size={19} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                    <span className="flex-1">{BRAND_ENTRY_LABELS[tool]}</span>
                    {selected && <Check size={16} className="shrink-0 text-red-300" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
            </>}
            {embedded && entryTool !== 'complete' && <h1 className="sr-only">{BRAND_ENTRY_LABELS[entryTool]}</h1>}
            {entryTool === 'complete' && (<>
            {embedded && <h1 className="text-lg font-semibold tracking-tight text-white sm:text-xl">Você já tem o nome da marca?</h1>}
            {/* Naming mode */}
            <div className="mt-5 inline-flex flex-wrap justify-center rounded-full bg-white/[0.05] p-1 text-xs ring-1 ring-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  setStartMode('segment');
                  setLogoOnly(false);
                  setError('');
                }}
                className={`min-h-11 rounded-full px-4 py-1.5 font-medium transition ${
                  startMode === 'segment'
                    ? 'bg-white text-[#0A0A0C] shadow-sm'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Criar nome
              </button>
              <button
                type="button"
                onClick={() => {
                  setStartMode('direct_name');
                  setError('');
                }}
                className={`min-h-11 rounded-full px-4 py-1.5 font-medium transition ${
                  startMode === 'direct_name'
                    ? 'bg-white text-[#0A0A0C] shadow-sm'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Já tenho o nome
              </button>
              <button
                type="button"
                onClick={() => openWorkspace('names', 'new')}
                className="min-h-11 rounded-full px-4 py-1.5 font-medium text-emerald-200 transition hover:bg-emerald-500/15 hover:text-white"
              >
                Mais opções
              </button>
            </div>

            </>)}
            </>}
            {!runId && !historyOpen && entryTool !== 'complete' && savedBrands.length > 0 && (
              <div className="mb-4 w-full max-w-lg">
                <SavedBrandPicker key={entryTool} brands={savedBrands} onSelect={id => void openSavedBrand(id)} />
                <p className="mt-3 text-center text-xs font-medium text-white/60">Ou cadastre uma nova marca</p>
              </div>
            )}
            {pickExistingBrand && !runId && !historyOpen && historyStatus === 'loading' && <p role="status" className="mb-3 text-sm text-white/65">Consultando suas marcas…</p>}
            {pickExistingBrand && !runId && !historyOpen && historyStatus === 'error' && <div className="mb-3 w-full max-w-lg rounded-xl border border-amber-300/25 p-3 text-sm text-amber-200" role="status">Não foi possível consultar suas marcas. <button type="button" className="min-h-11 underline" onClick={() => void loadHistory()}>Tentar novamente</button></div>}
            {pickExistingBrand && !runId && !historyOpen && historyStatus === 'ready' && !savedBrands.length && <p className="mb-3 text-sm text-white/70">Você ainda não tem uma marca aprovada. Cadastre uma para continuar.</p>}
            {startMode === 'direct_name' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void startFromDirectName(directName, directSegment, entryTool === 'logo', entryTool);
                }}
                className={`w-full max-w-lg space-y-4 rounded-2xl bg-white/[0.03] p-4 text-left ring-1 ring-white/[0.10] sm:p-5 ${embedded && entryTool !== 'complete' ? 'mt-0' : 'mt-5'}`}
              >
                <div>
                  {entryTool === 'posts' && <div className="mb-4 space-y-1">
                    <h2 className="text-xl font-semibold tracking-tight text-white">Sua campanha de 15 postagens</h2>
                    <p className="text-sm leading-relaxed text-white/65">{directSegment.trim() ? 'Confira o negócio identificado e informe o nome da marca.' : 'Conte o que seu negócio faz ou escreva seu pedido diretamente no chat.'}</p>
                    {directSegment.trim() && detectSegmentFromFilenameOrText(directSegment) && <p className="text-xs font-medium text-emerald-300">Segmento identificado: {BRANDING_SEGMENT_PROFILES[detectSegmentFromFilenameOrText(directSegment)!].label}</p>}
                  </div>}
                  <label className="mb-1.5 block text-sm font-medium text-white/85" htmlFor="bl-direct-name">
                    Nome da marca
                  </label>
                  <input
                    id="bl-direct-name"
                    maxLength={60}
                    value={directName}
                    onChange={(e) => setDirectName(e.target.value)}
                    placeholder="Ex.: Café Nômade"
                    className="min-h-11 w-full rounded-xl bg-black/35 px-3.5 py-2.5 text-base text-white ring-1 ring-white/20 placeholder:text-white/50 focus:ring-red-400 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-white/85" htmlFor="bl-direct-seg">
                    Segmento ou especialidade {entryTool !== 'posts' && entryTool !== 'complete' && <span className="text-white/60">(opcional)</span>}
                  </label>
                  <input
                    id="bl-direct-seg"
                    value={directSegment}
                    onChange={(e) => setDirectSegment(e.target.value)}
                    placeholder={entryTool === 'posts' ? "Ex.: Restaurante japonês especializado em sushi" : "Ex.: Restaurante, moda, clínica"}
                    required={entryTool === 'posts' || entryTool === 'complete'}
                    maxLength={400}
                    className="min-h-11 w-full rounded-xl bg-black/35 px-3.5 py-2.5 text-base text-white ring-1 ring-white/20 placeholder:text-white/50 focus:ring-red-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={directName.trim().length < 2 || ((entryTool === 'posts' || entryTool === 'complete') && !directSegment.trim())}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#b91f36] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#a31c31] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/45"
                >
                  {entryTool === 'complete' ? 'Criar marca completa' : `Continuar · ${BRAND_ENTRY_LABELS[entryTool]}`}
                  <ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
                </button>
              </form>
            ) : (
              <div className={`${namingFocused ? 'mt-1 max-w-xl' : 'mt-5 max-w-3xl'} w-full space-y-3`}>
                {!customSegmentOpen && <div className="grid w-full grid-cols-2 gap-2 text-left lg:grid-cols-3">
                  {STARTER_CARDS.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.title}
                        type="button"
                        aria-pressed={customSegmentOpen && customSegmentId === card.segmentId}
                        onClick={() => chooseStarterSegment(card.segmentId)}
                        className={`group flex min-h-14 min-w-0 items-center gap-2 rounded-xl p-2.5 ring-1 transition duration-200 hover:bg-white/[0.06] hover:ring-white/[0.16] active:scale-[0.99] ${customSegmentOpen && customSegmentId === card.segmentId ? 'bg-white/[0.10] ring-white/35' : 'bg-white/[0.03] ring-white/[0.07]'}`}
                      >
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-white/90 ring-1 ring-white/[0.08] transition group-hover:bg-white/[0.11] group-hover:text-white">
                          <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <strong className="block break-words text-[12px] sm:text-[13px] font-medium tracking-[-0.01em] text-white">
                            {card.title}
                          </strong>
                        </div>
                      </button>
                    );
                  })}

                  {/* 6th card: Any other business */}
                  <button
                    type="button"
                    onClick={() => { setCatalogSearchOpen(true); setCatalogQuery(''); setShowAllMatches(false); setFromChat(false); setCustomSegmentOpen(true); }}
                    className={`group col-span-full flex min-h-12 items-center gap-2 rounded-xl px-3 py-2 text-left transition duration-200 hover:-translate-y-0.5 active:scale-[0.99] ${
                      customSegmentOpen
                        ? 'bg-white/[0.08] ring-1 ring-white/30'
                        : 'bg-white/[0.02] ring-1 ring-dashed ring-white/[0.15] hover:bg-white/[0.05] hover:ring-white/25'
                    }`}
                  >
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-white ring-1 ring-white/[0.1]">
                      <Plus size={18} strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <strong className="block break-words text-[12px] sm:text-[13px] font-medium tracking-[-0.01em] text-white">
                        Todos os segmentos
                      </strong>
                      <p className="text-[11px] text-white/55">{BRANDING_SEGMENT_IDS.length} opções</p>
                    </div>
                  </button>
                </div>}

                {customSegmentOpen && (
                  <form ref={specialtyFormRef} tabIndex={-1}
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (catalogSearchOpen) return;
                      try {
                        const brief = buildBusinessSpecialtyBrief({ segmentId: customSegmentId, specialty, description: customSegmentText, differential, audience: businessAudience });
                        const resolvedId = findExactBrandingSegment(brief.segment ?? '') ?? undefined;
                        void startFromPrompt(brief.brief, resolvedId, undefined, brief);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Revise o briefing do seu negócio.');
                      }
                    }}
                    className="space-y-4 rounded-[20px] bg-white/[0.035] p-4 text-left ring-1 ring-white/[0.10] sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h1 className="text-xl font-semibold tracking-tight text-white">Criar nomes</h1>
                      <button type="button" onClick={() => setCustomSegmentOpen(false)} className="rounded-lg px-2 py-2 text-xs font-medium text-white/65 transition hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" aria-label="Voltar aos segmentos">← Voltar</button>
                    </div>
                    {catalogSearchOpen ? (
                      <div className="space-y-3">
                        <label htmlFor="brand-catalog-search" className="block text-xs font-medium text-white/75">Buscar segmentos</label>
                        <input id="brand-catalog-search" value={catalogQuery} maxLength={120} onChange={event => { setCatalogQuery(event.target.value); setShowAllMatches(false); }} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} placeholder="Ex.: sushi, restaurante árabe, estética…" className="min-h-11 w-full rounded-xl border border-white/15 bg-black/25 px-3 py-2 text-sm text-white placeholder:text-white/55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" />
                        {catalogQuery.trim() ? (
                          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Segmentos encontrados">
                            {catalogMatches.slice(0, showAllMatches ? undefined : 6).map(([id, label]) => <button key={id} type="button" onClick={() => selectCatalogSegment(id as BrandingSegmentId)} className="min-h-11 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">{label}</button>)}
                            {catalogMatches.length > 6 && !showAllMatches && <button type="button" onClick={() => setShowAllMatches(true)} className="min-h-11 rounded-lg px-3 py-2 text-xs text-white/75 hover:bg-white/10">Ver mais resultados</button>}
                            {catalogMatches.length === 0 && <p role="status" className="text-xs text-white/65">Não encontramos esse segmento no catálogo.</p>}
                          </div>
                        ) : (
                          <select id="brand-quick-segment" aria-label="Escolher segmento do catálogo" value={customSegmentId ?? ''} onChange={e => selectCatalogSegment((e.target.value || null) as BrandingSegmentId | null)} className="min-h-11 w-full rounded-xl bg-[#141418] px-3 py-2.5 text-sm text-white ring-1 ring-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                            <option value="">Explorar todos os segmentos</option>
                            <BrandingSegmentOptions optionClassName="bg-[#141418] text-white" selectedId={customSegmentId} />
                          </select>
                        )}
                        <button type="button" onClick={() => { setCustomSegmentId(null); setSpecialty(catalogQuery.trim()); setFromChat(false); setCatalogQuery(''); setCatalogSearchOpen(false); }} className="min-h-11 w-full rounded-xl border border-dashed border-white/20 px-3 py-2 text-left text-xs font-medium text-white/80 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white break-words">{catalogQuery.trim() ? `Usar “${catalogQuery.trim()}” como meu negócio` : 'Descrever meu negócio'}</button>
                      </div>
                    ) : <>
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-black/20 px-3 py-1.5" aria-label="Segmento escolhido" role="group">
                      <div className="min-w-0">
                        <p className="text-xs text-white/60">{fromChat ? 'Segmento identificado' : 'Segmento'}</p>
                        <p className="break-words text-sm font-medium text-white">{customSegmentId ? BRANDING_SEGMENT_PROFILES[customSegmentId].label : 'Negócio personalizado'}</p>
                      </div>
                      <button type="button" onClick={() => { setCatalogQuery(''); setShowAllMatches(false); setCatalogSearchOpen(true); }} className="min-h-11 shrink-0 rounded-lg px-3 text-xs font-medium text-white/75 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" aria-label="Alterar segmento">Alterar</button>
                    </div>
                    {fromChat ? (!quickDetailsOpen && <div className="space-y-1">
                      <p className="text-xs font-medium text-white/60">Seu pedido</p>
                      <p className="break-words text-sm text-white">{customSegmentText}</p>
                    </div>) : <BusinessSpecialtyFields key={customSegmentId ?? 'custom'} compact segmentId={customSegmentId} value={specialty} onChange={setSpecialty} differential={differential} onDifferentialChange={setDifferential} />}
                    <div className="border-t border-white/10 pt-2">
                      <button type="button" aria-expanded={quickDetailsOpen} aria-controls="brand-quick-more-details" onClick={() => setQuickDetailsOpen(v => !v)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg py-1 text-left text-sm text-white/70 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                        <span>{hasQuickDetails ? 'Editar detalhes do negócio' : 'Adicionar detalhes'} <span className="text-xs text-white/45">(opcional)</span></span>
                        <span aria-hidden="true" className="text-base leading-none">{quickDetailsOpen ? '−' : '+'}</span>
                      </button>
                      {quickDetailsOpen && <div id="brand-quick-more-details" className="space-y-3 pt-1">
                        <div>
                          <label htmlFor="brand-quick-description" className="mb-1.5 block text-xs font-medium text-white/75">Descreva seu negócio</label>
                          <textarea id="brand-quick-description" aria-label="Descreva seu negócio" rows={2} maxLength={480}
                            value={customSegmentText} onChange={e => setCustomSegmentText(e.target.value)}
                            placeholder="Ex.: restaurante mexicano com receitas de família para todas as idades"
                            className="w-full resize-y rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-white/40 focus:outline-none" />
                        </div>
                        <button type="button" aria-expanded={quickAdvancedDetailsOpen} aria-controls="brand-quick-extra-fields" onClick={() => setQuickAdvancedDetailsOpen(v => !v)} className="text-xs font-medium text-white/60 underline-offset-4 hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                          {quickAdvancedDetailsOpen ? 'Ocultar' : 'Informar'} diferencial e público
                        </button>
                        {quickAdvancedDetailsOpen && <div id="brand-quick-extra-fields" className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label htmlFor="brand-quick-differential" className="mb-1.5 block text-xs font-medium text-white/75">O que torna seu negócio diferente?</label>
                            <textarea id="brand-quick-differential" rows={2} maxLength={400} value={differential} onChange={e => setDifferential(e.target.value)} placeholder="Ex.: receitas de família" className="w-full resize-y rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-white/40 focus:outline-none" />
                          </div>
                          <div>
                            <label htmlFor="brand-quick-audience" className="mb-1.5 block text-xs font-medium text-white/75">Quem é seu cliente?</label>
                            <input id="brand-quick-audience" value={businessAudience} onChange={e => setBusinessAudience(e.target.value)} maxLength={300} placeholder="Ex.: famílias, casais" className="w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-white/40 focus:outline-none" />
                          </div>
                        </div>}
                      </div>}
                    </div>
                    <button type="submit" disabled={!customSegmentId && specialty.trim().length < 2 && customSegmentText.trim().length < 2}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-[#0A0A0C] transition hover:bg-white/90 active:scale-[0.98] disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                      Gerar nomes para minha marca
                      <ChevronRight size={13} strokeWidth={2} aria-hidden="true" />
                    </button>
                    </>}
                  </form>
                )}
              </div>
            )}

            {entryTool === 'posts' ? (
              <section aria-label="Referências de postagens" className="mt-6 w-full max-w-2xl space-y-3 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">Referências de postagens{postPreviewBoard ? ' · ' + postPreviewBoard.title : ''}</h2>
                  <a href="/posts" target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-white/80 underline">Ver galeria de postagens</a>
                </div>
                {postPreviewBoards.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2">
                    {postPreviewBoards.map((board, i) => (
                      <img key={board.key + i} src={premiumAssetUrl(board, postPreviewBoard ? i : 0)}
                        alt={board.posts[postPreviewBoard ? i : 0]?.title || board.title}
                        loading="lazy" decoding="async" className="aspect-[4/5] w-full rounded-xl object-cover" />
                    ))}
                  </div>
                ) : <p className="text-xs text-white/60">Seu nicho terá uma direção visual própria. Você pode consultar outras referências na galeria.</p>}
              </section>
            ) : entryTool === 'logo' ? (
              <div className="mt-6 w-full space-y-4 text-left"><Suspense fallback={<BrandToolLoading />}>
<LogoReferencesShowcase compact />
</Suspense></div>
            ) : entryTool === 'mockups' ? (
              <div className="mt-4 w-full"><BrandToolReferenceGallery tool="mockups" /></div>
            ) : entryTool === 'complete' && !namingFocused ? (
              <div className="mt-4 w-full text-center">
                <button type="button" aria-expanded={namingReferencesOpen} onClick={() => setNamingReferencesOpen(v => !v)} className="rounded-lg px-3 py-2 text-xs font-medium text-white/65 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">{namingReferencesOpen ? 'Ocultar' : 'Ver'} referências de marcas e logos</button>
                {namingReferencesOpen && <div className="mt-3 space-y-4 text-left">
                  <Suspense fallback={<BrandToolLoading />}><NamingReferencesShowcase /></Suspense>
                </div>}
              </div>
            ) : null}
          </div>
        ) : (
          <>
            {/* User's prompt bubble — minimalist Apple message pill */}
            {data && (
              <div className="flex justify-end">
                <div className="max-w-xl rounded-[20px] rounded-tr-md bg-white/[0.09] px-4 py-2.5 text-[13.5px] text-white ring-1 ring-white/[0.12]">
                  {data.run.brief.brief}
                </div>
              </div>
            )}

            {/* Live progress pill */}
            {busyLabel && (
              <div className="inline-flex items-center gap-2.5 rounded-full bg-white/[0.05] px-4 py-2 text-xs font-medium text-white/85 ring-1 ring-white/[0.1]">
                <Loader2 size={14} strokeWidth={1.8} className="animate-spin text-white/80" aria-hidden="true" />
                <span>{busyLabel}</span>
              </div>
            )}

            {/* Step 1: Effortless Apple-style Brand Name Cards */}
            {data && visibleNames.length > 0 && !approved && (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[13.5px] text-white/75">
                    {entryTool === 'posts' ? 'Selecione o nome para preparar a campanha de 15 postagens.' : <>Selecione um nome para preparar a identidade visual da marca.</>}
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-white/40">{visibleNames.length} sugestões</span>
                    <button
                      type="button"
                      onClick={() => openWorkspace('names', 'list')}
                      className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10.5px] font-medium text-emerald-200 ring-1 ring-emerald-400/25 hover:bg-emerald-500/15"
                    >
                      Ver detalhes Naming v2
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-white/55">Consulte INPI e domínio nos nomes que mais gostar. As sugestões não significam disponibilidade ou registro.</p>
                <p className="text-[11px] text-white/45">{CREATIVE_AVAILABILITY_DISCLAIMER}</p>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {visibleNames.map((n) => (
                    <div
                      key={n.id}
                      className="group flex flex-col gap-2.5 rounded-[22px] bg-white/[0.03] p-4 ring-1 ring-white/[0.08] transition duration-200 hover:bg-white/[0.055] hover:ring-white/[0.16]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => void handleCheckDomain(n.id)}
                          title="Clique para verificar .com.br e .com via RDAP"
                          className="text-left"
                        >
                          <span className="block text-[16px] font-semibold tracking-[-0.02em] text-white transition group-hover:text-white">
                            {n.name}
                          </span>
                          {n.pronunciation && (
                            <span className="text-[11px] text-white/40">{n.pronunciation}</span>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busyLabel !== null}
                          onClick={() => void handleOneClickLaunch(n.id, n.name)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11.5px] font-semibold text-[#0A0A0C] transition hover:bg-white/90 active:scale-[0.97] disabled:opacity-40"
                        >
                          {entryTool === 'posts' ? 'Preparar 15 postagens' : 'Criar marca'}
                          <ChevronRight size={12} strokeWidth={2.2} aria-hidden="true" />
                        </button>
                      </div>

                      {n.meaning && (
                        <p className="text-[11.5px] text-white/75">
                          <span className="text-white/45">Significado:</span> {n.meaning}
                        </p>
                      )}
                      <p className="line-clamp-2 text-[12px] leading-relaxed text-white/55">{n.rationale}</p>
                      {(n.sloganSuggestions?.[0] || n.genericRisk) && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                          {n.sloganSuggestions?.[0] && (
                            <span className="rounded-full bg-white/[0.05] px-2 py-0.5 italic text-white/65">
                              “{n.sloganSuggestions[0]}”
                            </span>
                          )}
                          {n.genericRisk && (
                            <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-white/50">
                              Risco genérico: {n.genericRisk === 'baixo' ? 'baixo' : n.genericRisk === 'alto' ? 'alto' : 'médio'}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Clean frosted Domain + INPI status pills (only available domains shown) */}
                      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1 text-[10.5px]">
                        {n.domainChecks && n.domainChecks.length > 0 ? (
                          (() => {
                            const freeDomains = n.domainChecks.filter((d) => d.status === 'available');
                            if (freeDomains.length === 0) {
                              return (
                                <button
                                  type="button"
                                  title="Nenhum domínio livre encontrado nesta consulta — clique para reconsultar"
                                  onClick={() => void handleCheckDomain(n.id)}
                                  className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 py-0.5 font-medium text-white/55 ring-1 ring-white/10 transition hover:bg-white/[0.1]"
                                >
                                  Sem domínio livre
                                </button>
                              );
                            }
                            return freeDomains.slice(0, 3).map((d) => (
                              <button
                                key={d.domain}
                                type="button"
                                title={d.detail || `${d.source} — domínio liberado`}
                                onClick={() => void handleCheckDomain(n.id)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-0.5 font-medium text-emerald-200 ring-1 ring-emerald-400/25 transition hover:opacity-90"
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                {d.domain} · livre
                              </button>
                            ));
                          })()
                        ) : (
                          <button
                            type="button"
                            disabled={checkingDomainId === n.id}
                            onClick={() => void handleCheckDomain(n.id)}
                            className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2.5 py-0.5 text-white/65 ring-1 ring-white/[0.08] transition hover:bg-white/[0.1] hover:text-white"
                          >
                            {checkingDomainId === n.id ? (
                              <Loader2 size={10} strokeWidth={1.8} className="animate-spin" />
                            ) : (
                              <Globe size={10} strokeWidth={1.7} />
                            )}
                            Checar domínio
                          </button>
                        )}
                        {(() => {
                          const liveRep = data.trademarkReports.find((r) => r.nameOptionId === n.id);
                          const tmLevel = liveRep ? liveRep.risk : (n.trademark?.level ?? null);
                          const tmLoaded = liveRep ? liveRep.baseLoaded : (n.trademark?.baseLoaded ?? false);
                          const tmSource = formatInpiSourceForUser(liveRep?.source ?? n.trademark?.source);
                          const tmVersion = formatInpiBaseVersionForUser(
                            liveRep?.baseVersion ?? n.trademark?.baseVersion ?? 'Clique para ver status e processos no INPI',
                          );
                          const isThisChecking = inpiModalLoading && inpiModalTarget?.nameId === n.id;
                          return (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyLabel !== null}
                                onClick={() => void openInpiInspector(n.id, n.name)}
                                title={`${tmSource} · ${tmVersion} — clique para abrir detalhes e consultar este nome no INPI`}
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium transition hover:opacity-90 disabled:opacity-50 ${riskBadgeClass(tmLevel)}`}
                              >
                                {isThisChecking && <Loader2 size={10} className="animate-spin" />}
                                INPI: {riskText(tmLevel, tmLoaded)}
                              </button>
                              <InpiRiskHelpButton
                                risk={tmLevel}
                                baseLoaded={tmLoaded}
                                brandName={n.name}
                                onInspectName={() => void openInpiInspector(n.id, n.name)}
                              />
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Minimalist Apple refine chips */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {(
                    [
                      ['more', 'Mais 10 opções'],
                      ['shorter', 'Mais curtos'],
                      ['sophisticated', 'Mais sofisticados'],
                      ['portuguese', 'Em português'],
                      ['international', 'Internacionais'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      disabled={busyLabel !== null}
                      onClick={async () => {
                        if (!runId) return;
                        setError('');
                        setBusyLabel(`Gerando nomes (${label.toLowerCase()})…`);
                        try {
                          await regenNames({ data: { id: runId, mode, deferChecks: true } });
                          await refreshRun(runId);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Não foi possível gerar mais nomes agora.');
                        } finally {
                          setBusyLabel(null);
                        }
                      }}
                      className="rounded-full bg-white/[0.04] px-3 py-1 text-[11.5px] font-medium text-white/70 ring-1 ring-white/[0.08] transition hover:bg-white/[0.1] hover:text-white active:scale-[0.98] disabled:opacity-40"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Step 2: Sticky-Header Central de Criação (no long chat scrolling!) */}
            {data && approved && (
              <div ref={studioTopRef} className="space-y-4">
                {/* Sticky Project Header + 6 Category Navigation Pills */}
                <div className="space-y-2 rounded-2xl bg-[#0B0B0F]/95 px-3 py-3 ring-1 ring-white/[0.1] sm:sticky sm:top-0 sm:z-20 sm:backdrop-blur-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
                      {busyLabel ? (
                        <Loader2 size={16} strokeWidth={2} className="animate-spin text-emerald-400" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 size={16} strokeWidth={1.8} className="text-emerald-400" aria-label="Nome da marca aprovado" />
                      )}
                      <strong className="font-semibold text-white">{data.brandDna?.name || approved.name}</strong>
                      {busyLabel && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-medium text-emerald-200 ring-1 ring-emerald-400/30">
                          {busyLabel}
                        </span>
                      )}
                      {(() => {
                        const liveRep = data.trademarkReports.find((r) => r.nameOptionId === approved.id);
                        const tmLevel = liveRep ? liveRep.risk : (approved.trademark?.level ?? null);
                        const tmLoaded = liveRep ? liveRep.baseLoaded : (approved.trademark?.baseLoaded ?? false);
                        const brandLabel = data.brandDna?.name || approved.name;
                        return (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void openInpiInspector(approved.id, brandLabel)}
                              title="Clique para ver o status detalhado, processos e análise de conflitos no INPI"
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium transition hover:opacity-90 ${riskBadgeClass(tmLevel)}`}
                            >
                              INPI: {riskText(tmLevel, tmLoaded)}
                            </button>
                            <InpiRiskHelpButton
                              risk={tmLevel}
                              baseLoaded={tmLoaded}
                              brandName={brandLabel}
                              onInspectName={() => void openInpiInspector(approved.id, brandLabel)}
                            />
                          </span>
                        );
                      })()}
                      {!officialLogo && data.visualIdentity?.aiLogoEngine && (
                        <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[10px] font-medium text-emerald-200 ring-1 ring-emerald-400/25">
                          {data.visualIdentity.aiLogoEngine}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(officialLogoUrl || data.visualIdentity) && (
                        <button
                          type="button"
                          onClick={() =>
                            setCanvasTarget({
                              projectId: data.run.projectId,
                              title: `Logo ${data.brandDna?.name || approved.name}`,
                              brandName: data.brandDna?.name || approved.name,
                              brandSlogan: data.brandDna?.slogan,
                              brandPalette: (data.brandDna?.colorPalette ?? []).map((c) => c.hex),
                              brandLogoUrl: officialLogoUrl || data.visualIdentity?.logoProposals?.find(logo => logo.id === data.visualIdentity?.activeLogoProposalId)?.imageUrl || data.visualIdentity?.aiLogoShowcaseUrl || (data.visualIdentity ? svgUri(data.visualIdentity.logos.primary.svg) : undefined),
                              initialBackgroundColor: data.brandDna?.colorPalette[0]?.hex || '#111114',
                              aspectRatio: '1:1',
                            })
                          }
                          className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-white/20 px-3 text-xs font-semibold text-white hover:bg-white/10"
                        >
                          <Sparkles size={11} /> Editor Visual
                        </button>
                      )}
                      {data.project && <button type="button" aria-expanded={mediaPanelOpen} onClick={() => { setMediaFocus(undefined); setMediaPanelOpen(open => !open); }} className="inline-flex min-h-11 items-center rounded-lg border border-white/25 px-3 text-xs font-semibold text-white hover:bg-white/10" >Minha marca{mediaCount !== undefined && <span className="ml-1.5 text-white/60">· {mediaCount}/3 arquivos</span>}</button>}
                      <button
                        type="button"
                        onClick={() => openWorkspace('overview', 'list')}
                        className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-xs font-medium text-white/75 hover:bg-white/[0.08] hover:text-white"
                      >
                        Estúdio Completo
                      </button>
                    </div>
                  </div>

                  <BrandToolNavigation
                    active={studioCategory}
                    influencerEnabled={influencerEnabled}
                    officialLogo={Boolean(officialLogo)}
                    identitySaved={Boolean(data.visualIdentity)}
                    mockupCount={data.mockups.length}
                    siteStatus={data.website ? (data.website.published ? 'published' : 'draft') : undefined}
                    campaignActivity={campaignActivity}
                    onSelect={selectStudioCategory}
                    onAdvanced={tab => openWorkspace(tab, 'list')}
                  />
                </div>

                {data.project && <div ref={brandMediaPanelRef} hidden={!mediaPanelOpen}>
                  <Suspense fallback={<BrandToolLoading />}>
                    <BrandProjectMediaPanel key={data.project.id} projectId={data.project.id} focusSlot={mediaFocus} onMediaChange={media => setBrandMedia({ projectId: data.project!.id, media })} />
                  </Suspense>
                </div>}

                {studioCategory === 'marca' && officialLogo && (
                  <section className="flex flex-wrap items-center gap-3 rounded-xl border border-white/15 bg-white/[0.04] p-4" aria-label="Logo oficial cadastrado">
                    {officialLogoUrl && <img src={officialLogoUrl} alt="Logo oficial enviado pela empresa" className="h-20 w-24 shrink-0 rounded-lg bg-black/30 p-2 object-contain" />}
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold">Seu logo oficial</h3>
                      <p className="mt-1 text-xs text-white/65">O logo cadastrado tem prioridade nas novas artes, mockups e sites. As propostas de IA são alternativas.</p>
                    </div>
                    <button type="button" className="min-h-11 rounded-lg border border-white/20 px-3 text-xs font-semibold hover:bg-white/10" onClick={() => setMediaPanelOpen(true)}>Gerenciar arquivos</button>
                  </section>
                )}

                {logoOnly && studioCategory === 'marca' && data?.names.some(n => n.approved) && !data.visualIdentity && !busyLabel && (
                  <div className="rounded-2xl bg-white/[0.05] p-4">
                    <p className="text-sm text-white">{officialLogo ? 'Seu logo já está cadastrado. Se quiser, crie propostas alternativas.' : 'Crie propostas de logo para esta marca, sem gerar os demais materiais.'}</p>
                    <button type="button" className="mt-3 min-h-12 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-black" onClick={() => {
                      setError('');
                      void generateLogoOnly(data.run.id, data.run.projectId, Boolean(data.brandDna), directSegment).catch(err => setError(err instanceof Error ? err.message : 'Não foi possível gerar o logo.')).finally(() => setBusyLabel(null));
                    }}>{officialLogo ? 'Criar outra proposta de logo' : 'Gerar somente logo'}</button>
                  </div>
                )}

                {/* CATEGORY 1: MARCA & LOGOS (Nano Banana 3 proposals, refinement, versions & system sync) */}
                {entryTool === 'complete' && studioCategory === 'marca' && !logoOnly && (!data.brandDna || !data.visualIdentity) && !busyLabel && (
                  <div className="space-y-2 rounded-2xl border border-white/15 bg-white/[0.04] p-4">
                    <h3 className="text-sm font-semibold text-white">Continue sua marca</h3>
                    <p className="text-xs text-white/65">Seu nome foi salvo. Retome somente as etapas de identidade que ainda faltam.</p>
                    <button type="button" className="min-h-11 rounded-xl bg-white px-4 text-sm font-semibold text-black" onClick={() => {
                      if (!runId) return;
                      setBusyLabel('Recuperando sua marca…');
                      setError('');
                      void buildAllAssetsForRun(runId, approved.name).catch(err => setError(err instanceof Error ? err.message : 'Não foi possível preparar a identidade.')).finally(() => setBusyLabel(null));
                    }}>Continuar identidade da marca</button>
                  </div>
                )}
                {entryTool === 'complete' && studioCategory === 'marca' && data.brandDna && (
                  <div className="rounded-[20px] bg-white/[0.04] p-4 ring-1 ring-white/10">
                    <h3 className="text-sm font-semibold text-white">Seu projeto de marca completo</h3>
                    <p className="mt-2 text-[11px] text-white/50">Uma única marca para todas as ferramentas. Revise a identidade antes de gerar as próximas entregas.</p>
                    {data.visualIdentity && (
                      <button type="button" disabled={Boolean(busyLabel)} onClick={() => void prepareFullKit()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black disabled:opacity-40"><Sparkles size={14} /> Preparar mockups e site · continuar para 15 posts</button>
                    )}
                    <p className="mt-2 text-[11px] text-white/50">Preserva o trabalho já criado. Postagens e vídeo têm confirmação de custo antes da geração.</p>
                  </div>
                )}
                {studioCategory === 'marca' && data.visualIdentity && data.brandDna && (
                  <div className="space-y-4 rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/[0.08]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-medium tracking-wide text-white/45">Identidade Visual</p>
                        <h2 className="mt-0.5 text-[19px] font-semibold tracking-[-0.025em] text-white">
                          {data.brandDna.name}
                          {data.brandDna.slogan && (
                            <span className="ml-2 text-xs font-normal text-white/50">· {data.brandDna.slogan}</span>
                          )}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void requestChatAuthorizedDownload({
                            projectId: data.run.projectId,
                            assetType: 'logo_svg',
                            assetId: 'primary',
                            filename: `${data.brandDna!.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-logo.svg`,
                            onAuthorized: () =>
                              downloadFile(
                                data.visualIdentity!.logos.primary.svg,
                                `${data.brandDna!.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-logo.svg`,
                                'image/svg+xml;charset=utf-8',
                              ),
                          }).then((res) => {
                            if (!res.allowed) setNotice(res.message || TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE);
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white ring-1 ring-white/[0.1] transition hover:bg-white/[0.12] active:scale-[0.98]"
                      >
                        <Download size={12} strokeWidth={1.7} aria-hidden="true" />
                        Logo SVG
                      </button>
                    </div>

                    <div
                      className={`grid gap-3 ${
                        data.visualIdentity.aiLogoShowcaseUrl ? 'sm:grid-cols-[1.35fr_1fr]' : 'sm:grid-cols-[1.35fr_1fr]'
                      }`}
                    >
                      {data.visualIdentity.aiLogoShowcaseUrl ? (
                        <div className="relative flex h-60 items-center justify-center overflow-hidden rounded-[18px] bg-[#0B0B0E] p-3 ring-1 ring-white/[0.12]">
                          <span className="absolute left-3 top-2.5 z-10 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-md">
                            {data.visualIdentity.aiLogoEngine ?? 'Nano Banana IA'}
                          </span>
                          <img
                            src={data.visualIdentity.aiLogoShowcaseUrl}
                            alt={`Logotipo principal ${data.brandDna.name}`}
                            className="max-h-full max-w-full rounded-xl object-contain"
                          />
                        </div>
                      ) : (
                        <div className="relative flex h-48 items-center justify-center rounded-[18px] bg-white p-5">
                          <span className="absolute left-3 top-2.5 rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-medium text-black/55">
                            Vetor SVG
                          </span>
                          <img
                            src={svgUri(data.visualIdentity.logos.primary.svg)}
                            alt={data.brandDna.name}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                      )}

                      <div className="flex flex-col justify-between rounded-[18px] bg-black/30 p-3.5 text-xs ring-1 ring-white/[0.07]">
                        <div className="flex flex-wrap gap-1.5">
                          {data.visualIdentity.primaryPalette.map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              title="Clique para copiar cor HEX"
                              onClick={() => {
                                void navigator.clipboard?.writeText(c.hex);
                                setNotice(`Cor ${c.hex} copiada para a área de transferência.`);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] py-1 pl-1.5 pr-2.5 font-mono text-[10.5px] text-white/80 ring-1 ring-white/[0.08] transition hover:bg-white/[0.12] active:scale-[0.97]"
                            >
                              <span
                                className="h-3.5 w-3.5 rounded-full ring-1 ring-white/20"
                                style={{ backgroundColor: c.hex }}
                              />
                              {c.hex}
                            </button>
                          ))}
                        </div>
                        <div className="mt-3 space-y-1">
                          <p className="text-[11.5px] text-white/75">
                            <span className="text-white/40">Tipografia:</span>{' '}
                            <strong className="font-medium text-white">{data.visualIdentity.typography.headings}</strong>
                            {' · '}
                            {data.visualIdentity.typography.body}
                          </p>
                          <p className="line-clamp-2 text-[11.5px] leading-relaxed text-white/50">
                            {data.brandDna.positioning}
                          </p>
                        </div>
                      </div>
                    </div>
                    {!data.visualIdentity.aiLogoShowcaseUrl && data.visualIdentity.aiLogoNotice && (
                      <p className="rounded-2xl bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200/90 ring-1 ring-amber-400/20">
                        Nano Banana (Google AI Studio): {data.visualIdentity.aiLogoNotice}
                      </p>
                    )}

                    <Suspense fallback={<BrandToolLoading />}>
                      <LogoStudioPanel
                      projectId={data.run.projectId}
                      brandDna={data.brandDna}
                      visualIdentity={data.visualIdentity}
                      entitlement={brandingEntitlement}
                      onEntitlementUpdated={setBrandingEntitlement}
                      onRequestAuthorizedDownload={requestChatAuthorizedDownload}
                      onIdentityUpdated={(nextIdentity) =>
                        setData((prev) => (prev ? { ...prev, visualIdentity: nextIdentity } : prev))
                      }
                      onBrandSystemPropagated={(propagated) =>
                        setData((prev) =>
                          prev
                            ? {
                                ...prev,
                                brandDna: propagated.brandDna,
                                visualIdentity: propagated.visualIdentity,
                                mockups: propagated.mockups,
                                website: propagated.website ?? prev.website,
                              }
                            : prev,
                        )
                      }
                    />
                    </Suspense>
                    <Suspense fallback={<BrandToolLoading />}>
                      <LogoReferencesShowcase onSelectDirection={() => openWorkspace('identity', 'list')} />
                    </Suspense>
                  </div>
                )}

                {studioCategory === 'identidade' && (!data.visualIdentity || !data.brandDna) && (
                  <div className="rounded-xl border border-white/20 bg-white/5 p-4 text-sm text-white">
                    Prepare cores, tipografia e identidade desta marca.
                    <button type="button" disabled={Boolean(busyLabel)} className="mt-3 flex min-h-11 items-center justify-center rounded-lg bg-white px-4 text-xs font-semibold text-black disabled:opacity-45" onClick={async () => {
                      if (!runId) return;
                      setBusyLabel('Preparando identidade visual…');
                      setError('');
                      try {
                        if (!data.brandDna) await genDna({ data: { id: runId } });
                        await genIdentity({ data: { id: runId } });
                        await refreshRun(runId);
                      } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível preparar a identidade.'); }
                      finally { setBusyLabel(null); }
                    }}>Preparar identidade visual</button>
                  </div>
                )}
                {/* CATEGORY 2: IDENTIDADE VISUAL (6 Logo Variants + Palette + DNA) */}
                {studioCategory === 'identidade' && data.visualIdentity && data.brandDna && (
                  <div className="space-y-4 rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/[0.08]">
                    <div>
                      <p className="text-[11px] font-medium tracking-wide text-white/45">Sistema Completo de Identidade</p>
                      <h3 className="text-[16px] font-semibold text-white">
                        6 Variações Vetoriais + Brand DNA de {data.brandDna.name}
                      </h3>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      {Object.values(data.visualIdentity.logos).map((logo) => (
                        <div
                          key={logo.key}
                          className="flex flex-col justify-between rounded-[18px] bg-black/30 p-3 ring-1 ring-white/[0.08]"
                        >
                          <div
                            className={`flex h-28 items-center justify-center rounded-xl p-3 ${
                              logo.recommendedBg === 'dark' ? 'bg-[#0E0E12]' : 'bg-white'
                            }`}
                          >
                            <img src={svgUri(logo.svg)} alt={logo.label} className="max-h-full max-w-full object-contain" />
                          </div>
                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-white/85">{logo.label}</span>
                            <button
                              type="button"
                              onClick={() =>
                                void requestChatAuthorizedDownload({
                                  projectId: data.run.projectId,
                                  assetType: 'logo_svg',
                                  assetId: logo.key,
                                  filename: `${data.brandDna!.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${logo.key}.svg`,
                                  onAuthorized: () =>
                                    downloadFile(
                                      logo.svg,
                                      `${data.brandDna!.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${logo.key}.svg`,
                                      'image/svg+xml;charset=utf-8',
                                    ),
                                }).then((res) => {
                                  if (!res.allowed) setNotice(res.message || TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE);
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-1 text-[10.5px] text-white/80 hover:bg-white/15"
                            >
                              <Download size={10} /> SVG
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-[18px] bg-black/30 p-4 ring-1 ring-white/[0.07]">
                        <strong className="block text-xs font-semibold text-white">Posicionamento &amp; Manifesto</strong>
                        <p className="mt-1.5 text-xs leading-relaxed text-white/65">{data.brandDna.positioning}</p>
                        {data.brandDna.shortManifesto && (
                          <p className="mt-2 text-[11.5px] italic text-white/50">"{data.brandDna.shortManifesto}"</p>
                        )}
                      </div>
                      <div className="rounded-[18px] bg-black/30 p-4 ring-1 ring-white/[0.07]">
                        <strong className="block text-xs font-semibold text-white">Paleta Institucional</strong>
                        <div className="mt-2.5 grid grid-cols-2 gap-2">
                          {data.brandDna.colorPalette.map((c) => (
                            <div key={c.hex} className="flex items-center gap-2 rounded-xl bg-white/[0.04] p-2">
                              <span className="h-6 w-6 shrink-0 rounded-lg ring-1 ring-white/20" style={{ background: c.hex }} />
                              <div className="min-w-0">
                                <span className="block truncate text-[11px] font-medium text-white">{c.name}</span>
                                <code className="text-[10px] text-white/50">{c.hex}</code>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* CATEGORY 3 & 5: MATERIAIS GRÁFICOS & MOCKUPS EDITÁVEIS */}
                {(studioCategory === 'materiais' || studioCategory === 'mockups') && (
                  <div className="space-y-5">
                    {studioCategory === 'materiais' && (
                      <Suspense fallback={<BrandToolLoading />}>
                        <GraphicMaterials3DShowcase
                        brandName={data.brandDna?.name || approved.name}
                        generatedByItemId={material3DGenerated}
                        generatingItemId={generatingMaterial3DId}
                        onGenerateWithBrand={(item) => void handleGenerate3DMaterial(item)}
                      />
                      </Suspense>
                    )}
                    {studioCategory === 'materiais' && data.brandDna && renderArtworkLibrary(savedMaterials)}
                    {studioCategory === 'mockups' && !data.brandDna && (
                      <div className="rounded-xl border border-white/20 bg-white/5 p-4 text-sm text-white">
                        Prepare a direção da marca antes de criar mockups.
                        <button type="button" disabled={Boolean(busyLabel)} className="mt-3 flex min-h-11 items-center justify-center rounded-lg bg-white px-4 text-xs font-semibold text-black disabled:opacity-45" onClick={async () => {
                          if (!runId) return;
                          setBusyLabel('Preparando DNA da marca…');
                          setError('');
                          try { await genDna({ data: { id: runId } }); await refreshRun(runId); }
                          catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível preparar a marca.'); }
                          finally { setBusyLabel(null); }
                        }}>Preparar marca</button>
                      </div>
                    )}
                    {studioCategory === 'mockups' && data.brandDna && <details className="rounded-xl border border-white/15 px-3"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Ver acervo de mockups</summary><div className="pb-3"><BrandToolReferenceGallery tool="mockups" customOnly /></div></details>}
                    {studioCategory === 'mockups' && data.brandDna && (
                      <div className="space-y-4 rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/[0.08]">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] font-medium tracking-wide text-white/45">
                              Pranchas de mockups
                            </p>
                            <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-white">
                              Mockups da Marca {data.brandDna?.name || approved.name} ({BRAND_MOCKUP_BOARDS.length} pranchas)
                            </h3>
                            <p className="mt-0.5 text-[11px] text-white/55">
                              Escolha uma referência ou personalize as pranchas pendentes com a identidade de{' '}
                              <strong className="text-white/85">{data.brandDna?.name || approved.name}</strong>.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busyLabel !== null || applyingBoardId !== null || boardBatchProgress !== null || pendingBrandMockupBoards(data.mockups).length === 0}
                              onClick={async () => {
                                if (!runId) return;
                                const brandLabel = data.brandDna?.name || approved.name;
                                const queue = pendingBrandMockupBoards(data.mockups);
                                if (queue.length === 0) return;
                                setError('');
                                setBoardBatchProgress({ done: 0, total: queue.length });
                                let appliedCount = 0;
                                try {
                                  for (let i = 0; i < queue.length; i++) {
                                    const b = queue[i];
                                    setApplyingBoardId(b.id);
                                    setBoardBatchProgress({ done: i, total: queue.length });
                                    const res = await applyMockupBoard({
                                      data: {
                                        runId,
                                        boardId: b.id,
                                        originUrl: window.location.origin,
                                      },
                                    });
                                    if (res.ok) {
                                      appliedCount++;
                                      setData((prev) => (prev ? { ...prev, mockups: res.mockups } : prev));
                                      window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
                                    }
                                  }
                                  setNotice(
                                    `${appliedCount}/${queue.length} pranchas personalizadas com a marca ${brandLabel} e salvas no Brand Kit!`,
                                  );
                                } catch (err) {
                                  setError(
                                    err instanceof Error
                                      ? err.message
                                      : `Erro ao aplicar ${brandLabel} nas pranchas de mockup.`,
                                  );
                                } finally {
                                  setApplyingBoardId(null);
                                  setBoardBatchProgress(null);
                                }
                              }}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#0A0A0C] hover:bg-white/90 disabled:opacity-45"
                            >
                              {boardBatchProgress ? (
                                <>
                                  <Loader2 size={11} className="animate-spin" />
                                  Aplicando {boardBatchProgress.done + 1}/{boardBatchProgress.total}…
                                </>
                              ) : (
                                <>
                                  <Wand2 size={11} />
                                  {pendingBrandMockupBoards(data.mockups).length === 0 ? "Todas as pranchas prontas" : `Criar ${pendingBrandMockupBoards(data.mockups).length} pranchas pendentes`}
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {BRAND_MOCKUP_BOARDS.map((board) => {
                            const brandLabel = data.brandDna?.name || approved.name;
                            const savedBoard = data.mockups.find((m) => m.boardId === board.id && m.aiImageUrl);
                            const isApplying = applyingBoardId === board.id;
                            const showingOriginal = Boolean(showOriginalBoard[board.id]);
                            const displayUrl =
                              savedBoard?.aiImageUrl && !showingOriginal
                                ? savedBoard.aiImageUrl
                                : board.templateSrc;

                            return (
                              <div
                                key={board.id}
                                className="group flex flex-col justify-between overflow-hidden rounded-[18px] bg-black/35 ring-1 ring-white/[0.08]"
                              >
                                <div className="relative overflow-hidden bg-black/50">
                                  <span
                                    className={
                                      savedBoard && !showingOriginal
                                        ? 'absolute left-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-emerald-500/85 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md'
                                        : 'absolute left-2.5 top-2.5 z-10 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-md'
                                    }
                                  >
                                    {savedBoard && !showingOriginal ? (
                                      <>
                                        <CheckCircle2 size={10} /> {brandLabel} aplicada
                                      </>
                                    ) : (
                                      `Template · ${board.itemsSummary}`
                                    )}
                                  </span>

                                  {savedBoard && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setShowOriginalBoard((prev) => ({
                                          ...prev,
                                          [board.id]: !prev[board.id],
                                        }))
                                      }
                                      className="absolute right-2.5 top-2.5 z-10 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium text-white/85 backdrop-blur-md hover:bg-black/90"
                                    >
                                      {showingOriginal ? `Ver ${brandLabel}` : 'Ver template'}
                                    </button>
                                  )}

                                  <img
                                    src={displayUrl}
                                    alt={savedBoard ? `${board.title} — ${brandLabel}` : board.title}
                                    loading="lazy"
                                    className="aspect-[4/5] w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                                  />

                                  {isApplying && (
                                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-black/70 px-4 text-center backdrop-blur-sm">
                                      <Loader2 size={20} className="animate-spin text-white" />
                                      <span className="text-[11px] font-medium text-white">
                                        Substituindo pela marca {brandLabel}…
                                      </span>
                                    </div>
                                  )}
                                </div>

                                <div className="space-y-2 p-3">
                                  <div>
                                    <strong className="block text-xs font-semibold text-white">{board.title}</strong>
                                    <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-white/55">
                                      {board.subtitle}
                                    </p>
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    <button
                                      type="button"
                                      disabled={applyingBoardId !== null || boardBatchProgress !== null || busyLabel !== null}
                                      onClick={async () => {
                                        if (!runId) return;
                                        setError('');
                                        setApplyingBoardId(board.id);
                                        try {
                                          const res = await applyMockupBoard({
                                            data: {
                                              runId,
                                              boardId: board.id,
                                              originUrl: window.location.origin,
                                            },
                                          });
                                          if (res.ok) {
                                            setData((prev) => (prev ? { ...prev, mockups: res.mockups } : prev));
                                            setShowOriginalBoard((prev) => ({ ...prev, [board.id]: false }));
                                            setNotice(`${board.title} atualizada com a marca ${brandLabel}!`);
                                            window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
                                          }
                                        } catch (err) {
                                          setError(
                                            err instanceof Error
                                              ? err.message
                                              : 'Não foi possível aplicar sua marca nesta prancha.',
                                          );
                                        } finally {
                                          setApplyingBoardId(null);
                                        }
                                      }}
                                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-[#0A0A0C] hover:bg-white/90 disabled:opacity-45"
                                    >
                                      {isApplying ? (
                                        <Loader2 size={11} className="animate-spin" />
                                      ) : (
                                        <Sparkles size={11} />
                                      )}
                                      {savedBoard ? `Regerar ${brandLabel}` : `Aplicar ${brandLabel}`}
                                    </button>

                                    {savedBoard?.aiImageUrl && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setCanvasTarget({
                                              projectId: data.run.projectId,
                                              mockupId: savedBoard.id,
                                              title: `${board.title} · ${brandLabel}`,
                                              brandName: brandLabel,
                                              brandSlogan: data.brandDna?.slogan,
                                              brandPalette: (data.brandDna?.colorPalette ?? []).map((c) => c.hex),
                                              brandLogoUrl:
                                                data.visualIdentity?.aiLogoShowcaseUrl ||
                                                (data.visualIdentity ? svgUri(data.visualIdentity.logos.icon.svg) : undefined),
                                              initialBackgroundUrl: savedBoard.aiImageUrl,
                                              aspectRatio: board.aspectRatio === '1:1' ? '1:1' : '3:2',
                                              onSaved: (newUrl) => {
                                                setData((prev) =>
                                                  prev
                                                    ? {
                                                        ...prev,
                                                        mockups: prev.mockups.map((item) =>
                                                          item.id === savedBoard.id ? { ...item, aiImageUrl: newUrl } : item,
                                                        ),
                                                      }
                                                    : prev,
                                                );
                                              },
                                            })
                                          }
                                          className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-1.5 text-[11px] text-white/85 ring-1 ring-white/10 hover:bg-white/15"
                                          title="Editar no Canvas"
                                        >
                                          Canvas
                                        </button>
                                        <a
                                          href={savedBoard.aiImageUrl}
                                          download={`${brandLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${board.id}.png`}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-1.5 text-[11px] text-white/85 ring-1 ring-white/10 hover:bg-white/15"
                                          title="Baixar imagem em alta definição"
                                        >
                                          <Download size={11} />
                                        </a>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  <div className="space-y-3 rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/[0.08]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-medium tracking-wide text-white/45">
                          {studioCategory === 'materiais'
                            ? 'Cartão, Fachada, Embalagem, Sacola & Uniforme'
                            : 'Peças Individuais Editáveis'}
                        </p>
                        <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-white">
                          {studioCategory === 'materiais'
                            ? 'Materiais Gráficos Editáveis'
                            : `Peças Individuais (${data.mockups.filter((m) => !m.boardId).length})`}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyLabel !== null || !data.brandDna}
                          onClick={async () => {
                            if (!runId) return;
                            setError('');
                            const regenerate = MOCKUP_KINDS.every(kind => data.mockups.some(m => !m.boardId && m.kind === kind));
                            setBusyLabel(`${regenerate ? 'Regenerando' : 'Preparando'} mockups de ${data.brandDna?.name || approved.name}…`);
                            try {
                              await genMockups({ data: { id: runId, regenerate } });
                              const refreshed = await refreshRun(runId);
                              const pieces = refreshed.mockups.filter(m => !m.boardId);
                              const ready = pieces.filter(m => m.aiImageUrl).length;
                              setNotice(`${pieces.length} peças salvas · ${ready} fotorrealistas com IA · ${pieces.length - ready} prévias vetoriais.`);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Erro ao gerar mockups.');
                            } finally {
                              setBusyLabel(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#0A0A0C] hover:bg-white/90 disabled:opacity-45"
                        >
                          <RefreshCw size={11} />
                          {MOCKUP_KINDS.every(kind => data.mockups.some(m => !m.boardId && m.kind === kind)) ? 'Regenerar peças com IA' : data.mockups.some(m => !m.boardId) ? 'Completar peças restantes' : 'Gerar 8 peças agora'}
                        </button>
                      </div>
                    </div>
                    {data.mockups.filter((m) => !m.boardId).length === 0 ? (
                      <div className="rounded-[18px] bg-black/30 p-6 text-center ring-1 ring-white/[0.07]">
                        <p className="text-xs text-white/65">
                          Os mockups individuais ainda não foram gerados para esta marca. Clique no botão acima para criar as 8 peças com sua identidade visual. A IA será usada quando disponível.
                        </p>
                      </div>
                    ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {data.mockups
                        .filter((m) => !m.boardId)
                        .filter((m) =>
                          studioCategory === 'materiais'
                            ? ['business_card', 'storefront', 'packaging', 'totebag', 'tshirt'].includes(m.kind)
                            : true,
                        )
                        .map((m) => (
                          <div
                            key={m.id}
                            className="group flex flex-col justify-between overflow-hidden rounded-[18px] bg-black/35 ring-1 ring-white/[0.08]"
                          >
                            <div className="relative overflow-hidden">
                              {m.aiImageUrl && (
                                <span className="absolute left-2.5 top-2.5 z-10 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-md">
                                  Nano Banana
                                </span>
                              )}
                              <img
                                src={m.aiImageUrl ?? svgUri(m.svg)}
                                alt={m.label}
                                className="aspect-[3/2] w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                              />
                            </div>
                            <div className="space-y-2 p-3">
                              <strong className="block text-xs font-semibold text-white">{m.label}</strong>
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCanvasTarget({
                                      projectId: data.run.projectId,
                                      mockupId: m.id,
                                      title: m.label,
                                      brandName: data.brandDna?.name || approved.name,
                                      brandSlogan: data.brandDna?.slogan,
                                      brandPalette: (data.brandDna?.colorPalette ?? []).map((c) => c.hex),
                                      brandLogoUrl: data.visualIdentity?.aiLogoShowcaseUrl || (data.visualIdentity ? svgUri(data.visualIdentity.logos.icon.svg) : undefined),
                                      initialBackgroundUrl: m.aiImageUrl || svgUri(m.svg),
                                      aspectRatio: m.kind === 'instagram_post' ? '1:1' : '3:2',
                                      onSaved: (newUrl) => {
                                        setData((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                mockups: prev.mockups.map((item) =>
                                                  item.id === m.id ? { ...item, aiImageUrl: newUrl } : item,
                                                ),
                                              }
                                            : prev,
                                        );
                                      },
                                    })
                                  }
                                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-[#0A0A0C] hover:bg-white/90"
                                >
                                  Editar no Canvas
                                </button>
                                <button
                                  type="button"
                                  disabled={regenMockupId === m.id}
                                  onClick={async () => {
                                    if (!runId) return;
                                    setRegenMockupId(m.id);
                                    try {
                                      const updated = await regenMockup({ data: { runId, mockupId: m.id } });
                                      setData((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              mockups: prev.mockups.map((item) =>
                                                item.id === m.id ? updated : item,
                                              ),
                                            }
                                          : prev,
                                      );
                                    } catch (err) {
                                      setError(err instanceof Error ? err.message : 'Erro ao regenerar mockup.');
                                    } finally {
                                      setRegenMockupId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-1.5 text-[11px] text-white/80 ring-1 ring-white/10 hover:bg-white/15 disabled:opacity-45"
                                >
                                  {regenMockupId === m.id ? (
                                    <Loader2 size={11} className="animate-spin" />
                                  ) : (
                                    <RefreshCw size={11} />
                                  )}
                                  IA
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                    )}
                  </div>
                  </div>
                )}

                {studioCategory === 'commercial' && data.project && (
                  <section className="min-w-0 space-y-3" aria-label="Estúdio de vídeo publicitário">
                    <BrandVideoExample kind="commercial" />
                    <Suspense fallback={<BrandToolLoading />}>
                      <BrandCommercialStudio key={data.project.id} embedded brandContext={{ projectId: data.project.id, productPreviewUrl: currentMedia?.product?.previewUrl ?? undefined, onManageMedia: () => { setMediaFocus('product'); setMediaPanelOpen(true); requestAnimationFrame(() => brandMediaPanelRef.current?.scrollIntoView({ block: 'start' })); } }} externalPrompt={commercialDirection} />
                    </Suspense>
                  </section>
                )}
                {studioCategory === 'influencer' && influencerEnabled && <BrandVideoExample kind="influencer" />}
                {studioCategory === 'influencer' && influencerEnabled && (
                  data.brandDna && data.project ? (
                    <Suspense fallback={<BrandToolLoading />}>
                      <BrandInfluencerPanel key={data.project.id} projectId={data.project.id} dna={data.brandDna} onClose={() => setStudioCategory('marca')} onCreditsChange={onCreditsChange} />
                    </Suspense>
                  ) : (
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm text-white/70">
                      Configure o DNA da marca antes de criar o vídeo UGC.
                      <button type="button" className="ml-2 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-black" onClick={() => openWorkspace('dna', 'list')}>Abrir DNA</button>
                    </div>
                  )
                )}

                {studioCategory === 'artes' && (
                  <a href="/posts" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-4 py-2 text-xs font-medium text-white/80 ring-1 ring-white/10 hover:text-white">
                    Ver galeria de postagens e referências
                  </a>
                )}
                {/* CATEGORY 4: ARTES DIGITAIS & 15 POSTS (Instagram, Stories, Anúncios via Nano Banana) */}
                {studioCategory === 'artes' && !data.brandDna && (
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm text-white/70">
                    Prepare a direção da marca para personalizar suas 15 postagens.
                    <button type="button" disabled={Boolean(busyLabel)} className="ml-2 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-black" onClick={async () => {
                      if (!runId) return;
                      setBusyLabel('Preparando Brand DNA…');
                      try { await genDna({ data: { id: runId } }); await refreshRun(runId); }
                      catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível preparar o briefing.'); }
                      finally { setBusyLabel(null); }
                    }}>Preparar briefing</button>
                  </div>
                )}
                {studioCategory === 'artes' && data.brandDna && (
                  <div className="space-y-4">
                    {data.project && (
                      <Suspense fallback={<BrandToolLoading />}>
                        <SocialCampaign15Studio
                        key={data.project.id}
                        projectId={data.project.id}
                        chatRequest={campaignRequest?.projectId === data.project.id ? campaignRequest : undefined}
                        focusGeneration={entryTool === 'posts'}
                        dna={data.brandDna}
                        brandLogoUrl={officialLogoUrl ?? data.visualIdentity?.logoProposals?.find(logo => logo.id === data.visualIdentity?.activeLogoProposalId)?.imageUrl ?? data.visualIdentity?.aiLogoShowcaseUrl}
                        onContinueTo={selectStudioCategory}
                        onActivityChange={setCampaignActivity}
                        influencerEnabled={influencerEnabled}
                      />
                      </Suspense>
                    )}
                    <details className="rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/[0.08]">
                    <summary className="cursor-pointer text-sm font-medium text-white/75">Criar uma arte avulsa</summary>
                    <div className="mt-4 space-y-4">
                    <div>
                      <p className="text-[11px] font-medium tracking-wide text-white/45">
                        Artes Digitais &amp; Campanhas · Nano Banana
                      </p>
                      <h3 className="text-[15px] font-semibold text-white">
                        Gere artes para Instagram, Stories e Anúncios com a identidade de {data.brandDna.name}
                      </h3>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['instagram_post', 'Post Instagram (1:1)'],
                          ['stories', 'Stories / Reels (9:16)'],
                          ['ad_banner', 'Anúncio / Banner (16:9)'],
                        ] as const
                      ).map(([fmt, lbl]) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setArtFormat(fmt)}
                          className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                            artFormat === fmt
                              ? 'bg-white text-[#0A0A0C] font-semibold'
                              : 'bg-white/[0.05] text-white/70 ring-1 ring-white/[0.08] hover:bg-white/[0.1]'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (artPrompt.trim().length < 3 || artBusy || artworkGenerationLock.current) return;
                        artworkGenerationLock.current = true;
                        const sourceRun = data.run.id;
                        setArtBusy(true);
                        setError('');
                        try {
                          const res = await genDigitalArt({
                            data: {
                              projectId: data.run.projectId,
                              format: artFormat,
                              instruction: artPrompt.trim(),
                            },
                          });
                          artworkLibrary.add(res);
                          window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
                          if (activeRunRef.current === sourceRun) setArtPrompt('');
                        } catch (err) {
                          if (activeRunRef.current === sourceRun) setError(err instanceof Error ? err.message : 'Erro ao gerar arte digital.');
                        } finally {
                          artworkGenerationLock.current = false;
                          setArtBusy(false);
                        }
                      }}
                      className="flex flex-wrap gap-2"
                    >
                      <input
                        value={artPrompt}
                        onChange={(e) => setArtPrompt(e.target.value)}
                        placeholder='Ex.: "Arte de lançamento sofisticada destacando qualidade premium e exclusividade"'
                        className="min-w-[220px] flex-1 rounded-full bg-white/[0.05] px-4 py-2 text-xs text-white placeholder:text-white/35 ring-1 ring-white/[0.1] focus:outline-none focus:ring-white/30"
                      />
                      <button
                        type="submit"
                        disabled={artBusy || artPrompt.trim().length < 3}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0C] hover:bg-white/90 disabled:opacity-45"
                      >
                        {artBusy ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                        {artBusy ? 'Gerando arte…' : 'Gerar arte com Nano Banana'}
                      </button>
                    </form>

                    </div>
                    </details>
                    {renderArtworkLibrary(digitalArts)}
                  </div>
                )}

                {/* CATEGORY 6: WEBSITE (macOS Safari-style Live Website Studio) */}
                {studioCategory === 'website' && !data.website && (
                  <div className="space-y-3 rounded-[24px] bg-white/[0.03] p-8 text-center ring-1 ring-white/[0.1]">
                    <Globe size={28} className="mx-auto text-white/70" aria-hidden="true" />
                    <h3 className="text-base font-semibold text-white">
                      Montar site profissional de {data.brandDna?.name || approved.name}
                    </h3>
                    <p className="mx-auto max-w-md text-xs text-white/60">
                      Geramos automaticamente o site completo com tema do seu nicho, fotos editoriais IA, galeria de mockups e atendente Concierge IA.
                    </p>
                    <button
                      type="button"
                      disabled={busyLabel !== null}
                      onClick={async () => {
                        if (!runId) return;
                        setError('');
                        setBusyLabel(`Montando o site de agência de ${data.brandDna?.name || approved.name}…`);
                        try {
                          await genWebsite({ data: { id: runId } });
                          await refreshRun(runId);
                          setNotice('Site montado com sucesso!');
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Erro ao montar o site.');
                        } finally {
                          setBusyLabel(null);
                        }
                      }}
                      className="inline-flex min-h-12 items-center gap-1.5 rounded-xl bg-white px-5 py-2 text-sm font-semibold text-[#0A0A0C] hover:bg-white/90 disabled:opacity-45"
                    >
                      <Sparkles size={13} />
                      Montar site agora
                    </button>
                  </div>
                )}

                {studioCategory === 'website' && (
                  <details open={!data.website} className="rounded-xl border border-white/15 px-3">
                    <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{data.website ? 'Trocar modelo do site' : 'Escolher um modelo de site'}</summary>
                  <Suspense fallback={<BrandToolLoading />}>
                    <BrandSegmentTemplatesSection
                    brandName={data.brandDna?.name || approved.name}
                    segmentContext={[
                      data.brandDna?.category,
                      data.run.brief.brief,
                      data.project?.title,
                      data.brandDna?.positioning,
                      directSegment,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    appliedTemplateId={appliedTemplateId}
                    applyingTemplateId={applyingTemplateId}
                    appliedNativeId={data.website?.layoutPreset}
                    onApplyNative={async (preset) => {
                      if (!runId || siteEditBusy || busyLabel) throw new Error('Aguarde a operação atual.');
                      setSiteEditBusy(true);
                      setError('');
                      try {
                        if (data.website) await updateSite({data:{id:runId,layoutPreset:preset.id,theme:preset.theme}});
                        else await genWebsite({data:{id:runId,layoutPreset:preset.id,theme:preset.theme}});
                        await refreshRun(runId);
                        setAppliedTemplateId(null);
                        setNotice(`Site "${preset.name}" aplicado e salvo.`);
                      } finally { setSiteEditBusy(false); }
                    }}
                    onApplyTemplate={async (item, suggestedTheme) => {
                      if (!runId) return;
                      setApplyingTemplateId(item.collection_id);
                      try {
                        if (!data.website) {
                          await genWebsite({ data: { id: runId } });
                          await refreshRun(runId);
                        }
                        await handleSwitchSiteTheme(suggestedTheme);
                        setAppliedTemplateId(item.collection_id);
                        setNotice(`Template "${item.name}" aplicado ao preview do seu site!`);
                      } finally {
                        setApplyingTemplateId(null);
                      }
                    }}
                  />
                  </Suspense>
                  </details>
                )}

                {studioCategory === 'website' && data.website && (
                  <div className="overflow-hidden rounded-[24px] bg-white/[0.03] ring-1 ring-white/[0.1]">
                    {/* Safari window chrome */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-black/35 px-4 py-2.5 backdrop-blur-md">
                      <div className="flex items-center gap-3">
                        <span className="flex gap-1.5" aria-hidden="true">
                          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1 font-mono text-[11px] text-white/70 ring-1 ring-white/[0.06]">
                          <Globe size={11} strokeWidth={1.6} className="text-white/45" aria-hidden="true" />
                          {data.website.published
                            ? `/site/${data.website.subdomain}`
                            : `${data.website.subdomain}.clauthor.site`}
                        </span>
                      </div>

                      {/* Apple icon segmented toggle: Desktop / Mobile */}
                      <div className="inline-flex rounded-full bg-white/[0.06] p-0.5 ring-1 ring-white/[0.08]">
                        <button
                          type="button"
                          onClick={() => setSitePreviewDevice('desktop')}
                          aria-label="Visualizar em Desktop"
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                            sitePreviewDevice === 'desktop'
                              ? 'bg-white text-[#0A0A0C]'
                              : 'text-white/60 hover:text-white'
                          }`}
                        >
                          <Monitor size={12} strokeWidth={1.7} aria-hidden="true" />
                          Desktop
                        </button>
                        <button
                          type="button"
                          onClick={() => setSitePreviewDevice('mobile')}
                          aria-label="Visualizar em Celular"
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                            sitePreviewDevice === 'mobile'
                              ? 'bg-white text-[#0A0A0C]'
                              : 'text-white/60 hover:text-white'
                          }`}
                        >
                          <Smartphone size={12} strokeWidth={1.7} aria-hidden="true" />
                          Celular
                        </button>
                      </div>
                    </div>

                    {/* 1-Click 6 Agency Templates Strip */}
                    <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/[0.06] bg-black/20 px-4 py-2">
                      {WEBSITE_THEMES.map((themeKey) => {
                        const active = data.website?.theme === themeKey;
                        return (
                          <button
                            key={themeKey}
                            type="button"
                            disabled={siteEditBusy || busyLabel !== null}
                            onClick={() => void handleSwitchSiteTheme(themeKey)}
                            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition active:scale-[0.97] disabled:opacity-45 ${
                              active
                                ? 'bg-white text-[#0A0A0C] shadow-xs'
                                : 'bg-white/[0.04] text-white/65 ring-1 ring-white/[0.07] hover:bg-white/[0.1] hover:text-white'
                            }`}
                          >
                            {WEBSITE_THEME_LABELS[themeKey]}
                          </button>
                        );
                      })}
                    </div>

                    {/* Live interactive sandboxed iframe preview */}
                    <div className="relative flex flex-col items-center bg-[#070709] p-3.5">
                      <div className="mb-2 flex w-full items-center justify-between gap-2 text-[11px] text-white/55">
                        <span>
                          {visualSiteEdit
                            ? 'Modo Edição Visual ativo — clique em qualquer seção do site abaixo para editar na hora'
                            : 'Modo Navegação livre'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setVisualSiteEdit((v) => !v)}
                          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ring-1 transition ${
                            visualSiteEdit
                              ? 'bg-sky-500/20 text-sky-200 ring-sky-400/35'
                              : 'bg-white/[0.05] text-white/65 ring-white/10'
                          }`}
                        >
                          {visualSiteEdit ? 'Clique para editar: ON' : 'Clique para editar: OFF'}
                        </button>
                      </div>
                      {siteEditBusy && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/55 backdrop-blur-sm">
                          <span className="inline-flex items-center gap-2 rounded-full bg-black/80 px-4 py-2 text-xs font-medium text-white ring-1 ring-white/15">
                            <Loader2 size={13} strokeWidth={1.8} className="animate-spin" />
                            Atualizando site…
                          </span>
                        </div>
                      )}
                      <iframe
                        ref={siteIframeRef}
                        title={`Preview do site ${data.brandDna?.name ?? approved.name}`}
                        srcDoc={sitePreviewHtml}
                        sandbox="allow-scripts"
                        className={`h-[620px] rounded-[16px] bg-white ring-1 ring-white/[0.1] transition-all duration-300 ${
                          sitePreviewDevice === 'mobile' ? 'w-[375px]' : 'w-full'
                        }`}
                      />
                    </div>

                    {/* Synchronized Visual Inline Block Inspector (synced with Chat IA) */}
                    {(() => {
                      const activeIdx = selectedSiteBlockId
                        ? data.website.blocks.findIndex((b) => b.id === selectedSiteBlockId)
                        : -1;
                      const activeBlk = activeIdx >= 0 ? data.website.blocks[activeIdx] : null;
                      if (!activeBlk) return null;
                      const saveBlocksList = async (nextBlocks: typeof data.website.blocks) => {
                        if (!runId || !data.website) return;
                        setSiteEditBusy(true);
                        try {
                          const updated = await updateSite({ data: { id: runId, blocks: nextBlocks } });
                          setData((prev) => (prev ? { ...prev, website: updated } : prev));
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Erro ao salvar seção do site.');
                        } finally {
                          setSiteEditBusy(false);
                        }
                      };
                      const saveBlockPatch = (patch: Partial<typeof activeBlk>) =>
                        saveBlocksList(
                          data.website!.blocks.map((b) => (b.id === activeBlk.id ? { ...b, ...patch } : b)),
                        );
                      const moveBlock = (delta: -1 | 1) => {
                        const target = activeIdx + delta;
                        if (target < 0 || target >= data.website!.blocks.length) return;
                        const next = [...data.website!.blocks];
                        const [item] = next.splice(activeIdx, 1);
                        next.splice(target, 0, item!);
                        void saveBlocksList(next);
                      };
                      return (
                        <div className="space-y-2.5 border-t border-sky-400/25 bg-sky-500/[0.06] px-4 py-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <strong className="text-xs font-semibold text-sky-200">
                              Editando seção: {activeBlk.label}
                            </strong>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={activeIdx <= 0 || siteEditBusy}
                                onClick={() => moveBlock(-1)}
                                className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10.5px] text-white/80 hover:bg-white/15 disabled:opacity-35"
                              >
                                ↑ Subir
                              </button>
                              <button
                                type="button"
                                disabled={activeIdx >= data.website.blocks.length - 1 || siteEditBusy}
                                onClick={() => moveBlock(1)}
                                className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10.5px] text-white/80 hover:bg-white/15 disabled:opacity-35"
                              >
                                ↓ Descer
                              </button>
                              {activeBlk.kind !== 'hero' && activeBlk.kind !== 'footer' && (
                                <button
                                  type="button"
                                  disabled={siteEditBusy}
                                  onClick={() => {
                                    void saveBlockPatch({ enabled: false });
                                    setSelectedSiteBlockId(null);
                                  }}
                                  className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-[10.5px] text-red-200 ring-1 ring-red-400/25 hover:bg-red-500/25"
                                >
                                  Ocultar seção
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedSiteBlockId(null)}
                                className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10.5px] text-white/75 hover:bg-white/15"
                              >
                                Fechar
                              </button>
                            </div>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <input
                              defaultValue={activeBlk.title ?? ''}
                              key={`${activeBlk.id}-title-${data.website.version}`}
                              placeholder="Título da seção"
                              onBlur={(e) => {
                                if (e.target.value !== (activeBlk.title ?? '')) {
                                  void saveBlockPatch({ title: e.target.value });
                                }
                              }}
                              className="rounded-xl bg-black/40 px-3 py-1.5 text-xs text-white ring-1 ring-white/15"
                            />
                            <input
                              defaultValue={activeBlk.subtitle ?? ''}
                              key={`${activeBlk.id}-sub-${data.website.version}`}
                              placeholder="Subtítulo da seção"
                              onBlur={(e) => {
                                if (e.target.value !== (activeBlk.subtitle ?? '')) {
                                  void saveBlockPatch({ subtitle: e.target.value });
                                }
                              }}
                              className="rounded-xl bg-black/40 px-3 py-1.5 text-xs text-white ring-1 ring-white/15"
                            />
                            {activeBlk.ctaLabel !== undefined && (
                              <input
                                defaultValue={activeBlk.ctaLabel ?? ''}
                                key={`${activeBlk.id}-cta-${data.website.version}`}
                                placeholder="Texto do botão (CTA)"
                                onBlur={(e) => {
                                  if (e.target.value !== (activeBlk.ctaLabel ?? '')) {
                                    void saveBlockPatch({ ctaLabel: e.target.value });
                                  }
                                }}
                                className="rounded-xl bg-black/40 px-3 py-1.5 text-xs text-white ring-1 ring-white/15"
                              />
                            )}
                            {activeBlk.body !== undefined && (
                              <input
                                defaultValue={activeBlk.body ?? ''}
                                key={`${activeBlk.id}-body-${data.website.version}`}
                                placeholder="Texto principal"
                                onBlur={(e) => {
                                  if (e.target.value !== (activeBlk.body ?? '')) {
                                    void saveBlockPatch({ body: e.target.value });
                                  }
                                }}
                                className="rounded-xl bg-black/40 px-3 py-1.5 text-xs text-white ring-1 ring-white/15"
                              />
                            )}
                          </div>
                          <p className="text-[10.5px] text-white/50">
                            Altere o texto e clique fora do campo para salvar ao vivo — 100% sincronizado com o chat abaixo.
                          </p>
                        </div>
                      );
                    })()}

                    {/* Apple Spotlight-style "Mudar site no chat" bar */}
                    <div className="border-t border-white/[0.07] bg-black/25 px-4 py-3.5">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleSiteChatEdit(siteChatInput);
                        }}
                        className="flex items-center gap-2 rounded-full bg-white/[0.05] py-1.5 pl-3.5 pr-1.5 ring-1 ring-white/[0.1] focus-within:ring-white/30"
                      >
                        <Wand2 size={14} strokeWidth={1.65} className="shrink-0 text-white/45" aria-hidden="true" />
                        <input
                          type="text"
                          value={siteChatInput}
                          onChange={(e) => setSiteChatInput(e.target.value)}
                          disabled={siteEditBusy || busyLabel !== null}
                          placeholder='Peça qualquer mudança no site: "deixa luxo escuro", "WhatsApp 11999998888", "muda o título…"'
                          className="flex-1 bg-transparent text-xs text-white placeholder:text-white/38 focus:outline-none disabled:opacity-50"
                        />
                        <button
                          type="submit"
                          disabled={siteEditBusy || busyLabel !== null || siteChatInput.trim().length < 2}
                          className="inline-flex h-7 items-center gap-1 rounded-full bg-white px-3 text-[11.5px] font-semibold text-[#0A0A0C] transition hover:bg-white/90 active:scale-[0.97] disabled:opacity-35"
                        >
                          {siteEditBusy ? <Loader2 size={11} className="animate-spin" /> : <ArrowUp size={12} strokeWidth={2.2} />}
                          Aplicar
                        </button>
                      </form>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {[
                          'Deixar mais luxuoso',
                          'Cor principal dourado',
                          'Textos mais persuasivos',
                          'CTA para Agendar agora',
                        ].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            disabled={siteEditBusy || busyLabel !== null}
                            onClick={() => void handleSiteChatEdit(chip)}
                            className="rounded-full bg-white/[0.035] px-2.5 py-1 text-[10.5px] text-white/60 ring-1 ring-white/[0.07] transition hover:bg-white/[0.09] hover:text-white active:scale-[0.97] disabled:opacity-40"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Minimalist Apple action bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] bg-white/[0.015] px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyLabel !== null}
                          onClick={() => setPublishModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0C] transition hover:bg-white/92 active:scale-[0.98] disabled:opacity-45"
                        >
                          {data.website.published ? (
                            <Check size={13} strokeWidth={2.2} />
                          ) : (
                            <Globe size={13} strokeWidth={1.8} />
                          )}
                          {data.website.published ? 'Domínio & Publicação' : 'Publicar site · R$ 49'}
                        </button>
                        {data.website.published && (
                          <a
                            href={`/site/${data.website.subdomain}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3.5 py-2 text-xs font-medium text-emerald-200 ring-1 ring-emerald-400/30 transition hover:bg-emerald-500/25"
                          >
                            Abrir ao vivo
                            <ExternalLink size={12} strokeWidth={1.7} />
                          </a>
                        )}
                        {data.brandDna && data.visualIdentity && (
                          <button
                            type="button"
                            onClick={() =>
                              openBrandBookPdfPrintWindow({
                                dna: data.brandDna!,
                                identity: data.visualIdentity!,
                                mockups: data.mockups,
                                website: data.website,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3.5 py-2 text-xs font-medium text-white ring-1 ring-white/[0.1] transition hover:bg-white/[0.13]"
                          >
                            <Download size={12} /> Manual PDF
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            void requestChatAuthorizedDownload({
                              projectId: data.run.projectId,
                              assetType: 'brand_kit_zip',
                              filename: `${(data.brandDna?.name || approved?.name || 'marca').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-kit.zip`,
                              onAuthorized: () => {
                                downloadBrandKitZip({
                                  brandName: data.brandDna?.name || approved?.name || 'marca',
                                  brandDna: data.brandDna,
                                  visualIdentity: data.visualIdentity,
                                  mockups: data.mockups,
                                  website: data.website,
                                });
                                setNotice('Kit Completo (.zip) baixado com logos SVG, mockups, manual e site HTML5.');
                              },
                            }).then((res) => {
                              if (!res.allowed) setNotice(res.message || TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE);
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3.5 py-2 text-xs font-medium text-white ring-1 ring-white/[0.1] transition hover:bg-white/[0.13] active:scale-[0.98]"
                        >
                          <Package size={13} strokeWidth={1.65} />
                          Kit (.zip)
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void requestChatAuthorizedDownload({
                              projectId: data.run.projectId,
                              assetType: 'website_html',
                              filename: `${data.website!.subdomain}.html`,
                              onAuthorized: () =>
                                downloadFile(
                                  exportWebsiteHtml(data.website!, data.visualIdentity, data.mockups),
                                  `${data.website!.subdomain}.html`,
                                  'text/html;charset=utf-8',
                                ),
                            }).then((res) => {
                              if (!res.allowed) setNotice(res.message || TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE);
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-white/75 ring-1 ring-white/[0.08] transition hover:bg-white/[0.1] hover:text-white"
                        >
                          <Download size={11} strokeWidth={1.7} />
                          HTML
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadFile(
                              JSON.stringify(
                                {
                                  brandDna: data.brandDna,
                                  visualIdentity: data.visualIdentity,
                                  website: data.website,
                                  exportedAt: new Date().toISOString(),
                                },
                                null,
                                2,
                              ),
                              `${data.website!.subdomain}-projeto.json`,
                              'application/json;charset=utf-8',
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-white/75 ring-1 ring-white/[0.08] transition hover:bg-white/[0.1] hover:text-white"
                        >
                          <Download size={11} strokeWidth={1.7} />
                          JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdvancedMode(true)}
                          className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-white/75 ring-1 ring-white/[0.08] transition hover:bg-white/[0.1] hover:text-white"
                        >
                          INPI &amp; Editor
                          <ChevronRight size={12} strokeWidth={1.7} />
                        </button>
                      </div>
                    </div>
                    {publishModalOpen && <Suspense fallback={<BrandToolLoading />}>
                      <PublishSiteModal
                      open={publishModalOpen}
                      onClose={() => setPublishModalOpen(false)}
                      website={data.website}
                      onConfirmPublish={async (opts) => {
                        await handlePublish(opts);
                      }}
                    />
                    </Suspense>}
                  </div>
                )}

                {/* Connected Ecosystem Cross-Sell & Affordable Upgrades */}
                <details className="rounded-xl border border-white/10 px-3">
                  <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-white/70">Próximos módulos do ecossistema</summary>
                  <EcosystemCrossSellCard brandName={data.brandDna?.name || approved.name} subdomain={data.website?.subdomain} />
                </details>

                {canvasTarget && (
                  <Suspense fallback={<BrandToolLoading />}>
                    <BrandCanvasEditor
                    open={Boolean(canvasTarget)}
                    onClose={() => setCanvasTarget(null)}
                    {...canvasTarget}
                  />
                  </Suspense>
                )}

                {/* Subtle legal disclaimer */}
                <p className="text-[11px] leading-relaxed text-white/40">
                  {data.run.steps
                    .filter((s) => s.status === 'completed')
                    .map((s) => STEP_LABELS[s.key])
                    .join(' · ')}
                  . {TRADEMARK_DISCLAIMER}
                </p>
              </div>
            )}
            <div ref={endRef} />
          </>
        )}
      </div>

      {/* Pinned Apple Spotlight-style composer (hidden when embedded in main CLauthor chat) */}
      {!embedded && (
        <form
          onSubmit={(e) => void handleComposerSubmit(e)}
          className="mt-3 flex items-center gap-2 rounded-full bg-white/[0.05] py-1.5 pl-4 pr-1.5 ring-1 ring-white/[0.12] backdrop-blur-md focus-within:ring-white/30"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busyLabel !== null || siteEditBusy}
            placeholder={composerContext.placeholder}
            className="flex-1 bg-transparent py-1.5 text-sm text-white placeholder:text-white/40 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busyLabel !== null || siteEditBusy || input.trim().length < 2}
            aria-label="Enviar"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#0A0A0C] transition hover:bg-white/90 active:scale-[0.95] disabled:opacity-35"
          >
            {busyLabel || siteEditBusy ? (
              <Loader2 size={15} strokeWidth={2} className="animate-spin" />
            ) : (
              <ArrowUp size={15} strokeWidth={2.2} />
            )}
          </button>
        </form>
      )}

      <InpiStatusModal
        open={inpiModalTarget !== null}
        brandName={inpiModalTarget?.name ?? ''}
        loading={inpiModalLoading}
        error={inpiModalError}
        report={
          inpiModalTarget
            ? (data?.trademarkReports.find((r) => r.nameOptionId === inpiModalTarget.nameId) ?? null)
            : null
        }
        deepData={inpiModalTarget ? (inpiDeepCache[inpiModalTarget.nameId] ?? null) : null}
        onClose={() => setInpiModalTarget(null)}
        onRefresh={() => {
          if (inpiModalTarget) {
            void openInpiInspector(inpiModalTarget.nameId, inpiModalTarget.name, true);
          }
        }}
        onOpenFullTrademarkTab={() => openWorkspace('trademark', 'list')}
      />

      {/* Always-visible floating progress HUD via body portal — never hidden above scroll */}
      {(() => {
        const floatingStatus =
          busyLabel ??
          (boardBatchProgress
            ? `Aplicando sua marca nas pranchas 3D (${boardBatchProgress.done + 1}/${boardBatchProgress.total})…`
            : applyingBoardId
              ? 'Personalizando prancha de mockup…'
              : generatingMaterial3DId
              ? 'Gerando material gráfico 3D com a sua marca…'
              : artBusy
                ? 'Gerando arte digital com a identidade da sua marca…'
                : siteEditBusy
                  ? 'Aplicando ajustes no site ao vivo…'
                  : applyingTemplateId
                    ? 'Aplicando template na sua marca…'
                    : regenMockupId
                      ? 'Gerando nova versão fotorrealista do mockup…'
                      : null);
        if (!floatingStatus || typeof document === 'undefined') return null;
        return createPortal(
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-6 left-1/2 z-[125] w-[min(92vw,480px)] -translate-x-1/2"
          >
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/35 bg-[#111218]/95 px-4 py-3 text-white shadow-[0_20px_50px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 ring-1 ring-emerald-400/30">
                <Loader2 size={18} strokeWidth={2.2} className="animate-spin text-emerald-300" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-white">{floatingStatus}</p>
                <p className="mt-0.5 text-[11px] text-white/60">
                  {generationActive ? `Tempo decorrido: ${Math.floor(elapsedSeconds / 60)}m ${elapsedSeconds % 60}s · a duração varia conforme a geração.` : 'Aguarde — atualizando automaticamente na tela…'}
                </p>
              </div>
            </div>
          </div>,
          document.body,
        );
      })()}
    </div>
  );
}
