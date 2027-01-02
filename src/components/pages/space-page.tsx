import { CHAT_HISTORY_LIMIT } from '@/lib/chat/general-assistant';
import { BrandVideoExample } from '@/components/brand-launch/brand-video-example';
import { CreationWorkspaceWindow, RestoreCreationWorkspace, CreationWorkspaceCommand } from '@/components/space/creation-workspace-window';
import { chatCreationSurface, BrandLookupDialog, ChatRecentBrands, ChatCreationDock, ChatCreationSecondary, ChatCreationShowcase, WorkspaceCreditsMenu, type ChatCreationTool } from '@/components/space/chat-creation-controls';
import { parseSiteChatCommand, type SiteChatEditRequest } from '@/lib/templates/site-chat-edit';
import { extractSiteCatalogQuery } from '@/lib/templates/site-chat-intent';
import { brandEntryHref, brandReuseHref, brandComposerContext, clearBrandEntryResume, parseBrandEntryTool, type BrandComposerContext } from '@/lib/brand-launch/entry-intent';
import '@/styles/chat-creation-v2.css';
import { useNativeDraftBridge } from '@/lib/mobile/native-draft-bridge';

import { invokeFunction } from '@/lib/backend/invoke';
import { useServerFn } from '@tanstack/react-start';
import { TOKEN_PACKS, VIDEO_CREDIT_PACKS, type TokenPack, type VideoCreditPack } from '@/lib/billing/token-packs';
import {
  createTeamUpgradeCheckoutSession,
  createTokenCheckoutSession,
  createVideoCreditsCheckoutSession,
  verifyStripeCheckoutAndCredit,
  verifyTeamUpgradeAndActivate,
  verifyVideoCreditsCheckoutAndCredit,
} from '@/lib/billing/stripe-tokens.functions';
import { FormEvent, lazy, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ComponentProps, type MouseEvent as ReactMouseEvent, Suspense } from 'react';
import { appendConversationMessage, partitionStudioMessages, scopeWorkspaceHistory } from '@/lib/workspace-conversation';
import { archiveConversation, readConversationArchive, sameConversation, mergeConversationArchives, type ArchivedConversation } from '@/lib/chat/conversation-archive';
import { ConversationArchivePanel } from '@/components/space/conversation-archive-panel';
import { rememberProjectNote } from '@/lib/chat/project-memory.functions';
import { parseProjectMemoryCommand, isSafeProjectMemoryNote } from '@/lib/chat/project-chat-memory';
import { listCloudConversationArchive, saveCloudConversationArchive } from '@/lib/chat/cloud-conversation-archive.functions';
import { parseConversationalEdit } from '@/lib/reels/reels-commands';
import { REELS_AGENTS } from '@/lib/reels/reels-types';
import type { InfluencerWorkspaceActivity } from '@/lib/influencer-activity';
import { useSearchParams, useRouter } from '@/lib/next-compat/navigation';
import {
  AlertCircle, ArrowLeft, ArrowRight, ArrowUp, BarChart3, BookOpen, Check, CheckCircle2, ChevronDown, ChevronRight,
  BriefcaseBusiness, Clapperboard, Clock, Coins, Compass, Copy,
  CreditCard, FileSignature, FileText, Film, Flame, Gift, Home, Images, LayoutGrid, LifeBuoy, Link2, LoaderCircle, Lock,
  Mail, Megaphone, MessageSquare, Mic, MicOff, Plug, Paperclip, PawPrint, Plus, RefreshCw, Scale, Search, Settings, ShieldCheck,
  Aperture, TrendingUp, UserRound, X, Zap,
} from 'lucide-react';
import {
  IconContactSheet,
  IconFrame,
  IconGridCanvas,
  IconIdentityMark,
  IconPetMark,
} from '@/components/studio/studio-icons';
import { BrandMarkIcon } from '@/components/brand-launch/brand-mark-icon';
import { supabase } from '@/lib/supabase';
import { useAuthGuard } from '@/lib/auth-guard';
import { productSquads, type TeamTemplate } from '@/lib/product-squads-data';
import { buildCustomTeamTemplate, type CustomSquadRow } from '@/lib/custom-squads';
import { needs, getNeedById, FREE_TEXT_EXAMPLE, DISAMBIGUATION_OPTIONS, type NeedConfig } from '@/lib/need-config';
import { integrations, recentActivity, paymentIntegrations, type Integration } from '@/lib/workspace-data';
import { cn } from '@/lib/utils';
import { formatTokensCompact, tokensToWordsFull, TOKEN_TOOLTIP } from '@/lib/token-display';
import { AppShell } from '@/components/app-shell';
import { OPEN_CREATE_MENU_EVENT, SITE_WORKSPACE_HREF } from '@/lib/space/workspace-navigation';
import { QuickAccountModal } from '@/components/auth/quick-account-modal';
import { BriefingWorkspace } from '@/components/space/briefing-workspace';
import { ChatWorkspace } from '@/components/space/chat-workspace';
import { PreviewWorkspace } from '@/components/space/preview-workspace';
import { AgentLivePanel, type LiveRun, type LiveTask } from '@/components/space/agent-live-panel';
import { WhatsAppConnectionPanel } from '@/components/space/whatsapp-connection-panel';
import { Button } from '@/components/ui/button';
import { AgentWorkspaceLayout } from '@/components/shared/agent-workspace-layout';
import { ClauthorGuideOrb } from '@/components/space/clauthor-guide-orb';
import { PostAlbumOfferModal } from '@/components/space/post-album-offer-modal';
import {
  buildCloudContinuityPayload,
  hydrateOnboardingFromCloud,
  loadOnboardingSession,
  shouldAutoStartGuidedTour,
  syncUnifiedConversation,
  syncChatBrandSelection,
  startNewUnifiedConversation,
  type OnboardingEntrySource,
} from '@/lib/onboarding/unified-session';
import { GLOBAL_PLANS } from '@/lib/billing/pricing-catalog';
import { ensureUserProfile } from '@/lib/account/ensure-profile.functions';
import { CreativesLibraryPanel } from '@/components/space/creatives-library-panel';
import { QuickBrandOnboarding } from '@/components/space/quick-brand-onboarding';
import { VideoProgressPanel } from '@/components/landing/influencer-video-progress';
import { SEASONAL_STUDIO_AGENTS, type StudioWorkspaceActivity } from '@/lib/studio/format-export';
import { AD_STUDIO_AGENTS } from '@/lib/ad-studio/types';
import { SolutionsCatalog, prepareSolutionDraft } from '@/components/space/solutions-catalog';
import { ClauthorLivingOrb } from '@/components/space/animated-agent-icon';
import { ChatMessageBody } from '@/components/space/chat-message-renderer';
import { TeamsDirectoryView } from '@/components/space/teams-directory-view';
import { chatModuleVisibility, isOpenBrandChatIntent, moduleVisible, teamModuleVisible, type ModuleVisibility } from '@/lib/space/module-visibility';
import { useModuleVisibility } from '@/lib/space/use-module-visibility';
import { teamDirectoryHref, type DirectoryAgent } from '@/lib/space/team-directory-links';
import {
  HistoryRunsView,
  mergeHistoryRuns,
  type AgentRunRow,
  type HistoryRun,
  type SquadRunRow,
} from '@/components/space/history-runs-view';
import {
  buildChatTeamCatalog,
  buildTeamArrivalMessage,
  CHAT_TEAM_AD_ID,
  CHAT_TEAM_GENERAL_ID,
  CHAT_TEAM_PET_ALBUM_ID,
  detectAdvertisingIntent,
  detectInfluencerIntent,
  detectPetAlbumIntent,
  detectReelsStudioIntent,
  detectStudioAlbumIntent,
} from '@/lib/chat/chat-teams';
import {
  BUILTIN_STUDIO_ALBUMS,
  NATAL_ALBUM_ID,
  PET_ALBUM_ID,
  filterPublishedAlbums,
  type StudioAlbum,
} from '@/lib/studio/albums-catalog';
import { scopeStudioAlbums, isChristmasText, isChristmasScene, pickScopedStudioAlbum } from '@/lib/studio/studio-surface';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import {
  clearSharedAlbumSelection,
  loadSharedAlbumSelection,
  removeSharedAlbumScene,
  subscribeSharedAlbumSelection,
  toggleSharedAlbumScene,
  type SharedAlbumSelectionState,
} from '@/lib/studio/album-selection-store';
import { GoogleMcpPanel } from '@/components/connectors/google-mcp-panel';
import { ComposioPanel } from '@/components/connectors/composio-panel';
import { DirectMcpPanel } from '@/components/connectors/direct-mcp-panel';
import { ConnectorHubPanel } from '@/components/connectors/connector-hub-panel';
import { resolveLookupFollowUp, isLookupIntent, detectBrandChatActions, isContextualEdit, hasBrandContext, detectChatApp, isPriceQuestion, isProjectHistoryCommand, isCancelCommand, type ChatApp, type PendingLookup, type LookupKind } from '@/lib/chat/universal-intent';
import { runStandaloneBrandLookup } from '@/lib/chat/brand-lookup.functions';
import { runGeneralChatAssistant } from '@/lib/chat/general-assistant.functions';
import { extractAttachmentText } from '@/lib/chat/attachment-extract';
import { suggestChatActions, type ChatActionTarget } from '@/lib/chat/chat-action-suggestions';
import { evaluateUserCreditStatus } from '@/lib/alerts/credit-alerts';
import { listBrandProjectsFn } from '@/lib/brand-launch/brand-launch.functions';
import { startAdaptivePoll } from '@/lib/utils/adaptive-poll';
import { getWorkspaceAccess } from '@/lib/auth/tester-access.functions';
import type { WorkspaceCapabilities } from '@/lib/auth/tester-access.server';

const SeasonalStudioPanel = lazy(() =>
  import('@/components/studio/seasonal-studio-panel').then((m) => ({ default: m.SeasonalStudioPanel }))
);
const CreativePostStudio = lazy(() =>
  import('@/components/studio/creative-post-studio').then((m) => ({ default: m.CreativePostStudio }))
);
const InfluencerWizard = lazy(() =>
  import('@/components/landing/influencer-wizard').then((m) => ({ default: m.InfluencerWizard }))
);
const ActivityDashboard = lazy(() =>
  import('@/components/space/activity-dashboard').then((m) => ({ default: m.ActivityDashboard }))
);
const ReelsStudio = lazy(() =>
  import('@/components/space/reels-studio').then((m) => ({ default: m.ReelsStudio }))
);
const AccountCenter = lazy(() =>
  import('@/components/space/account-center').then((m) => ({ default: m.AccountCenter }))
);
const AdVideoStudio = lazy(() =>
  import('@/components/space/ad-video-studio').then((m) => ({ default: m.AdVideoStudio }))
);
const KnowledgeLibraryPanel = lazy(() =>
  import('@/components/space/knowledge-library-panel').then((m) => ({ default: m.KnowledgeLibraryPanel }))
);
const ProposalsWorkspace = lazy(() =>
  import('@/components/proposals/proposals-workspace').then((m) => ({ default: m.ProposalsWorkspace }))
);

const BrandLaunchWorkspace = lazy(() =>
  import('@/components/brand-launch/brand-launch-chat-flow').then((m) => ({ default: m.BrandLaunchChatFlow }))
);

const ChatSiteGallery = lazy(() =>
  import('@/components/templates/imported-site-gallery').then((m) => ({ default: m.ImportedSiteGallery }))
);

const BusinessSuiteChatFlow = lazy(() =>
  import('@/components/ecosystem/business-suite-chat-flow').then((m) => ({ default: m.BusinessSuiteChatFlow }))
);

type View =
  | 'home'
  | 'brand-launch'
  | 'site-studio'
  | 'crm-erp'
  | 'propostas'
  | 'ad-video'
  | 'library'
  | 'studio'
  | 'creatives'
  | 'influencer'
  | 'reels'
  | 'briefing'
  | 'preview'
  | 'execution'
  | 'explore'
  | 'integrations'
  | 'account'
  | 'agents'
  | 'solutions'
  | 'history'
  | 'activity';

type UserIntegration = { provider: string; status: 'connected' | 'disconnected' | 'error'; display_name: string | null };
type Profile = {
  full_name: string; company_name: string; company_segment: string; company_size: string;
  role: 'member' | 'admin'; plan: string; tokens_used: number; tokens_limit: number; tokens_reserved?: number; credits: number;
};
type Run = HistoryRun;
type TeamStepResult = { agentSlug: string; agentName: string; output: string; tokensUsed: number; status: string };
type RunTeamResponse = {
  executionId?: string; squadId?: string; squadName?: string; status?: string;
  plan?: { summary: string; taskCount: number };
  steps?: TeamStepResult[]; finalOutput?: string; error?: string;
  totalTokensUsed?: number;
  scopeNotice?: string; limitationsNotice?: string;
  reviewRules?: string[]; approvalRequiredFor?: string[];
  knowledgeSources?: Array<{ documentTitle: string; sectionLabel: string; snippet: string; relevanceScore: number; updatedAt: string }>;
};
type TeamSetting = { squad_id: string; is_active: boolean };
type TeamSubscription = { squad_id: string; status: string };

const PLAN_LABEL: Record<string, string> = { essential: 'Essencial', scale: 'Escala', enterprise: 'Enterprise' };

const VIEWS: View[] = [
  'home',
  'brand-launch',
  'site-studio',
  'crm-erp',
  'propostas',
  'ad-video',
  'library',
  'studio',
  'creatives',
  'influencer',
  'reels',
  'briefing',
  'preview',
  'execution',
  'explore',
  'integrations',
  'account',
  'agents',
  'solutions',
  'history',
  'activity',
];
const CONVERSATION_VIEWS: View[] = ['home', 'solutions', 'ad-video', 'studio', 'creatives', 'influencer', 'reels', 'brand-launch', 'site-studio', 'crm-erp'];
const readView = (raw: string | null, legacyDetails = false): View => {
  if (raw === 'explore' || (raw === 'agents' && !legacyDetails)) return 'solutions';
  return VIEWS.includes(raw as View) ? (raw as View) : 'home';
};

type AgentCategory = 'all' | 'active' | 'creative' | 'marketing' | 'legal';

const CREATIVE_TEAM_IDS = new Set([
  'squad-seasonal-studio', 'squad-influencer-ia', 'squad-reels-ia', 'squad-videos',
  'squad-videos-virais', 'squad-product-film', 'squad-podcast-clips', 'squad-clone-ugc',
  'squad-trend-remixer', 'squad-whatsapp-video', 'squad-carrossel-viral', 'squad-hooks-3s',
]);

const LEGAL_TEAM_IDS = new Set(['squad-juridico', 'squad-reputacao', 'squad-cfo-lucro']);

function getTeamCategory(teamId: string): Exclude<AgentCategory, 'all' | 'active'> {
  if (CREATIVE_TEAM_IDS.has(teamId)) return 'creative';
  if (LEGAL_TEAM_IDS.has(teamId)) return 'legal';
  return 'marketing';
}

const integrationIcons: Record<string, typeof Mail> = {
  whatsapp: MessageSquare, gmail: Mail, crm: LayoutGrid, pipedrive: LayoutGrid,
  facebook: MessageSquare, asaas: Zap, notion: FileText, sheets: LayoutGrid,
  instagram: MessageSquare, outlook: Mail, slack: MessageSquare,
};

const PHASE_TEXT: Record<string, string> = {
  preparing: 'Preparando seu pedido',
  error: 'Não foi possível concluir',
  awaiting_approval: 'Aguardando sua aprovação',
  done: 'Resultado pronto',
};

const currentTime = () => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date());

function formatRelative(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `${diffMin}min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `${diffD}d`;
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(d);
}

function composeMessage(need: NeedConfig, values: Record<string, string>, routedText?: string): string {
  const parts: string[] = [];
  if (routedText && routedText.trim()) parts.push(`Solicitação: ${routedText.trim()}`);
  for (const field of need.briefingFields) {
    const val = values[field.key];
    if (val && val.trim()) parts.push(`${field.label}\n${val.trim()}`);
  }
  return parts.join('\n\n');
}

function SpaceContent({ visibility: configuredVisibility }: { visibility: ModuleVisibility }) {
  // Brand is available in chat without changing the public seasonal campaign or exposing paused modules.
  const visibility = useMemo(() => chatModuleVisibility(configuredVisibility), [configuredVisibility]);
  const searchParams = useSearchParams();
  const router = useRouter();
  const auth = useAuthGuard('optional');
  const [quickAuthOpen, setQuickAuthOpen] = useState(false);
  const [brandLookupOpen, setBrandLookupOpen] = useState(false);
  const resumeLookupAfterAuth = useRef(false);
  const lookupRequestLock = useRef(false);
  const [pendingBrandBrief, setPendingBrandBrief] = useState<{ name: string; segment: string; purpose: string } | null>(null);
  useEffect(() => {
    // The authenticated, owner-keyed workspace initializes from this in-memory visitor brief.
    if (auth.state === 'authenticated') setPendingBrandBrief(null);
  }, [auth.state]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [teamSettings, setTeamSettings] = useState<TeamSetting[]>([]);
  const [teamSubs, setTeamSubs] = useState<TeamSubscription[]>([]);
  const [customTeams, setCustomTeams] = useState<TeamTemplate[]>([]);
  const [directoryAgents, setDirectoryAgents] = useState<DirectoryAgent[]>([]);
  const [directoryError, setDirectoryError] = useState('');
  const [requestedViewState, setViewState] = useState<View>(() => readView(searchParams.get('view'), Boolean(searchParams.get('team') || searchParams.get('agent'))));
  const view: View = moduleVisible(visibility, requestedViewState) ? requestedViewState : 'home';
  const isVisible = (target: string) => moduleVisible(visibility, target);
  const commercialChat = view === 'ad-video' && searchParams.get('tool') === 'commercial';
  const creationWindowActive = commercialChat || view === 'site-studio' || view === 'brand-launch' || view === 'influencer';
  const [creationWindowMinimized, setCreationWindowMinimized] = useState(false);
  const [windowCommandAfter, setWindowCommandAfter] = useState<number | null>(null);
  const [siteWindowReply, setSiteWindowReply] = useState<string>();
  // The URL remains the durable tool identity; minimizing is only visual.
  const creationRouteTool = searchParams.get('tool');
  useEffect(() => {
    setCreationWindowMinimized(false);
    setWindowCommandAfter(null);
    setSiteWindowReply(undefined);
  }, [view, creationRouteTool, auth.userId]);
  const readArea = (raw: string | null): 'all' | 'videos' | 'criacao' | 'financas' => {
    if (raw === 'videos' || raw === 'criacao' || raw === 'financas') return raw;
    return 'all';
  };
  const [templateArea, setTemplateArea] = useState<'all' | 'videos' | 'criacao' | 'financas'>(() => readArea(searchParams.get('area')));
  const [segmentModalOpen, setSegmentModalOpen] = useState(false);
  const [activeNiche, setActiveNiche] = useState<string>(() => {
    try {
      return localStorage.getItem('clauthor_default_niche_v1') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpenQuickAuth = (ev: Event) => {
      ev.preventDefault();
      setQuickAuthOpen(true);
    };
    window.addEventListener('clauthor:open-quick-auth', onOpenQuickAuth);
    return () => window.removeEventListener('clauthor:open-quick-auth', onOpenQuickAuth);
  }, []);

  const setView = (v: View) => {
    if (!isVisible(v)) { setError('Esta funcionalidade não está disponível no momento.'); return; }
    if (auth.state === 'unauthenticated' && (v === 'account' || v === 'activity' || v === 'history' || v === 'propostas')) {
      setQuickAuthOpen(true);
      return;
    }
    setViewState(v);
    router.replace(`/space?view=${v}`);
  };
  const openSiteStudio = (query?: string) => {
    if (!isVisible('site-studio')) { setError('Esta funcionalidade não está disponível no momento.'); return; }
    setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
    setAdTeamActivatedNotice(false);
    setCreationWindowMinimized(false);
    if (query !== undefined) setSiteSearchRequest(current => ({ id: (current?.id ?? 0) + 1, query }));
    router.replace(SITE_WORKSPACE_HREF);
  };
  const openBrandTool = (tool: 'complete' | 'posts' | 'website' | 'logo' | 'mockups') => {
    if (!isVisible('brand-launch')) return;
    if (tool === 'website') { openSiteStudio(); return; }
    // The explicit "Crie sua marca completa" action starts a new brand.
    // Reload and the project history remain the resume paths.
    if (tool === 'complete') {
      clearBrandEntryResume(auth.userId ?? undefined, 'complete');
      setPendingBrandBrief(null);
    }
    // Navigate with both view and tool together. Opening optimistically first
    // briefly mounts the complete-brand flow with the previous URL.
    setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
    setAdTeamActivatedNotice(false);
    setBrandLaunchPrompt(current => ({ id: current.id, text: '' }));
    setCreationWindowMinimized(false);
    router.replace(brandEntryHref(tool));
  };
  // This secondary action lives inside the creation window, not in the
  // welcome cards. The original Site and Influencer launchers remain unchanged.
  const openSavedBrandForTool = (tool: 'complete' | 'website' | 'influencer' | 'commercial' | 'posts' | 'logo' | 'mockups', scopedHref?: string) => {
    if (!isVisible('brand-launch') || auth.state !== 'authenticated') return;
    setPendingBrandBrief(null);
    setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
    setAdTeamActivatedNotice(false);
    setBrandLaunchPrompt(current => ({ id: current.id, text: '' }));
    setCreationWindowMinimized(false);
    router.replace(scopedHref ?? brandEntryHref(tool) + '&pick=brand');
  };
  useEffect(() => {
    const requestedView = readView(searchParams.get('view'), Boolean(searchParams.get('team') || searchParams.get('agent')));
    if (!moduleVisible(visibility, requestedView)) {
      setViewState('home');
      router.replace('/space?view=home');
      return;
    }
    if (auth.state === 'unauthenticated' && (requestedView === 'account' || requestedView === 'activity' || requestedView === 'history' || requestedView === 'propostas')) {
      setQuickAuthOpen(true);
      setViewState('home');
      return;
    }
    setViewState(requestedView);
    setTemplateArea(readArea(searchParams.get('area')));
  }, [searchParams, auth.state, visibility, router]);
  const [selectedNeed, setSelectedNeed] = useState<NeedConfig | null>(null);
  const [briefingValues, setBriefingValues] = useState<Record<string, string>>({});
  const [routedText, setRoutedText] = useState('');
  const [routedTeamId, setRoutedTeamId] = useState('');
  const [freeText, setFreeText] = useState('');
  const solutionTriggerRef = useRef<HTMLButtonElement>(null);
  const solutionSelectionRef = useRef<'prompt' | 'tool' | null>(null);
  const [routing, setRouting] = useState(false);
  const [disambiguation, setDisambiguation] = useState<{ reason: string; suggestedTeamId?: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [executionResult, setExecutionResult] = useState<RunTeamResponse | null>(null);
  const [executionError, setExecutionError] = useState('');
  const [executionNotice, setExecutionNotice] = useState<{ scope: string; limitations: string } | null>(null);
  const [pendingApproval, setPendingApproval] = useState<string | null>(null);
  const approvalLock = useRef(false);
  const [approvalText, setApprovalText] = useState('');
  const [approvalHint, setApprovalHint] = useState('');
  useEffect(() => { setApprovalText(''); setApprovalHint(''); }, [pendingApproval]);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [composedBriefing, setComposedBriefing] = useState('');
  const [hiringTeam, setHiringTeam] = useState<TeamTemplate | null>(null);
  const [hiring, setHiring] = useState(false);
  const [showSupport, setShowSupport] = useState(false);
  const [ticketForm, setTicketForm] = useState({ subject: '', message: '' });
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [integrationState, setIntegrationState] = useState<Record<string, 'connected' | 'disconnected'>>(
    Object.fromEntries(integrations.map((i) => [i.id, 'disconnected']))
  );
  const [connectingIntegration, setConnectingIntegration] = useState<Integration | null>(null);
  const [showWhatsappConnection, setShowWhatsappConnection] = useState(false);
  const [agentSearch, setAgentSearch] = useState('');
  const [agentCategory, setAgentCategory] = useState<AgentCategory>('all');
  const [historySearch, setHistorySearch] = useState('');
  const historyTab = searchParams.get('tab') === 'creatives' ? 'creatives' : 'conversations';
  const setHistoryTab = (next: 'conversations' | 'creatives') => router.replace(next === 'creatives' ? '/space?view=history&tab=creatives' : '/space?view=history');
  const [liveExecutionId, setLiveExecutionId] = useState<string | null>(null);
  const [executionSince, setExecutionSince] = useState<{ teamId: string; since: string } | null>(null);
  const [liveTasks, setLiveTasks] = useState<Array<{ agent_name: string; status: string; description: string; output_data: string | null }>>([]);
  const [copiedResult, setCopiedResult] = useState(false);
  const [homeDragOver, setHomeDragOver] = useState(false);
  const [homeAttachments, setHomeAttachments] = useState<Array<{ name: string; path: string; size: number; preview?: string; kind?: 'image' | 'video' | 'file'; extractedText?: string }>>([]);
  const [homeUploading, setHomeUploading] = useState(false);
  const homeUploadLock = useRef(false);
  const [homeUploadError, setHomeUploadError] = useState('');
  const [hiringError, setHiringError] = useState('');
  const [softCreditAlertDismissed, setSoftCreditAlertDismissed] = useState(false);
  const [supportError, setSupportError] = useState('');
  const [ticketSuccess, setTicketSuccess] = useState(false);
  const [buyingPackId, setBuyingPackId] = useState<string | null>(null);
  const [buyingCreditPackId, setBuyingCreditPackId] = useState<string | null>(null);
  const [checkoutFeedback, setCheckoutFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [accountInitialTab, setAccountInitialTab] = useState<'overview' | 'tokens' | 'subscription' | 'billing' | 'usage'>('overview');
  const startTokenCheckout = useServerFn(createTokenCheckoutSession);
  const verifyTokenCheckout = useServerFn(verifyStripeCheckoutAndCredit);
  const startVideoCreditsCheckout = useServerFn(createVideoCreditsCheckoutSession);
  const verifyVideoCreditsCheckout = useServerFn(verifyVideoCreditsCheckoutAndCredit);
  const startTeamCheckout = useServerFn(createTeamUpgradeCheckoutSession);
  const verifyTeamCheckout = useServerFn(verifyTeamUpgradeAndActivate);
  const [upgradingTeam, setUpgradingTeam] = useState(false);
  const [onboardingSession, setOnboardingSession] = useState(() => loadOnboardingSession());
  const urlFromParam = searchParams.get('from');
  const entrySource: OnboardingEntrySource | null =
    urlFromParam === 'album' || urlFromParam === 'site'
      ? urlFromParam
      : onboardingSession.entrySource;
  const restoredAlbumDraft = onboardingSession.albumDraft;
  useEffect(() => {
    if (auth.state !== 'authenticated' || !moduleVisible(visibility, 'studio')) return;
    const draft = loadOnboardingSession().albumDraft;
    if (!draft?.albumId || !draft.uploadedImageDataUrl) return;
    const requested = searchParams.get('view');
    if (requested && requested !== 'studio') return;
    if (searchParams.get('album') || searchParams.get('mcp_composio') === '1' || searchParams.get('mcp_direct') === 'github') return;
    setViewState('studio');
    router.replace(`/space?view=studio&album=${encodeURIComponent(draft.albumId)}&autogen=1${draft.albumId === PET_ALBUM_ID ? '&colecao=natal' : ''}`);
  }, [auth.state, searchParams, visibility, router, onboardingSession]);
  const preservedPlanId = searchParams.get('plan') || onboardingSession.selectedPlan?.planId || null;
  const preservedPlanBilling =
    searchParams.get('billing') === 'monthly' || searchParams.get('billing') === 'annual'
      ? searchParams.get('billing')
      : onboardingSession.selectedPlan?.billing ?? 'annual';
  const [postAlbumOfferOpen, setPostAlbumOfferOpen] = useState(false);
  const [albumCheckoutContext, setAlbumCheckoutContext] = useState<{ albumId: string; sessionId: string; title: string } | null>(null);
  const [conversationMessages, setConversationMessages] = useState<Array<{ id: string; role: 'user' | 'assistant'; text: string }>>(
    () => auth.userId && onboardingSession.conversationOwnerId === auth.userId ? onboardingSession.conversation : [],
  );
  const [scopedInfluencerActivity, setScopedInfluencerActivity] = useState<{owner: string | null | undefined; activity: InfluencerWorkspaceActivity} | null>(null);
  const influencerActivity: InfluencerWorkspaceActivity = scopedInfluencerActivity?.owner === auth.userId && scopedInfluencerActivity
    ? scopedInfluencerActivity.activity : { state: 'idle', activeStep: 0, request: '' };
  const setInfluencerActivity = useCallback((activity: InfluencerWorkspaceActivity) => {
    setScopedInfluencerActivity({ owner: auth.userId, activity });
  }, [auth.userId]);
  const [influencerStep, setInfluencerStep] = useState(0);
  const [reelsActivity, setReelsActivity] = useState({ state: 'idle' as 'idle' | 'working' | 'done', activeStep: 0, request: '' });
  const [reelsRequest, setReelsRequest] = useState({ id: 0, text: '' });
  const [reelsCommand, setReelsCommand] = useState({ id: 0, text: '' });
  const [studioActivity, setStudioActivity] = useState<StudioWorkspaceActivity>({ state: 'idle', activeStep: 0, request: '' });
  const [studioCommand, setStudioCommand] = useState({ id: 0, text: '' });
  const [siteSearchRequest, setSiteSearchRequest] = useState<{ id: number; query: string } | null>(null);
  const [siteEditRequest, setSiteEditRequest] = useState<SiteChatEditRequest | null>(null);
  const siteEditSequence = useRef(0);
  const [siteComposerName, setSiteComposerName] = useState('');
  const onSiteSelected=useCallback((name:string)=>{setSiteComposerName(name);setSiteWindowReply(undefined);},[]);
  const previousSiteOwner=useRef(auth.userId);
  useEffect(()=>{
    if(previousSiteOwner.current!==auth.userId&&previousSiteOwner.current) setSiteSearchRequest(null);
    previousSiteOwner.current=auth.userId;
  },[auth.userId]);
  useEffect(() => {
    siteEditSequence.current++;
    setSiteEditRequest(null); setSiteComposerName(''); setSiteWindowReply(undefined);
  }, [view, auth.userId]);
  const [brandContext, setBrandContext] = useState<BrandComposerContext | null>(null);
  const [continuityHydratedFor, setContinuityHydratedFor] = useState<string | null>(null);
  type ChatBusiness = { projectId: string; runId: string; name: string };
  const listChatBusinesses = useServerFn(listBrandProjectsFn);
  const rememberNote = useServerFn(rememberProjectNote);
  const [businessOptions, setBusinessOptions] = useState<{ owner: string; items: ChatBusiness[] } | null>(null);
  const [selectedBusiness, setSelectedBusiness] = useState<{ owner: string; business: ChatBusiness | null; boundary: string | null } | null>(null);
  const activeBusiness = selectedBusiness?.owner === auth.userId ? selectedBusiness?.business ?? null : null;
  const currentChatOwner = useRef(auth.userId);
  currentChatOwner.current = auth.userId;
  const messageRef = useRef(conversationMessages);
  messageRef.current = conversationMessages;
  const [studioBoundary, setStudioBoundary] = useState<string | null>(null);
  const selectBusiness = useCallback((business: ChatBusiness | null) => {
    if (!auth.userId) return;
    setSelectedBusiness(current => current?.owner === auth.userId && current.business?.projectId === business?.projectId
      ? current : { owner: auth.userId!, business, boundary: messageRef.current.at(-1)?.id ?? null });
  }, [auth.userId]);
  useEffect(() => {
    if (view !== 'home' || !auth.userId || continuityHydratedFor !== auth.userId) return;
    let active = true;
    const owner = auth.userId;
    void listChatBusinesses().then(result => {
      if (!active) return;
      const items = result.items.flatMap(item => item.run && item.approvedName
        ? [{ projectId: item.project.id, runId: item.run.id, name: item.approvedName }] : []);
      setBusinessOptions({ owner, items });
      const saved = loadOnboardingSession();
      if (saved.conversationOwnerId !== owner) return;
      const restored = items.find(item => item.projectId === saved.conversationBrandProjectId);
      if (restored) setSelectedBusiness(current => current?.owner === owner ? current : { owner, business: restored, boundary: null });
      else if (saved.conversationBrandProjectId) setSelectedBusiness(current => current?.owner === owner ? current : {owner,business:null,boundary:messageRef.current.at(-1)?.id ?? null});
    }).catch(() => { if (active) setBusinessOptions(null); });
    return () => { active = false; };
  }, [view, auth.userId, continuityHydratedFor, listChatBusinesses]);
  const availableBusinesses = businessOptions && businessOptions.owner === auth.userId ? businessOptions.items : [];

  const [brandLaunchPrompt, setBrandLaunchPrompt] = useState<{ id: number; text: string; mode?: 'logo' | 'influencer' | 'commercial'; scopeRunId?: string }>({ id: 0, text: '' });
  useEffect(() => {
    if (view !== 'brand-launch') setBrandContext(null);
  }, [view]);
  const activeComposerContext = view === 'brand-launch'
    ? brandContext ?? brandComposerContext(parseBrandEntryTool(searchParams.get('tool')))
    : view === 'site-studio' ? { label: siteComposerName ? 'Site · '+siteComposerName : 'Site', placeholder: siteComposerName ? 'Ex.: Mude a cor para azul…' : 'Ex.: restaurante árabe, clínica, escola…' }
      : view === 'influencer' ? brandComposerContext('influencer') : null;

  const [pendingLookup, setPendingLookup] = useState<PendingLookup>(null);
  const lookupBrand = useServerFn(runStandaloneBrandLookup);
  const [crmErpPrompt, setCrmErpPrompt] = useState({ id: 0, text: '' });
  const [activeStudioAlbumId, setActiveStudioAlbumId] = useState<string | null>(
    () => searchParams.get('album') ?? restoredAlbumDraft?.albumId ?? null,
  );

  // Hydrate cross-device continuity before writing a snapshot back to the cloud.
  const localChatEdited = useRef(false);
  const listCloudArchives = useServerFn(listCloudConversationArchive);
  const saveCloudArchive = useServerFn(saveCloudConversationArchive);
  const [remoteArchives, setRemoteArchives] = useState<{ owner: string; entries: ArchivedConversation[]; status: 'loading' | 'ready' | 'error' } | null>(null);
  const syncLatestArchive = useCallback((owner: string) => {
    const entry = readConversationArchive(owner)[0];
    if (entry) void saveCloudArchive({ data: { owner, entry } }).catch(() => {
      // Keep the local copy; the history screen retries migration/sync.
    });
  }, [saveCloudArchive]);
  useEffect(() => {
    if (view !== 'history' || !auth.userId) return;
    let active = true;
    const owner = auth.userId;
    setRemoteArchives(current => ({ owner, entries: current?.owner === owner ? current.entries : [], status: 'loading' }));
    void (async () => {
      try {
        const { entries } = await listCloudArchives({ data: { owner } });
        const local = readConversationArchive(owner);
        if (active) setRemoteArchives({ owner, entries: mergeConversationArchives(entries, local), status: 'loading' });
        const pending = local.filter(entry => !entries.some(remote => remote.id === entry.id && remote.endedAt === entry.endedAt));
        for (let i = 0; i < pending.length && active; i += 3) {
          await Promise.all(pending.slice(i, i + 3).map(entry => saveCloudArchive({ data: { owner, entry } })));
        }
        if (active) setRemoteArchives({ owner, entries: mergeConversationArchives(entries, local), status: 'ready' });
      } catch {
        if (active) setRemoteArchives(current => ({ owner, entries: current?.owner === owner ? current.entries : [], status: 'error' }));
      }
    })();
    return () => { active = false; };
  }, [view, auth.userId, listCloudArchives, saveCloudArchive]);

  // Hydrate cross-device continuity from Supabase user_metadata (mobile -> desktop)
  useEffect(() => {
    setContinuityHydratedFor(null);
    setSelectedBusiness(null);
    localChatEdited.current = false;
    setConversationMessages([]);
    if (!auth.userId) return;
    const owner = auth.userId;
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      if (data.user?.id !== owner) throw new Error('Conta não confirmada');
      const merged = hydrateOnboardingFromCloud(data.user.user_metadata as Record<string, unknown>, owner);
      setOnboardingSession(merged);
      setConversationMessages(merged.conversation);
      if (merged.albumDraft?.albumId) {
        setActiveStudioAlbumId((curr) => curr ?? merged.albumDraft?.albumId ?? null);
      }
      setContinuityHydratedFor(owner);
    }).catch(() => {
      if (!active) return;
      const local = loadOnboardingSession();
      if (local.conversationOwnerId === owner) {
        setConversationMessages(local.conversation);
        setContinuityHydratedFor(owner);
      } else {
        setError('Não foi possível recuperar a conversa desta conta. Atualize a página para tentar novamente.');
      }
    });
    return () => { active = false; };
  }, [auth.userId]);

  useEffect(() => {
    setStudioBoundary(creationWindowActive && continuityHydratedFor === auth.userId ? messageRef.current.at(-1)?.id ?? null : null);
  }, [creationWindowActive, view, creationRouteTool, auth.userId, continuityHydratedFor]);

  useEffect(() => {
    if (view !== 'influencer') { setScopedInfluencerActivity(null); setInfluencerStep(0); }
  }, [view, auth.userId]);

  useEffect(() => {
    if (!auth.userId || continuityHydratedFor !== auth.userId) return;
    if (conversationMessages.length > 0) syncUnifiedConversation(conversationMessages, auth.userId);
    if (selectedBusiness?.owner === auth.userId) syncChatBrandSelection(auth.userId, selectedBusiness.business?.projectId ?? null);
    const session = loadOnboardingSession();
    // Empty initial sessions do not replace an existing cloud conversation.
    // Explicitly reset sessions must, even if the user has not sent a new message.
    if (auth.userId && continuityHydratedFor === auth.userId && (conversationMessages.length > 0 || session.conversationResetAt || session.conversationBrandProjectId !== undefined)) {
      const timer = window.setTimeout(() => {
        void supabase.auth.getSession().then(({ data }) => {
          if (data.session?.user.id !== auth.userId || loadOnboardingSession().conversationOwnerId !== auth.userId) return;
          return supabase.auth.updateUser({ data: { clauthor_continuity: buildCloudContinuityPayload() } });
        }).catch(() => {});
      }, 1200);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [conversationMessages, auth.userId, continuityHydratedFor, selectedBusiness]);
  const fetchPublishedAlbums = useServerFn(getPublishedStudioAlbums);
  const [publishedAlbums, setPublishedAlbums] = useState<StudioAlbum[]>(() =>
    filterPublishedAlbums(BUILTIN_STUDIO_ALBUMS, 'chat'),
  );
  const generalStudioAlbums = useMemo(() => scopeStudioAlbums(publishedAlbums, 'general'), [publishedAlbums]);
  const [sharedSelection, setSharedSelection] = useState<SharedAlbumSelectionState>(() =>
    loadSharedAlbumSelection(),
  );
  const [albumPickerOpen, setAlbumPickerOpen] = useState(false);
  const [albumPickerTabId, setAlbumPickerTabId] = useState<string>('all');
  const pickerTargetId = albumPickerTabId !== 'all' ? albumPickerTabId : (generalStudioAlbums.find(album => album.id === sharedSelection.albumId)?.id ?? generalStudioAlbums[0]?.id);

  useEffect(() => {
    setSharedSelection(loadSharedAlbumSelection());
    return subscribeSharedAlbumSelection((next) => setSharedSelection(next));
  }, []);
  const [commercialComposerAvailable, setCommercialComposerAvailable] = useState(false);
  const [adVideoActivity, setAdVideoActivity] = useState({ state: 'idle' as 'idle' | 'working' | 'done', activeStep: 0, request: '' });
  const [adVideoPrompt, setAdVideoPrompt] = useState<{id:number; text:string; owner:string|null|undefined}>({ id: 0, text: '', owner: auth.userId });
  const [adVideoImageBatch, setAdVideoImageBatch] = useState<{ id: number; files: File[]; owner:string|null|undefined }>({ id: 0, files: [], owner: auth.userId });
  const [adPreselect, setAdPreselect] = useState<{ productId: string | null; brandId: string | null }>({ productId: null, brandId: null });
  const fetchWorkspaceAccess = useServerFn(getWorkspaceAccess);
  const askGeneralAssistant = useServerFn(runGeneralChatAssistant);
  const [workspaceAccess, setWorkspaceAccess] = useState<WorkspaceCapabilities | null>(null);
  const [activeChatTeamId, setActiveChatTeamId] = useState<string>(() =>
    searchParams.get('team') === CHAT_TEAM_AD_ID || (searchParams.get('view') === 'ad-video' && searchParams.get('tool') !== 'commercial')
      ? CHAT_TEAM_AD_ID
      : searchParams.get('album') === PET_ALBUM_ID
        ? CHAT_TEAM_PET_ALBUM_ID
        : CHAT_TEAM_GENERAL_ID,
  );
  const [adTeamActivatedNotice, setAdTeamActivatedNotice] = useState(false);
  const [showMoreSuggestions, setShowMoreSuggestions] = useState(false);
  const conversationThreadRef = useRef<HTMLDivElement | null>(null);
  const [threadEl, setThreadEl] = useState<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const prevMsgCountRef = useRef(0);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  // Native clients may prefill this composer, never submit on the user's behalf.
  useNativeDraftBridge(freeText, setFreeText, () => Boolean(composerInputRef.current) && !routing && !sending);
  const [dictating, setDictating] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [appsOpen, setAppsOpen] = useState(() => searchParams.get('mcp_google') === '1' || searchParams.get('mcp_composio') === '1' || searchParams.get('mcp_direct') === 'github');
  const [requestedApp, setRequestedApp] = useState<ChatApp>();
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  type Recognition = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((event: { error: string }) => void) | null; onend: (() => void) | null; start(): void; stop(): void; abort(): void };
  const recognitionRef = useRef<Recognition | null>(null);
  useEffect(() => () => { recognitionRef.current?.abort(); }, []);
  const toggleDictation = (forApproval = false) => {
    if (recognitionRef.current) { recognitionRef.current.stop(); return; }
    const browser = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Speech = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Speech) { setVoiceNotice('Ditado indisponível neste navegador. Você pode continuar digitando.'); return; }
    const recognition = new Speech();
    recognition.lang = 'pt-BR';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = event => {
      const transcript = Array.from(event.results).map(result => result[0]?.transcript ?? '').join(' ').trim();
      if (transcript) {
        const setter = forApproval ? setApprovalText : setFreeText;
        setter(previous => [previous.trim(), transcript].filter(Boolean).join(' '));
      }
    };
    recognition.onerror = ({ error }) => {
      const notices: Record<string, string> = {
        'not-allowed': 'Permita o acesso ao microfone nas configurações do navegador.',
        'service-not-allowed': 'O serviço de ditado está bloqueado neste navegador.',
        'audio-capture': 'Nenhum microfone disponível. Confira o dispositivo de entrada.',
        'no-speech': 'Não detectei fala. Toque no microfone e tente novamente.',
        'network': 'O serviço de reconhecimento de voz está sem conexão. Tente novamente.',
        'language-not-supported': 'O navegador não oferece ditado em português.',
      };
      if (error !== 'aborted') setVoiceNotice(notices[error] ?? 'Não foi possível iniciar o ditado. Você pode continuar digitando.');
      if (recognitionRef.current === recognition) { recognitionRef.current = null; setDictating(false); }
    };
    recognition.onend = () => { if (recognitionRef.current === recognition) { recognitionRef.current = null; setDictating(false); } };
    setVoiceNotice('');
    try { recognitionRef.current = recognition; recognition.start(); setDictating(true); } catch { recognitionRef.current = null; setDictating(false); setVoiceNotice('Microfone indisponível.'); }
  };
  const attachThread = useCallback((el: HTMLDivElement | null) => { conversationThreadRef.current = el; setThreadEl(el); }, []);

  useEffect(() => {
    let active = true;
    void fetchPublishedAlbums({ data: { surface: 'chat' } })
      .then((res) => {
        if (active && res.ok && res.albums.length > 0) setPublishedAlbums(res.albums);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [fetchPublishedAlbums]);

  useEffect(() => {
    const thread = threadEl;
    if (!thread) return;
    const onScroll = () => {
      const distanceFromBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight;
      isNearBottomRef.current = distanceFromBottom < 120;
    };
    onScroll();
    thread.addEventListener('scroll', onScroll, { passive: true });
    return () => thread.removeEventListener('scroll', onScroll);
  }, [threadEl]);

  useEffect(() => {
    const el = composerInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [freeText]);

  useEffect(() => {
    const thread = conversationThreadRef.current;
    if (!thread) return;
    const hasNewMsg = conversationMessages.length > prevMsgCountRef.current;
    prevMsgCountRef.current = conversationMessages.length;

    if (view === 'solutions') return;
    if (view === 'home' || view === 'reels' || creationWindowActive) {
      if (hasNewMsg || isNearBottomRef.current) {
        requestAnimationFrame(() => {
          thread.scrollTo({ top: thread.scrollHeight, behavior: 'smooth' });
        });
      }
      return;
    }
    const card = thread.querySelector('.ms-conversation-card');
    if (!card) return;
    const top = card.getBoundingClientRect().top - thread.getBoundingClientRect().top + thread.scrollTop - 4;
    thread.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [conversationMessages, view, influencerStep, creationWindowActive]);

  useEffect(() => {
    const thread = threadEl;
    if (!thread || view !== 'reels' || typeof ResizeObserver === 'undefined') return;
    const stick = () => {
      if (!isNearBottomRef.current) return;
      thread.scrollTop = thread.scrollHeight;
    };
    const resize = new ResizeObserver(stick);
    Array.from(thread.children).forEach((child) => resize.observe(child));
    const mutation = new MutationObserver(() => requestAnimationFrame(stick));
    mutation.observe(thread, { childList: true, subtree: true });
    stick();
    return () => { resize.disconnect(); mutation.disconnect(); };
  }, [view, conversationMessages, threadEl]);

  const addConversationMessage = useCallback((role: 'user' | 'assistant', text: string, id?: string, brandProjectId?: string | null) => {
    localChatEdited.current = true;
    setConversationMessages((current) => appendConversationMessage(current, role, text, id, brandProjectId));
  }, []);

  const replyAdVideo = useCallback((reply: string) => {
    if (currentChatOwner.current === auth.userId) addConversationMessage('assistant', reply);
  }, [auth.userId, addConversationMessage]);
  const reportAdVideoActivity = useCallback((activity: Parameters<typeof setAdVideoActivity>[0]) => {
    if (currentChatOwner.current === auth.userId) setAdVideoActivity(activity);
  }, [auth.userId]);

  // Site replies belong to the command that opened the current editor; video
  // callbacks can still update the universal archive without hijacking its footer.
  const siteReply = useCallback((message: string) => {
    setSiteWindowReply(message);
    addConversationMessage('assistant', message);
  }, [addConversationMessage]);
  const replySiteEdit = useCallback((id: number, message: string) => {
    if (siteEditSequence.current !== id) return;
    siteEditSequence.current++; // Ignore a duplicated or late callback.
    setSiteEditRequest(current => current?.id === id ? null : current);
    siteReply(message);
  }, [siteReply]);

  useEffect(() => {
    const video = influencerActivity.video;
    if (view !== 'influencer' || !auth.userId || continuityHydratedFor !== auth.userId || !video?.generationId) return;
    if (video.state === 'completed') {
      addConversationMessage('assistant', 'Seu vídeo UGC está pronto. Retome o estúdio para conferir e baixar o MP4.', `ugc:${video.generationId}:completed`);
    } else if (video.state === 'generating') {
      addConversationMessage('assistant', 'Seu pedido UGC está em acompanhamento. O estúdio mostrará o vídeo assim que for confirmado.', `ugc:${video.generationId}:generating`);
    }
  }, [view, auth.userId, continuityHydratedFor, influencerActivity.video?.generationId, influencerActivity.video?.state, addConversationMessage]);

  const HOME_ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime', 'application/pdf', 'text/plain', 'text/csv', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];

  const handleHomeFileUpload = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0 || homeUploadLock.current || routing) return;
    const allFiles = Array.from(files);
    if (homeAttachments.length + allFiles.length > 6) {
      setHomeUploadError('Anexe até 6 arquivos por mensagem.');
      return;
    }
    homeUploadLock.current = true;
    setHomeUploading(true);
    try {
    if (view === 'ad-video') {
      const imageFiles = allFiles.filter((file) => file.type.startsWith('image/'));
      const otherFiles = allFiles.filter((file) => !file.type.startsWith('image/'));
      if (imageFiles.length > 0) {
        setAdVideoImageBatch((current) => ({ id: current.id + 1, files: imageFiles, owner: auth.userId }));
      }
      for (const file of otherFiles) await uploadHomeFile(file);
      return;
    }
    for (const file of allFiles) await uploadHomeFile(file);
    } finally {
      homeUploadLock.current = false;
      setHomeUploading(false);
      composerInputRef.current?.focus();
    }
  };

  const uploadHomeFile = async (file: File) => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    const imageMime = extension === 'png' ? 'image/png' : extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : extension === 'webp' ? 'image/webp' : '';
    if ((!file.type || file.type === 'application/octet-stream') && imageMime) file = new File([file], file.name, { type: imageMime, lastModified: file.lastModified });
    if (!HOME_ACCEPTED_TYPES.includes(file.type)) {
      setHomeUploadError('Tipo não suportado. Use imagem, vídeo, PDF, Word, Excel ou texto.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setHomeUploadError('O arquivo deve ter no máximo 10MB.');
      return;
    }
    setHomeUploadError('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        setQuickAuthOpen(true);
        return;
      }
      const userId = sessionData.session.user.id;
      const ext = (file.name.split('.').pop() || 'file').toLowerCase().replace(/[^a-z0-9]/g, '') || 'file';
      const path = `${userId}/home/${Date.now()}-${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from('squad-attachments').upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error('Não foi possível enviar o arquivo. Tente novamente.');
      const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : 'file';
      const extractedText = kind === 'file' ? await extractAttachmentText(file).catch(() => '') : '';
      setHomeAttachments((prev) => [...prev, { name: file.name, path, size: file.size, kind, preview: kind === 'file' ? undefined : URL.createObjectURL(file), extractedText: extractedText || undefined }]);
    } catch (err) {
      setHomeUploadError(err instanceof Error ? err.message : 'Erro ao enviar arquivo.');
    }
  };

  const removeHomeAttachment = async (att: { name: string; path: string; size: number; preview?: string }) => {
    if (att.preview) URL.revokeObjectURL(att.preview);
    await supabase.storage.from('squad-attachments').remove([att.path]);
    setHomeAttachments((prev) => prev.filter((a) => a.path !== att.path));
  };

  const navigate = useCallback((path: string) => { router.push(path); }, [router]);

  const hasFullAccess = Boolean(workspaceAccess?.canAccessAllTeams);
  const subscribedTeamIds = useMemo(() => {
    const ids = new Set(teamSubs.filter((s) => s.status === 'active' || s.status === 'trialing').map((s) => s.squad_id));
    if (hasFullAccess) {
      productSquads.forEach((s) => ids.add(s.id));
      customTeams.forEach((s) => ids.add(s.id));
    }
    return ids;
  }, [teamSubs, hasFullAccess, customTeams]);

  const activeTeamId = selectedNeed?.squadId || routedTeamId;
  const allTeams = useMemo(() => [...customTeams, ...productSquads], [customTeams]);
  const displayTeams = useMemo(() => allTeams.filter((team) => teamModuleVisible(visibility, team)), [allTeams, visibility]);
  const chatTeamsCatalog = useMemo(
    () => buildChatTeamCatalog(displayTeams, Boolean(workspaceAccess?.canTestDevelopmentFeatures), publishedAlbums).filter((team) => teamModuleVisible(visibility, team)),
    [displayTeams, workspaceAccess?.canTestDevelopmentFeatures, publishedAlbums, visibility],
  );
  const activeTeam = useMemo(() => allTeams.find((s) => s.id === activeTeamId) ?? null, [allTeams, activeTeamId]);

  const resetChatHome = useCallback(() => {
    if (routing || sending || homeUploading || homeUploadLock.current) {
      setError('Aguarde a ação em andamento antes de iniciar outro chat.');
      return;
    }
    // Preserve the conversation before clearing the active chat. Never archive under another account.
    if (auth.userId && conversationMessages.length && (continuityHydratedFor !== auth.userId || !archiveConversation(auth.userId, conversationMessages))) {
      setError('Não foi possível salvar esta conversa agora. Ela foi mantida; tente novamente.');
      return;
    }
    if (auth.userId && conversationMessages.length) syncLatestArchive(auth.userId);
    setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
    setAdTeamActivatedNotice(false);
    localChatEdited.current = true;
    startNewUnifiedConversation(conversationMessages);
    setConversationMessages([]);
    setSelectedBusiness(current => current ? { ...current, boundary: null } : null);
    setFreeText('');
    setHomeAttachments([]);
    setHomeUploadError('');
    setPendingLookup(null);
    setBrandLaunchPrompt(current => ({ id: current.id, text: '' }));
    setPendingBrandBrief(null);
    setSiteSearchRequest(null);
    setSiteEditRequest(null);
    setSiteComposerName('');
    setSelectedNeed(null);
    setBriefingValues({});
    setRoutedText('');
    setRoutedTeamId('');
    setDisambiguation(null);
    setError('');
    setViewState('home');
    router.replace('/space?view=home');
  }, [router, conversationMessages, auth.userId, continuityHydratedFor, routing, sending, homeUploading, syncLatestArchive, selectedBusiness, activeBusiness]);

  const resumeArchivedConversation = (entry: ArchivedConversation) => {
    if (routing || sending || homeUploading || homeUploadLock.current) {
      setError('Aguarde a ação em andamento antes de trocar de conversa.');
      return;
    }
    if (!auth.userId || continuityHydratedFor !== auth.userId) {
      setError('O histórico está carregando. Tente novamente em instantes.');
      return;
    }
    if (!sameConversation(conversationMessages, entry.messages) && !archiveConversation(auth.userId, conversationMessages)) {
      setError('Não foi possível salvar a conversa atual. Tente novamente.');
      return;
    }
    if (conversationMessages.length && !sameConversation(conversationMessages, entry.messages)) syncLatestArchive(auth.userId);
    const lastProjectId = entry.messages.some(message => message.brandProjectId !== undefined)
      ? entry.messages.slice().reverse().find(message => message.role === 'user' && message.brandProjectId !== undefined)?.brandProjectId
      : entry.brandProjectId;
    const restored = availableBusinesses.find(item => item.projectId === lastProjectId);
    // A project ID from history is never trusted until listBrandProjects verifies it.
    if (restored) selectBusiness(restored);
    else {
      setSelectedBusiness(null);
      syncChatBrandSelection(auth.userId, lastProjectId ?? null);
    }
    localChatEdited.current = true;
    startNewUnifiedConversation(conversationMessages);
    syncUnifiedConversation(entry.messages, auth.userId);
    setConversationMessages(entry.messages);
    setPendingLookup(null);
    setBrandLaunchPrompt(current => ({ id: current.id, text: '' }));
    setPendingBrandBrief(null);
    setFreeText('');
    setHomeAttachments([]);
    setHomeUploadError('');
    setError('');
    setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
    setAdTeamActivatedNotice(false);
    setView('home');
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onReset = () => resetChatHome();
    window.addEventListener('clauthor:reset-chat-home', onReset);
    return () => window.removeEventListener('clauthor:reset-chat-home', onReset);
  }, [resetChatHome]);

  useEffect(() => {
    const teamParam = searchParams.get('team');
    const albumParam = searchParams.get('album');
    const viewParam = searchParams.get('view');
    const tabParam = searchParams.get('tab');
    // A deliberate Brand entry takes precedence over stale album/team query params.
    if (viewParam === 'brand-launch' || viewParam === 'site-studio' || (viewParam === 'ad-video' && searchParams.get('tool') === 'commercial')) {
      setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
      setAdTeamActivatedNotice(false);
    } else if (teamParam === CHAT_TEAM_AD_ID) {
      setActiveChatTeamId(CHAT_TEAM_AD_ID);
      setAdTeamActivatedNotice(true);
      setViewState('ad-video');
    } else if (albumParam) {
      const normalizedAlbumId =
        albumParam === 'album-natal' || albumParam === 'natal' ? NATAL_ALBUM_ID : albumParam;
      setActiveStudioAlbumId(normalizedAlbumId);
      setActiveChatTeamId(
        normalizedAlbumId === PET_ALBUM_ID ? CHAT_TEAM_PET_ALBUM_ID : 'squad-seasonal-studio',
      );
      setViewState('studio');
    } else if (viewParam === 'account') {
      if (tabParam === 'tokens' || tabParam === 'subscription' || tabParam === 'billing' || tabParam === 'usage' || tabParam === 'overview') {
        setAccountInitialTab(tabParam);
      }
      setViewState('account');
    } else if (viewParam === 'home' && !teamParam && !albumParam) {
      setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
      setAdTeamActivatedNotice(false);
    }
  }, [searchParams]);

  const executionPhase = sending ? 'preparing' : executionError ? 'error' : pendingApproval ? 'awaiting_approval' : executionResult ? 'done' : 'preparing';

  const loadWorkspace = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      setCustomTeams([]);
      setDirectoryAgents([]);
      setDirectoryError('');
      setTeamSubs([]);
      setTeamSettings([]);
      setProfile({
        full_name: 'Visitante',
        company_name: 'Meu Espaço Clauthor',
        company_segment: 'Outro',
        company_size: 'Só eu',
        role: 'member',
        plan: 'free',
        tokens_used: 0,
        tokens_limit: 0,
        credits: 0,
      });
      setLoading(false);
      return;
    }
    const userId = sessionData.session.user.id;
    const [profileResult, squadRunsResult, agentRunsResult, teamSettingsResult, subsResult, whatsappResult, accessResult] = await Promise.all([
      supabase.from('company_profiles').select('full_name, company_name, company_segment, company_size, role, plan, tokens_used, tokens_limit, tokens_reserved, credits').eq('id', userId).maybeSingle(),
      supabase.from('squad_runs').select('id, squad_config_id, status, created_at, request_text, final_output, error_message, total_tokens').eq('user_id', userId).order('created_at', { ascending: false }).limit(30),
      supabase.from('agent_runs').select('id, agent_slug, status, created_at, input_preview, output_text, tokens_used').eq('user_id', userId).order('created_at', { ascending: false }).limit(30),
      supabase.from('squad_settings').select('squad_id, is_active'),
      supabase.from('user_squad_subscriptions').select('squad_id, status').eq('user_id', userId),
      supabase.from('whatsapp_connections').select('status').eq('user_id', userId).maybeSingle(),
      fetchWorkspaceAccess().catch(() => null),
    ]);
    if (accessResult) setWorkspaceAccess(accessResult);
    let resolvedProfile = profileResult.data as Profile | null;
    if (!resolvedProfile && !profileResult.error) {
      try {
        const ensured = await ensureUserProfile({ data: {} });
        resolvedProfile = ensured as Profile;
      } catch {
        if (!resolvedProfile) {
          const emailPrefix =
            sessionData.session.user.email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || '';
          resolvedProfile = {
            full_name: emailPrefix,
            company_name: emailPrefix || 'Meu Espaço Clauthor',
            company_segment: 'Outro',
            company_size: 'Só eu',
            role: 'member',
            plan: 'free',
            tokens_used: 0,
            tokens_limit: 0,
            credits: 0,
          };
        }
      }
    }
    setProfile(resolvedProfile);
    setRuns(
      mergeHistoryRuns(
        (squadRunsResult.data as SquadRunRow[] | null) ?? [],
        (agentRunsResult.data as AgentRunRow[] | null) ?? [],
      ),
    );
    setTeamSettings((teamSettingsResult.data as TeamSetting[]) ?? []);
    setTeamSubs((subsResult.data as TeamSubscription[]) ?? []);
    const [customResult, catalogResult] = await Promise.all([
      supabase.from('squad_configs').select('id, name, description, objective, agents, coming_soon')
        .like('id', 'squad-custom-%').eq('is_active', true),
      supabase.from('agent_catalog').select('id, name, description, function')
        .eq('is_active', true).order('name'),
    ]);
    const { data: currentSession } = await supabase.auth.getSession();
    if (currentSession.session?.user.id !== userId) return;
    setDirectoryError(customResult.error || catalogResult.error ? 'Não foi possível sincronizar todo o catálogo. Tente atualizar.' : '');
    const catalog = (catalogResult.data as DirectoryAgent[] | null) ?? [];
    const customSquads = (customResult.data as CustomSquadRow[] | null) ?? [];
    const agentNames = new Map(catalog.map((agent) => [agent.id, agent.name]));
    setDirectoryAgents(catalog);
    setCustomTeams(customSquads.map((row) => buildCustomTeamTemplate(row, agentNames)));
    const { data: integrationData } = await supabase.from('user_integrations').select('provider, status, display_name').eq('user_id', userId);
    if (integrationData) {
      const dbState: Record<string, 'connected' | 'disconnected'> = {};
      (integrationData as UserIntegration[]).forEach((ui) => { dbState[ui.provider] = ui.status === 'connected' ? 'connected' : 'disconnected'; });
      setIntegrationState((prev) => ({ ...prev, ...dbState }));
    }
    const whatsappConnection = whatsappResult.data;
    if (!whatsappResult.error && whatsappConnection) {
      setIntegrationState((prev) => ({ ...prev, whatsapp: whatsappConnection.status === 'connected' ? 'connected' : 'disconnected' }));
    }
    setLoading(false);
  }, [fetchWorkspaceAccess]);

  useEffect(() => {
    if (auth.state === 'authenticated' || auth.state === 'unauthenticated') {
      void loadWorkspace();
    }
  }, [loadWorkspace, auth.state, auth.userId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onCreditsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ tokensLimit?: number; tokensUsed?: number; tokensReserved?: number } | undefined>).detail;
      if (detail && typeof detail.tokensLimit === 'number' && typeof detail.tokensUsed === 'number') {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                tokens_limit: detail.tokensLimit!,
                tokens_used: detail.tokensUsed!,
                tokens_reserved: detail.tokensReserved ?? prev.tokens_reserved,
              }
            : prev,
        );
      } else if (auth.state === 'authenticated') {
        void loadWorkspace();
      }
    };
    window.addEventListener('clauthor:credits-updated', onCreditsUpdated);
    return () => window.removeEventListener('clauthor:credits-updated', onCreditsUpdated);
  }, [auth.state, loadWorkspace]);

  useEffect(() => {
    if (view !== 'agents' || auth.state !== 'authenticated') return;
    const refresh = () => { void loadWorkspace(); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [view, auth.state, loadWorkspace]);

  const checkoutHandledRef = useRef('');
  useEffect(() => {
    if (auth.state !== 'authenticated') return;
    const checkout = searchParams.get('checkout');
    const sessionId = searchParams.get('session_id');
    if (checkout === 'cancel' || checkout === 'failure') {
      setCheckoutFeedback({ type: 'error', text: 'Compra cancelada ou não concluída. Nenhum valor foi cobrado.' });
      return;
    }
    if (checkout === 'pending') {
      setCheckoutFeedback({
        type: 'success',
        text: 'Pagamento recebido e em processamento. Assim que confirmar, seus créditos aparecem automaticamente.',
      });
      void loadWorkspace();
      return;
    }
    if (checkout === 'paid' && checkoutHandledRef.current !== 'mp-paid') {
      checkoutHandledRef.current = 'mp-paid';
      setCheckoutFeedback({
        type: 'success',
        text: 'Retorno do pagamento recebido. Estamos sincronizando os créditos confirmados pelo Mercado Pago.',
      });
      void loadWorkspace();
      window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
      return;
    }
    if (checkout === 'plan_success' && sessionId && checkoutHandledRef.current !== sessionId) {
      checkoutHandledRef.current = sessionId;
      setCheckoutFeedback({
        type: 'success',
        text: 'Assinatura confirmada! Seu novo plano, limite de tokens e créditos de vídeo estão sendo ativados.',
      });
      void loadWorkspace();
      return;
    }
    if (checkout === 'team_success' && sessionId && checkoutHandledRef.current !== sessionId) {
      checkoutHandledRef.current = sessionId;
      void verifyTeamCheckout({ data: { sessionId } }).then((res) => {
        if (res.ok) {
          setCheckoutFeedback({ type: 'success', text: `${res.squadName} ativado via Stripe!` });
          void loadWorkspace();
        } else {
          setCheckoutFeedback({ type: 'error', text: res.message });
        }
      });
      return;
    }
    if (checkout === 'credits_success' && sessionId && checkoutHandledRef.current !== sessionId) {
      checkoutHandledRef.current = sessionId;
      void verifyVideoCreditsCheckout({ data: { sessionId } }).then((res) => {
        if (res.ok) {
          setCheckoutFeedback({
            type: 'success',
            text: res.alreadyCredited
              ? 'Compra já confirmada e créditos de vídeo adicionados na sua conta.'
              : `Pagamento confirmado! +${res.creditsAdded} crédito(s) de vídeo adicionados ao seu saldo.`,
          });
          void loadWorkspace();
        } else {
          setCheckoutFeedback({ type: 'error', text: res.message });
        }
      });
      return;
    }
    if (checkout === 'success' && sessionId && checkoutHandledRef.current !== sessionId) {
      checkoutHandledRef.current = sessionId;
      void verifyTokenCheckout({ data: { sessionId } }).then((res) => {
        if (res.ok) {
          setCheckoutFeedback({
            type: 'success',
            text: res.alreadyCredited
              ? 'Compra já confirmada e tokens creditados na sua conta.'
              : `Pagamento confirmado! +${res.tokensAdded.toLocaleString('pt-BR')} tokens adicionados ao seu saldo.`,
          });
          void loadWorkspace();
        } else {
          setCheckoutFeedback({ type: 'error', text: res.message });
        }
      });
    }
  }, [auth.state, searchParams, verifyTokenCheckout, verifyVideoCreditsCheckout, loadWorkspace]);

  const handleBuyVideoCreditPack = async (packId: VideoCreditPack['id']) => {
    setBuyingCreditPackId(packId);
    setCheckoutFeedback(null);
    try {
      const res = await startVideoCreditsCheckout({
        data: { packId, returnOrigin: window.location.origin },
      });
      if (res.ok) {
        window.location.href = res.checkoutUrl;
        return;
      }
      setCheckoutFeedback({ type: 'error', text: res.message });
    } catch {
      setCheckoutFeedback({ type: 'error', text: 'Não foi possível iniciar o checkout de créditos no Stripe.' });
    } finally {
      setBuyingCreditPackId(null);
    }
  };

  const handleBuyTokenPack = async (packId: TokenPack['id']) => {
    setBuyingPackId(packId);
    setCheckoutFeedback(null);
    try {
      const res = await startTokenCheckout({
        data: { packId, returnOrigin: window.location.origin },
      });
      if (res.ok) {
        window.location.href = res.checkoutUrl;
        return;
      }
      setCheckoutFeedback({ type: 'error', text: res.message });
    } catch {
      setCheckoutFeedback({ type: 'error', text: 'Não foi possível iniciar o checkout no Stripe agora.' });
    } finally {
      setBuyingPackId(null);
    }
  };

  const signOut = async () => { await supabase.auth.signOut(); navigate('/'); };

  const goHome = () => {
    setView('home'); setSelectedNeed(null); setBriefingValues({}); setRoutedText(''); setRoutedTeamId('');
    setExecutionResult(null); setExecutionError(''); setExecutionNotice(null); setPendingApproval(null);
    setDisambiguation(null); setFreeText(''); setError(''); setLiveExecutionId(null); setLiveTasks([]);
  };

  useEffect(() => {
    if (!liveExecutionId) return;
    let active = true;
    const stop = startAdaptivePoll(async () => {
      const { data } = await supabase
        .from('squad_tasks')
        .select('agent_name, status, description, output_data')
        .eq('execution_id', liveExecutionId)
        .order('step_order', { ascending: true });
      if (!data || !active) return false;
      setLiveTasks(data as typeof liveTasks);
      return data.length > 0 && data.every((t) => t.status === 'completed' || t.status === 'failed');
    });
    return () => { active = false; stop(); };
  }, [liveExecutionId]);

  useEffect(() => {
    if (!sending || liveExecutionId || !executionSince) return;
    return startAdaptivePoll(async () => {
      const { data } = await supabase
        .from('squad_runs')
        .select('id')
        .eq('squad_config_id', executionSince.teamId)
        .gte('created_at', executionSince.since)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data?.id) {
        setLiveExecutionId(data.id as string);
        return true;
      }
      return false;
    });
  }, [sending, liveExecutionId, executionSince]);

  const selectNeed = (need: NeedConfig) => {
    if (!teamModuleVisible(visibility, { id: need.squadId })) { setError('Esta funcionalidade não está disponível no momento.'); return; }
    setDisambiguation(null); setError('');
    if (need.id === 'custom') {
      setSelectedNeed(need); setBriefingValues({}); setRoutedText(''); setRoutedTeamId('');
      setView('briefing'); return;
    }
    const isSubscribed = subscribedTeamIds.has(need.squadId);
    if (!isSubscribed) {
      const team = allTeams.find((s) => s.id === need.squadId);
      if (team) setHiringTeam(team);
      return;
    }
    setSelectedNeed(need); setBriefingValues({}); setRoutedText(''); setRoutedTeamId('');
    setView('briefing');
  };

  // Opening a creation window is navigation, not a chat message.
  // Keep the original welcome screen and any existing real conversation intact.
  const openInfluencerInChat = () => {
    if (!isVisible('influencer')) { setError('Esta funcionalidade não está disponível no momento.'); return; }
    setCreationWindowMinimized(false);
    if (view === 'influencer') return;
    setActiveChatTeamId('squad-influencer-ia');
    setAdTeamActivatedNotice(false);
    setInfluencerStep(0);
    setInfluencerActivity({ state: 'idle', activeStep: 0, request: '' });
    setView('influencer');
  };

  const executeLookupReport = async (kind: LookupKind, target: string, domainTarget?: string) => {
    if (lookupRequestLock.current) return;
    lookupRequestLock.current = true;
    setPendingLookup(null);
    setRouting(true);
    try {
      const result = await lookupBrand({ data: { kind, target, domainTarget } });
      addConversationMessage('assistant', result.reply);
    } catch {
      addConversationMessage('assistant', 'Não consegui concluir a consulta agora. Tente novamente em instantes.');
    } finally {
      lookupRequestLock.current = false;
      setRouting(false);
    }
  };
  const submitBrandLookup = (name: string) => {
    const target = name.trim();
    if (!isVisible('brand-launch') || routing || lookupRequestLock.current || target.length < 2 || target.length > 60) return;
    if (auth.state !== 'authenticated') {
      resumeLookupAfterAuth.current = true;
      setBrandLookupOpen(false);
      setQuickAuthOpen(true);
      return;
    }
    setBrandLookupOpen(false);
    setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
    setAdTeamActivatedNotice(false);
    if (view !== 'home') setView('home');
    addConversationMessage('user', 'Consultar domínio e INPI para “' + target + '”.');
    void executeLookupReport('both', target);
  };
  const finishQuickAuth = () => {
    setQuickAuthOpen(false);
    if (resumeLookupAfterAuth.current) {
      resumeLookupAfterAuth.current = false;
      setBrandLookupOpen(true);
    }
  };

  const routeFreeText = async (text: string) => {
    const rawTrimmed = text.trim();
    if ((!rawTrimmed && homeAttachments.length === 0) || routing || homeUploading || homeUploadLock.current) return;
    if (commercialChat && rawTrimmed && homeAttachments.length === 0) {
      setCreationWindowMinimized(false);
      if (auth.state === 'authenticated' && commercialComposerAvailable) addConversationMessage('user', rawTrimmed);
      setAdVideoPrompt(current => ({ id: current.id + 1, text: rawTrimmed, owner:auth.userId }));
      setFreeText('');
      return;
    }
    if (view === 'brand-launch' && brandLaunchPrompt.text.trim()) { addConversationMessage('assistant', 'Aguarde o comando anterior ser recebido pelo Brand Studio. Seu novo texto continua no campo de mensagem.'); return; }
    // Explicit site commands update the same browser-local draft as the public editor.
    // Only AI proposals and general chat require an authenticated session.
    if (view === 'site-studio' && homeAttachments.length === 0) {
      if (siteEditRequest) return;
      const command = parseSiteChatCommand(rawTrimmed);
      const query = siteComposerName ? null : extractSiteCatalogQuery(rawTrimmed, true);
      if(siteComposerName&&!command){
        setCreationWindowMinimized(false);
        addConversationMessage('user',rawTrimmed);setFreeText('');
        siteReply('Seu site continua aberto. Para editar, experimente “mudar cor para azul”, “traduzir para português”, “trocar imagem”, “adicionar bloco de serviços” ou “IA: melhore os títulos”. Para buscar outro modelo, clique em Modelos.');
        return;
      }
      if (command || query !== null) {
        if (command?.kind === 'ai' && auth.state !== 'authenticated') { setQuickAuthOpen(true); return; }
        setCreationWindowMinimized(false);
        addConversationMessage('user', rawTrimmed);
        setFreeText('');
        if (command) { setSiteWindowReply(undefined); setSiteEditRequest({id: ++siteEditSequence.current, command}); }
        else {
          setSiteSearchRequest(current => ({id: (current?.id ?? 0) + 1, query: query ?? ''}));
          siteReply(query ? 'Confira os modelos compatíveis e a opção de criar um site personalizado a partir da sua descrição.' : 'Todos os modelos estão disponíveis novamente.');
        }
        return;
      }
    }
    if (auth.state !== 'authenticated') {
      setQuickAuthOpen(true);
      return;
    }
    if (auth.userId && continuityHydratedFor !== auth.userId) { setError('Aguarde a recuperação da conversa desta conta. Seu texto foi mantido.'); return; }
    if (view === 'home' && auth.userId && !activeBusiness && selectedBusiness?.owner !== auth.userId && businessOptions?.owner !== auth.userId && loadOnboardingSession().conversationBrandProjectId) {
      setError('Aguarde a recuperação da marca do chat. Se não carregar, atualize a página. Seu texto foi mantido.');
      return;
    }
    if (homeAttachments.filter(a => a.kind === 'image').length > 3) { setHomeUploadError('Envie até 3 imagens por mensagem para análise visual.'); return; }
    if (homeAttachments.filter(a => a.kind === 'image').reduce((sum, a) => sum + a.size, 0) > 10 * 1024 * 1024) { setHomeUploadError('As imagens devem somar até 10 MB.'); return; }
    const submittedText =
      rawTrimmed ||
      `Analise os arquivos anexados (${homeAttachments.map((a) => a.name).join(', ')}) e me diga como posso usar ou melhorar este material.`;
    const submittedMessageId = crypto.randomUUID();
    addConversationMessage('user', rawTrimmed || `📎 ${homeAttachments.map((a) => a.name).join(', ')}`, submittedMessageId);
    setFreeText('');

    const memoryNote = homeAttachments.length === 0 && (view === 'home' || view === 'brand-launch') ? parseProjectMemoryCommand(submittedText) : null;
    if (memoryNote !== null) {
      const company = activeBusiness;
      const owner = auth.userId;
      if (!company || !owner) { addConversationMessage('assistant','Escolha a marca do chat antes de guardar uma informação. Assim ela não será misturada com outra empresa.'); return; }
      if (!isSafeProjectMemoryNote(memoryNote)) { addConversationMessage('assistant','Guarde uma informação da empresa de até 1.200 caracteres, sem senhas, tokens, documentos pessoais ou links.'); return; }
      setRouting(true);
      try {
        await rememberNote({data:{owner,projectId:company.projectId,note:memoryNote}});
        if (currentChatOwner.current !== owner) return;
        setConversationMessages(current => current.map(message => message.id === submittedMessageId ? {...message,brandProjectId:company.projectId} : message));
        addConversationMessage('assistant', 'Informação guardada na Base de Conhecimento de '+company.name+'. Você pode revisar, editar ou excluir essa nota na Biblioteca. O DNA e os materiais aprovados não foram alterados.',undefined,company.projectId);
      } catch {
        if (currentChatOwner.current === owner) { setFreeText(rawTrimmed); addConversationMessage('assistant','Não consegui confirmar o salvamento da memória. Sua mensagem foi mantida para tentar novamente.'); }
      } finally { if (currentChatOwner.current === owner) setRouting(false); }
      return;
    }

    if (homeAttachments.length === 0) {
      const app = detectChatApp(submittedText);
      if (app) {
        setPendingLookup(null);
        setRequestedApp(app);
        setAppsOpen(true);
        addConversationMessage('assistant', 'Abra a central de Apps abaixo. A conexão é individual e precisa da sua autorização; nada será enviado ou publicado automaticamente.');
        return;
      }
      if (isCancelCommand(submittedText)) {
        setPendingLookup(null);
        if (view === 'brand-launch') setBrandLaunchPrompt(current => ({ id: current.id + 1, text: submittedText }));
        else addConversationMessage('assistant', 'Pedido pendente cancelado. O que você gostaria de fazer agora?');
        return;
      }
      if (isProjectHistoryCommand(submittedText) && isVisible('brand-launch')) {
        setPendingLookup(null);
        setCreationWindowMinimized(false);
        setView('brand-launch');
        setBrandLaunchPrompt(current => ({ id: current.id + 1, text: submittedText }));
        return;
      }
      if (isPriceQuestion(submittedText) && /\b(site|website|hospedagem|brand|marca|logo|dom[ií]nio)\b/i.test(submittedText)) {
        setPendingLookup(null);
        addConversationMessage('assistant', 'A criação do site pelo editor de templates é gratuita. A hospedagem e o domínio são contratados separadamente; confira a oferta e a disponibilidade antes de pagar. Para outros materiais de marca, revise o preço mostrado na ferramenta antes de confirmar. Nenhuma criação foi iniciada.');
        return;
      }
      // The template workflow belongs to the chat. Only an explicit catalog request
      // changes its search; brand-bound website work stays in Brand Studio.
      const siteActions = detectBrandChatActions(submittedText);
      const siteQuery = extractSiteCatalogQuery(submittedText);
      if (view === 'home' && siteActions.length === 1 && siteActions[0] === 'website' && !activeBusiness && !hasBrandContext(submittedText)) {
        setPendingLookup(null);
        if (!isVisible('site-studio')) { addConversationMessage('assistant', 'Esta funcionalidade não está disponível no momento.'); return; }
        openSiteStudio(siteQuery ?? '');
        return;
      }
      if (view === 'site-studio' && siteActions.length > 0 && siteActions.every(action => action === 'website' || action === 'edit_website') && !hasBrandContext(submittedText)) {
        addConversationMessage('assistant', 'Escolha um modelo. Depois use comandos como “mude a cor para azul”, “nome: Minha marca” ou “IA: reescreva o título”. Você também pode editar visualmente e desfazer.');
        return;
      }
    }

    // Keep image attachments on the vision-capable path.
    const hasVisualAttachments = homeAttachments.some((a) => a.kind === 'image');
    const explicitWeb = resolveLookupFollowUp(submittedText, pendingLookup).kind === 'web';
    if (hasVisualAttachments) {
      setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
      setView('home');
      setPendingLookup(null);
    } else {
    const intent = resolveLookupFollowUp(submittedText, pendingLookup);
    const unavailable = () => addConversationMessage('assistant', 'Esta funcionalidade não está disponível no momento. Posso ajudar com outra opção.');
    const brandActions = detectBrandChatActions(submittedText);
    const brandCommand = isLookupIntent(intent) || brandActions.length > 0;
    const brandOutside = brandActions.some(a => a === 'new_brand' || a === 'names') ||
      (hasBrandContext(submittedText) && brandActions.length > 0) ||
      (view === 'home' && brandActions.some(a => ['website', 'edit_website', 'posts', 'monthly', 'identity', 'dna', 'brandbook', 'mockups'].includes(a))) ||
      (isLookupIntent(intent) && brandActions.length > 0);
    // Keep the active brand mounted for read-only lookups and scoped creative commands.
    if (intent.kind !== 'album' && ((view === 'brand-launch' && brandCommand) || brandOutside)) {
      if (!isVisible('brand-launch')) { unavailable(); return; }
      setPendingLookup(null);
      setActiveChatTeamId('');
      if (brandActions.length > 0) setCreationWindowMinimized(false);
      // A new-brand command is an explicit change of workspace, including
      // when the existing campaign window was minimized. Ordinary follow-ups
      // still keep the active tool and project intact.
      if (!isLookupIntent(intent) && brandActions.length === 1 && brandActions[0] === 'new_brand') {
        setCreationWindowMinimized(false);
        setPendingBrandBrief(null);
        if (view !== 'brand-launch' || searchParams.get('tool') !== 'complete') router.replace(brandEntryHref('complete'));
      } else if (view !== 'brand-launch') {
        setCreationWindowMinimized(false);
        if (brandActions.length === 1 && (brandActions[0] === 'posts' || brandActions[0] === 'monthly')) router.replace(brandEntryHref('posts'));
        else setView('brand-launch');
      }
      setBrandLaunchPrompt(current => ({ id: current.id + 1, text: submittedText, scopeRunId: view === 'home' && !brandActions.includes('new_brand') && !brandActions.includes('names') ? activeBusiness?.runId : undefined }));
      return;
    }
    if (isLookupIntent(intent)) {
      setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
      setView('home');
      if (!intent.target) {
        setPendingLookup({ kind: intent.kind, domainTarget: intent.domainTarget });
        addConversationMessage('assistant', intent.kind === 'domain' ? 'Qual domínio ou nome você deseja consultar?' : intent.kind === 'both' ? 'Qual nome de marca você deseja consultar no INPI e nos domínios?' : 'Qual nome de marca você deseja consultar no INPI?');
        return;
      }
      await executeLookupReport(intent.kind, intent.target, intent.domainTarget);
      return;
    }
    setPendingLookup(null);
    if (!explicitWeb && isOpenBrandChatIntent(submittedText)) {
      if (!isVisible('brand-launch')) { unavailable(); return; }
      setActiveChatTeamId('');
      setView('brand-launch');
      addConversationMessage('assistant', 'Brand Studio aberto. Escolha uma marca existente ou conte sua ideia para criar uma nova.');
      return;
    }
    if (!explicitWeb && (view === 'brand-launch' || (view === 'home' && activeBusiness)) && detectInfluencerIntent(submittedText)) {
      if (!isVisible('brand-launch') || !configuredVisibility.influencer) { unavailable(); return; }
      if (view !== 'brand-launch') setView('brand-launch');
      setBrandLaunchPrompt(current => ({ id: current.id + 1, text: submittedText, mode: 'influencer', scopeRunId: view === 'home' ? activeBusiness?.runId : undefined }));
      return;
    }
    if (intent.kind === 'logo') {
      if (!isVisible('brand-launch')) { unavailable(); return; }
      setActiveChatTeamId('');
      if (view !== 'brand-launch') setView('brand-launch');
      setBrandLaunchPrompt(current => ({ id: current.id + 1, text: submittedText, mode: 'logo', scopeRunId: view === 'home' ? activeBusiness?.runId : undefined }));
      return;
    }
    if (intent.kind === 'album') {
      if (!isVisible('studio')) { unavailable(); return; }
      const collection = intent.christmas ? 'christmas' : 'general';
      const eligible = scopeStudioAlbums(publishedAlbums, collection);
      const requestedAlbum = eligible.find(a => a.title.trim().length >= 4 && submittedText.toLocaleLowerCase('pt-BR').includes(a.title.toLocaleLowerCase('pt-BR')));
      const target = requestedAlbum ?? (intent.subject ? pickScopedStudioAlbum(publishedAlbums, intent.subject, collection) : intent.christmas ? eligible.find(a => a.id === NATAL_ALBUM_ID) ?? eligible[0] : undefined);
      setActiveChatTeamId('');
      if (target) {
        setActiveStudioAlbumId(target.id);
        setView('studio');
        setStudioCommand(current => ({ id: current.id + 1, text: intent.subject && target.subjectType !== intent.subject ? submittedText : '' }));
        addConversationMessage('assistant', 'Álbum ' + target.title + ' aberto. Escolha as cenas e envie sua foto.');
      } else {
        setView('home');
        setAlbumPickerTabId('all');
        setAlbumPickerOpen(true);
        addConversationMessage('assistant', eligible.length ? 'Escolha o álbum que deseja abrir.' : 'Ainda não há um álbum publicado nessa coleção. Você pode escolher outra coleção no seletor.');
      }
      return;
    }

    if (explicitWeb) { setActiveChatTeamId(CHAT_TEAM_GENERAL_ID); if (view !== 'site-studio') setView('home'); }

    // Conversational video editing directly inside active Reels Studio
    if (!explicitWeb && view === 'reels' && parseConversationalEdit(submittedText, null)) {
      setReelsCommand((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // Explicit intent to create a brand or generate brand names works from ANY view (including home or Natal studio)
    const wantsBrandOrNames =
      /\b(criar|lan[çc]ar|montar|desenvolver)\s+(uma\s+)?(nova\s+)?marca\b/i.test(submittedText) ||
      /\b(quero|preciso|me\s+d[êea]|sugir[ae]|gere?|gerar|criar|ideias?\s+de)\s+(uns\s+|alguns\s+|mais\s+|novos\s+)?nomes?\b/i.test(submittedText);

    const wantsOtherStudio =
      detectPetAlbumIntent(submittedText) ||
      detectInfluencerIntent(submittedText) ||
      detectAdvertisingIntent(submittedText) ||
      detectReelsStudioIntent(submittedText) ||
      detectStudioAlbumIntent(submittedText) ||
      /\b(abrir|ver|acessar|usar|ir\s+para)?\s*(meu\s+)?(crm|funil\s+de\s+vendas|erp|financeiro)\b/i.test(submittedText);

    // Conversational commands inside active Criar Marca (Brand Launch) — unless user explicitly asks for another module
    if (!explicitWeb && ((view === 'brand-launch' && !wantsOtherStudio && (!activeBusiness || isContextualEdit(submittedText) || activeComposerContext?.label === '15 postagens')) || wantsBrandOrNames)) {
      if (!isVisible('brand-launch')) { unavailable(); return; }
      if (view !== 'brand-launch') {
        setActiveChatTeamId('');
        setView('brand-launch');
      }
      setBrandLaunchPrompt((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // Conversational commands inside active CRM & Financeiro (in-chat)
    if (!explicitWeb && !wantsOtherStudio && view === 'crm-erp') {
      setCrmErpPrompt((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // Conversational commands inside active Time Publicitário (only when in ad-video or home with Ad Team selected)
    if (!explicitWeb && !wantsOtherStudio && (view === 'ad-video' || (view === 'home' && activeChatTeamId === CHAT_TEAM_AD_ID))) {
      if (!isVisible('ad-video')) { unavailable(); return; }
      setActiveChatTeamId(CHAT_TEAM_AD_ID);
      setAdTeamActivatedNotice(true);
      if (view !== 'ad-video') setView('ad-video');
      setAdVideoPrompt((current) => ({ id: current.id + 1, text: submittedText, owner:auth.userId }));
      return;
    }

    // Conversational commands inside active Estúdio / Álbuns (Natal / Pets)
    if (!explicitWeb && !wantsOtherStudio && view === 'studio') {
      setStudioCommand((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // Instant in-chat open for CRM / Funil / ERP / Financeiro
    if (!explicitWeb && /\b(abrir|ver|acessar|usar|ir\s+para)?\s*(meu\s+)?(crm|funil\s+de\s+vendas|erp|financeiro)\b/i.test(submittedText)) {
      if (!isVisible('crm-erp')) { unavailable(); return; }
      setView('crm-erp');
      setCrmErpPrompt((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // 1. Instant in-chat open for Pet Album (gato ou cachorro)
    if (!explicitWeb && detectPetAlbumIntent(submittedText)) {
      if (!isVisible('studio')) { unavailable(); return; }
      const target = isChristmasText(submittedText) ? publishedAlbums.find(a => a.id === PET_ALBUM_ID) : generalStudioAlbums.find(a => a.subjectType === 'pet');
      if (!target) { setAlbumPickerTabId('all'); setAlbumPickerOpen(true); addConversationMessage('assistant', 'Escolha um álbum publicado. Os ensaios natalinos estão na coleção especial.'); return; }
      setActiveChatTeamId(CHAT_TEAM_PET_ALBUM_ID);
      setActiveStudioAlbumId(target.id);
      addConversationMessage(
        'assistant',
        buildTeamArrivalMessage({
          name: target.title,
          specialty: 'Gato e cachorro em cenários de estúdio prontos',
          mode: 'studio',
          albumId: target.id,
        }),
      );
      setView('studio');
      setStudioCommand((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // 2. Instant in-chat open for UGC (foto ou vídeo de influencer)
    if (!explicitWeb && detectInfluencerIntent(submittedText)) {
      if (!isVisible('influencer')) { unavailable(); return; }
      openInfluencerInChat();
      addConversationMessage(
        'assistant',
        buildTeamArrivalMessage({
          name: 'Estúdio UGC',
          specialty: 'Foto e vídeo com apresentador de IA',
          mode: 'influencer',
        }),
      );
      return;
    }

    // A selected business uses its own commercial studio and saved product, not an
    // unrelated quick-video workspace. Opening it is not approval to generate.
    if (!explicitWeb && activeBusiness && (view === 'home' || view === 'brand-launch') && detectAdvertisingIntent(submittedText)) {
      if (!isVisible('brand-launch') || !isVisible('ad-video')) { unavailable(); return; }
      setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
      setCreationWindowMinimized(false);
      if (view !== 'brand-launch') setView('brand-launch');
      setBrandLaunchPrompt(current => ({ id: current.id + 1, text: submittedText, mode: 'commercial', scopeRunId: activeBusiness.runId }));
      return;
    }

    // 3. Automatic intent detection for Time Publicitário inside Chat
    if (!explicitWeb && detectAdvertisingIntent(submittedText)) {
      if (!isVisible('ad-video')) { unavailable(); return; }
      setActiveChatTeamId(CHAT_TEAM_AD_ID);
      setAdTeamActivatedNotice(true);
      addConversationMessage(
        'assistant',
        buildTeamArrivalMessage({
          name: 'Time Publicitário',
          specialty: 'Vídeos publicitários, anúncios e campanhas',
          mode: 'ad-team',
        }),
      );
      setView('ad-video');
      setAdVideoPrompt((current) => ({ id: current.id + 1, text: submittedText, owner:auth.userId }));
      return;
    }

    // 4. Instant in-chat open for Reels 9:16
    if (!explicitWeb && detectReelsStudioIntent(submittedText)) {
      if (!isVisible('reels')) { unavailable(); return; }
      setActiveChatTeamId('squad-reels-ia');
      setReelsRequest((current) => ({ id: current.id + 1, text: submittedText }));
      addConversationMessage(
        'assistant',
        buildTeamArrivalMessage({
          name: 'Time de Conteúdo',
          specialty: 'Reels 9:16, Dualidade e redes sociais',
          mode: 'reels',
        }),
      );
      setView('reels');
      return;
    }

    // 5. Instant in-chat open for Seasonal / Natal / Custom Admin Albums
    const albumSearchScope = isChristmasText(submittedText) ? publishedAlbums : generalStudioAlbums;
    const matchedCustomAlbum = albumSearchScope.find((album) => {
      if (album.id === PET_ALBUM_ID || album.id === NATAL_ALBUM_ID) return false;
      const lower = submittedText.toLowerCase();
      return (
        lower.includes(album.title.toLowerCase()) ||
        (album.theme.length >= 4 && lower.includes(`álbum`) && lower.includes(album.theme.toLowerCase())) ||
        (album.theme.length >= 4 && lower.includes(`album`) && lower.includes(album.theme.toLowerCase()))
      );
    });
    if (!explicitWeb && (matchedCustomAlbum || detectStudioAlbumIntent(submittedText))) {
      if (!isVisible('studio')) { unavailable(); return; }
      const targetAlbum = matchedCustomAlbum ?? (isChristmasText(submittedText) ? publishedAlbums.find((a) => a.id === NATAL_ALBUM_ID) : generalStudioAlbums.find(a => a.subjectType === 'produto'));
      if (!targetAlbum) { setAlbumPickerTabId('all'); setAlbumPickerOpen(true); addConversationMessage('assistant', 'Escolha a coleção desejada; o Natal fica separado dos álbuns gerais.'); return; }
      setActiveStudioAlbumId(targetAlbum.id);
      addConversationMessage(
        'assistant',
        buildTeamArrivalMessage({
          name: targetAlbum.title,
          specialty: targetAlbum?.theme ?? 'Álbuns prontos',
          mode: 'studio',
          albumId: targetAlbum.id,
        }),
      );
      setView('studio');
      setStudioCommand((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // If user manually picked a specific standard squad in the Chat selector, route straight to it
    const manualTeam = chatTeamsCatalog.find((t) => t.id === activeChatTeamId);
    if (!explicitWeb && manualTeam && manualTeam.mode === 'squad' && manualTeam.squadId) {
      const targetId = manualTeam.squadId;
      if (!subscribedTeamIds.has(targetId)) {
        const teamObj = allTeams.find((s) => s.id === targetId);
        if (teamObj) setHiringTeam(teamObj);
        return;
      }
      const need = needs.find((n) => n.squadId === targetId);
      if (need) {
        setSelectedNeed(need); setBriefingValues({}); setRoutedText(submittedText); setRoutedTeamId('');
        setView('briefing');
      } else {
        const customNeed = getNeedById('custom');
        if (customNeed) {
          setSelectedNeed(customNeed); setBriefingValues({ descricao: submittedText }); setRoutedText(''); setRoutedTeamId(targetId);
          setView('briefing');
        }
      }
      return;
    }

    }

    // 6. Universal ChatGPT / Manus Executive Assistant — handles proposals, presentations,
    // pitch decks, plans, emails, copy, strategies, and any general request directly in the chat!
    const responseOwner = auth.userId;
    setRouting(true);
    setDisambiguation(null);
    setError('');
    try {
      const boundary = selectedBusiness?.owner === auth.userId ? selectedBusiness.boundary : null;
      const projectId = activeBusiness?.projectId;
      const scopedHistory = scopeWorkspaceHistory(conversationMessages, projectId, boundary);
      // Only messages actually sent to the general assistant are scoped.
      setConversationMessages(current => current.map(message => message.id === submittedMessageId ? { ...message, brandProjectId: projectId ?? null } : message));
      const historyPayload = scopedHistory.filter(message => message.text.trim()).slice(-CHAT_HISTORY_LIMIT).map((m) => ({
        role: m.role,
        text: m.text.slice(0, 6000),
      }));
      const res = await askGeneralAssistant({
        data: {
          message: submittedText,
          webSearch: explicitWeb && !/https?:\/\//i.test(submittedText) || undefined,
          history: historyPayload,
          brandProjectId: activeBusiness?.projectId,
          expectedOwnerId: responseOwner ?? undefined,
          attachmentNames: homeAttachments.map((a) => a.name),
          imagePaths: homeAttachments.filter(a => a.kind === 'image').map(a => a.path),
          attachments: homeAttachments
            .filter((a) => a.extractedText && a.extractedText.trim().length > 0)
            .map((a) => ({ name: a.name, content: a.extractedText! })),
        },
      });
      if (currentChatOwner.current !== responseOwner) return;
      if (res.ok && res.reply) {
        setHomeAttachments((prev) => prev.filter((a) => !homeAttachments.some((sent) => sent.path === a.path)));
        homeAttachments.forEach((a) => { if (a.preview) URL.revokeObjectURL(a.preview); });
        addConversationMessage('assistant', res.reply, undefined, projectId ?? null);
        return;
      }
      const errMsg = !res.ok ? res.error : 'Não foi possível gerar a resposta agora.';
      setError(errMsg);
      setFreeText((current) => current || rawTrimmed);
      addConversationMessage('assistant', `Não consegui concluir agora: ${errMsg}`);
    } catch (err) {
      if (currentChatOwner.current !== responseOwner) return;
      const message = err instanceof Error ? err.message : 'Não foi possível processar sua solicitação agora.';
      setError(message);
      setFreeText((current) => current || rawTrimmed);
      addConversationMessage('assistant', `Não consegui concluir agora: ${message}`);
    } finally {
      setRouting(false);
    }
  };

  const submitBriefing = () => {
    if (!selectedNeed) return;
    for (const field of selectedNeed.briefingFields) {
      if (field.required && !(briefingValues[field.key]?.trim())) return;
    }
    setView('preview');
  };

  const startExecution = async () => {
    if (!selectedNeed) return;
    let teamId = selectedNeed.squadId || routedTeamId;
    const message = composeMessage(selectedNeed, briefingValues, routedText);
    if (!teamId) {
      setRouting(true);
      try {
        const { data, error: invokeError } = await invokeFunction('route-request', { body: { text: message } });
        if (invokeError) throw new Error(invokeError.message);
        if (data?.error) throw new Error(data.error);
        if (data?.needs_disambiguation) {
          setDisambiguation({ reason: data.reason ?? 'Não foi possível entender claramente o que você precisa.', suggestedTeamId: data.suggested_squad_id });
          setRouting(false); return;
        }
        teamId = data?.squad_id;
        if (!teamId) { setDisambiguation({ reason: 'Não foi possível identificar o fluxo.' }); setRouting(false); return; }
        setRoutedTeamId(teamId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao rotear solicitação.');
        setRouting(false); return;
      }
      setRouting(false);
    }
    if (!teamId) return;
    setView('execution'); setSending(true); setExecutionResult(null); setExecutionError('');
    setExecutionNotice(null); setPendingApproval(null); setComposedBriefing(message);
    setLiveExecutionId(null);
    setExecutionSince({ teamId, since: new Date(Date.now() - 5000).toISOString() });
    try {
      const attachments = homeAttachments.map((att) => ({ path: att.path, name: att.name }));
      const { data, error: invokeError } = await invokeFunction('run-squad', { body: { squadId: teamId, message, attachments, brandProjectId: activeBusiness?.projectId } });
      if (invokeError) throw new Error(invokeError.message || 'Falha ao executar.');
      if (data?.error && !data?.status) throw new Error(data.error);
      const result = data as RunTeamResponse;
      setExecutionResult(result);
      if (result.executionId) setLiveExecutionId(result.executionId);
      if (result.scopeNotice || result.limitationsNotice) setExecutionNotice({ scope: result.scopeNotice ?? '', limitations: result.limitationsNotice ?? '' });
      if (result.status === 'waiting_approval' && result.executionId) setPendingApproval(result.executionId);
      if (result.status === 'failed' || result.status === 'timed_out') setExecutionError(result.error ?? 'Não foi possível concluir a execução.');
      loadWorkspace();
    } catch (err) {
      setExecutionError(err instanceof Error ? err.message : 'Não foi possível concluir.');
    } finally { setSending(false); }
  };

  const handleApproval = async (action: 'approve' | 'reject' | 'request_changes') => {
    if (!pendingApproval || approvalLock.current) return;
    approvalLock.current = true;
    setApprovalBusy(true);
    setExecutionError('');
    try {
      const { data, error: invokeError } = await invokeFunction('approve-execution', { body: { executionId: pendingApproval, action } });
      if (invokeError) throw new Error(invokeError.message);
      if (data?.error) throw new Error(data.error);
      setPendingApproval(null);
      setExecutionResult((prev) => (prev ? { ...prev, status: data.status } : prev));
      setExecutionNotice({ scope: data.message ?? '', limitations: '' });
    } catch (err) { setExecutionError(err instanceof Error ? err.message : 'Erro ao processar aprovação.'); }
    finally { approvalLock.current = false; setApprovalBusy(false); }
  };

  const submitApprovalText = () => {
    if (!pendingApproval || approvalLock.current || dictating) return;
    const command = approvalText.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.!?]+$/g, '').trim();
    const action = ['aprovar', 'aprovado', 'aprovo', 'aprovar proposta'].includes(command) ? 'approve'
      : ['rejeitar', 'rejeito', 'rejeitar proposta'].includes(command) ? 'reject'
      : ['pedir ajustes', 'solicitar ajustes'].includes(command) ? 'request_changes' : null;
    if (!action) { setApprovalHint('Use Aprovar, Rejeitar ou Pedir ajustes para decidir sobre esta proposta.'); return; }
    setApprovalHint('');
    void handleApproval(action);
  };

  const handleHireTeam = async () => {
    if (!hiringTeam) return;
    setHiring(true);
    const { error: trialError } = await supabase.rpc('start_team_trial', { p_squad_id: hiringTeam.id, p_squad_name: hiringTeam.name });
    setHiring(false);
    if (trialError) {
      setHiringError(trialError.message.includes('already_subscribed') ? 'Você já tem este time de agentes.' : 'Não foi possível ativar o time de agentes agora.');
      setHiring(false);
      return;
    }
    setHiringTeam(null); setHiringError(''); await loadWorkspace();
  };

  /** Opens trial or Mercado Pago plan upgrade modal for locked teams (prompts quick auth for guests). */
  const handleInstantTeamUpgrade = async (team: TeamTemplate) => {
    if (!teamModuleVisible(visibility, team)) return;
    if (auth.state !== 'authenticated') {
      setQuickAuthOpen(true);
      return;
    }
    setHiringError('');
    setHiringTeam(team);
  };

  const openTeam = (team: TeamTemplate) => {
    if (!teamModuleVisible(visibility, team)) { setError('Esta funcionalidade não está disponível no momento.'); return; }
    if (team.comingSoon && !hasFullAccess) return;
    if (team.usesWizard) { openInfluencerInChat(); return; }
    addConversationMessage('user', `Quero usar ${team.name}.`);
    const need = needs.find((n) => n.squadId === team.id);
    if (team.usesReelsStudio) {
      setReelsRequest((current) => ({ id: current.id + 1, text: 'Quero criar Reels com minha identidade visual.' }));
      addConversationMessage('assistant', 'Vamos criar por etapas, sem sair do chat: mídias, marca, modelo e textos. Você revisa e aprova no final.');
      setView('reels'); return;
    }
    if (team.id === 'squad-seasonal-studio') {
      addConversationMessage(
        'assistant',
        'Escolha o álbum e envie uma foto para começar seu ensaio.',
      );
      setAlbumPickerTabId('all');
      setAlbumPickerOpen(true);
      return;
    }
    if (team.id === 'squad-carrossel-viral') {
      addConversationMessage(
        'assistant',
        'O Estúdio de Carrossel Visual está aberto. Digite o tema e gere seus slides prontos para baixar e postar.',
      );
      setView('creatives');
      return;
    }
    if (need) { selectNeed(need); return; }
    const customNeed = getNeedById('custom');
    if (!customNeed) return;
    setSelectedNeed(customNeed); setBriefingValues({ descricao: team.description });
    setRoutedText(''); setRoutedTeamId(team.id);
    setView('briefing');
  };

  const submitTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!ticketForm.subject.trim() || !ticketForm.message.trim()) return;
    if (!auth.userId) {
      setSupportError('Faça login novamente para abrir um chamado.');
      return;
    }
    setSubmittingTicket(true);
    const { error: ticketError } = await supabase.from('support_tickets').insert({
      user_id: auth.userId,
      subject: ticketForm.subject.trim(),
      message: ticketForm.message.trim(),
    });
    setSubmittingTicket(false);
    if (ticketError) { setSupportError('Não foi possível abrir o chamado.'); return; }
    setTicketForm({ subject: '', message: '' }); setTicketSuccess(true); setSupportError('');
    setTimeout(() => { setShowSupport(false); setTicketSuccess(false); }, 2500);
  };

  const anyModalOpen = Boolean(connectingIntegration || showWhatsappConnection || hiringTeam || showSupport);
  useEffect(() => {
    if (!anyModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setConnectingIntegration(null); setShowWhatsappConnection(false); setHiringTeam(null); setShowSupport(false);
      setHiringError(''); setSupportError('');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [anyModalOpen]);

  const onOverlayClick = (close: () => void) => (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) close();
  };

  const copyToClipboard = (text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedResult(true);
    window.setTimeout(() => setCopiedResult(false), 1800);
  };

  const effectiveFinalOutput = useMemo(() => {
    const direct = executionResult?.finalOutput?.trim();
    if (direct) return direct;
    const steps = executionResult?.steps ?? [];
    for (let i = steps.length - 1; i >= 0; i -= 1) {
      if (steps[i]?.output?.trim()) return steps[i].output.trim();
    }
    for (let i = liveTasks.length - 1; i >= 0; i -= 1) {
      if (liveTasks[i]?.output_data?.trim()) return liveTasks[i].output_data!.trim();
    }
    return '';
  }, [executionResult, liveTasks]);

  const handleLiveRunCompleted = useCallback((completedRun: LiveRun, completedTasks: LiveTask[]) => {
    setExecutionResult((prev) => {
      if (prev?.finalOutput?.trim()) return prev;
      const fallbackOutput =
        completedRun.final_output?.trim() ||
        [...completedTasks].reverse().find((t) => t.output_data?.trim())?.output_data?.trim() ||
        '';
      if (!fallbackOutput && prev) return prev;
      return {
        executionId: completedRun.id,
        status: completedRun.status,
        finalOutput: fallbackOutput || prev?.finalOutput,
        totalTokensUsed: completedRun.total_tokens ?? prev?.totalTokensUsed,
        plan: prev?.plan ?? (completedRun.plan?.summary
          ? { summary: completedRun.plan.summary, taskCount: completedRun.plan.tasks?.length ?? completedTasks.length }
          : undefined),
        steps: prev?.steps?.length
          ? prev.steps
          : completedTasks.map((t) => ({
              agentSlug: t.agent_id,
              agentName: t.agent_name,
              output: t.output_data ?? '',
              tokensUsed: t.tokens_used ?? 0,
              status: t.status,
            })),
        knowledgeSources: prev?.knowledgeSources,
        error: completedRun.error_message ?? prev?.error,
      };
    });
  }, []);

  if (auth.state === 'loading') return <div className="ds-empty" style={{ minHeight: '60vh' }}><div className="ds-skeleton" style={{ width: 48, height: 48, borderRadius: 12 }} /><p>Carregando</p></div>;
  if (loading) return <div className="ds-empty" style={{ minHeight: '60vh' }}><div className="ds-skeleton" style={{ width: 48, height: 48, borderRadius: 12 }} /><p>Carregando</p></div>;
  if (error && !profile) return <div className="ds-empty"><p>{error}</p><button className="ds-btn ds-btn-secondary ds-btn-sm" style={{ marginTop: 12 }} onClick={() => navigate('/login')}>Voltar</button></div>;
  if (!profile) return <div className="ds-empty"><p>Cadastro incompleto.</p><button className="ds-btn ds-btn-secondary ds-btn-sm" style={{ marginTop: 12 }} onClick={() => navigate('/login')}>Continuar</button></div>;

  const openStudioAlbumInChat = (albumId: string, label: string) => {
    if (!isVisible('studio')) { setError('Esta funcionalidade não está disponível no momento.'); return; }
    setActiveStudioAlbumId(albumId);
    setActiveChatTeamId(albumId === PET_ALBUM_ID ? CHAT_TEAM_PET_ALBUM_ID : 'squad-seasonal-studio');
    setAdTeamActivatedNotice(false);
    addConversationMessage('user', `Quero criar no ${label}.`);
    addConversationMessage(
      'assistant',
      buildTeamArrivalMessage({
        name: label,
        specialty: albumId === PET_ALBUM_ID ? 'Gato e cachorro' : 'Álbuns prontos',
        mode: 'studio',
        albumId,
      }),
    );
    setView('studio');
  };
  const openStudioInChat = () => { if (!isVisible('studio')) return; setAlbumPickerTabId('all'); setAlbumPickerOpen(true); };
  const openCreativesInChat = () => {
    if (!isVisible('creatives')) { setError('Esta funcionalidade não está disponível no momento.'); return; }
    setAdTeamActivatedNotice(false);
    addConversationMessage('user', 'Quero criar um carrossel visual com fotografia IA.');
    addConversationMessage(
      'assistant',
      'Estúdio Editorial IA aberto. Digite o tema para gerar o roteiro e gere fotografia editorial para cada slide.',
    );
    setView('creatives');
  };
  const openAdTeamInChat = () => {
    if (!isVisible('ad-video')) { setError('Esta funcionalidade não está disponível no momento.'); return; }
    setActiveChatTeamId(CHAT_TEAM_AD_ID);
    setAdTeamActivatedNotice(true);
    addConversationMessage('user', 'Quero criar um vídeo publicitário.');
    addConversationMessage(
      'assistant',
      buildTeamArrivalMessage({
        name: 'Time Publicitário',
        specialty: 'Vídeos publicitários, anúncios e campanhas',
        mode: 'ad-team',
      }),
    );
    setView('ad-video');
  };
  const openReelsInChat = () => {
    if (!isVisible('reels')) { setError('Esta funcionalidade não está disponível no momento.'); return; }
    setActiveChatTeamId('squad-reels-ia');
    setAdTeamActivatedNotice(false);
    addConversationMessage('user', 'Quero criar Reels 9:16.');
    addConversationMessage(
      'assistant',
      buildTeamArrivalMessage({
        name: 'Time de Conteúdo',
        specialty: 'Reels 9:16, Dualidade e redes sociais',
        mode: 'reels',
      }),
    );
    setReelsRequest((current) => ({ id: current.id + 1, text: 'Quero criar Reels 9:16 com minha identidade visual.' }));
    setView('reels');
  };
  const tokenPercent = profile.tokens_limit > 0 ? Math.min(100, Math.round((profile.tokens_used / profile.tokens_limit) * 100)) : 0;
  const firstName = (profile.full_name ?? '').split(' ')[0];
  const connectedCount = Object.values(integrationState).filter((s) => s === 'connected').length;
  const isConversationView = CONVERSATION_VIEWS.includes(view);
  const conversationTeam = view === 'reels' ? reelsTeam : view === 'influencer' ? influencerTeam : null;
  const conversationActivity =
    view === 'ad-video'
      ? adVideoActivity
      : view === 'reels'
        ? reelsActivity
        : view === 'studio'
          ? studioActivity
          : view === 'influencer'
            ? influencerActivity
            : { state: routing ? 'working' as const : 'idle' as const, activeStep: 0, request: '' };
  const conversationRoster =
    view === 'ad-video'
      ? AD_STUDIO_AGENTS
      : view === 'reels'
        ? REELS_AGENTS.map((agent) => ({ ...agent, color: reelsTeam?.accent ?? '#e53950' }))
        : view === 'studio'
          ? SEASONAL_STUDIO_AGENTS
          : conversationTeam?.agents.map((agent, index) => ({
              id: `${conversationTeam.id}-${index}`,
              name: agent.name,
              role: agent.role,
              activity: conversationTeam.executionSteps[index] ?? agent.role,
              color: conversationTeam.accent,
            }));
  const accountConversation = auth.userId && continuityHydratedFor === auth.userId ? conversationMessages : [];
  const studioConversation = partitionStudioMessages(accountConversation, creationWindowActive ? studioBoundary : null);
  const visibleConversation = studioConversation.current;
  const lastUserMessage = [...visibleConversation].reverse().find((message) => message.role === 'user')?.text ?? '';

  const legalTeam = allTeams.find((t) => t.id === 'squad-juridico');
  const headerTitle: Record<View, string> = {
    home: `Olá, ${firstName}`,
    propostas: 'Propostas & Contratos',
    'brand-launch': 'Brand Launch',
    'site-studio': 'Site no chat',
    'crm-erp': 'CRM & Financeiro',
    'ad-video': 'Vídeo Publicitário',
    library: 'Biblioteca de Conhecimento',
    studio: 'Estúdio de Álbuns',
    creatives: 'Carrossel & Artes IA',
    influencer: 'UGC',
    reels: 'Reels 9:16',
    briefing: selectedNeed?.title ?? 'Briefing',
    preview: 'Revisar antes de começar',
    execution: PHASE_TEXT[executionPhase],
    explore: 'Soluções',
    solutions: 'Soluções',
    integrations: 'Integrações',
    account: 'Conta & Brand Kit',
    agents: 'Solução contratada',
    history: historyTab === 'creatives' ? 'Meus projetos' : 'Histórico de conversas',
    activity: searchParams.get('tab') === 'albums' ? 'Meus álbuns' : 'Acompanhamento',
  };

  const studioTokensAvailable = Math.max(
    0,
    profile.tokens_limit - profile.tokens_used - (profile.tokens_reserved ?? 0),
  );
  const studioPhotoCreditsRemaining = Math.floor(studioTokensAvailable / 50_000);

  const workspaceChips = (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }} data-tour="workspace-chips">
      <button
        type="button"
        className="ms-credit-chip"
        style={{ cursor: 'pointer' }}
        onClick={() => {
          setAccountInitialTab('tokens');
          setView('account');
        }}
        title="Ver saldo detalhado e histórico em Minha Conta → Meus Créditos"
      >
        <Coins size={12} strokeWidth={1.7} />
        <span>FOTOS: {studioPhotoCreditsRemaining}</span>
      </button>
      <button
        type="button"
        className="ms-credit-chip"
        style={{ cursor: 'pointer' }}
        onClick={() => {
          setAccountInitialTab('tokens');
          setView('account');
        }}
        title="Créditos de vídeo (Veo / Álbum Animado / Anúncios). Clique para recarregar."
      >
        <Film size={12} strokeWidth={1.7} />
        <span>VÍDEOS: {profile.credits} cr.</span>
      </button>
      <div className={cn('ms-token-chip', tokenPercent >= 80 && 'is-warning', tokenPercent >= 95 && 'is-critical')} title={TOKEN_TOOLTIP}>
        <Zap size={11} />
        <span className="ms-token-chip-label">{formatTokensCompact(profile.tokens_used)}<i>/</i>{formatTokensCompact(profile.tokens_limit)} tokens</span>
        <span className="ms-token-chip-pct">{tokenPercent}%</span>
        <div className="ms-token-chip-bar"><i style={{ width: `${tokenPercent}%` }} /></div>
      </div>
    </div>
  );

  const isStaticChatWorkspace = view === 'briefing' || view === 'preview' || view === 'execution';
  const openCommercialInChat = () => {
    if (!isVisible('ad-video')) return;
    setCreationWindowMinimized(false);
    setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
    setAdTeamActivatedNotice(false);
    setAdVideoPrompt(current => ({ id: current.id, text: '', owner:auth.userId }));
    setAdVideoImageBatch(current => ({ id: current.id, files: [], owner:auth.userId }));
    setAdPreselect({ productId: null, brandId: null });
    router.replace('/space?view=ad-video&tool=commercial');
  };
  const selectCreationTool = (tool: ChatCreationTool) => {
    // Only a brand the customer explicitly selected in this account/chat is reused.
    // No generation or credit reservation occurs while opening a tool.
    const reusable = auth.state === 'authenticated' && isVisible('brand-launch') &&
      (tool !== 'website' || isVisible('site-studio')) &&
      (tool !== 'influencer' || isVisible('influencer')) &&
      (tool !== 'commercial' || isVisible('ad-video'))
      ? brandReuseHref(tool, activeBusiness?.runId) : null;
    if (reusable && (tool === 'website' || tool === 'influencer' || tool === 'commercial' || tool === 'posts' || tool === 'logo' || tool === 'mockups')) {
      openSavedBrandForTool(tool, reusable);
      return;
    }
    if (tool === 'commercial') { openCommercialInChat(); return; }
    if (tool === 'influencer') { openInfluencerInChat(); return; }
    if (tool === 'albums') { if (isVisible('studio')) setAlbumPickerOpen(true); return; }
    if (tool === 'lookup') { if (isVisible('brand-launch')) setBrandLookupOpen(true); return; }
    openBrandTool(tool);
  };
  const selectSolution: ComponentProps<typeof SolutionsCatalog>['onSelect'] = (action) => {
    solutionSelectionRef.current = action.kind;
    if (action.kind === 'tool') {
      if (action.tool === 'lookup' || action.tool === 'albums') setView('home');
      selectCreationTool(action.tool);
      return;
    }
    setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
    setAdTeamActivatedNotice(false);
    setFreeText(current => prepareSolutionDraft(current, action.prompt));
    setView('home');
  };
  const creationSurface = chatCreationSurface(view, creationWindowActive, conversationMessages.length);
  const isWelcomeChat = creationSurface === 'welcome';
  const creationActions = {
    brand: isVisible('brand-launch'), influencer: isVisible('influencer'), commercial: isVisible('ad-video'), albums: isVisible('studio'),
    disabled: routing || homeUploading || creationWindowActive, onSelect: selectCreationTool,
  };
  const creationWindowTitle = commercialChat ? 'Vídeo publicitário' : view === 'site-studio' ? 'Site' : view === 'influencer' ? 'UGC' : activeComposerContext?.label ?? 'Marca completa';
  const closeCreationWindow = () => {
    if (commercialChat) { setAdVideoPrompt(current => ({ id: current.id, text: '', owner:auth.userId })); setAdVideoImageBatch(current => ({ id: current.id, files: [], owner:auth.userId })); }
    setBrandLaunchPrompt(current => ({ id: current.id, text: '' }));
    setPendingBrandBrief(null);
    setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
    setView('home');
    if (window.innerWidth >= 768) window.requestAnimationFrame(() => composerInputRef.current?.focus({ preventScroll: true }));
  };
  const windowReply = view === 'site-studio' ? siteWindowReply : windowCommandAfter === null ? undefined :
    conversationMessages.slice(windowCommandAfter).reverse().find(message => message.role === 'assistant')?.text;
  const windowCommand = (view === 'site-studio' || view === 'brand-launch' || (commercialChat && commercialComposerAvailable && auth.state === 'authenticated')) && !homeAttachments.length ? (
    <CreationWorkspaceCommand compact={view==='site-studio'} value={freeText} onChange={setFreeText}
      placeholder={commercialChat ? 'Ex.: luz dourada, ritmo dinâmico…' : activeComposerContext?.placeholder ?? 'Peça uma alteração…'}
      disabled={routing || homeUploading} busy={Boolean(siteEditRequest) || Boolean(view === 'brand-launch' && brandLaunchPrompt.text.trim())}
      suggestions={view==='site-studio'&&siteComposerName?[{label:'Mudar cor',text:'mudar cor para '},{label:'Mudar título',text:'mudar título para '},{label:'Traduzir',text:'traduzir para português'},{label:'Trocar imagem',text:'trocar imagem'},{label:'Adicionar seção',text:'adicionar bloco de '},{label:'Desfazer',text:'desfazer'}]:undefined}
      reply={windowReply} onSend={() => { setWindowCommandAfter(conversationMessages.length); void routeFreeText(freeText); }} />
  ) : undefined;



  return (
    <div className={cn('app-content-wide workspace-surface', isStaticChatWorkspace && 'is-static-workspace')}>
      {/* Token chip + title (hidden in conversation/briefing/execution views because they have unified chat headers) */}
      {!isConversationView && !isStaticChatWorkspace && (
        <div className="ms-workspace-heading">
          <h1>{headerTitle[view]}</h1>
          <div>{workspaceChips}</div>
        </div>
      )}

      <div className="ms-content-body">
          {/* ── One persistent conversation for messages, teams, creation and approvals ── */}
          {isConversationView && (
            <AgentWorkspaceLayout
              state={conversationActivity.state}
              activeStep={conversationActivity.activeStep}
              request={conversationActivity.request || lastUserMessage || freeText}
              roster={conversationRoster}
              className="ms-home-workspace is-chat-v2"
              initiallyCollapseAgents
              showRosterToggle={false}
              liveMode="popover"
              teamName={
                view === 'ad-video'
                  ? 'Vídeo Publicitário'
                  : view === 'reels'
                    ? 'Reels'
                    : view === 'studio'
                      ? 'Estúdio de Álbuns'
                      : view === 'creatives'
                        ? 'Estúdio Editorial IA'
                        : view === 'influencer'
                          ? 'UGC'
                          : 'Modo Automático'
              }
              headerLeft={
                <div className="cts-header-group">
                  {view !== 'home' && view !== 'solutions' ? (
                    <button type="button" className="cts-trigger is-compact" onClick={closeCreationWindow} aria-label="Voltar ao chat">
                      <ArrowLeft size={13} strokeWidth={1.8} />
                      <span className="cts-trigger-name">Voltar ao chat</span>
                    </button>
                  ) : (
                    <button type="button" className="cts-trigger is-solutions" ref={solutionTriggerRef} onClick={() => setView('solutions')} aria-label="Ver soluções" aria-haspopup="dialog">
                      <Compass size={15} strokeWidth={1.8} />
                      <span className="cts-trigger-name">Soluções</span>
                    </button>
                  )}
                  {workspaceAccess?.isDemoTester && (
                    <span className="cts-demo-tag" title="Perfil de demonstração com acesso completo e isolamento por usuário">
                      Modo Teste
                    </span>
                  )}

                </div>
              }
              headerActions={(
                <WorkspaceCreditsMenu photos={studioPhotoCreditsRemaining} videos={profile.credits}
                  tokensUsed={profile.tokens_used} tokensLimit={profile.tokens_limit} tokenPercent={tokenPercent}
                  isTest={workspaceAccess?.isDemoTester} onOpenAccount={() => { setAccountInitialTab('tokens'); setView('account'); }} />
              )}
              liveContent={view === 'influencer' && influencerActivity.video ? (
                <div className="infl-workspace-live">
                  <VideoProgressPanel
                    state={influencerActivity.video.state}
                    startedAt={influencerActivity.video.startedAt}
                    endedAt={influencerActivity.video.endedAt}
                    accent={influencerTeam?.accent ?? '#ea580c'}
                  />
                  <p>O status vem da geração real. O player aparece na conversa assim que o arquivo estiver pronto.</p>
                </div>
              ) : undefined}
            >
            <div className={cn('ms-chat-home', !isWelcomeChat && 'has-conversation')}>
              {!isWelcomeChat && (
                <div className="ms-conversation-thread" ref={attachThread} role="log" aria-label="Conversa com os agentes" aria-live="polite">
                  {studioConversation.previous.length > 0 && <details className="cl-studio-previous-chat" key={`${view}:${creationRouteTool}:${studioBoundary}`}>
                    <summary>Conversa anterior · {studioConversation.previous.length} mensagens</summary>
                    <div>{studioConversation.previous.map(message => <div key={message.id} className={cn('ms-conversation-message', `is-${message.role}`)}><div className="ms-msg-bubble"><span className="ms-msg-author">{message.role === 'user' ? 'Você' : 'Clauthor'}</span><ChatMessageBody text={message.text} role={message.role}/></div></div>)}</div>
                  </details>}
                  {visibleConversation.map((message, idx) => {
                    const isLatestAssistant =
                      message.role === 'assistant' &&
                      idx === visibleConversation.length - 1 &&
                      conversationActivity.state === 'working';
                    const prevUserText =
                      message.role === 'assistant' && idx > 0 && visibleConversation[idx - 1]?.role === 'user'
                        ? visibleConversation[idx - 1].text
                        : '';
                    const guidedActions =
                      message.role === 'assistant'
                        ? suggestChatActions(prevUserText, message.text, view).filter((action) => isVisible(action.target) && !['studio', 'studio-natal', 'studio-pets'].includes(action.target))
                        : [];
                    const runGuidedAction = (target: ChatActionTarget) => {
                       if (!isVisible(target)) return;
                      if (target === 'studio-natal') { openStudioAlbumInChat(NATAL_ALBUM_ID, 'Álbum de Natal & Produtos'); return; }
                      if (target === 'studio-pets') { const pet = generalStudioAlbums.find(a => a.subjectType === 'pet'); if (pet) openStudioAlbumInChat(pet.id, pet.title); else openStudioInChat(); return; }
                      if (target === 'influencer') { openInfluencerInChat(); return; }
                      if (target === 'creatives') { openCreativesInChat(); return; }
                      if (target === 'reels') { openReelsInChat(); return; }
                      if (target === 'ad-video') { openAdTeamInChat(); return; }
                      if (target === 'whatsapp') { setShowWhatsappConnection(true); return; }
                      if (target === 'support') { setShowSupport(true); return; }
                      setView(target);
                    };
                    return (
                      <div key={message.id} className={cn('ms-conversation-message', `is-${message.role}`)}>
                        {message.role === 'assistant' && (
                          <span className="ms-msg-avatar is-orb" aria-hidden="true">
                            <ClauthorLivingOrb thinking={isLatestAssistant} size={24} />
                          </span>
                        )}
                        <div className="ms-msg-bubble">
                          <span className={message.role === 'assistant' ? 'ms-msg-author' : 'sr-only'}>
                            {message.role === 'user' ? 'Você' : 'Clauthor'}
                          </span>
                          <ChatMessageBody text={message.text} role={message.role} />
                          {message.role === 'assistant' && idx === visibleConversation.length - 1 && (view === 'home' || view === 'solutions') &&
                            /\b(aprova[cç][aã]o|aprovar|aprova|aprovo|valida[cç][aã]o)\b/i.test(message.text) && (
                            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Revisar proposta do chat">
                              <button type="button" className="bw-ghost" disabled={routing || homeUploading} onClick={() => { setFreeText('Solicito ajustes nesta proposta: '); composerInputRef.current?.focus(); }}><RefreshCw size={13} /> Pedir ajustes</button>
                              <button type="button" className="bw-ghost" disabled={routing || homeUploading} onClick={() => { void routeFreeText('Rejeito a proposta anterior. Não execute nem publique nada.'); }}><X size={13} /> Rejeitar</button>
                              <button type="button" className="bw-send" disabled={routing || homeUploading} onClick={() => { void routeFreeText('Aprovo a proposta anterior apenas como rascunho. Continue a preparação sem publicar, enviar ou gastar.'); }}><Check size={13} /> Aprovar rascunho</button>
                            </div>
                          )}
                          {guidedActions.length > 0 && (
                            <div className="ms-guided-actions" role="group" aria-label="Caminho recomendado">
                              <span className="ms-guided-actions-kicker">Ir direto para</span>
                              <div className="ms-guided-actions-grid">
                                {guidedActions.map((act) => (
                                  <button
                                    key={act.target}
                                    type="button"
                                    className="ms-guided-action-card"
                                    onClick={() => runGuidedAction(act.target)}
                                  >
                                    <div>
                                      <strong>{act.label}</strong>
                                      <span>{act.hint}</span>
                                    </div>
                                    <ArrowRight size={14} aria-hidden="true" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {routing && (
                    <div className="ms-conversation-message is-assistant is-thinking">
                      <span className="ms-msg-avatar is-orb" aria-hidden="true">
                        <ClauthorLivingOrb thinking size={24} />
                      </span>
                      <div className="ms-msg-bubble">
                        <span className="ms-msg-author">Clauthor</span>
                        <p className="ms-thinking-line">
                          <span>Elaborando sua resposta…</span>
                        </p>
                      </div>
                    </div>
                  )}
                  {disambiguation && (
                    <div className="ms-disambiguation" role="group" aria-label="Opções sugeridas">
                      <div className="ms-disambiguation-btns">
                        {DISAMBIGUATION_OPTIONS.map((opt) => (
                          <button key={opt.needId} className="ms-disambiguation-btn" onClick={() => { const n = getNeedById(opt.needId); if (n) selectNeed(n); }}>
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {view === 'explore' && (
                    <section className="ms-conversation-card ms-conversation-explore" aria-label="Times disponíveis dentro do chat">
                      <div className="ms-conversation-card-heading">
                        <span>Clauthor</span>
                        <h2>Qual time você quer chamar para esta conversa?</h2>
                        <p>Escolha um time abaixo ou use o seletor rápido no topo do Chat.</p>
                      </div>
                      <div className="ms-explore-grid">
                        {displayTeams.map((team) => {
                          const need = needs.find((n) => n.squadId === team.id);
                          const isSubscribed = hasFullAccess || subscribedTeamIds.has(team.id);
                          const soon = Boolean(team.comingSoon) && !hasFullAccess;
                          const Icon = team.icon;
                          return (
                            <article key={team.id} className={cn('ms-explore-card', soon && 'is-soon')} style={{ ['--need-accent' as string]: team.accent }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <span className="ms-need-card-icon" style={{ flexShrink: 0 }}><Icon size={16} /></span>
                                <h3>{need?.title ?? team.name}</h3>
                              </div>
                              <p>{need?.description ?? team.description}</p>
                              <div className="ms-explore-card-meta">
                                <span>{team.agents.length} agentes</span><span>·</span>
                                <span>{soon ? 'Em breve' : isSubscribed ? 'Disponível' : `R$ ${team.price}/mês`}</span>
                              </div>
                              {soon ? (
                                <button className="ms-explore-card-btn" disabled><Clock size={12} /> Em breve</button>
                              ) : isSubscribed ? (
                                <button className="ms-explore-card-btn is-ready" onClick={() => openTeam(team)}><Check size={12} /> Usar no chat</button>
                              ) : (
                                <button className="ms-explore-card-btn" onClick={() => { void handleInstantTeamUpgrade(team); }}>Assinar em 1 clique</button>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {view === 'ad-video' && !commercialChat && (
                    <section className="ms-conversation-card ms-conversation-tool" aria-label="Time Publicitário dentro do chat">
                      <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando Time Publicitário…</p></div>}>
                        <AdVideoStudio
                          key={auth.userId}
                          embedded
                          initialProductId={adPreselect.productId}
                          initialBrandId={adPreselect.brandId}
                          externalPrompt={adVideoPrompt.owner===auth.userId ? adVideoPrompt : undefined}
                          externalImageBatch={adVideoImageBatch.owner===auth.userId ? adVideoImageBatch : undefined}
                          onActivityChange={reportAdVideoActivity}
                          onAssistantReply={replyAdVideo}
                          onOpenLibrary={() => setView('library')}
                        />
                      </Suspense>
                    </section>
                  )}

                  {view === 'studio' && (
                    <section className="ms-conversation-card ms-conversation-tool" aria-label="Estúdio de Álbuns dentro do chat">
                      {restoredAlbumDraft && (
                        <div className="cl-continuity-banner" role="status">
                          {restoredAlbumDraft.uploadedImageDataUrl && (
                            <img
                              src={restoredAlbumDraft.uploadedImageDataUrl}
                              alt={restoredAlbumDraft.uploadedImageName || 'Imagem enviada no estúdio'}
                              className="cl-continuity-thumb"
                            />
                          )}
                          <div className="cl-continuity-copy">
                            <strong>Você retomou exatamente de onde parou</strong>
                            <span>
                              {[restoredAlbumDraft.themeName, restoredAlbumDraft.typeTitle, restoredAlbumDraft.uploadedImageName]
                                .filter(Boolean)
                                .join(' · ') || 'Seu álbum e conversa foram restaurados com sucesso.'}
                            </span>
                          </div>
                        </div>
                      )}
                      <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando Estúdio…</p></div>}>
                        {(activeStudioAlbumId || generalStudioAlbums[0]?.id) ? <SeasonalStudioPanel
                          embedded
                          initialAlbumId={activeStudioAlbumId ?? generalStudioAlbums[0]?.id}
                          onBackHome={() => setView('home')}
                          onOpenReels={isVisible('reels') ? (reelsTeam ? () => openTeam(reelsTeam) : () => setView('reels')) : undefined}
                          onOpenAlbumOffer={(context) => { setAlbumCheckoutContext(context); setPostAlbumOfferOpen(true); }}
                          onOpenVideoCredits={() => {
                            setAccountInitialTab('tokens');
                            setView('account');
                          }}
                          onActivityChange={setStudioActivity}
                          externalCommand={studioCommand}
                          onCommandReply={(reply) => addConversationMessage('assistant', reply)}
                        /> : <div className="ds-empty"><Images size={24} /><p>Escolha um álbum publicado para começar.</p>{isVisible('studio') && (<button type="button" className="ds-btn ds-btn-primary" onClick={openStudioInChat}>Escolher álbum</button>)}</div>}
                      </Suspense>
                    </section>
                  )}

                  {view === 'creatives' && (
                    <section className="ms-conversation-card ms-conversation-tool" aria-label="Estúdio Editorial de Carrossel e Artes IA">
                      <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando Estúdio Editorial…</p></div>}>
                        <CreativePostStudio mode="carousel" onBackHome={() => setView('home')} />
                      </Suspense>
                    </section>
                  )}

                  {view === 'reels' && auth.userId && (
                    <section className="ms-conversation-card ms-conversation-tool" aria-label="Time de Conteúdo dentro do chat">
                      <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando Time de Conteúdo…</p></div>}>
                        <ReelsStudio
                          userId={auth.userId}
                          embedded
                          onActivityChange={setReelsActivity}
                          initialRequest={reelsRequest.text}
                          requestId={reelsRequest.id}
                          command={reelsCommand}
                          onCommandResult={(reply) => addConversationMessage('assistant', reply)}
                        />
                      </Suspense>
                    </section>
                  )}

                  {view === 'crm-erp' && (
                    <section className="ms-conversation-card ms-conversation-tool" aria-label="CRM e Financeiro dentro do chat">
                      <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando CRM &amp; Financeiro…</p></div>}>
                        <BusinessSuiteChatFlow
                          externalPrompt={crmErpPrompt}
                          onClose={() => setView('home')}
                        />
                      </Suspense>
                    </section>
                  )}
                </div>
              )}

              {isWelcomeChat && (
                <>
                  <div className="ms-welcome-header">
                    <h2>{auth.state === 'authenticated' ? `Olá, ${firstName}. O que vamos criar hoje?` : 'O que vamos criar hoje?'}</h2>
                  </div>
                  {view === 'home' && auth.state === 'authenticated' && isVisible('brand-launch') && <ChatRecentBrands brands={availableBusinesses} disabled={creationActions.disabled}
                    onResume={brand => { selectBusiness(brand); openSavedBrandForTool('complete', brandEntryHref('complete') + '&pick=brand&brandRun=' + encodeURIComponent(brand.runId)); }}
                    onBrowse={() => openSavedBrandForTool('complete')} />}
                  <ChatCreationShowcase {...creationActions} />
                </>
              )}

              {creationWindowActive && (
                <CreationWorkspaceWindow title={creationWindowTitle} minimized={creationWindowMinimized}
                  onMinimize={() => setCreationWindowMinimized(true)} onClose={closeCreationWindow}
                  site={view === 'site-studio'} footer={windowCommand}>
                  {commercialChat && (
                    <section className="mx-auto w-full max-w-5xl space-y-3 px-4 py-3" aria-label="Vídeo publicitário no chat">
                      <BrandVideoExample kind="commercial" />
                      {auth.state==='authenticated'&&isVisible('brand-launch')&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 p-3"><span className="text-sm">Já cadastrou sua empresa? Reutilize a foto e a identidade.</span><button type="button" className="min-h-11 rounded-xl border border-white/20 px-3 text-sm font-semibold hover:bg-white/10" onClick={()=>openSavedBrandForTool('commercial')}>Usar marca existente</button></div>}
                      {auth.state === 'authenticated' ? <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Abrindo estúdio…</p></div>}>
                        <AdVideoStudio key={auth.userId} embedded quickCommercial externalPrompt={adVideoPrompt.owner===auth.userId ? adVideoPrompt : undefined} externalImageBatch={adVideoImageBatch.owner===auth.userId ? adVideoImageBatch : undefined} onActivityChange={reportAdVideoActivity} onComposerAvailableChange={setCommercialComposerAvailable} onAssistantReply={replyAdVideo} />
                      </Suspense> : <button type="button" className="ds-btn ds-btn-primary w-full" onClick={() => setQuickAuthOpen(true)}>Entrar para criar meu vídeo</button>}
                    </section>
                  )}
                  {view === 'influencer' && influencerTeam && (
                    <>
                      {influencerStep < 2 && <div className="mx-auto w-full max-w-[880px] px-4 pt-3">
                        <BrandVideoExample kind="influencer" />
                      </div>}
                      <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando UGC…</p></div>}>
                        <InfluencerWizard
                          key={auth.userId ?? 'visitor'}
                          team={influencerTeam}
                          variant="workspace"
                          embedded
                          onClose={closeCreationWindow}
                          onWorkspaceActivityChange={setInfluencerActivity}
                          onStepChange={setInfluencerStep}
                          onUseSavedBrand={auth.state === 'authenticated' && isVisible('brand-launch') ? () => openSavedBrandForTool('influencer') : undefined}
                          onCreditsChange={(credits) => setProfile((current) => current ? { ...current, credits } : current)}
                        />
                      </Suspense>
                    </>
                  )}

                  {view === 'site-studio' && (
                    <>
                      <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Abrindo modelos de site…</p></div>}>
                        <ChatSiteGallery key={auth.userId??'visitor'} ownerId={auth.state==='authenticated'?auth.userId??undefined:undefined} inChat searchRequest={siteSearchRequest ?? undefined} editRequest={siteEditRequest ?? undefined} onEditReply={replySiteEdit} onSelectedName={onSiteSelected} onUseSavedBrand={auth.state==='authenticated'&&isVisible('brand-launch')?()=>openSavedBrandForTool('website'):undefined} />
                      </Suspense>
                    </>
                  )}

                  {view === 'brand-launch' && (
                    <>
                      <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Abrindo Brand Studio…</p></div>}>
                        <BrandLaunchWorkspace
                          key={auth.userId ?? 'visitor'}
                          ownerId={auth.userId ?? undefined}
                          initialDirectBrief={pendingBrandBrief}
                          onRequireAuth={(brief) => { setPendingBrandBrief(brief ?? null); setQuickAuthOpen(true); }}
                          embedded
                          requestedTool={searchParams.get('tool')}
                          pickExistingBrand={searchParams.get('pick') === 'brand'}
                          preferredBrandRunId={searchParams.get('pick') === 'brand' ? searchParams.get('brandRun') ?? undefined : undefined}
                          onExistingBrandPicked={() => router.replace(brandEntryHref(parseBrandEntryTool(searchParams.get('tool'))))}
                          externalPrompt={brandLaunchPrompt}
                          onChatReply={message => addConversationMessage('assistant', message)}
                          onComposerContextChange={setBrandContext}
                          onEntryToolChange={tool => { if (searchParams.get('tool') !== tool) router.replace(brandEntryHref(tool)); }}
                          onActiveBusinessChange={selectBusiness}
                          onPromptConsumed={id => setBrandLaunchPrompt(current => current.id === id ? { id, text: '' } : current)}
                          influencerEnabled={configuredVisibility.influencer}
                          onCreditsChange={(credits) => setProfile(current => current ? { ...current, credits } : current)}
                        />
                      </Suspense>
                    </>
                  )}

                </CreationWorkspaceWindow>
              )}

              {creationWindowActive && creationWindowMinimized && (
                <RestoreCreationWorkspace title={creationWindowTitle} onRestore={() => setCreationWindowMinimized(false)} onClose={closeCreationWindow} />
              )}

              {/* Clean, minimalist chat input */}
              <div className="ms-chat-hero" data-tour="composer">
                {creationSurface === 'compact' && <ChatCreationDock {...creationActions} />}

                <div
                  className={cn('ms-chat-hero-box', homeDragOver && 'is-dragover')}
                  onDragOver={(e) => { e.preventDefault(); setHomeDragOver(true); }}
                  onDragLeave={() => setHomeDragOver(false)}
                  onDrop={(e) => { e.preventDefault(); setHomeDragOver(false); handleHomeFileUpload(e.dataTransfer.files); }}
                >
                  {activeComposerContext && (
                    <div className="ms-v2-composer-context" aria-live="polite" aria-label="Ferramenta ativa">
                      <span className="ms-v2-context-dot" aria-hidden="true" />
                      {activeComposerContext.label}{activeBusiness && view === 'brand-launch' ? ' · ' + activeBusiness.name : ''}
                    </div>
                  )}
                  {(homeAttachments.length > 0 || homeUploading) && (
                    <div className="ms-composer-attachments">
                      {homeAttachments.map((att) => (
                        <div key={att.path} className="ms-composer-att" title={att.name}>
                          {att.kind === 'image' && att.preview ? <img src={att.preview} alt={att.name} />
                            : att.kind === 'video' && att.preview ? <video src={att.preview} muted playsInline />
                            : <span className="ms-composer-att-file"><FileText size={14} strokeWidth={1.65} /><span>{att.name}</span></span>}
                          <button type="button" aria-label={`Remover ${att.name}`} onClick={() => removeHomeAttachment(att)}><X size={11} /></button>
                        </div>
                      ))}
                      {homeUploading && <div className="ms-composer-att ms-composer-att-loading"><LoaderCircle size={14} className="ms-spinner" /></div>}
                    </div>
                  )}
                  <textarea
                    ref={composerInputRef}
                    onPaste={(e) => { const files = Array.from(e.clipboardData.files); if (files.length) { e.preventDefault(); handleHomeFileUpload(files); } }}
                    className="ms-chat-hero-input"
                    value={freeText}
                    onChange={(e) => setFreeText(e.target.value)}
                    aria-label="Mensagem para o Clauthor"
                    placeholder={
                      activeComposerContext?.placeholder ?? (view === 'crm-erp'
                          ? 'Digite no chat: "lead Maria 11999998888 1500", "receita Consultoria 2000" ou "pagar para criar página"…'
                          : view === 'ad-video' || activeChatTeamId === CHAT_TEAM_AD_ID
                            ? 'Descreva seu produto, público ou o vídeo publicitário que deseja criar…'
                            : view === 'studio'
                              ? 'Peça no chat: "álbum de pets", "stories" ou envie sua foto…'
                              : 'Descreva o que você quer criar…')
                    }
                    rows={1}
                    disabled={routing}
                    autoFocus={!creationWindowActive && typeof window !== 'undefined' && window.innerWidth >= 768}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); routeFreeText(freeText); } }}
                  />
                  {homeUploadError && <p role="alert" className="px-3 text-xs">{homeUploadError}</p>}
                  {voiceNotice && <p role="status" className="px-3 text-xs opacity-75">{voiceNotice}</p>}
                  {dictating && <p role="status" className="px-3 text-xs">Ouvindo… toque no microfone para parar.</p>}
                  <style>{` .ms-chat-hero-tools .ms-chat-brand-picker { position:relative; min-width:0; max-width:min(180px,37vw); height:36px; flex:0 1 auto; padding:0 9px; gap:5px; overflow:hidden; } .ms-chat-brand-picker > svg { flex-shrink:0; } .ms-chat-brand-picker .ms-chat-brand-name { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .ms-chat-brand-picker > select { position:absolute; inset:0; width:100%; height:100%; opacity:0; cursor:pointer; } .ms-chat-brand-picker:focus-within { outline:2px solid var(--signal,#e83d53); outline-offset:2px; } .ms-chat-brand-picker.is-selected { color:var(--text); border-color:color-mix(in srgb,var(--signal,#e83d53) 55%,var(--border)); } .ms-chat-brand-picker.is-disabled { opacity:.55; } .ms-chat-brand-picker.is-disabled > select { cursor:not-allowed; } @media(max-width:767px){ .ms-chat-hero-tools .ms-chat-brand-picker { height:44px; max-width:min(152px,40vw); } }  .ms-chat-hero-tools .ms-mobile-tools-toggle { display:none; } @media (max-width: 767px) { .ms-chat-hero-tools .ms-mobile-tools-toggle { display:inline-flex; } .ms-chat-hero-tools[data-mobile-expanded="false"] > :not(.ms-mobile-tools-toggle):not(.ms-mobile-voice):not(.ms-mobile-brand) { display:none !important; } .ms-chat-hero-tools[data-mobile-expanded="true"] { flex-wrap:wrap; } .ms-chat-hero-bar { align-items:flex-end; } .ms-chat-hero-send { flex-shrink:0; } } `}</style>
                  <div className="ms-chat-hero-bar">
                    <div className="ms-chat-hero-tools is-minimal" data-mobile-expanded={mobileToolsOpen}>
                      <button type="button" className="ms-chat-icon-btn ms-mobile-tools-toggle" aria-label="Mais ferramentas" aria-expanded={mobileToolsOpen} onClick={() => setMobileToolsOpen(v => !v)}><Plus size={20}/></button>
                      <button type="button" className="ms-chat-icon-btn ms-mobile-voice" title="Ditado por voz (o navegador pode processar áudio externamente)" aria-label={dictating ? "Parar ditado" : "Ditar mensagem"} aria-pressed={dictating} disabled={routing} onClick={() => toggleDictation()}>{dictating ? <MicOff size={16}/> : <Mic size={16}/>}</button>
                      <button type="button" className="ms-chat-icon-btn" aria-label="Apps" aria-expanded={appsOpen} onClick={() => { if (auth.state !== 'authenticated') { setQuickAuthOpen(true); return; } setRequestedApp(undefined); setAppsOpen(v => !v); }}><Plug size={16}/></button>
                      
                      <label
                        className="ms-chat-icon-btn ms-chat-tool-pill"
                        data-tour="attach-btn"
                        title="Enviar foto do produto, documento, imagem ou vídeo"
                        aria-label="Anexar foto ou arquivo"
                      >
                        {homeUploading ? <LoaderCircle size={15} strokeWidth={1.65} className="ms-spinner" /> : <Paperclip size={15} strokeWidth={1.65} />}
                        <span className="ms-chat-tool-label">Foto</span>
                        <input type="file" hidden multiple accept={HOME_ACCEPTED_TYPES.join(',')} onChange={(e) => { const files = Array.from(e.currentTarget.files ?? []); e.currentTarget.value = ''; void handleHomeFileUpload(files); }} />
                      </label>
                      {view === 'home' && auth.userId && (availableBusinesses.length > 0 || activeBusiness) && (
                        <label className={cn('ms-chat-icon-btn ms-chat-tool-pill ms-mobile-brand ms-chat-brand-picker', activeBusiness && 'is-selected', (routing || sending || homeUploading) && 'is-disabled')} title={activeBusiness ? `Marca ativa: ${activeBusiness.name}. Os atalhos reutilizam esta marca. Digite “lembre que ...” para guardar uma informação. Selecione Sem marca para criar separadamente.` : 'Escolher marca para este chat'}>
                          <BriefcaseBusiness size={15} strokeWidth={1.65} aria-hidden="true" />
                          <span className="ms-chat-brand-name" aria-hidden="true">{activeBusiness?.name ?? 'Marca'}</span>
                          <ChevronDown size={12} strokeWidth={1.7} aria-hidden="true" />
                          <select aria-label="Marca do chat" value={activeBusiness?.projectId ?? ''}
                            disabled={routing || sending || homeUploading}
                            onChange={event => selectBusiness(availableBusinesses.find(b => b.projectId === event.target.value) ?? (activeBusiness?.projectId === event.target.value ? activeBusiness : null))}>
                            <option value="">Sem marca selecionada</option>
                            {availableBusinesses.map(b => <option key={b.projectId} value={b.projectId}>{b.name}</option>)}
                            {activeBusiness && !availableBusinesses.some(b => b.projectId === activeBusiness.projectId) && <option value={activeBusiness.projectId}>{activeBusiness.name}</option>}
                          </select>
                        </label>
                      )}
                      {isVisible('studio') && (<button
                        type="button"
                        className="ms-chat-icon-btn ms-chat-tool-pill"
                        title="Escolher fotos prontas dos álbuns"
                        aria-label="Escolher fotos do álbum"
                        onClick={() => setAlbumPickerOpen(true)}
                      >
                        <Images size={15} strokeWidth={1.65} />
                        <span className="ms-chat-tool-label">Álbuns</span>
                      </button>)}
                      <button
                        type="button"
                        className="ms-chat-icon-btn"
                        data-tour="library-btn"
                        title="Abrir Biblioteca de Conhecimento"
                        aria-label="Abrir Biblioteca"
                        onClick={() => setView('library')}
                      >
                        <BookOpen size={15} strokeWidth={1.65} />
                      </button>
                      <button
                        type="button"
                        className="ms-chat-icon-btn"
                        title={activeNiche ? `Segmento: ${activeNiche} (clique para alterar)` : 'Definir segmento da empresa'}
                        aria-label="Configurar segmento da empresa"
                        onClick={() => setSegmentModalOpen(true)}
                      >
                        <Compass size={15} strokeWidth={1.65} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="ms-chat-hero-send"
                      onClick={() => routeFreeText(freeText)}
                      disabled={routing || homeUploading || (!freeText.trim() && homeAttachments.length === 0) || !!siteEditRequest}
                      title="Enviar mensagem (Enter)"
                      aria-label="Enviar mensagem"
                    >
                      {routing ? <LoaderCircle size={15} className="ms-spinner" /> : <ArrowUp size={16} strokeWidth={1.85} />}
                    </button>
                  </div>
                </div>

                {appsOpen && auth.state === 'authenticated' && <section aria-label="Clauthor Apps" className="mt-3 rounded-2xl border p-4"><div className="mb-3 flex items-center justify-between"><strong>Clauthor Apps</strong><button type="button" aria-label="Fechar apps" onClick={() => setAppsOpen(false)}><X size={16}/></button></div><GoogleMcpPanel key={auth.userId} requestedApp={requestedApp}/><DirectMcpPanel key={`direct-${auth.userId}`} requestedApp={requestedApp}/><ComposioPanel key={`composio-${auth.userId}`} requestedApp={requestedApp} hideInactive/><details className="mt-3"><summary className="cursor-pointer text-sm">Mais integrações e permissões</summary><ConnectorHubPanel compact hideGoogle/></details></section>}
                {/* Live Shared Album Selection Strip — synced 1:1 with /estudio and Studio panel */}
                {view === 'studio' && sharedSelection.selectedScenes.length > 0 && (
                  <div
                    role="region"
                    aria-label="Fotos selecionadas do álbum"
                    style={{
                      marginTop: 10,
                      borderRadius: 16,
                      border: '1px solid var(--border)',
                      background: 'var(--surface-2)',
                      padding: '10px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
                        {sharedSelection.selectedScenes.length} {sharedSelection.selectedScenes.length === 1 ? 'foto selecionada' : 'fotos selecionadas'} do álbum
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="ds-btn ds-btn-ghost ds-btn-sm"
                          onClick={() => setAlbumPickerOpen(true)}
                        >
                          <Plus size={12} /> Alterar fotos
                        </button>
                        <button
                          type="button"
                          className="ds-btn ds-btn-primary ds-btn-sm"
                          onClick={() => {
                            const targetAlbumId = sharedSelection.albumId || sharedSelection.selectedScenes[0]?.albumId;
                            const targetAlbum = publishedAlbums.find((a) => a.id === targetAlbumId);
                            if (targetAlbumId && targetAlbum) openStudioAlbumInChat(targetAlbumId, targetAlbum.title);
                          }}
                        >
                          Criar com estas fotos <ArrowRight size={12} />
                        </button>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
                      {sharedSelection.selectedScenes.map((scene) => (
                        <div
                          key={scene.id}
                          style={{
                            position: 'relative',
                            width: 54,
                            height: 68,
                            flexShrink: 0,
                            borderRadius: 10,
                            overflow: 'hidden',
                            border: '1px solid var(--border)',
                          }}
                        >
                          <img
                            src={scene.src}
                            alt={scene.title}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                          <button
                            type="button"
                            aria-label={`Remover ${scene.title}`}
                            onClick={() => removeSharedAlbumScene(scene.id)}
                            style={{
                              position: 'absolute',
                              top: 2,
                              right: 2,
                              width: 18,
                              height: 18,
                              borderRadius: 999,
                              background: 'rgba(0,0,0,0.75)',
                              color: '#fff',
                              border: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                            }}
                          >
                            <X size={11} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {isVisible('studio') && albumPickerOpen && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Selecionar fotos dos álbuns"
                    onClick={(e) => {
                      if (e.target === e.currentTarget) setAlbumPickerOpen(false);
                    }}
                    style={{
                      position: 'fixed',
                      inset: 0,
                      zIndex: 110,
                      background: 'rgba(0,0,0,0.72)',
                      backdropFilter: 'blur(6px)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 12,
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        maxWidth: 880,
                        maxHeight: '88dvh',
                        display: 'flex',
                        flexDirection: 'column',
                        borderRadius: 22,
                        border: '1px solid var(--border-2)',
                        background: 'var(--surface)',
                        boxShadow: '0 24px 64px rgba(0,0,0,0.65)',
                        overflow: 'hidden',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
                        <div>
                          <strong style={{ fontSize: 15, color: 'var(--text)' }}>Seletor rápido de álbuns</strong>
                          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                            {sharedSelection.selectedSceneIds.length}/15 selecionadas · sincronizado com o Estúdio e o Chat
                          </div>
                        </div>
                        <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setAlbumPickerOpen(false)} aria-label="Fechar seletor">
                          <X size={16} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '10px 18px', borderBottom: '1px solid var(--border)' }}>
                        <button
                          type="button"
                          className={`ds-btn ds-btn-sm ${albumPickerTabId === 'all' ? 'ds-btn-primary' : 'ds-btn-ghost'}`}
                          onClick={() => setAlbumPickerTabId('all')}
                        >
                          Álbuns gerais
                        </button>
                        {publishedAlbums.map((alb) => (
                          <button
                            key={alb.id}
                            type="button"
                            className={`ds-btn ds-btn-sm ${albumPickerTabId === alb.id ? 'ds-btn-primary' : 'ds-btn-ghost'}`}
                            onClick={() => setAlbumPickerTabId(alb.id)}
                          >
                            {alb.scenes.every(isChristmasScene) && !isChristmasText(alb.title) ? `${alb.title} · Natal` : alb.title} ({alb.scenes.length})
                          </button>
                        ))}
                      </div>
                      {albumPickerTabId === 'all' && generalStudioAlbums.length === 0 && <p style={{ padding: '12px 18px', fontSize: 13 }}>Nenhum álbum geral publicado ainda. Selecione uma coleção específica acima.</p>}
                      <div style={{ overflowY: 'auto', padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))', gap: 12 }}>
                        {(albumPickerTabId === 'all'
                          ? generalStudioAlbums.flatMap((alb) => alb.scenes.map((s) => ({ ...s, albumId: alb.id })))
                          : (publishedAlbums.find((a) => a.id === albumPickerTabId)?.scenes ?? []).map((s) => ({ ...s, albumId: albumPickerTabId }))
                        ).slice(0, 60).map((scene) => {
                          const picked = sharedSelection.selectedSceneIds.includes(scene.id);
                          return (
                            <button
                              key={`${scene.albumId}-${scene.id}`}
                              type="button"
                              onClick={() => {
                                if (sharedSelection.selectedScenes.some(s => s.albumId !== scene.albumId || s.subjectType !== scene.subjectType)) clearSharedAlbumSelection();
                                toggleSharedAlbumScene({
                                  id: scene.id,
                                  albumId: scene.albumId,
                                  title: scene.title,
                                  src: scene.src,
                                  storagePath: scene.storagePath,
                                  subjectType: scene.subjectType,
                                });
                              }}
                              style={{
                                position: 'relative',
                                aspectRatio: '4/5',
                                borderRadius: 14,
                                overflow: 'hidden',
                                border: picked ? '2px solid #E5484D' : '1px solid var(--border)',
                                padding: 0,
                                cursor: 'pointer',
                                textAlign: 'left',
                                background: '#111',
                              }}
                            >
                              <img src={scene.src} alt={scene.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }} />
                              {picked && (
                                <span style={{ position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 999, background: '#E5484D', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <Check size={13} />
                                </span>
                              )}
                              <div style={{ position: 'absolute', insetInline: 0, bottom: 0, padding: '18px 8px 6px', background: 'linear-gradient(to top, rgba(0,0,0,0.85), transparent)', color: '#fff', fontSize: 11, fontWeight: 600 }}>
                                {scene.title}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 18px', borderTop: '1px solid var(--border)', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => clearSharedAlbumSelection()}>
                          Limpar seleção
                        </button>
                        <button
                          type="button"
                          className="ds-btn ds-btn-primary ds-btn-sm"
                          disabled={!pickerTargetId}
                          onClick={() => {
                            const targetAlbumId = pickerTargetId;
                            const targetAlbum = publishedAlbums.find((a) => a.id === targetAlbumId);
                            if (!targetAlbumId || !targetAlbum) return;
                            setAlbumPickerOpen(false);
                            openStudioAlbumInChat(targetAlbumId, targetAlbum.title);
                          }}
                        >
                          {sharedSelection.albumId === pickerTargetId && sharedSelection.selectedSceneIds.length ? `Usar ${sharedSelection.selectedSceneIds.length} fotos` : 'Abrir álbum'} no Estúdio <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {homeUploadError && <div className="ms-chat-error" style={{ marginTop: 8 }}><AlertCircle size={13} /> {homeUploadError}</div>}
                {error && <div className="ms-chat-error" style={{ marginTop: 12 }}><AlertCircle size={13} /> {error}</div>}
              </div>

              {isWelcomeChat && (() => {
                const applyTemplatePrompt = (promptText: string) => {
                  setFreeText(promptText);
                  window.setTimeout(() => composerInputRef.current?.focus(), 20);
                };
                const areaTabs: Array<{ id: 'all' | 'videos' | 'criacao' | 'financas'; label: string }> = [
                  { id: 'all', label: 'Essenciais' },
                  ...(isVisible('influencer') || isVisible('reels') || isVisible('ad-video')
                    ? [{ id: 'videos' as const, label: 'Vídeos' }]
                    : []),
                  { id: 'criacao', label: 'Criação' },
                  { id: 'financas', label: 'Finanças' },
                ];
                const visibleArea = areaTabs.some(tab => tab.id === templateArea) ? templateArea : 'all';
                return (
                  <div className="ms-welcome-templates">
                    <div className="ms-v2-explore" role="group" aria-label="Outras ferramentas e modelos">
                      <ChatCreationSecondary {...creationActions} />
                      <button
                        type="button"
                        className="ms-v2-explore-button"
                        onClick={() => setShowMoreSuggestions((prev) => !prev)}
                        aria-expanded={showMoreSuggestions}
                        title="Explorar modelos e sugestões de criação"
                      >
                        <Plus size={13} strokeWidth={1.65} aria-hidden="true" />
                        <span>{showMoreSuggestions ? 'Ocultar modelos' : 'Explorar modelos'}</span>
                      </button>
                    </div>

                    {showMoreSuggestions && (
                      <>
                    <div className="ms-template-tabs" role="tablist" aria-label="Categorias de sugestões">
                      {areaTabs.map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={visibleArea === tab.id}
                          className={cn('ms-template-tab', visibleArea === tab.id && 'is-active')}
                          onClick={() => setTemplateArea(tab.id)}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="ms-mission-grid" aria-label="Sugestões rápidas">
                      {visibleArea === 'all' && (
                        <>
                          {isVisible('ad-video') && (<button type="button" className="ms-mission-card" onClick={openAdTeamInChat}>
                            <span className="ms-mission-icon"><Film size={15} strokeWidth={1.65} /></span>
                            <div>
                              <strong>Time Publicitário</strong>
                              <span>Anúncios, roteiros, storyboard e vídeos comerciais</span>
                            </div>
                          </button>)}
                          <button type="button" className="ms-mission-card" onClick={() => setView('library')}>
                            <span className="ms-mission-icon"><BookOpen size={15} strokeWidth={1.65} /></span>
                            <div>
                              <strong>Biblioteca de Conhecimento</strong>
                              <span>Produtos, marcas e documentos do ClauThor</span>
                            </div>
                          </button>
                          {isVisible('reels') && reelsTeam && (
                            <button type="button" className="ms-mission-card" onClick={() => openTeam(reelsTeam)}>
                              <span className="ms-mission-icon"><Clapperboard size={15} strokeWidth={1.65} /></span>
                              <div>
                                <strong>Time de Conteúdo (Reels)</strong>
                                <span>Dualidade 50/50 e exportação 9:16</span>
                              </div>
                            </button>
                          )}
                          {isVisible('studio') && (<button type="button" className="ms-mission-card" onClick={openStudioInChat}>
                            <span className="ms-mission-icon"><Images size={15} strokeWidth={1.65} /></span>
                            <div>
                              <strong>Estúdio de Álbuns</strong>
                              <span>Artes de produto em Reels, Stories e Feed</span>
                            </div>
                          </button>)}
                        </>
                      )}

                      {visibleArea === 'videos' && (
                        <>
                          {isVisible('influencer') && (
                            <button type="button" className="ms-mission-card" onClick={openInfluencerInChat}>
                              <span className="ms-mission-icon"><Film size={16} /></span>
                              <div>
                                <strong>UGC</strong>
                                <span>Crie vídeos estilo UGC com IA e vídeos com seu produto</span>
                              </div>
                            </button>
                          )}
                          {isVisible('reels') && reelsTeam && (
                            <button type="button" className="ms-mission-card" onClick={() => openTeam(reelsTeam)}>
                              <span className="ms-mission-icon"><Clapperboard size={16} /></span>
                              <div>
                                <em className="ms-mission-tag">ESTÚDIO · 9:16</em>
                                <strong>Reels Studio IA (4 Formatos)</strong>
                                <span>Produza e edite vídeos verticais com sua marca</span>
                              </div>
                            </button>
                          )}
                          {isVisible('reels') && (<button
                            type="button"
                            className="ms-mission-card"
                            onClick={() => applyTemplatePrompt('Crie um roteiro de vídeo hypado 9:16 (estilo TikTok/Reels UGC) com gancho de 3 segundos impossível de ignorar, cortes rápidos, prova visual e CTA de venda.')}
                          >
                            <span className="ms-mission-icon"><Flame size={16} /></span>
                            <div>
                              <em className="ms-mission-tag">MODELO · VIRAL</em>
                              <strong>Vídeo Hypado (Hook 3 Segundos)</strong>
                              <span>Modelo UGC dinâmico focado em retenção máxima</span>
                            </div>
                          </button>)}
                          {isVisible('ad-video') && (<button
                            type="button"
                            className="ms-mission-card"
                            onClick={() => applyTemplatePrompt('Crie 3 roteiros de vídeo-anúncio de alta conversão para Meta e TikTok Ads (estrutura Dor → Prova → Oferta Irresistível) com direção de cena.')}
                          >
                            <span className="ms-mission-icon"><Zap size={16} /></span>
                            <div>
                              <em className="ms-mission-tag">MODELO · ADS</em>
                              <strong>Anúncio em Vídeo de Alta Conversão</strong>
                              <span>3 variações de criativo prontas para rodar</span>
                            </div>
                          </button>)}
                        </>
                      )}

                      {visibleArea === 'criacao' && (
                        <>
                          {isVisible('studio') && (<button type="button" className="ms-mission-card" onClick={openStudioInChat}>
                            <span className="ms-mission-icon"><Images size={16} /></span>
                            <div>
                              <em className="ms-mission-tag">ÁLBUNS · NO CHAT</em>
                              <strong>Fotos de produto e ensaios</strong>
                              <span>1 foto dispara todos os cenários em Reels, Stories e Feed</span>
                            </div>
                          </button>)}
                          <button
                            type="button"
                            className="ms-mission-card"
                            onClick={() => applyTemplatePrompt('Monte uma campanha completa 360° com direção criativa e design (paleta, tipografia, layout de 5 criativos), copy de anúncios e landing page.')}
                          >
                            <span className="ms-mission-icon"><Megaphone size={16} /></span>
                            <div>
                              <em className="ms-mission-tag">AGÊNCIA · 360°</em>
                              <strong>Campanha 360° (Design + Copy + Ads)</strong>
                              <span>Time de Marketing Full-Stack entrega tudo pronto</span>
                            </div>
                          </button>
                          {isVisible('creatives') && (<button
                            type="button"
                            className="ms-mission-card"
                            onClick={() => applyTemplatePrompt('Crie um carrossel viral minimalista de 7 slides para Instagram com capa magnética, direção visual slide a slide e legenda pronta com CTA para salvar.')}
                          >
                            <span className="ms-mission-icon"><LayoutGrid size={16} /></span>
                            <div>
                              <em className="ms-mission-tag">MODELO · SOCIAL</em>
                              <strong>Carrossel Viral Editorial (7 Slides)</strong>
                              <span>Estrutura visual limpa para salvamentos e leads</span>
                            </div>
                          </button>)}
                          {isVisible('brand-launch') && (<button
                            type="button"
                            className="ms-mission-card"
                            onClick={() => applyTemplatePrompt('Crie um kit completo de posicionamento e identidade visual para minha marca: paleta minimalista, tom de voz, promessa única e bio otimizada.')}
                          >
                            <span className="ms-mission-icon"><Compass size={16} /></span>
                            <div>
                              <em className="ms-mission-tag">MODELO · MARCA</em>
                              <strong>Direção Visual &amp; Posicionamento</strong>
                              <span>Estética premium, paleta e mensagem de autoridade</span>
                            </div>
                          </button>)}
                        </>
                      )}

                      {visibleArea === 'financas' && (
                        <>
                          <button
                            type="button"
                            className="ms-mission-card"
                            onClick={() => applyTemplatePrompt('Atue como meu Diretor Financeiro: faça um raio-X de lucro e margem do meu negócio, calcule ponto de equilíbrio e aponte onde aumentar a margem líquida imediatamente.')}
                          >
                            <span className="ms-mission-icon"><BarChart3 size={16} /></span>
                            <div>
                              <em className="ms-mission-tag">FINANÇAS · LUCRO</em>
                              <strong>Raio-X de Lucro &amp; Precificação</strong>
                              <span>Margem líquida, markup real e ponto de equilíbrio</span>
                            </div>
                          </button>
                          <button
                            type="button"
                            className="ms-mission-card"
                            onClick={() => applyTemplatePrompt('Calcule meu orçamento ideal de escala em tráfego pago: simule cenários conservador, realista e agressivo com CAC, ticket médio, LTV e ROAS mínimo.')}
                          >
                            <span className="ms-mission-icon"><TrendingUp size={16} /></span>
                            <div>
                              <em className="ms-mission-tag">FINANÇAS · ESCALA</em>
                              <strong>Simulador de Escala, CAC &amp; ROAS</strong>
                              <span>Projeção financeira antes de investir em anúncios</span>
                            </div>
                          </button>
                          <button
                            type="button"
                            className="ms-mission-card"
                            onClick={() => applyTemplatePrompt('Monte um plano prático de 30 dias para blindar meu fluxo de caixa, cortar custos invisíveis e criar reserva de caixa sem frear o crescimento.')}
                          >
                            <span className="ms-mission-icon"><CreditCard size={16} /></span>
                            <div>
                              <em className="ms-mission-tag">FINANÇAS · CAIXA</em>
                              <strong>Blindagem de Caixa &amp; Corte de Custos</strong>
                              <span>Plano de 30 dias para proteger margem e liquidez</span>
                            </div>
                          </button>
                          {legalTeam && (
                            <button type="button" className="ms-mission-card" onClick={() => openTeam(legalTeam)}>
                              <span className="ms-mission-icon"><Scale size={16} /></span>
                              <div>
                                <em className="ms-mission-tag">JURÍDICO · RISCO</em>
                                <strong>Revisão de Contratos &amp; Cláusulas</strong>
                                <span>Proteja o caixa identificando multas e riscos</span>
                              </div>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                      </>
                    )}
                  </div>
                );
              })()}

            </div>
            </AgentWorkspaceLayout>
          )}

          {/* ── Propostas & Contratos nativo dentro do painel /space ── */}
          {view === 'propostas' && (
            <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando Propostas &amp; Contratos…</p></div>}>
              <ProposalsWorkspace embedded />
            </Suspense>
          )}

          {/* ── Biblioteca de Conhecimento (RAG, Produtos, Marcas & Documentos) ── */}
          {view === 'library' && (
            <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando Biblioteca…</p></div>}>
              <KnowledgeLibraryPanel
                onCreateAdWithProduct={(productId, brandId) => {
                  setAdPreselect({ productId, brandId: brandId ?? null });
                  setActiveChatTeamId(CHAT_TEAM_AD_ID);
                  setAdTeamActivatedNotice(true);
                  addConversationMessage(
                    'assistant',
                    'Time Publicitário ativado com o produto selecionado da sua Biblioteca.',
                  );
                  setView('ad-video');
                }}
              />
            </Suspense>
          )}

          {/* ── Legacy details for direct links and contracted solutions ── */}
          {view === 'agents' && (
            <TeamsDirectoryView
              teams={displayTeams}
              catalogAgents={directoryAgents}
              catalogError={directoryError}
              authenticated={auth.state === 'authenticated'}
              onRefreshCatalog={() => { void loadWorkspace(); }}
              inspectedTeamId={searchParams.get('team')}
              inspectedAgentId={searchParams.get('agent')}
              onInspectTeam={(id) => router.push(teamDirectoryHref(id))}
              onInspectAgent={(id) => router.push(teamDirectoryHref(null, id))}
              onCloseInspector={() => router.replace(teamDirectoryHref())}
              subscribedTeamIds={subscribedTeamIds}
              hasFullAccess={hasFullAccess}
              search={agentSearch}
              onSearchChange={setAgentSearch}
              category={agentCategory}
              onCategoryChange={setAgentCategory}
              getTeamCategory={getTeamCategory}
              onOpenTeam={openTeam}
              onHireTeam={(team) => { void handleInstantTeamUpgrade(team); }}
              checkoutFeedback={checkoutFeedback}
            />
          )}

          {/* ── History + Unified Creatives Library & Global Brand Kit view ── */}
          {view === 'history' && (
            <div className="ms-history-view">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
                <div style={{ display: 'inline-flex', padding: 4, borderRadius: 999, border: '1px solid var(--border)', background: 'var(--surface)' }} role="tablist" aria-label="Abas do histórico">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={historyTab === 'conversations'}
                    onClick={() => setHistoryTab('conversations')}
                    style={{
                      padding: '7px 14px',
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 600,
                      border: 0,
                      cursor: 'pointer',
                      background: historyTab === 'conversations' ? 'var(--text)' : 'transparent',
                      color: historyTab === 'conversations' ? 'var(--bg)' : 'var(--text-2)',
                    }}
                  >
                    Conversas
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={historyTab === 'creatives'}
                    onClick={() => setHistoryTab('creatives')}
                    style={{
                      padding: '7px 14px',
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 600,
                      border: 0,
                      cursor: 'pointer',
                      background: historyTab === 'creatives' ? 'var(--text)' : 'transparent',
                      color: historyTab === 'creatives' ? 'var(--bg)' : 'var(--text-2)',
                    }}
                  >
                    Criativos salvos
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {isVisible('studio') && <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => router.push('/space?view=activity&tab=albums')}
                    style={{ fontSize: 12 }}
                  >
                    <Images size={13} /> Meus Álbuns
                  </button>}
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => setView('activity')}
                    style={{ fontSize: 12 }}
                  >
                    <BarChart3 size={13} /> Painel &amp; Créditos
                  </button>
                  <button
                    type="button"
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    onClick={() => setView('account')}
                    style={{ fontSize: 12 }}
                  >
                    Configurar Brand Kit em Minha Conta
                  </button>
                </div>
              </div>

              {historyTab === 'creatives' ? (
                <>
                {auth.userId && isVisible('brand-launch') && <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4" aria-label="Projetos de marca"><div><h2 className="text-base font-semibold">Minhas marcas</h2><p className="text-xs text-muted-foreground">Retome seus logos, campanhas, mockups e sites de marca.</p></div><button type="button" className="ds-btn ds-btn-secondary" onClick={() => openSavedBrandForTool('complete')}>Ver minhas marcas <ArrowRight size={15}/></button></section>}
                <CreativesLibraryPanel
                  userId={auth.userId ?? undefined}
                  section="creatives"
                  onOpenStudio={() => setView('studio')}
                  onOpenReels={() => { if (isVisible('reels')) { if (reelsTeam) openTeam(reelsTeam); else setView('reels'); } }}
                  onOpenInfluencer={() => { if (isVisible('influencer')) { if (influencerTeam) openTeam(influencerTeam); else setView('influencer'); } }}
                />
                </>
              ) : (
                <>
                {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}
                <ConversationArchivePanel active={auth.userId && continuityHydratedFor === auth.userId ? conversationMessages : []} archives={mergeConversationArchives(readConversationArchive(auth.userId), remoteArchives?.owner === auth.userId ? remoteArchives?.entries ?? [] : [])} cloudStatus={remoteArchives?.owner === auth.userId ? remoteArchives?.status : undefined} search={historySearch} onResume={resumeArchivedConversation} onContinue={() => setView('home')} />
                <h2 className="mb-3 text-base font-semibold">Execuções de agentes</h2>
                <HistoryRunsView
                  runs={runs}
                  search={historySearch}
                  onSearchChange={setHistorySearch}
                  allTeams={allTeams}
                  needs={needs}
                  subscribedTeamIds={subscribedTeamIds}
                  onOpenTeam={openTeam}
                  onSelectNeed={selectNeed}
                  onGoToChat={() => setView('home')}
                />
                </>
              )}
            </div>
          )}

          {/* ── Real WhatsApp conversations, generated videos and current credits ── */}
          {view === 'activity' && auth.userId && (
            <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando acompanhamento…</p></div>}>
              <ActivityDashboard
                userId={auth.userId}
                albumsVisible={isVisible('studio')}
                initialCredits={profile.credits}
                onCreditsChange={(credits) => setProfile((current) => current ? { ...current, credits } : current)}
                onOpenInfluencer={() => influencerTeam && openTeam(influencerTeam)}
                onConnectWhatsApp={() => setShowWhatsappConnection(true)}
                onOpenStudio={() => setView('studio')}
                onBuyCredits={() => {
                  setAccountInitialTab('tokens');
                  setView('account');
                }}
              />
            </Suspense>
          )}

          {/* ── Briefing view ── */}
          {view === 'briefing' && !selectedNeed && (
            <div className="ds-empty"><p>Escolha uma solução para começar.</p><button className="ds-btn ds-btn-secondary ds-btn-sm" style={{ marginTop: 12 }} onClick={() => setView('solutions')}>Ver soluções</button></div>
          )}
          {view === 'briefing' && selectedNeed && (
            <BriefingWorkspace
              need={selectedNeed}
              values={briefingValues}
              onChange={(key, value) => setBriefingValues((c) => ({ ...c, [key]: value }))}
              onSubmit={submitBriefing}
              onBack={goHome}
              team={activeTeam ?? undefined}
            />
          )}

          {/* ── Preview view ── */}
          {view === 'preview' && selectedNeed && (
            <PreviewWorkspace
              need={selectedNeed}
              request={composedBriefing || composeMessage(selectedNeed, briefingValues, routedText)}
              source={`${routedText ? 'Sua descrição livre' : 'Briefing preenchido'}${briefingValues.anexo ? ' + arquivos anexados' : ''}`}
              starting={routing}
              onStart={startExecution}
              onBack={() => setView('briefing')}
              team={activeTeam ?? undefined}
              extra={disambiguation && (
                <div className="bw-notice">
                  <p>{disambiguation.reason}</p>
                  <div className="ms-disambiguation-btns">
                    {DISAMBIGUATION_OPTIONS.map((opt) => (
                      <button key={opt.needId} className="ms-disambiguation-btn" onClick={() => { const n = getNeedById(opt.needId); if (n) selectNeed(n); }}>{opt.label}</button>
                    ))}
                  </div>
                </div>
              )}
            />
          )}

          {/* ── Execution view ── */}
          {view === 'execution' && selectedNeed && (
            <ChatWorkspace
              title={selectedNeed.title}
              description={selectedNeed.description}
              onBack={goHome}
              team={activeTeam ?? undefined}
              liveTasks={liveTasks}
              isExecuting={sending}
              scrollToTopKey={effectiveFinalOutput ? (liveExecutionId ?? 'done') : ''}
              rightPanel={activeTeam ? (closeDrawer) => (
                <AgentLivePanel
                  embedded
                  executionId={liveExecutionId}
                  team={activeTeam}
                  tokenPercent={tokenPercent}
                  tokensRemaining={Math.max(0, profile.tokens_limit - profile.tokens_used - (profile.tokens_reserved ?? 0))}
                  isExecuting={sending}
                  onCompleted={handleLiveRunCompleted}
                  onCloseDrawer={closeDrawer}
                />
              ) : undefined}
              footer={
                pendingApproval ? (
                  <>
                    <p className="bw-footer-caption">{approvalBusy ? 'Registrando sua decisão…' : 'Revise o resultado acima antes de autorizar o próximo passo.'}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input className="min-w-0 flex-1 rounded-md border bg-transparent px-3 py-2 text-sm" aria-label="Decisão sobre a proposta pendente" placeholder="Digite ou dite: Aprovar" value={approvalText} disabled={approvalBusy} onChange={e => setApprovalText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submitApprovalText(); } }} />
                      <button type="button" className="bw-ghost" aria-label={dictating ? 'Parar ditado' : 'Ditar decisão'} disabled={approvalBusy} onClick={() => toggleDictation(true)}>{dictating ? <MicOff size={16} /> : <Mic size={16} />}</button>
                      <button type="button" className="bw-ghost" disabled={approvalBusy || dictating || !approvalText.trim()} onClick={submitApprovalText}>Enviar decisão</button>
                    </div>
                    {(approvalHint || voiceNotice) && <p role="status" className="bw-footer-caption">{approvalHint || voiceNotice}</p>}
                    <div className="bw-actions">
                      <button type="button" className="bw-ghost" disabled={approvalBusy} onClick={() => handleApproval('request_changes')}><RefreshCw size={13} /> Pedir ajustes</button>
                      <button type="button" className="bw-ghost" disabled={approvalBusy} onClick={() => handleApproval('reject')}><X size={13} /> Rejeitar</button>
                      <button type="button" className="bw-send" disabled={approvalBusy} onClick={() => handleApproval('approve')}><Check size={13} /> Aprovar</button>
                    </div>
                  </>
                ) : effectiveFinalOutput ? (
                  <>
                    <p className="bw-footer-caption">Resultado pronto. Copie, baixe ou ajuste seu pedido.</p>
                    <div className="bw-actions">
                      <button type="button" className="bw-ghost" onClick={() => copyToClipboard(effectiveFinalOutput)}>
                        {copiedResult ? <Check size={13} /> : <Copy size={13} />}
                        {copiedResult ? 'Copiado' : 'Copiar'}
                      </button>
                      <button type="button" className="bw-ghost" onClick={() => setView('briefing')}><RefreshCw size={13} /> Ajustar</button>
                      <button type="button" className="bw-send" onClick={() => startExecution()}><RefreshCw size={13} /> Refazer</button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="bw-footer-caption">
                      {executionError ? 'Não foi possível concluir. Você pode voltar ou tentar novamente.' : 'O time está analisando seu pedido e montando o resultado.'}
                    </p>
                    <div className="bw-actions">
                      <button type="button" className="bw-ghost" onClick={goHome}><Home size={13} /> Início</button>
                      {executionError && (
                        <button type="button" className="bw-send" onClick={() => startExecution()}><RefreshCw size={13} /> Tentar novamente</button>
                      )}
                    </div>
                  </>
                )
              }
            >
              {/* Compact execution status strip */}
              <div className={cn('bw-status-strip', `is-${executionPhase}`)}>
                <div className="bw-status-strip-left">
                  {sending && <LoaderCircle size={15} className="ms-spinner" />}
                  {!sending && executionPhase === 'done' && <CheckCircle2 size={15} />}
                  {!sending && executionPhase === 'error' && <AlertCircle size={15} />}
                  {!sending && executionPhase === 'awaiting_approval' && <ShieldCheck size={15} />}
                  <strong>
                    {sending
                      ? 'Analisando seu pedido…'
                      : executionPhase === 'done'
                        ? 'Análise concluída'
                        : PHASE_TEXT[executionPhase]}
                  </strong>
                </div>
                <div className="bw-status-strip-meta">
                  {(executionResult?.steps?.length || liveTasks.length) > 0 && (
                    <span>
                      {executionResult?.steps?.length ?? liveTasks.filter((t) => t.status === 'completed').length}/
                      {executionResult?.plan?.taskCount ?? liveTasks.length ?? activeTeam?.agents.length ?? 1} etapas
                    </span>
                  )}
                  {executionResult?.totalTokensUsed != null && executionResult.totalTokensUsed > 0 && (
                    <span>{tokensToWordsFull(executionResult.totalTokensUsed)} palavras</span>
                  )}
                </div>
              </div>

              {/* Active progress card while waiting for final deliverable */}
              {sending && !effectiveFinalOutput && (() => {
                const activeTask = liveTasks.find((t) => t.status === 'running' || t.status === 'working');
                const completedLive = liveTasks.filter((t) => t.status === 'completed').length;
                const totalLive = liveTasks.length || activeTeam?.agents.length || 1;
                return (
                  <div className="bw-working-card">
                    <div className="bw-working-card-head">
                      <span className="bw-live-dot" />
                      <strong>
                        {activeTask ? `${activeTask.agent_name} está analisando agora` : 'Organizando especialistas do time'}
                      </strong>
                      <span className="bw-working-card-count">{completedLive}/{totalLive}</span>
                    </div>
                    <p>
                      Assim que o time finalizar, o resultado completo e formatado aparece aqui no centro da tela — pronto para leitura, cópia e download.
                    </p>
                    {composedBriefing && (
                      <div className="bw-working-request">
                        <span>Seu pedido</span>
                        <p>{composedBriefing.length > 220 ? `${composedBriefing.slice(0, 220)}…` : composedBriefing}</p>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Primary formatted deliverable — front and center */}
              {effectiveFinalOutput && (
                <article
                  className="bw-result-card"
                  style={{ ['--result-accent' as string]: activeTeam?.accent ?? '#22c55e' }}
                >
                  <header className="bw-result-card-head">
                    <div className="bw-result-card-title">
                      <span className="bw-result-accent-dot" />
                      <div>
                        <span className="bw-result-eyebrow">Resultado final</span>
                        <h3>{selectedNeed.title}</h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="bw-result-copy-btn"
                      onClick={() => copyToClipboard(effectiveFinalOutput)}
                    >
                      {copiedResult ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedResult ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </header>
                  <div className="bw-result-card-body">
                    <ChatMessageBody text={effectiveFinalOutput} role="assistant" />
                  </div>
                </article>
              )}

              {executionError && (
                <div className="bw-notice is-error">
                  <AlertCircle size={14} />
                  <span>{executionError}</span>
                </div>
              )}

              {/* Knowledge sources */}
              {executionResult?.knowledgeSources && executionResult.knowledgeSources.length > 0 && (
                <div className="bw-sources-card">
                  <span className="bw-author">Fontes utilizadas (Biblioteca de Conhecimento)</span>
                  <div className="adv-source-list">
                    {executionResult.knowledgeSources.map((src, idx) => (
                      <div key={`${src.documentTitle}-${idx}`} className="bw-source-item">
                        <strong>{src.documentTitle}</strong>
                        <span className="bw-source-meta">
                          {src.sectionLabel} · relevância {Math.round(src.relevanceScore * 100)}%
                        </span>
                        <p>{src.snippet}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Individual agent steps tucked cleanly inside a collapsible accordion */}
              {executionResult?.steps && executionResult.steps.length > 0 && (
                <details className="bw-steps-disclosure" open={!effectiveFinalOutput}>
                  <summary>
                    <span className="bw-steps-disclosure-label">
                      <ChevronDown size={15} className="bw-steps-chevron" />
                      Ver etapas individuais dos agentes ({executionResult.steps.length})
                    </span>
                    <span className="bw-steps-disclosure-hint">
                      {executionResult.plan?.summary ? executionResult.plan.summary.slice(0, 68) : 'Detalhes de cada especialista'}
                    </span>
                  </summary>
                  <div className="bw-steps-list">
                    {executionResult.steps.map((step, i) => {
                      const role = activeTeam?.agents.find((a) => a.name === step.agentName)?.role;
                      return (
                        <div key={`${step.agentSlug}-${i}`} className="bw-step-card">
                          <div className="bw-step-card-head">
                            <span className="bw-step-num">{String(i + 1).padStart(2, '0')}</span>
                            <div className="bw-step-meta">
                              <strong>{step.agentName}</strong>
                              {role && <span>{role}</span>}
                            </div>
                            {step.status === 'completed' && (
                              <span className="bw-step-badge">Concluído</span>
                            )}
                          </div>
                          {step.output && (
                            <div className="bw-step-card-body">
                              <ChatMessageBody text={step.output} role="assistant" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </details>
              )}

              {/* Subtle scope / legal note at the bottom */}
              {executionNotice && (executionNotice.scope || executionNotice.limitations) && (
                <div className="bw-notice bw-notice-subtle">
                  <strong>Escopo e observações deste time</strong>
                  {executionNotice.scope && <p>{executionNotice.scope}</p>}
                  {executionNotice.limitations && <p>{executionNotice.limitations}</p>}
                </div>
              )}
            </ChatWorkspace>
          )}

          {/* ── Integrations view ── */}
          {view === 'integrations' && (
            <div className="ms-integrations">
              <div className="ms-integrations-header">
                <h2>Integrações</h2>
                <p>As integrações estão sendo preparadas para uma experiência mais segura e completa.</p>
              </div>
              <div className="ms-int-grid">
                {integrations.map((integration) => {
                  const Icon = integrationIcons[integration.icon] ?? Link2;
                  const isWhatsapp = integration.id === 'whatsapp';
                  const isConnected = integrationState[integration.id] === 'connected';
                  return (
                    <button key={integration.id} type="button" className={cn('ms-int-card', !isWhatsapp && 'is-locked')} onClick={() => isWhatsapp ? setShowWhatsappConnection(true) : undefined}>
                      <span className="ms-int-icon"><Icon size={18} /></span>
                      <div className="ms-int-info"><strong>{integration.name}</strong><span>{integration.category}</span></div>
                      <span className={cn('ms-int-status', isWhatsapp && isConnected ? 'is-connected' : 'coming-soon')}>
                        {isWhatsapp && isConnected ? <><Check size={11} /> Conectado</> : isWhatsapp ? <><MessageSquare size={11} /> Conectar</> : <><Lock size={11} /> Em breve</>}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="ms-int-payments">
                <span className="ms-int-payments-label">Gateways de pagamento</span>
                <div className="ms-int-grid">
                  {paymentIntegrations.map((integration) => {
                    const Icon = integrationIcons[integration.icon] ?? CreditCard;
                    return (
                      <div key={integration.id} className="ms-int-card is-locked">
                        <span className="ms-int-icon"><Icon size={18} /></span>
                        <div className="ms-int-info"><strong>{integration.name}</strong><span>{integration.category}</span></div>
                        <span className="ms-int-status coming-soon"><Lock size={11} /> Em breve</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ── Account view (Full SaaS Minha Conta Center) ── */}
          {view === 'account' && auth.userId && (
            <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando Minha Conta…</p></div>}>
              {(() => {
                const chosenPlan = preservedPlanId
                  ? GLOBAL_PLANS.find((p) => p.id === preservedPlanId)
                  : null;
                return chosenPlan ? (
                  <div className="cl-continuity-banner is-plan" role="status">
                    <div className="cl-continuity-copy">
                      <strong>
                        Plano selecionado: {chosenPlan.name} ({preservedPlanBilling === 'annual' ? `R$ ${chosenPlan.annualPriceBrl}/mês no anual` : `R$ ${chosenPlan.monthlyPriceBrl}/mês`})
                      </strong>
                      <span>
                        Sua escolha foi preservada. Finalize a contratação abaixo ou recarregue tokens/créditos para ativar imediatamente.
                      </span>
                    </div>
                  </div>
                ) : null;
              })()}
              <AccountCenter
                key={auth.userId}
                ownerId={auth.userId}
                initialTab={accountInitialTab}
                checkoutFeedback={checkoutFeedback}
                buyingPackId={buyingPackId}
                buyingCreditPackId={buyingCreditPackId}
                onBuyTokenPack={handleBuyTokenPack}
                onBuyVideoCreditPack={handleBuyVideoCreditPack}
                onOpenIntegrations={() => setView('integrations')}
                onOpenAdmin={() => navigate('/admin')}
                onSignOut={signOut}
                onProfileRefresh={() => {
                  void loadWorkspace();
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
                  }
                }}
              />
            </Suspense>
          )}
        </div>

      {/* Integration connect modal */}
      {showWhatsappConnection && auth.userId && (
        <WhatsAppConnectionPanel
          userId={auth.userId}
          onClose={() => setShowWhatsappConnection(false)}
          onStateChange={(status) => setIntegrationState((current) => ({ ...current, whatsapp: status }))}
        />
      )}
      {connectingIntegration && (
        <div className="ms-overlay" role="dialog" aria-modal="true" onClick={onOverlayClick(() => setConnectingIntegration(null))}>
          <div className="ms-modal">
            <button className="ms-modal-close" aria-label="Fechar" onClick={() => setConnectingIntegration(null)}><X size={18} /></button>
            <div className="ms-modal-icon">{(() => { const Icon = integrationIcons[connectingIntegration.icon] ?? Link2; return <Icon size={28} />; })()}</div>
            {connectingIntegration.id === 'whatsapp' ? (
              <>
                <h2>Conectar WhatsApp aos agentes</h2>
                <p>O cartão está pronto para receber sua conexão, mas o envio real depende da configuração da Meta Cloud API ou da Evolution API no servidor.</p>
                <div className="ms-modal-note"><ShieldCheck size={14} /> O token e as credenciais nunca devem ser colocados no navegador.</div>
                <button className="ms-hire-btn" type="button" onClick={() => { setConnectingIntegration(null); setShowSupport(true); setTicketForm({ subject: 'Ativar WhatsApp para os agentes', message: 'Quero conectar meu WhatsApp aos agentes. Vou usar Meta Cloud API ou Evolution API. Preciso das instruções de configuração e webhook.' }); }}>Solicitar ativação segura <ArrowRight size={14} /></button>
              </>
            ) : (
              <>
                <h2>{connectingIntegration.name} ainda não está disponível</h2>
                <p>Esta conexão ainda não foi ativada na sua conta. Fale com o suporte para pedir a ativação.</p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Hiring modal */}
      {hiringTeam && (
        <div className="ms-overlay" role="dialog" aria-modal="true" onClick={onOverlayClick(() => { setHiringTeam(null); setHiringError(''); })}>
          <div className="ms-modal ms-modal-hire">
            <button className="ms-modal-close" aria-label="Fechar" onClick={() => { setHiringTeam(null); setHiringError(''); }}><X size={18} /></button>
            {(() => { const Icon = hiringTeam.icon; return <div className="ms-modal-icon" style={{ color: hiringTeam.accent, borderColor: hiringTeam.accent }}><Icon size={28} /></div>; })()}
            <h2>{hiringTeam.name}</h2>
            <p className="ms-modal-hire-desc">{hiringTeam.description}</p>
            <div className="ms-hire-info">
              <div className="ms-hire-row"><span>Agentes</span><strong>{hiringTeam.agents.length}</strong></div>
              <div className="ms-hire-row"><span>Palavras inclusas</span><strong>{hiringTeam.tokenBudget ? (hiringTeam.tokenBudget >= 1_000_000 ? `${hiringTeam.tokenBudget / 1_000_000}M` : hiringTeam.tokenBudget) : 'Conforme plano'}</strong></div>
              <div className="ms-hire-row"><span>Assinatura</span><strong>{hiringTeam.price ? `R$ ${hiringTeam.price}/mês` : 'Incluso no plano'}</strong></div>
            </div>
            <div className="ms-hire-trial"><Check size={12} /> 7 dias de teste grátis ou liberação imediata via Mercado Pago (Pix ou Cartão)</div>
            {hiringTeam.price && (
              <button
                type="button"
                className="ms-hire-btn"
                disabled={hiring}
                style={{ background: hiringTeam.accent, marginBottom: 8 }}
                onClick={() => {
                  setHiringTeam(null);
                  setHiringError('');
                  router.push('/space?view=account&tab=plans');
                }}
              >
                Assinar plano no Mercado Pago <ArrowUp size={14} />
              </button>
            )}
            <button type="button" className="ms-hire-btn" onClick={handleHireTeam} disabled={hiring} style={{ background: hiringTeam.price ? 'var(--surface-2)' : hiringTeam.accent, color: hiringTeam.price ? 'var(--text)' : undefined, border: hiringTeam.price ? '1px solid var(--border)' : undefined }}>
              {hiring ? <LoaderCircle size={15} className="ms-spinner" /> : <>Ativar 7 dias grátis <ArrowUp size={14} /></>}
            </button>
            <p className="ms-hire-note">Pagamento seguro via Mercado Pago (Pix e Cartão) com liberação automática.</p>
            {hiringError && <div className="ms-chat-error" style={{ marginTop: 8 }}><AlertCircle size={13} /> {hiringError}</div>}
          </div>
        </div>
      )}

      {/* Support modal */}
      {showSupport && (
        <div className="ms-overlay" role="dialog" aria-modal="true" onClick={onOverlayClick(() => { setShowSupport(false); setSupportError(''); setTicketSuccess(false); })}>
          <div className="ms-modal">
            <button className="ms-modal-close" aria-label="Fechar" onClick={() => { setShowSupport(false); setSupportError(''); setTicketSuccess(false); }}><X size={18} /></button>
            <span className="ms-modal-label"><LifeBuoy size={13} /> SUPORTE</span>
            <h2>Como podemos ajudar?</h2>
            <form className="ms-modal-form" onSubmit={submitTicket}>
              <input value={ticketForm.subject} onChange={(e) => setTicketForm((c) => ({ ...c, subject: e.target.value }))} placeholder="Assunto" required />
              <textarea value={ticketForm.message} onChange={(e) => setTicketForm((c) => ({ ...c, message: e.target.value }))} placeholder="Descreva o que você precisa..." required />
              <button type="submit" disabled={submittingTicket}>{submittingTicket ? 'Enviando...' : 'Enviar'}<ArrowUp size={14} /></button>
            </form>
            {ticketSuccess && <p className="auth-success" style={{ marginTop: 12, fontSize: 13 }}>Chamado aberto com sucesso! Entraremos em contato em breve.</p>}
            {supportError && <div className="ms-chat-error" style={{ marginTop: 8 }}><AlertCircle size={13} /> {supportError}</div>}
          </div>
        </div>
      )}
      {(() => {
        const userCreditAlert = evaluateUserCreditStatus({
          tokenPercent,
          credits: profile.credits,
        });
        if (auth.state !== 'authenticated' || softCreditAlertDismissed || userCreditAlert.level === 'ok' || view === 'account' || (creationWindowActive && !creationWindowMinimized)) {
          return null;
        }
        return (
          <aside
            className={cn('ms-soft-credit-toast', `is-${userCreditAlert.level}`)}
            role="status"
            aria-live="polite"
          >
            <span className="ms-soft-credit-dot" aria-hidden="true" />
            <div className="ms-soft-credit-copy">
              <strong>{userCreditAlert.title}</strong>
              <span>{userCreditAlert.detail}</span>
            </div>
            <button
              type="button"
              className="teams-dir-cta is-outline"
              onClick={() => {
                setSoftCreditAlertDismissed(true);
                setView('account');
              }}
            >
              Recarregar
            </button>
            <button
              type="button"
              className="ms-soft-credit-close"
              aria-label="Dispensar aviso"
              onClick={() => setSoftCreditAlertDismissed(true)}
            >
              <X size={14} />
            </button>
          </aside>
        );
      })()}

      <ClauthorGuideOrb
         moduleVisibility={visibility}
        currentView={view}
        companyName={profile.company_name ?? ''}
        lastPrompt={lastUserMessage || freeText}
        hasNiche={Boolean(activeNiche)}
        hasSentMessage={conversationMessages.some((m) => m.role === 'user')}
        suppressAutoInvite={entrySource === 'album' || view !== 'home' || conversationMessages.length > 0 || Boolean(freeText.trim())}
        autoStartTour={shouldAutoStartGuidedTour(entrySource)}
        onSelectView={(next) => setView(next === 'explore' ? 'solutions' : next)}
        onTrySamplePrompt={(prompt) => {
          setActiveChatTeamId(CHAT_TEAM_AD_ID);
          setAdTeamActivatedNotice(true);
          setView('home');
          setFreeText(prompt);
          window.setTimeout(() => composerInputRef.current?.focus(), 60);
        }}
        onOpenSegment={() => setSegmentModalOpen(true)}
      />
      <PostAlbumOfferModal
        open={isVisible('studio') && postAlbumOfferOpen && Boolean(albumCheckoutContext)}
        albumId={albumCheckoutContext?.albumId ?? ''}
        sessionId={albumCheckoutContext?.sessionId}
        albumTitle={albumCheckoutContext?.title ?? 'o seu álbum'}
        onClose={() => setPostAlbumOfferOpen(false)}
        onChoosePlan={() => {
          setPostAlbumOfferOpen(false);
          setAccountInitialTab('subscription');
          setView('account');
        }}
        onPixApproved={() => {
          setPostAlbumOfferOpen(false);
          setView('studio');
          void loadWorkspace();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
            window.dispatchEvent(new CustomEvent('clauthor:pix-album-approved', { detail: albumCheckoutContext }));
            window.setTimeout(() => {
              window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
            }, 1500);
          }
        }}
      />
      <QuickBrandOnboarding
        moduleVisibility={visibility}
        userId={auth.userId ?? undefined}
        externalOpen={segmentModalOpen}
        onExternalClose={() => setSegmentModalOpen(false)}
        onSaved={(savedNiche) => setActiveNiche(savedNiche)}
        onNavigateFeature={(target) => setView(target)}
      />

      {/* Native-feeling Mobile Bottom Navigation Dock (visible <= 768px) */}
      <nav className="cl-mobile-app-dock" aria-label="Navegação rápida mobile">
        <button
          type="button"
          className={`cl-mobile-dock-item${view === 'home' || view === 'site-studio' ? ' is-active' : ''}`}
          onClick={() => setView('home')}
        >
          <Home size={19} />
          <span>Chat</span>
        </button>
        <button
          type="button"
          className="cl-mobile-dock-item"
          onClick={() => window.dispatchEvent(new CustomEvent(OPEN_CREATE_MENU_EVENT))}
        >
          <Plus size={19} />
          <span>Criar</span>
        </button>
        <button
          type="button"
          className={`cl-mobile-dock-item${(view === 'solutions' || view === 'agents') ? ' is-active' : ''}`}
          onClick={() => setView('solutions')}
        >
          <Compass size={19} />
          <span>Soluções</span>
        </button>
        <button
          type="button"
          className={`cl-mobile-dock-item${view === 'account' ? ' is-active' : ''}`}
          onClick={() => setView('account')}
        >
          <UserRound size={19} />
          <span>Conta</span>
        </button>
      </nav>

      <SolutionsCatalog open={view === 'solutions'} onOpenChange={open => { if (!open && view === 'solutions') setView('home'); }} visibility={visibility} onSelect={selectSolution} disabled={routing || homeUploading}
        onCloseAutoFocus={event => {
          event.preventDefault();
          const selection = solutionSelectionRef.current;
          solutionSelectionRef.current = null;
          if (selection === 'tool') return;
          requestAnimationFrame(() => {
            if (selection === 'prompt' && window.innerWidth >= 768) composerInputRef.current?.focus({ preventScroll: true });
            else solutionTriggerRef.current?.focus({ preventScroll: true });
          });
        }} />
      {isVisible('brand-launch') && <BrandLookupDialog open={brandLookupOpen} onOpenChange={setBrandLookupOpen} onLookup={submitBrandLookup} busy={routing} />}
      <QuickAccountModal
        open={quickAuthOpen}
        source="site"
        onClose={finishQuickAuth}
        onSuccess={() => {
          finishQuickAuth();
          void loadWorkspace();
        }}
      />
    </div>
  );
}

const influencerTeam = productSquads.find((s) => s.id === 'squad-influencer-ia') ?? null;
const reelsTeam = productSquads.find((s) => s.id === 'squad-reels-ia') ?? null;

export default function SpacePage() {
  const visibilityQuery = useModuleVisibility();
  return (
    <AppShell variant="user">
      <Suspense fallback={<div className="ds-empty"><p>Carregando...</p></div>}>
        {visibilityQuery.isPending ? <div className="ds-empty" role="status">Carregando módulos…</div> : <SpaceContent visibility={visibilityQuery.flags} />}
      </Suspense>
    </AppShell>
  );
}

