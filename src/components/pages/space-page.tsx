import { resolveMastraPilotMessage } from '@/lib/chat/mastra-pilot-intent';
import { openSolutionsCatalog, openCreate, openAgents, WORKSPACE_ACTION_EVENT, type WorkspaceNavigationAction } from '@/components/space/solutions-catalog';
import { albumSceneDisplayTitle } from '@/lib/studio/album-presentation';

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
import { FormEvent, lazy, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { appendConversationMessage } from '@/lib/workspace-conversation';
import { parseConversationalEdit } from '@/lib/reels/reels-commands';
import { REELS_AGENTS } from '@/lib/reels/reels-types';
import type { InfluencerWorkspaceActivity } from '@/lib/influencer-activity';
import { mergeWorkspaceAlbums, pickWorkspaceAlbum, workspaceViewHref } from '@/lib/studio/workspace-album-navigation';
import { useSearchParams, useRouter, usePathname } from '@/lib/next-compat/navigation';
import {
  AlertCircle, ArrowLeft, ArrowRight, ArrowUp, BarChart3, BookOpen, Check, CheckCircle2, ChevronDown, ChevronRight,
  Clapperboard, Clock, Coins, Compass, Copy,
  CreditCard, FileSignature, FileText, Film, Flame, FolderOpen, Gift, Home, Images, LayoutGrid, LifeBuoy, Link2, LoaderCircle, Lock,
  Mail, Megaphone, MessageSquare, Paperclip, PawPrint, Plus, RefreshCw, Scale, Search, Settings, ShieldCheck,
  Sparkles, TrendingUp, Video, X, Zap,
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
  syncUnifiedConversation,
  type OnboardingEntrySource,
} from '@/lib/onboarding/unified-session';
import { GLOBAL_PLANS } from '@/lib/billing/pricing-catalog';
import { ensureUserProfile } from '@/lib/account/ensure-profile.functions';
import { CreativesLibraryPanel } from '@/components/space/creatives-library-panel';
import { QuickBrandOnboarding } from '@/components/space/quick-brand-onboarding';
import { VideoProgressPanel } from '@/components/landing/influencer-video-progress';
import { SEASONAL_STUDIO_AGENTS, type StudioWorkspaceActivity } from '@/lib/studio/format-export';
import { AD_STUDIO_AGENTS } from '@/lib/ad-studio/types';
import { ChatTeamSelector } from '@/components/space/chat-team-selector';
import { ClauthorLivingOrb } from '@/components/space/animated-agent-icon';
import { ChatMessageBody } from '@/components/space/chat-message-renderer';
import { TeamsDirectoryView } from '@/components/space/teams-directory-view';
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
  type ChatTeamItem,
} from '@/lib/chat/chat-teams';
import {
  BUILTIN_STUDIO_ALBUMS,
  NATAL_ALBUM_ID,
  PET_ALBUM_ID,
  filterPublishedAlbums,
  type StudioAlbum,
} from '@/lib/studio/albums-catalog';
import { scopeStudioAlbums, isChristmasText, isChristmasScene, isChristmasAlbum, pickScopedStudioAlbum } from '@/lib/studio/studio-surface';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import {
  clearSharedAlbumSelection,
  loadSharedAlbumSelection,
  removeSharedAlbumScene,
  subscribeSharedAlbumSelection,
  toggleSharedAlbumScene,
  type SharedAlbumSelectionState,
} from '@/lib/studio/album-selection-store';
import { resolveLookupFollowUp, resolveAlbumLaunchChatIntent } from '@/lib/chat/universal-intent';
import { runStandaloneBrandLookup } from '@/lib/chat/brand-lookup.functions';
import { runGeneralChatAssistant } from '@/lib/chat/general-assistant.functions';
import { askMastraPilot } from '@/lib/chat/mastra-pilot.functions';
import { extractAttachmentText } from '@/lib/chat/attachment-extract';
import { suggestChatActions, type ChatActionTarget } from '@/lib/chat/chat-action-suggestions';
import { evaluateUserCreditStatus } from '@/lib/alerts/credit-alerts';
import { loadGlobalBrandKit } from '@/lib/brand-kit-store';
import { startAdaptivePoll } from '@/lib/utils/adaptive-poll';
import { getWorkspaceAccess } from '@/lib/auth/tester-access.functions';
import { constrainAlbumOnlyView, ALBUM_LAUNCH_MESSAGE, ALBUM_LAUNCH_ONLY } from '@/lib/billing/album-only-access';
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

const BusinessSuiteChatFlow = lazy(() =>
  import('@/components/ecosystem/business-suite-chat-flow').then((m) => ({ default: m.BusinessSuiteChatFlow }))
);

type View =
  | 'home'
  | 'brand-launch'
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
  | 'history'
  | 'projects'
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
  'history',
  'projects',
  'activity',
];
const CONVERSATION_VIEWS: View[] = ['home', 'ad-video', 'studio', 'creatives', 'influencer', 'reels', 'brand-launch', 'crm-erp'];
const readView = (raw: string | null): View => {
  if (raw === 'explore') return 'agents';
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

function SpaceContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const workspacePath = pathname === '/' || pathname === '/app' ? pathname : '/space';
  const auth = useAuthGuard('optional');
  const [quickAuthOpen, setQuickAuthOpen] = useState(false);
  const [quickAuthCompleted, setQuickAuthCompleted] = useState(false);
  const pendingAuthAction = useRef<
    { kind: 'message'; text: string } | { kind: 'album'; id: string; label: string } |
    { kind: 'files'; files: File[] } | { kind: 'view'; view: View } | { kind: 'albums' } | null
  >(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [teamSettings, setTeamSettings] = useState<TeamSetting[]>([]);
  const [teamSubs, setTeamSubs] = useState<TeamSubscription[]>([]);
  const [customTeams, setCustomTeams] = useState<TeamTemplate[]>([]);
  const [workspaceAccess, setWorkspaceAccess] = useState<WorkspaceCapabilities | null>(null);
  // Fail closed while permissions load or cannot be verified; the home is always safe to display.
  const albumRestricted = workspaceAccess?.albumOnly !== false;
  const [requestedView, setViewState] = useState<View>(() => readView(searchParams.get('view')));
  const view: View = constrainAlbumOnlyView(requestedView, albumRestricted);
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

  const setView = (v: View, albumId?: string) => {
    if (auth.state === 'unauthenticated' && (v === 'account' || v === 'activity' || v === 'history' || v === 'projects' || v === 'propostas')) {
      pendingAuthAction.current = { kind: 'view', view: v };
      setQuickAuthOpen(true);
      return;
    }
    const requested = constrainAlbumOnlyView(v, albumRestricted);
    setViewState(requested);
    router.replace(workspaceViewHref(pathname, requested, albumId || activeStudioAlbumId));
  };
  useEffect(() => {
    const requestedView = readView(searchParams.get('view'));
    if (auth.state === 'unauthenticated' && (requestedView === 'account' || requestedView === 'activity' || requestedView === 'history' || requestedView === 'projects' || requestedView === 'propostas')) {
      pendingAuthAction.current = { kind: 'view', view: requestedView };
      setQuickAuthOpen(true);
      setViewState('home');
      return;
    }
    setViewState(requestedView);
    const wantsAlbums = requestedView === 'studio' && (searchParams.get('albums') === '1' || searchParams.get('projects') === '1');
    if (wantsAlbums && auth.state === 'unauthenticated') {
      pendingAuthAction.current = { kind: 'albums' };
      setQuickAuthOpen(true);
      setViewState('home');
    }
    if (wantsAlbums && auth.state === 'authenticated') setAlbumsRequest(count => count || 1);
    else setAlbumsRequest(0);
    setTemplateArea(readArea(searchParams.get('area')));
  }, [searchParams, auth.state]);
  const [selectedNeed, setSelectedNeed] = useState<NeedConfig | null>(null);
  const [briefingValues, setBriefingValues] = useState<Record<string, string>>({});
  const [routedText, setRoutedText] = useState('');
  const [routedTeamId, setRoutedTeamId] = useState('');
  const [freeText, setFreeText] = useState('');
  const [routing, setRouting] = useState(false);
  const [disambiguation, setDisambiguation] = useState<{ reason: string; suggestedTeamId?: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [executionResult, setExecutionResult] = useState<RunTeamResponse | null>(null);
  const [executionError, setExecutionError] = useState('');
  const [executionNotice, setExecutionNotice] = useState<{ scope: string; limitations: string } | null>(null);
  const [pendingApproval, setPendingApproval] = useState<string | null>(null);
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
  const [liveExecutionId, setLiveExecutionId] = useState<string | null>(null);
  const [executionSince, setExecutionSince] = useState<{ teamId: string; since: string } | null>(null);
  const [liveTasks, setLiveTasks] = useState<Array<{ agent_name: string; status: string; description: string; output_data: string | null }>>([]);
  const [copiedResult, setCopiedResult] = useState(false);
  const [homeDragOver, setHomeDragOver] = useState(false);
  const [homeAttachments, setHomeAttachments] = useState<Array<{ name: string; path: string; size: number; preview?: string; kind?: 'image' | 'video' | 'file'; extractedText?: string }>>([]);
  const [homeUploading, setHomeUploading] = useState(false);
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
  const preservedPlanId = searchParams.get('plan') || onboardingSession.selectedPlan?.planId || null;
  const preservedPlanBilling =
    searchParams.get('billing') === 'monthly' || searchParams.get('billing') === 'annual'
      ? searchParams.get('billing')
      : onboardingSession.selectedPlan?.billing ?? 'annual';
  const [postAlbumOfferOpen, setPostAlbumOfferOpen] = useState(false);
  const [albumCheckoutContext, setAlbumCheckoutContext] = useState<{ albumId: string; sessionId: string; title: string } | null>(null);
  const [conversationMessages, setConversationMessages] = useState<Array<{ id: string; role: 'user' | 'assistant'; text: string }>>(
    () => onboardingSession.conversation,
  );
  const [influencerActivity, setInfluencerActivity] = useState<InfluencerWorkspaceActivity>({ state: 'idle', activeStep: 0, request: '' });
  const [influencerStep, setInfluencerStep] = useState(0);
  const [reelsActivity, setReelsActivity] = useState({ state: 'idle' as 'idle' | 'working' | 'done', activeStep: 0, request: '' });
  const [reelsRequest, setReelsRequest] = useState({ id: 0, text: '' });
  const [reelsCommand, setReelsCommand] = useState({ id: 0, text: '' });
  const [studioActivity, setStudioActivity] = useState<StudioWorkspaceActivity>({ state: 'idle', activeStep: 0, request: '' });
  // Keep the same authenticated studio instance alive when the user explores other views.
  const [studioMountedOwner, setStudioMountedOwner] = useState<string | null>(null);
  const [studioInstanceKey, setStudioInstanceKey] = useState(0);
  const keepStudioMounted = Boolean(auth.userId && studioMountedOwner === auth.userId);
  useEffect(() => {
    if (auth.userId && studioMountedOwner && studioMountedOwner !== auth.userId) { setStudioMountedOwner(null); setStudioActivity({state:'idle',activeStep:0,request:''}); }
    if (view === 'studio' && auth.state === 'authenticated' && auth.userId) setStudioMountedOwner(auth.userId);
    if (auth.state === 'unauthenticated') { setStudioMountedOwner(null); setStudioActivity({state:'idle',activeStep:0,request:''}); }
  }, [view, auth.state, auth.userId, studioMountedOwner]);

  const [albumsRequest, setAlbumsRequest] = useState(() => searchParams.get('albums') === '1' || searchParams.get('projects') === '1' ? 1 : 0);
  const [studioCommand, setStudioCommand] = useState({ id: 0, text: '' });
  const [brandLaunchPrompt, setBrandLaunchPrompt] = useState<{ id: number; text: string; mode?: 'logo' }>({ id: 0, text: '' });
  const [pendingLookup, setPendingLookup] = useState<'domain' | 'inpi' | null>(null);
  const lookupBrand = useServerFn(runStandaloneBrandLookup);
  const [crmErpPrompt, setCrmErpPrompt] = useState({ id: 0, text: '' });
  const [activeStudioAlbumId, setActiveStudioAlbumId] = useState<string | null>(
    () => searchParams.get('album') ?? restoredAlbumDraft?.albumId ?? null,
  );

  // Hydrate cross-device continuity from Supabase user_metadata (mobile -> desktop)
  useEffect(() => {
    if (!auth.userId) return;
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active || !data.user?.user_metadata) return;
      const merged = hydrateOnboardingFromCloud(data.user.user_metadata as Record<string, unknown>);
      setOnboardingSession(merged);
      if (merged.conversation.length > 0) {
        setConversationMessages((curr) => (curr.length > 0 ? curr : merged.conversation));
      }
      if (merged.albumDraft?.albumId) {
        setActiveStudioAlbumId((curr) => curr ?? merged.albumDraft?.albumId ?? null);
      }
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [auth.userId]);

  useEffect(() => {
    if (conversationMessages.length > 0) {
      syncUnifiedConversation(conversationMessages);
      if (auth.userId) {
        const timer = window.setTimeout(() => {
          void supabase.auth
            .updateUser({ data: { clauthor_continuity: buildCloudContinuityPayload() } })
            .catch(() => {});
        }, 1200);
        return () => window.clearTimeout(timer);
      }
    }
    return undefined;
  }, [conversationMessages, auth.userId]);
  const fetchPublishedAlbums = useServerFn(getPublishedStudioAlbums);
  const [publishedAlbums, setPublishedAlbums] = useState<StudioAlbum[]>(() =>
    filterPublishedAlbums(BUILTIN_STUDIO_ALBUMS, 'chat'),
  );
  const allPublishedStudioAlbums = useMemo(() => scopeStudioAlbums(publishedAlbums, 'all'), [publishedAlbums]);
  const generalStudioAlbums = useMemo(() => scopeStudioAlbums(publishedAlbums, 'general'), [publishedAlbums]);
  const [sharedSelection, setSharedSelection] = useState<SharedAlbumSelectionState>(() =>
    loadSharedAlbumSelection(),
  );
  const [albumPickerOpen, setAlbumPickerOpen] = useState(() => searchParams.get('create') === '1');
  const [albumPickerTabId, setAlbumPickerTabId] = useState<string>('all');
  const pickerTargetId = albumPickerTabId !== 'all' ? albumPickerTabId : undefined;

  useEffect(() => {
    setSharedSelection(loadSharedAlbumSelection());
    return subscribeSharedAlbumSelection((next) => setSharedSelection(next));
  }, []);
  const [adVideoActivity, setAdVideoActivity] = useState({ state: 'idle' as 'idle' | 'working' | 'done', activeStep: 0, request: '' });
  const [adVideoPrompt, setAdVideoPrompt] = useState({ id: 0, text: '' });
  const [adVideoImageBatch, setAdVideoImageBatch] = useState<{ id: number; files: File[] }>({ id: 0, files: [] });
  const [adPreselect, setAdPreselect] = useState<{ productId: string | null; brandId: string | null }>({ productId: null, brandId: null });
  const fetchWorkspaceAccess = useServerFn(getWorkspaceAccess);
  const askGeneralAssistant = useServerFn(runGeneralChatAssistant);
  const askDemoAgent = useServerFn(askMastraPilot);
  // UI hint only. The server independently verifies the confirmed demo account.
  const [pilotSession, setPilotSession] = useState<{ id: string; email?: string } | null>(null);
  useEffect(() => {
    let current = true;
    setPilotSession(null);
    if (auth.state === 'authenticated') void supabase.auth.getSession().then(({ data }) => {
      if (current && data.session?.user.id === auth.userId) setPilotSession({ id: data.session.user.id, email: data.session.user.email });
    }).catch(() => {});
    return () => { current = false; };
  }, [auth.state, auth.userId]);
  const showMastraPilot = auth.state === 'authenticated' && (
    pilotSession?.id === auth.userId && pilotSession?.email?.trim().toLowerCase() === 'demo@clauthor.com'
  );
  // The authorized demo can converse naturally; customers remain in the album-only launch.
  const [mastraModeUserId, setMastraModeUserId] = useState<string | null>(null);
  const [mastraThreadId, setMastraThreadId] = useState<string | undefined>();
  const mastraOwnerRef = useRef(auth.userId);
  mastraOwnerRef.current = auth.userId;
  const [mastraUsage, setMastraUsage] = useState<{ inputTokens: number | null; outputTokens: number | null } | null>(null);
  const mastraMode = showMastraPilot && view === 'home' && Boolean(auth.userId) && mastraModeUserId === auth.userId;
  useEffect(() => {
    if (!showMastraPilot || view !== 'home' || (mastraModeUserId !== null && mastraModeUserId !== auth.userId)) {
      setMastraModeUserId(null);
      setMastraThreadId(undefined);
      setMastraUsage(null);
    }
  }, [showMastraPilot, view, auth.userId, mastraModeUserId]);
  const [activeChatTeamId, setActiveChatTeamId] = useState<string>(() =>
    searchParams.get('team') === CHAT_TEAM_AD_ID || searchParams.get('view') === 'ad-video'
      ? CHAT_TEAM_AD_ID
      : searchParams.get('album') === PET_ALBUM_ID
        ? CHAT_TEAM_PET_ALBUM_ID
        : CHAT_TEAM_GENERAL_ID,
  );
  const [adTeamActivatedNotice, setAdTeamActivatedNotice] = useState(false);
  const [showMoreSuggestions, setShowMoreSuggestions] = useState(false);
  const [teamTipDismissed, setTeamTipDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('clauthor_team_tip_dismissed_v1') === 'true';
    } catch {
      return true;
    }
  });
  const conversationThreadRef = useRef<HTMLDivElement | null>(null);
  const [studioHistoryOpen, setStudioHistoryOpen] = useState(false);
  const studioComposerCollapsed = view === 'studio' && !studioHistoryOpen;
  const isWelcomeHome = view === 'home' && conversationMessages.length === 0;
  const welcomeScrollRef = useRef<HTMLDivElement | null>(null);
  const [welcomeSelectionExpanded, setWelcomeSelectionExpanded] = useState(false);
  useEffect(() => {
    if (!isWelcomeHome || loading) return;
    if (welcomeScrollRef.current) welcomeScrollRef.current.scrollTop = 0;
    setWelcomeSelectionExpanded(false);
  }, [isWelcomeHome, loading, auth.userId]);

  useEffect(() => { if (view !== 'studio') setStudioHistoryOpen(false); }, [view]);
  const [threadEl, setThreadEl] = useState<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const prevMsgCountRef = useRef(0);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const attachThread = useCallback((el: HTMLDivElement | null) => { conversationThreadRef.current = el; setThreadEl(el); }, []);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([fetchPublishedAlbums({ data: { surface: 'chat' } }), fetchPublishedAlbums({ data: { surface: 'estudio' } })])
      .then(([chat, studio]) => {
        if (!active) return;
        const chatAlbums = chat.status === 'fulfilled' && chat.value.ok ? chat.value.albums : [];
        const studioAlbums = studio.status === 'fulfilled' && studio.value.ok ? studio.value.albums : [];
        if (albumRestricted ? studio.status === 'fulfilled' && studio.value.ok : chat.status === 'fulfilled' && chat.value.ok || studio.status === 'fulfilled' && studio.value.ok) {
          setPublishedAlbums(mergeWorkspaceAlbums(albumRestricted ? [] : chatAlbums, studioAlbums));
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [fetchPublishedAlbums, albumRestricted]);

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
    if (view !== 'studio') return;
    setStudioHistoryOpen(false);
    conversationThreadRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [view]);

  useEffect(() => {
    const el = composerInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, view === 'studio' ? 72 : 180)}px`;
  }, [freeText, view]);

  useEffect(() => {
    const thread = conversationThreadRef.current;
    if (!thread) return;
    const hasNewMsg = conversationMessages.length > prevMsgCountRef.current;
    prevMsgCountRef.current = conversationMessages.length;

    // Studio actions manage their own scroll; a chat reply must not yank the gallery away.
    if (view === 'studio') return;
    if (view === 'home' || view === 'reels') {
      if (hasNewMsg || isNearBottomRef.current) {
        requestAnimationFrame(() => {
          thread.scrollTo({ top: thread.scrollHeight, behavior: 'smooth' });
        });
      }
      return;
    }
    const preferredSelector = view === 'influencer'
      ? influencerStep === 1 ? '.infl-product-upload-heading' : '.infl-chat-workcard'
      : '.ms-conversation-card';
    const card = thread.querySelector(preferredSelector);
    if (!card) return;
    const top = card.getBoundingClientRect().top - thread.getBoundingClientRect().top + thread.scrollTop - 4;
    thread.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [conversationMessages, view, influencerStep]);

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

  const addConversationMessage = useCallback((role: 'user' | 'assistant', text: string) => {
    setConversationMessages((current) => appendConversationMessage(current, role, text));
  }, []);

  const lastInfluencerMilestoneRef = useRef<string>('');
  useEffect(() => {
    if (view !== 'influencer') {
      lastInfluencerMilestoneRef.current = '';
      return;
    }
    let key = '';
    let msg = '';
    if (influencerActivity.video?.state === 'completed') {
      key = 'video-done';
      msg = 'Vídeo da Influencer IA pronto! Tela limpa (sem faixas ou textos sobre a imagem) — ative a marca d’água discreta se quiser e baixe o MP4 acima.';
    } else if (influencerActivity.video?.state === 'generating') {
      key = 'video-generating';
      msg = 'Gerando o vídeo limpo da sua apresentadora segurando o produto real… O player aparecerá aqui automaticamente assim que finalizar.';
    } else if (influencerStep === 2) {
      key = 'step-2';
      msg = 'Passo 2 de 3 · Ajuste a apresentadora se desejar e clique em avançar para revisar o roteiro.';
    } else if (influencerStep === 3) {
      key = 'step-3';
      msg = 'Passo 3 de 3 · Revise o roteiro curto e aprove para iniciar a gravação do vídeo limpo (sem textos nem ícones na tela).';
    }
    if (key && key !== lastInfluencerMilestoneRef.current) {
      lastInfluencerMilestoneRef.current = key;
      addConversationMessage('assistant', msg);
    }
  }, [view, influencerStep, influencerActivity.video?.state, addConversationMessage]);

  const HOME_ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime', 'application/pdf', 'text/plain', 'text/csv', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];

  const handleHomeFileUpload = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    if (mastraMode) {
      setHomeUploadError('O agente de teste recebe somente texto. Desative o modo Agente para enviar arquivos.');
      return;
    }
    if (albumRestricted) {
      setHomeUploadError('Escolha um álbum e envie a foto diretamente no estúdio.');
      setAlbumPickerTabId('all'); setAlbumPickerOpen(true);
      return;
    }
    const allFiles = Array.from(files);
    if (auth.state !== 'authenticated') { pendingAuthAction.current = { kind: 'files', files: allFiles }; setQuickAuthOpen(true); return; }
    if (view === 'ad-video') {
      const imageFiles = allFiles.filter((file) => file.type.startsWith('image/'));
      const otherFiles = allFiles.filter((file) => !file.type.startsWith('image/'));
      if (imageFiles.length > 0) {
        setAdVideoImageBatch((current) => ({ id: current.id + 1, files: imageFiles }));
      }
      for (const file of otherFiles) await uploadHomeFile(file);
      return;
    }
    for (const file of allFiles) await uploadHomeFile(file);
  };

  const uploadHomeFile = async (file: File) => {
    if (!HOME_ACCEPTED_TYPES.includes(file.type)) {
      setHomeUploadError('Tipo não suportado. Use imagem, vídeo, PDF, Word, Excel ou texto.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setHomeUploadError('O arquivo deve ter no máximo 10MB.');
      return;
    }
    setHomeUploading(true); setHomeUploadError('');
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
    } finally {
      setHomeUploading(false);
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
  const allTeams = useMemo(() => [...productSquads, ...customTeams], [customTeams]);
  const chatTeamsCatalog = useMemo(
    () => buildChatTeamCatalog(allTeams, Boolean(workspaceAccess?.canTestDevelopmentFeatures), publishedAlbums),
    [allTeams, workspaceAccess?.canTestDevelopmentFeatures, publishedAlbums],
  );
  const activeTeam = useMemo(() => allTeams.find((s) => s.id === activeTeamId) ?? null, [allTeams, activeTeamId]);

  const resetChatHome = useCallback(() => {
    setMastraModeUserId(null);
    setMastraThreadId(undefined);
    setMastraUsage(null);
    setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
    setAdTeamActivatedNotice(false);
    setConversationMessages([]);
    setSelectedNeed(null);
    setBriefingValues({});
    setRoutedText('');
    setRoutedTeamId('');
    setDisambiguation(null);
    setError('');
    setViewState('home');
    router.replace(`${workspacePath}?view=home`);
  }, [router, workspacePath]);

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
    if (teamParam === CHAT_TEAM_AD_ID) {
      setActiveChatTeamId(CHAT_TEAM_AD_ID);
      setAdTeamActivatedNotice(true);
      setViewState('ad-video');
    } else if (albumParam && (viewParam === 'studio' || !viewParam)) {
      if (studioActivity.state === 'working' && keepStudioMounted) { setViewState('studio'); return; }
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
      setWorkspaceAccess(null);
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
    setWorkspaceAccess(accessResult);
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
    const { data: customRows } = await supabase
      .from('squad_configs')
      .select('id, name, description, objective, agents')
      .like('id', 'squad-custom-%')
      .eq('is_active', true);
    const customSquads = (customRows as CustomSquadRow[] | null) ?? [];
    const agentIds = Array.from(new Set(customSquads.flatMap((row) => row.agents)));
    const agentNames = new Map<string, string>();
    if (agentIds.length > 0) {
      const { data: agentRows } = await supabase.from('agent_catalog').select('id, name').in('id', agentIds);
      (agentRows as Array<{ id: string; name: string }> | null)?.forEach((a) => agentNames.set(a.id, a.name));
    }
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
  }, [loadWorkspace, auth.state]);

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
        if (auth.state === 'authenticated') void fetchWorkspaceAccess().then(setWorkspaceAccess).catch(() => setWorkspaceAccess(null));
      } else if (auth.state === 'authenticated') {
        void loadWorkspace();
      }
    };
    window.addEventListener('clauthor:credits-updated', onCreditsUpdated);
    return () => window.removeEventListener('clauthor:credits-updated', onCreditsUpdated);
  }, [auth.state, loadWorkspace, fetchWorkspaceAccess]);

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

  const handleSelectChatTeam = (team: ChatTeamItem) => {
    setMastraModeUserId(null);
    setMastraThreadId(undefined);
    setMastraUsage(null);
    setActiveChatTeamId(team.id);
    if (!teamTipDismissed) {
      setTeamTipDismissed(true);
      try { localStorage.setItem('clauthor_team_tip_dismissed_v1', 'true'); } catch { /* ignore */ }
    }

    if (team.mode === 'general') {
      resetChatHome();
      return;
    }

    const arrival = buildTeamArrivalMessage(team);

    if (team.mode === 'ad-team') {
      setAdTeamActivatedNotice(true);
      addConversationMessage('assistant', arrival);
      setView('ad-video');
      return;
    }

    setAdTeamActivatedNotice(false);
    if (team.mode === 'reels') {
      addConversationMessage('assistant', arrival);
      setReelsRequest((current) => ({ id: current.id + 1, text: 'Quero criar Reels 9:16 com minha identidade visual.' }));
      setView('reels');
      return;
    }
    if (team.mode === 'studio') {
      if (!team.albumId) { setAlbumPickerTabId('all'); setAlbumPickerOpen(true); return; }
      if (auth.state !== 'authenticated') { pendingAuthAction.current = { kind: 'album', id: team.albumId, label: team.name }; setQuickAuthOpen(true); return; }
      setActiveStudioAlbumId(team.albumId);
      addConversationMessage('assistant', arrival);
      setView('studio', team.albumId);
      return;
    }
    if (team.mode === 'influencer') {
      addConversationMessage('assistant', arrival);
      setInfluencerStep(0);
      setView('influencer');
      return;
    }

    // Standard squad selected in Chat selector — stay in Chat ready for next prompt!
    addConversationMessage('assistant', arrival);
    setView('home');
    window.setTimeout(() => composerInputRef.current?.focus(), 40);
  };

  const routeFreeText = async (text: string) => {
    const rawTrimmed = text.trim();
    if ((!rawTrimmed && homeAttachments.length === 0) || routing) return;
    if (auth.state !== 'authenticated') {
      pendingAuthAction.current = { kind: 'message', text };
      setQuickAuthOpen(true);
      return;
    }
    const submittedText =
      rawTrimmed ||
      `Analise os arquivos anexados (${homeAttachments.map((a) => a.name).join(', ')}) e me diga como posso usar ou melhorar este material.`;
    addConversationMessage('user', rawTrimmed || `📎 ${homeAttachments.map((a) => a.name).join(', ')}`);
    setFreeText('');

    // Demo text routes naturally even when the optional agent toggle was never selected.
    // Resolve the current session on submission if the UI identity is still loading.
    // Server-side authorization remains mandatory, including for explicit /agente commands.
    let demoHome = showMastraPilot && view === 'home';
    const candidate = !/^\/agente(?:\s|$)/i.test(rawTrimmed) && view === 'home' && resolveMastraPilotMessage(rawTrimmed, false, true, homeAttachments.length > 0) !== null;
    if (!demoHome && candidate) {
      setRouting(true);
      try {
        const { data } = await supabase.auth.getSession();
        if (mastraOwnerRef.current !== auth.userId) return;
        const user = data.session?.user;
        if (user && user.id === auth.userId) {
          setPilotSession({ id: user.id, email: user.email });
          demoHome = user.email?.trim().toLowerCase() === 'demo@clauthor.com';
        }
      } catch { /* No session hint: keep existing restricted routing. */ }
      finally { setRouting(false); }
    }
    const prompt = resolveMastraPilotMessage(rawTrimmed, mastraMode, demoHome, homeAttachments.length > 0);
    if (prompt !== null) {
      setView('home');
      setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
      if (homeAttachments.length || !prompt || prompt.length > 2000) {
        addConversationMessage('assistant', 'Teste do agente: envie apenas texto (até 2.000 caracteres), sem anexos ou informações confidenciais.');
        return;
      }
      setRouting(true);
      try {
        const standalone = /^\/agente(?:\s|$)/i.test(rawTrimmed) && !mastraMode;
        const threadId = !standalone && (demoHome || mastraMode) ? mastraThreadId ?? crypto.randomUUID() : undefined;
        if (threadId) setMastraThreadId(threadId);
        const result = await askDemoAgent({ data: { message: prompt, ...(threadId ? {threadId} : {}) } });
        if (mastraOwnerRef.current !== auth.userId) return;
        setMastraUsage(result.ok ? result.usage : null);
        addConversationMessage('assistant', result.ok ? `ClAuthor Principal · Teste\n\n${result.reply}` : result.error);
      } catch {
        if (mastraOwnerRef.current !== auth.userId) return;
        addConversationMessage('assistant', 'O teste não conseguiu acessar o servidor do ClAuthor. Confira sua sessão e se a versão de validação foi publicada. (DEMO_RPC)');
      } finally { setRouting(false); }
      return;
    }

    if (albumRestricted) {
      const albumIntent = resolveAlbumLaunchChatIntent(submittedText, view === 'studio');
      if (albumIntent.kind === 'album') {
        if (keepStudioMounted && studioActivity.state === 'working') { setView('studio', activeStudioAlbumId); addConversationMessage('assistant', 'Seu álbum ainda está em andamento. Continue acompanhando as fotos.'); return; }
        const eligible = scopeStudioAlbums(publishedAlbums, albumIntent.christmas ? 'christmas' : 'general');
        const named = eligible.find(a => a.title.trim().length >= 4 && submittedText.toLocaleLowerCase('pt-BR').includes(a.title.toLocaleLowerCase('pt-BR')));
        const matching = albumIntent.subject ? eligible.filter(a => a.subjectType === albumIntent.subject || a.scenes.some(scene => scene.subjectType === albumIntent.subject)) : eligible;
        const suggested = named ?? (matching.length === 1 ? matching[0] : undefined);
        setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
        if (view !== 'home') setView('home');
        setAlbumPickerTabId(suggested?.id ?? 'all');
        setAlbumPickerOpen(true);
        addConversationMessage('assistant', suggested
          ? 'Encontrei ' + suggested.title + '. Escolha os cenários para continuar.'
          : 'Escolha o álbum e os cenários que você quer criar. Você decide quando abrir o Estúdio.');
        return;
      }
      if (albumIntent.kind === 'studio-edit') {
        setStudioHistoryOpen(true);
        setStudioCommand(current => ({ id: current.id + 1, text: submittedText }));
        return;
      }
      // No fallback navigation, generation, or external AI call for a normal chat message.
      if (albumIntent.kind === 'price') {
        addConversationMessage('assistant', 'Você pode explorar os álbuns sem cobrança. A primeira prévia é grátis se estiver disponível; o valor do pacote e os créditos ficam visíveis antes da compra.');
      } else if (albumIntent.kind === 'greeting') {
        addConversationMessage('assistant', 'Olá! Como posso ajudar?' + (showMastraPilot ? ' O ClAuthor Principal está disponível para testes nesta conta.' : ' Posso ajudar você a escolher um álbum e conhecer as soluções do ClAuthor.'));
      } else if (showMastraPilot) {
        if (rawTrimmed && !homeAttachments.length) setFreeText(rawTrimmed);
        addConversationMessage('assistant', 'Envie apenas texto no chat inicial ou use /agente seguido do seu pedido para testar o ClAuthor Principal.');
      } else if (albumIntent.kind === 'coming-soon') {
        addConversationMessage('assistant', ALBUM_LAUNCH_MESSAGE);
      } else {
        addConversationMessage('assistant', 'Entendi. Por enquanto posso orientar você na criação de álbuns. O assistente geral e as demais soluções estão em preparação. Não vou abrir nenhum álbum sem você pedir.');
      }
      return;
    }
    const intent = resolveLookupFollowUp(submittedText, pendingLookup);
    if (intent.kind === 'domain' || intent.kind === 'inpi') {
      setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
      setView('home');
      if (!intent.target) {
        setPendingLookup(intent.kind);
        addConversationMessage('assistant', intent.kind === 'domain' ? 'Qual domínio ou nome você deseja consultar?' : 'Qual nome de marca você deseja consultar no INPI?');
        return;
      }
      setPendingLookup(null);
      setRouting(true);
      try {
        const result = await lookupBrand({ data: { kind: intent.kind, target: intent.target } });
        addConversationMessage('assistant', result.reply);
      } catch {
        addConversationMessage('assistant', 'Não consegui concluir a consulta agora. Tente novamente em instantes.');
      } finally { setRouting(false); }
      return;
    }
    setPendingLookup(null);
    if (intent.kind === 'logo') {
      setActiveChatTeamId('');
      if (view !== 'brand-launch') setView('brand-launch');
      setBrandLaunchPrompt(current => ({ id: current.id + 1, text: submittedText, mode: 'logo' }));
      return;
    }
    if (intent.kind === 'album') {
      const collection = intent.christmas ? 'christmas' : 'general';
      const eligible = scopeStudioAlbums(publishedAlbums, collection);
      const requestedAlbum = eligible.find(a => a.title.trim().length >= 4 && submittedText.toLocaleLowerCase('pt-BR').includes(a.title.toLocaleLowerCase('pt-BR')));
      const target = requestedAlbum ?? (intent.subject ? pickWorkspaceAlbum(publishedAlbums, intent.subject, intent.christmas) : intent.christmas ? eligible.find(a => a.id === NATAL_ALBUM_ID) ?? eligible[0] : undefined);
      setActiveChatTeamId('');
      if (target) {
        setActiveStudioAlbumId(target.id);
        setView('studio', target.id);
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
    const explicitWeb = intent.kind === 'web';
    if (explicitWeb) { setActiveChatTeamId(CHAT_TEAM_GENERAL_ID); setView('home'); }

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
    if (!explicitWeb && ((view === 'brand-launch' && !wantsOtherStudio) || wantsBrandOrNames)) {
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
      setActiveChatTeamId(CHAT_TEAM_AD_ID);
      setAdTeamActivatedNotice(true);
      if (view !== 'ad-video') setView('ad-video');
      setAdVideoPrompt((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // Conversational commands inside active Estúdio / Álbuns (Natal / Pets)
    if (!explicitWeb && !wantsOtherStudio && view === 'studio') {
      setStudioHistoryOpen(true);
      setStudioCommand((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // Instant in-chat open for CRM / Funil / ERP / Financeiro
    if (!explicitWeb && /\b(abrir|ver|acessar|usar|ir\s+para)?\s*(meu\s+)?(crm|funil\s+de\s+vendas|erp|financeiro)\b/i.test(submittedText)) {
      setView('crm-erp');
      setCrmErpPrompt((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // 1. Instant in-chat open for Pet Album (gato ou cachorro)
    if (!explicitWeb && detectPetAlbumIntent(submittedText)) {
      const target = pickWorkspaceAlbum(publishedAlbums, 'pet', isChristmasText(submittedText));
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
      setView('studio', target.id);
      setStudioCommand((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // 2. Instant in-chat open for Influencer IA (foto ou vídeo de influencer)
    if (!explicitWeb && detectInfluencerIntent(submittedText)) {
      setActiveChatTeamId('squad-influencer-ia');
      addConversationMessage(
        'assistant',
        buildTeamArrivalMessage({
          name: 'Time de Influencer IA',
          specialty: 'Foto e vídeo com apresentador de IA',
          mode: 'influencer',
        }),
      );
      setInfluencerStep(0);
      setView('influencer');
      return;
    }

    // 3. Automatic intent detection for Time Publicitário inside Chat
    if (!explicitWeb && detectAdvertisingIntent(submittedText)) {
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
      setAdVideoPrompt((current) => ({ id: current.id + 1, text: submittedText }));
      return;
    }

    // 4. Instant in-chat open for Reels 9:16
    if (!explicitWeb && detectReelsStudioIntent(submittedText)) {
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
      setView('studio', targetAlbum.id);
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

    // 6. Universal ChatGPT / Manus Executive Assistant — handles proposals, presentations,
    // pitch decks, plans, emails, copy, strategies, and any general request directly in the chat!
    setRouting(true);
    setDisambiguation(null);
    setError('');
    try {
      const brandKit = loadGlobalBrandKit();
      const historyPayload = conversationMessages.slice(-10).map((m) => ({
        role: m.role,
        text: m.text,
      }));
      const res = await askGeneralAssistant({
        data: {
          message: submittedText,
          webSearch: explicitWeb && !/https?:\/\//i.test(submittedText) || undefined,
          history: historyPayload,
          brandContext: {
            brandName: brandKit.brandName || profile?.company_name || undefined,
            instagramHandle: brandKit.handle || undefined,
            defaultCta: brandKit.defaultCta || undefined,
          },
          attachmentNames: homeAttachments.map((a) => a.name),
          attachments: homeAttachments
            .filter((a) => a.extractedText && a.extractedText.trim().length > 0)
            .map((a) => ({ name: a.name, content: a.extractedText! })),
        },
      });
      if (res.ok && res.reply) {
        setHomeAttachments([]);
        addConversationMessage('assistant', res.reply);
        return;
      }
      const errMsg = !res.ok ? res.error : 'Não foi possível gerar a resposta agora.';
      setError(errMsg);
      addConversationMessage('assistant', `Não consegui concluir agora: ${errMsg}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível processar sua solicitação agora.';
      setError(message);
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
      const { data, error: invokeError } = await invokeFunction('run-squad', { body: { squadId: teamId, message, attachments } });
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
    if (!pendingApproval) return;
    try {
      const { data, error: invokeError } = await invokeFunction('approve-execution', { body: { executionId: pendingApproval, action } });
      if (invokeError) throw new Error(invokeError.message);
      if (data?.error) throw new Error(data.error);
      setPendingApproval(null);
      setExecutionResult((prev) => (prev ? { ...prev, status: data.status } : prev));
      setExecutionNotice({ scope: data.message ?? '', limitations: '' });
    } catch (err) { setExecutionError(err instanceof Error ? err.message : 'Erro ao processar aprovação.'); }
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
    if (auth.state !== 'authenticated') {
      setQuickAuthOpen(true);
      return;
    }
    setHiringError('');
    setHiringTeam(team);
  };

  const openExplore = () => {
    setView('agents');
  };

  const openTeam = (team: TeamTemplate) => {
    if (team.comingSoon && !hasFullAccess) return;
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
    if (team.usesWizard) {
      addConversationMessage('assistant', 'O Time de Influencer IA está aberto no chat. Envie a foto do produto para começar.');
      setInfluencerStep(0);
      setView('influencer'); return;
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

  const openStudioAlbumInChat = (albumId: string, label: string) => {
    if (studioActivity.state === 'working' && keepStudioMounted) {
      setAlbumPickerOpen(false);
      setView('studio', activeStudioAlbumId);
      return;
    }
    if (keepStudioMounted && studioActivity.state === 'done') {
      // Explicit selection starts a new instance only after the existing album was saved.
      setStudioInstanceKey(key => key + 1);
      setStudioActivity({state:'idle',activeStep:0,request:''});
    }
    if (auth.state !== 'authenticated') {
      pendingAuthAction.current = { kind: 'album', id: albumId, label };
      setQuickAuthOpen(true);
      return;
    }
    setAlbumsRequest(0);
    setActiveStudioAlbumId(albumId);
    setActiveChatTeamId(albumId === PET_ALBUM_ID ? CHAT_TEAM_PET_ALBUM_ID : 'squad-seasonal-studio');
    setAdTeamActivatedNotice(false);
    const arrivalText = buildTeamArrivalMessage({
      name: label,
      specialty: albumId === PET_ALBUM_ID ? 'Gato e cachorro' : 'Álbuns prontos',
      mode: 'studio',
      albumId,
    });
    const requestText = `Quero criar no ${label}.`;
    setConversationMessages(current => {
      const request = current[current.length - 2];
      const reply = current[current.length - 1];
      if (request?.role === 'user' && request.text === requestText && reply?.role === 'assistant' && reply.text === arrivalText) return current;
      return appendConversationMessage(appendConversationMessage(current, 'user', requestText), 'assistant', arrivalText);
    });
    setView('studio', albumId);
  };
  const canOpenSavedContent = () => {
    if (routing || (view === 'reels' && reelsActivity.state === 'working') || (view === 'ad-video' && adVideoActivity.state === 'working') || (view === 'influencer' && influencerActivity.state === 'working')) {
      window.alert('Aguarde a criação atual terminar antes de abrir outro conteúdo.');
      return false;
    }
    return true;
  };
  const openMyAlbums = () => {
    if (!canOpenSavedContent()) return;
    if (auth.state !== 'authenticated') {
      pendingAuthAction.current = { kind: 'albums' };
      setQuickAuthOpen(true);
      return;
    }
    setViewState('studio');
    router.replace(workspaceViewHref(pathname, 'studio', activeStudioAlbumId) + '&albums=1');
    setAlbumsRequest(count => count + 1);
  };
  const openSavedView = (target: 'projects' | 'history') => {
    if (canOpenSavedContent()) setView(target);
  };
  useEffect(() => {
    const navigateWorkspace = (event: Event) => {
      const action = (event as CustomEvent<WorkspaceNavigationAction>).detail;
      if (action === 'albums') openMyAlbums();
      if (action === 'projects' || action === 'history') openSavedView(action);
      if (action === 'create-album') {
        if (studioActivity.state === 'working' && keepStudioMounted) { setView('studio', activeStudioAlbumId); return; }
        if (!CONVERSATION_VIEWS.includes(view)) setView('home');
        setAlbumPickerTabId('all');
        setAlbumPickerOpen(true);
      }
      if (action === 'new-chat') {
        if (routing || (view === 'reels' && reelsActivity.state === 'working') || (view === 'ad-video' && adVideoActivity.state === 'working') || (view === 'influencer' && influencerActivity.state === 'working')) {
          window.alert('Aguarde sua criação atual terminar antes de iniciar outro chat.');
          return;
        }
        if ((conversationMessages.length || view === 'studio') && !window.confirm('Iniciar um novo chat? A conversa atual será limpa desta tela. Seus álbuns salvos continuam disponíveis em Meus álbuns.')) return;
        resetChatHome();
      }
    };
    window.addEventListener(WORKSPACE_ACTION_EVENT, navigateWorkspace);
    return () => window.removeEventListener(WORKSPACE_ACTION_EVENT, navigateWorkspace);
  }, [view, auth.state, loading, studioActivity.state, adVideoActivity.state, reelsActivity.state, influencerActivity.state, routing, conversationMessages.length, albumRestricted, activeStudioAlbumId, resetChatHome]);

  // Continue the exact action only after the real session has been established.
  useEffect(() => {
    if (!quickAuthCompleted || auth.state !== 'authenticated' || loading) return;
    const action = pendingAuthAction.current;
    pendingAuthAction.current = null;
    setQuickAuthCompleted(false);
    if (!action) return;
    if (action.kind === 'album') openStudioAlbumInChat(action.id, action.label);
    else if (action.kind === 'message') void routeFreeText(action.text);
    else if (action.kind === 'files') void handleHomeFileUpload(action.files);
    else if (action.kind === 'albums') openMyAlbums();
    else setView(action.view);
  }, [quickAuthCompleted, auth.state, loading]);

  if (auth.state === 'loading') return <div className="ds-empty" style={{ minHeight: '60vh' }}><div className="ds-skeleton" style={{ width: 48, height: 48, borderRadius: 12 }} /><p>Carregando</p></div>;
  if (loading) return <div className="ds-empty" style={{ minHeight: '60vh' }}><div className="ds-skeleton" style={{ width: 48, height: 48, borderRadius: 12 }} /><p>Carregando</p></div>;
  if (error && !profile) return <div className="ds-empty"><p>{error}</p><button className="ds-btn ds-btn-secondary ds-btn-sm" style={{ marginTop: 12 }} onClick={() => navigate('/login')}>Voltar</button></div>;
  if (!profile) return <div className="ds-empty"><p>Cadastro incompleto.</p><button className="ds-btn ds-btn-secondary ds-btn-sm" style={{ marginTop: 12 }} onClick={() => navigate('/login')}>Continuar</button></div>;

  const openStudioInChat = () => { if (studioActivity.state === 'working' && keepStudioMounted) { setView('studio', activeStudioAlbumId); return; } setAlbumPickerTabId('all'); setAlbumPickerOpen(true); };
  const openCreativesInChat = () => {
    setAdTeamActivatedNotice(false);
    addConversationMessage('user', 'Quero criar um carrossel visual com fotografia IA.');
    addConversationMessage(
      'assistant',
      'Estúdio Editorial IA aberto. Digite o tema para gerar o roteiro e gere fotografia editorial para cada slide.',
    );
    setView('creatives');
  };
  const openAdTeamInChat = () => {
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
  const openInfluencerInChat = () => {
    if (albumRestricted) return;
    setActiveChatTeamId('squad-influencer-ia');
    setAdTeamActivatedNotice(false);
    addConversationMessage('user', 'Quero criar foto ou vídeo com Influencer IA.');
    addConversationMessage(
      'assistant',
      buildTeamArrivalMessage({
        name: 'Time de Influencer IA',
        specialty: 'Foto e vídeo com apresentador de IA',
        mode: 'influencer',
      }),
    );
    setInfluencerStep(0);
    setView('influencer');
  };
  const openReelsInChat = () => {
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
  const lastUserMessage = [...conversationMessages].reverse().find((message) => message.role === 'user')?.text ?? '';

  const legalTeam = allTeams.find((t) => t.id === 'squad-juridico');
  const headerTitle: Record<View, string> = {
    home: `Olá, ${firstName}`,
    propostas: 'Propostas & Contratos',
    'brand-launch': 'Brand Launch',
    'crm-erp': 'CRM & Financeiro',
    'ad-video': 'Vídeo Publicitário',
    library: 'Biblioteca de Conhecimento',
    studio: 'Estúdio de Álbuns',
    creatives: 'Carrossel & Artes IA',
    influencer: 'Influencer IA',
    reels: 'Reels 9:16',
    briefing: selectedNeed?.title ?? 'Briefing',
    preview: 'Revisar antes de começar',
    execution: PHASE_TEXT[executionPhase],
    explore: 'Times',
    integrations: 'Integrações',
    account: 'Conta & Brand Kit',
    agents: 'Times',
    history: 'Histórico de conversas',
    projects: 'Meus projetos',
    activity: 'Acompanhamento',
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
      {!albumRestricted && <button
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
      </button>}
      <div className={cn('ms-token-chip', tokenPercent >= 80 && 'is-warning', tokenPercent >= 95 && 'is-critical')} title={TOKEN_TOOLTIP}>
        <Zap size={11} />
        <span className="ms-token-chip-label">{formatTokensCompact(profile.tokens_used)}<i>/</i>{formatTokensCompact(profile.tokens_limit)} tokens</span>
        <span className="ms-token-chip-pct">{tokenPercent}%</span>
        <div className="ms-token-chip-bar"><i style={{ width: `${tokenPercent}%` }} /></div>
      </div>
    </div>
  );

  const isStaticChatWorkspace = view === 'briefing' || view === 'preview' || view === 'execution';

  return (
    <div className={cn('app-content-wide workspace-surface', isStaticChatWorkspace && 'is-static-workspace')}>
      {/* Token chip + title (hidden in conversation/briefing/execution views because they have unified chat headers) */}
      {!isConversationView && !isStaticChatWorkspace && (
        <div className="ms-workspace-heading">
          <h1>{headerTitle[view]}</h1>
          <div>{workspaceChips}</div>
        </div>
      )}

      {keepStudioMounted && view !== 'studio' && studioActivity.state !== 'idle' && (
        <button type="button" className="album-resume-bar" onClick={() => setView('studio', activeStudioAlbumId)} data-testid="resume-current-album">
          {studioActivity.state === 'working' ? <LoaderCircle size={17} className="ms-spinner"/> : <Images size={17}/>}
          <span><strong>{studioActivity.state === 'working' ? 'Seu álbum está em andamento' : 'Seu álbum está pronto'}</strong><small>{studioActivity.request}</small></span>
          <b>Voltar ao álbum</b><ArrowRight size={16}/>
        </button>
      )}
      <div className="ms-content-body">
          {/* ── One persistent conversation for messages, teams, creation and approvals ── */}
          {(isConversationView || keepStudioMounted) && (
            <div style={{ display: isConversationView ? 'contents' : 'none' }}>
            <AgentWorkspaceLayout
              state={conversationActivity.state}
              activeStep={conversationActivity.activeStep}
              request={conversationActivity.request || lastUserMessage || freeText}
              roster={conversationRoster}
              className={cn('ms-home-workspace', view === 'studio' && 'is-album-focus')}
              collapseAgentsOnEntry={view === 'studio'}
              liveMode="popover"
              teamName={
                view === 'ad-video'
                  ? 'Time Publicitário'
                  : view === 'reels'
                    ? 'Time de Conteúdo'
                    : view === 'studio'
                      ? 'Estúdio de Álbuns'
                      : view === 'creatives'
                        ? 'Estúdio Editorial IA'
                        : view === 'influencer'
                          ? 'Influencer IA'
                          : 'Modo Automático'
              }
              headerLeft={
                <div className="cts-header-group">
                  {!albumRestricted && (view !== 'home' || conversationMessages.length > 0 || activeChatTeamId !== CHAT_TEAM_GENERAL_ID) && (
                    <button
                      type="button"
                      className="cts-trigger is-compact"
                      onClick={resetChatHome}
                      title="Voltar para a tela inicial do Chat e escolher outros times"
                      aria-label="Voltar para outros times"
                    >
                      <ArrowLeft size={13} strokeWidth={1.8} />
                      <span className="cts-trigger-name">Outros times</span>
                    </button>
                  )}
                  {albumRestricted ? (view === 'studio' ? null : <span className="cts-inline-tip">Crie seu álbum de fotos com IA</span>) : <ChatTeamSelector
                    teams={chatTeamsCatalog}
                    selectedTeamId={activeChatTeamId}
                    onSelectTeam={handleSelectChatTeam}
                  />}
                  <button type="button" className="cts-trigger is-compact cl-solutions-trigger" onClick={openSolutionsCatalog} title="Conhecer todas as soluções ClauThor" aria-label="Conhecer todas as soluções">
                    <LayoutGrid size={15} strokeWidth={1.7} />
                    <span className="cts-trigger-name">Explorar</span>
                  </button>
                  {workspaceAccess?.isDemoTester && (
                    <span className="cts-demo-tag" title="Perfil de demonstração com acesso completo aos times e isolamento por usuário">
                      Modo Teste
                    </span>
                  )}
                  {!albumRestricted && !teamTipDismissed && conversationMessages.length === 0 && view === 'home' && (
                    <span className="cts-inline-tip" role="note">
                      Troque de time ou deixe no automático
                      <button
                        type="button"
                        aria-label="Dispensar dica"
                        onClick={() => {
                          setTeamTipDismissed(true);
                          try { localStorage.setItem('clauthor_team_tip_dismissed_v1', 'true'); } catch { /* ignore */ }
                        }}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  )}
                </div>
              }
              headerActions={workspaceChips}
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
            <div ref={welcomeScrollRef} className={cn('ms-chat-home', isWelcomeHome ? 'is-welcome-home' : 'has-conversation')}>
              {(conversationMessages.length > 0 || view !== 'home' || keepStudioMounted) && (
                <div style={view === 'home' && conversationMessages.length === 0 ? {display:'none'} : undefined} hidden={view === 'home' && conversationMessages.length === 0} className="ms-conversation-thread" ref={attachThread} role={view === 'studio' ? 'region' : 'log'} aria-label={view === 'studio' ? 'Estúdio de Álbuns' : 'Conversa com os agentes'} aria-live={view === 'studio' ? 'off' : 'polite'}>
                  {view === 'studio' && <button type="button" className="album-chat-history-toggle" aria-expanded={studioHistoryOpen} aria-controls="album-chat-history" onClick={() => setStudioHistoryOpen(v => !v)}><MessageSquare size={15} /><span>{studioHistoryOpen ? 'Recolher chat' : 'Abrir chat e ajuda'}</span><ChevronDown size={14} className={studioHistoryOpen ? 'is-open' : ''} /></button>}
                  <div id="album-chat-history" className={cn('album-chat-history', view === 'studio' && 'is-studio-history')} hidden={view === 'studio' && !studioHistoryOpen} role={view === 'studio' ? 'log' : undefined} aria-label={view === 'studio' ? 'Histórico da conversa' : undefined}>
                  {conversationMessages.map((message, idx) => {
                    const isLatestAssistant =
                      message.role === 'assistant' &&
                      idx === conversationMessages.length - 1 &&
                      conversationActivity.state === 'working';
                    const prevUserText =
                      message.role === 'assistant' && idx > 0 && conversationMessages[idx - 1]?.role === 'user'
                        ? conversationMessages[idx - 1].text
                        : '';
                    const guidedActions =
                      message.role === 'assistant'
                        ? suggestChatActions(prevUserText, message.text, view)
                        : [];
                    const runGuidedAction = (target: ChatActionTarget) => {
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

                  </div>

                  {view === 'explore' && (
                    <section className="ms-conversation-card ms-conversation-explore" aria-label="Times disponíveis dentro do chat">
                      <div className="ms-conversation-card-heading">
                        <span>Clauthor</span>
                        <h2>Qual time você quer chamar para esta conversa?</h2>
                        <p>Escolha um time abaixo ou use o seletor rápido no topo do Chat.</p>
                      </div>
                      <div className="ms-explore-grid">
                        {allTeams.map((team) => {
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

                  {view === 'ad-video' && (
                    <section className="ms-conversation-card ms-conversation-tool" aria-label="Time Publicitário dentro do chat">
                      <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando Time Publicitário…</p></div>}>
                        <AdVideoStudio
                          embedded
                          initialProductId={adPreselect.productId}
                          initialBrandId={adPreselect.brandId}
                          externalPrompt={adVideoPrompt}
                          externalImageBatch={adVideoImageBatch}
                          onActivityChange={setAdVideoActivity}
                          onAssistantReply={(reply) => addConversationMessage('assistant', reply)}
                          onOpenLibrary={() => setView('library')}
                        />
                      </Suspense>
                    </section>
                  )}

                  {(view === 'studio' || keepStudioMounted) && (
                    <section style={view !== 'studio' ? {display:'none'} : undefined} hidden={view !== 'studio'} className="ms-conversation-card ms-conversation-tool" aria-label="Estúdio de Álbuns dentro do chat">
                      {restoredAlbumDraft && (!activeStudioAlbumId || restoredAlbumDraft.albumId === activeStudioAlbumId) && (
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
                        {(activeStudioAlbumId || allPublishedStudioAlbums[0]?.id || (albumsRequest > 0 && auth.state === 'authenticated')) ? <SeasonalStudioPanel
                          key={`${auth.userId ?? 'guest'}-${studioInstanceKey}`}
                          embedded
                          workspaceVisible={view === 'studio'}
                          albumOnly={albumRestricted}
                          initialAlbumId={activeStudioAlbumId ?? allPublishedStudioAlbums[0]?.id}
                          openAlbumsRequest={albumsRequest}
                          onCloseAlbumHistory={() => { setAlbumsRequest(0); setView('studio'); }}
                          onBackHome={() => setView('home')}
                          onOpenReels={albumRestricted ? undefined : reelsTeam ? () => openTeam(reelsTeam) : () => setView('reels')}
                          onOpenAlbumOffer={(context) => { setAlbumCheckoutContext(context); setPostAlbumOfferOpen(true); }}
                          onOpenVideoCredits={albumRestricted ? undefined : () => {
                            setAccountInitialTab('tokens');
                            setView('account');
                          }}
                          onActivityChange={setStudioActivity}
                          externalCommand={studioCommand}
                          onCommandReply={(reply) => addConversationMessage('assistant', reply)}
                        /> : <div className="ds-empty"><Images size={24} /><p>Escolha um álbum publicado para começar.</p><button type="button" className="ds-btn ds-btn-primary" onClick={openStudioInChat}>Escolher álbum</button></div>}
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

                  {view === 'influencer' && influencerTeam && (
                    <section className="ms-conversation-card ms-conversation-tool" aria-label="Influencer IA dentro do chat">
                      <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando Influencer IA…</p></div>}>
                        <InfluencerWizard
                          team={influencerTeam}
                          variant="workspace"
                          embedded
                          onClose={() => setView('home')}
                          onWorkspaceActivityChange={setInfluencerActivity}
                          onStepChange={setInfluencerStep}
                          onCreditsChange={(credits) => setProfile((current) => current ? { ...current, credits } : current)}
                        />
                      </Suspense>
                    </section>
                  )}

                  {view === 'brand-launch' && (
                    <section className="ms-conversation-card ms-conversation-tool" aria-label="Criar Marca dentro do chat">
                      <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando Criar Marca…</p></div>}>
                        <BrandLaunchWorkspace
                          embedded
                          externalPrompt={brandLaunchPrompt}
                          onClose={() => setView('home')}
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

              {view === 'home' && conversationMessages.length === 0 && (
                <div className="ms-welcome-header">
                  <h2>{auth.state === 'authenticated' ? `Olá, ${firstName}. O que vamos criar hoje?` : 'O que vamos criar hoje?'}</h2>
                  <p>{albumRestricted ? "Escolha um álbum, envie sua foto e veja o resultado." : "Escolha uma solução e transforme sua ideia em realidade no chat."}</p>
                </div>
              )}

              {view === 'home' && conversationMessages.length === 0 && (() => {
                const applyTemplatePrompt = (promptText: string) => {
                  setFreeText(promptText);
                  window.setTimeout(() => composerInputRef.current?.focus(), 20);
                };
                const extraAdminAlbums = generalStudioAlbums.filter(a => a.scenes.length > 0);
                const areaTabs: Array<{ id: 'all' | 'videos' | 'criacao' | 'financas'; label: string }> = [
                  { id: 'all', label: 'Essenciais' },
                  { id: 'videos', label: 'Vídeos' },
                  { id: 'criacao', label: 'Criação' },
                  { id: 'financas', label: 'Finanças' },
                ];
                return (
                  <div className="ms-welcome-templates" data-tour="quick-suggestions">
                    <div className="ms-album-start-guide">
                      <span>Crie sua próxima foto</span>
                      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('clauthor:open-tour'))}>Tour guiado</button>
                    </div>
                    {/* Vitrine de lançamento: só álbuns têm ação de criação. */}
                    <div className="ms-visual-studio-grid ms-album-first-grid" role="group" aria-label="Soluções principais">
                      <button
                        type="button"
                        className="ms-visual-studio-card ms-album-feature-card"
                        data-tour="featured-albums"
                        onClick={openStudioInChat}
                        title="Escolha um álbum e envie sua foto para criar em 2K"
                      >
                        <div className="ms-photo-fan" aria-hidden="true">
                          <img
                            src="/images/pets/pet-bengalas-neve-cachorro.jpg"
                            alt=""
                            className="ms-photo-fan-back"
                            loading="lazy"
                            decoding="async"
                          />
                          <img
                            src="/images/pets/pet-rena-neve-gato.jpg"
                            alt=""
                            className="ms-photo-fan-front"
                            loading="lazy"
                            decoding="async"
                          />
                        </div>
                        <div className="ms-visual-studio-meta">

                          <strong>Estúdio de Álbuns</strong>
                          <span>Pets, retratos, produtos e coleções temáticas</span>
                          <span>1ª prévia grátis, se disponível</span>
                          <span className="ms-album-bora-cta">Bora! Escolher álbum</span>
                        </div>
                        <ArrowRight size={15} className="ms-visual-studio-arrow" aria-hidden="true" />
                      </button>

                      <details className="ms-upcoming-solutions">
                        <summary>Outras soluções · Em breve <ChevronDown size={15}/></summary>
                        <div className="ms-upcoming-solutions-grid">
                      <article className="ms-visual-studio-card ms-visual-studio-upcoming" aria-label="Criar Marca · Em breve">
                        <div className="ms-photo-portrait" aria-hidden="true">
                          <img
                            src="/brand-mockups/board-01.jpg"
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
                        </div>
                        <div className="ms-visual-studio-meta">
                          <span className="ms-visual-studio-kicker">EM BREVE</span>
                          <strong>Criar Marca</strong>
                          <span>Logo SVG e site com um clique</span>
                        </div>
                        <Clock size={14} className="ms-visual-studio-arrow" aria-hidden="true" />
                      </article>

                      <article className="ms-visual-studio-card ms-visual-studio-upcoming" aria-label="Influencer IA · Em breve">
                        <div className="ms-photo-portrait" aria-hidden="true">
                          <img
                            src="/images/influencer/influencer-destaque.png"
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
                        </div>
                        <div className="ms-visual-studio-meta">
                          <span className="ms-visual-studio-kicker">EM BREVE</span>
                          <strong>Influencer IA</strong>
                          <span>Apresentador virtual da marca</span>
                        </div>
                        <Clock size={14} className="ms-visual-studio-arrow" aria-hidden="true" />
                      </article>

                      <article className="ms-visual-studio-card ms-visual-studio-upcoming" aria-label="Propostas &amp; Contratos · Em breve">
                        <div className="ms-photo-portrait" aria-hidden="true">
                          <img
                            src="/images/carousel/carousel-ad-authority-card.jpg"
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
                        </div>
                        <div className="ms-visual-studio-meta">
                          <span className="ms-visual-studio-kicker">EM BREVE</span>
                          <strong>Propostas &amp; Contratos</strong>
                          <span>Assinatura digital e Pix</span>
                        </div>
                        <Clock size={14} className="ms-visual-studio-arrow" aria-hidden="true" />
                      </article>
                      <article className="ms-visual-studio-card ms-visual-studio-upcoming" aria-label="Agentes de IA · Em breve">
                        <div className="ms-visual-studio-meta">
                          <span className="ms-visual-studio-kicker">EM BREVE</span>
                          <strong>Agentes de IA</strong>
                          <span>Especialistas previstos para tarefas e automações</span>
                        </div>
                        <Clock size={14} className="ms-visual-studio-arrow" aria-hidden="true" />
                      </article>
                        </div>
                      </details>
                    </div>

                    {/* Subtle minimal toggle for extra albums & templates without visual clutter */}
                    <div className="ms-create-dock" role="group" aria-label="Mais opções">
                      <button type="button" className="ms-create-chip is-subtle" onClick={openMyAlbums}>
                        <FolderOpen size={15} strokeWidth={1.7} /><span>Meus álbuns</span>
                      </button>
                      <button type="button" className="ms-create-chip is-subtle" onClick={openSolutionsCatalog}>
                        <Compass size={15} strokeWidth={1.7} /><span>Explorar soluções</span>
                      </button>
                      {!albumRestricted && (
                      <button
                        type="button"
                        className={cn('ms-create-chip is-subtle', showMoreSuggestions && 'is-open')}
                        onClick={ALBUM_LAUNCH_ONLY || albumRestricted ? openStudioInChat : () => setShowMoreSuggestions((prev) => !prev)}
                        aria-expanded={ALBUM_LAUNCH_ONLY || albumRestricted ? undefined : showMoreSuggestions}
                        title="Ver outros álbuns e modelos"
                      >
                        <Plus size={13} strokeWidth={1.65} aria-hidden="true" />
                        <span>{ALBUM_LAUNCH_ONLY || albumRestricted ? 'Ver todos os álbuns' : showMoreSuggestions ? 'Ocultar extras' : 'Mais álbuns e modelos'}</span>
                      </button>
                      )}
                    </div>

                    {!ALBUM_LAUNCH_ONLY && !albumRestricted && showMoreSuggestions && (
                      <>
                    <div className="ms-template-tabs" role="tablist" aria-label="Categorias de sugestões">
                      {areaTabs.map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={templateArea === tab.id}
                          className={cn('ms-template-tab', templateArea === tab.id && 'is-active')}
                          onClick={() => setTemplateArea(tab.id)}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="ms-mission-grid" aria-label="Sugestões rápidas">
                      {templateArea === 'all' && (
                        <>
                          <button type="button" className="ms-mission-card" onClick={openAdTeamInChat}>
                            <span className="ms-mission-icon"><Film size={15} strokeWidth={1.65} /></span>
                            <div>
                              <strong>Time Publicitário</strong>
                              <span>Anúncios, roteiros, storyboard e vídeos comerciais</span>
                            </div>
                          </button>
                          <button type="button" className="ms-mission-card" onClick={() => setView('library')}>
                            <span className="ms-mission-icon"><BookOpen size={15} strokeWidth={1.65} /></span>
                            <div>
                              <strong>Biblioteca de Conhecimento</strong>
                              <span>Produtos, marcas e documentos do ClauThor</span>
                            </div>
                          </button>
                          {reelsTeam && (
                            <button type="button" className="ms-mission-card" onClick={() => openTeam(reelsTeam)}>
                              <span className="ms-mission-icon"><Clapperboard size={15} strokeWidth={1.65} /></span>
                              <div>
                                <strong>Time de Conteúdo (Reels)</strong>
                                <span>Dualidade 50/50 e exportação 9:16</span>
                              </div>
                            </button>
                          )}
                          <button type="button" className="ms-mission-card" onClick={openStudioInChat}>
                            <span className="ms-mission-icon"><Images size={15} strokeWidth={1.65} /></span>
                            <div>
                              <strong>Estúdio de Álbuns</strong>
                              <span>Artes de produto em Reels, Stories e Feed</span>
                            </div>
                          </button>
                        </>
                      )}

                      {templateArea === 'videos' && (
                        <>
                          {reelsTeam && (
                            <button type="button" className="ms-mission-card" onClick={() => openTeam(reelsTeam)}>
                              <span className="ms-mission-icon"><Clapperboard size={16} /></span>
                              <div>
                                <em className="ms-mission-tag">ESTÚDIO · 9:16</em>
                                <strong>Reels Studio IA (4 Formatos)</strong>
                                <span>Produza e edite vídeos verticais com sua marca</span>
                              </div>
                            </button>
                          )}
                          {influencerTeam && (
                            <button type="button" className="ms-mission-card" onClick={() => openTeam(influencerTeam)}>
                              <span className="ms-mission-icon"><Video size={16} /></span>
                              <div>
                                <em className="ms-mission-tag">VÍDEO · AVATAR</em>
                                <strong>Vídeo com Influencer IA</strong>
                                <span>Apresentadora virtual ultra-realista com seu produto</span>
                              </div>
                            </button>
                          )}
                          <button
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
                          </button>
                          <button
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
                          </button>
                        </>
                      )}

                      {templateArea === 'criacao' && (
                        <>
                          <button type="button" className="ms-mission-card" onClick={openStudioInChat}>
                            <span className="ms-mission-icon"><Images size={16} /></span>
                            <div>
                              <em className="ms-mission-tag">ÁLBUNS · NO CHAT</em>
                              <strong>Fotos de produto e ensaios</strong>
                              <span>1 foto dispara todos os cenários em Reels, Stories e Feed</span>
                            </div>
                          </button>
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
                          <button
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
                          </button>
                          <button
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
                          </button>
                        </>
                      )}

                      {templateArea === 'financas' && (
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

              {view === 'home' && (conversationMessages.length > 0 || showMastraPilot) && (
                <div className="ms-create-dock ms-chat-roadmap" role="group" aria-label="Soluções e testes">
                  {conversationMessages.length > 0 && <>
                    {!mastraMode && <button type="button" className="ms-create-chip" onClick={openStudioInChat}><Images size={16} /><span>Bora! Criar álbum</span></button>}
                    <button type="button" className="ms-create-chip is-subtle" onClick={openSolutionsCatalog}><span>Influencer IA · Em breve</span></button>
                    <button type="button" className="ms-create-chip is-subtle" onClick={openAgents}><span>Agentes · Em breve</span></button>
                  </>}
                  {showMastraPilot && <button type="button" className={cn('ms-create-chip ms-mastra-toggle', mastraMode && 'is-selected')} disabled={routing || homeUploading} aria-pressed={mastraMode} title="Ativar ou desativar o teste do ClAuthor Principal" aria-label="Testar ClAuthor Principal" onClick={() => {
                    setMastraModeUserId(mastraMode ? null : auth.userId);
                    setMastraThreadId(mastraMode ? undefined : crypto.randomUUID());
                    setMastraUsage(null);
                    setActiveChatTeamId(CHAT_TEAM_GENERAL_ID);
                    setHomeUploadError('');
                    composerInputRef.current?.focus();
                  }}>{mastraMode ? 'ClAuthor Principal · Modo teste' : 'Agente (teste)'}</button>}
                  {showMastraPilot && <>
                    <button type="button" className="ms-create-chip" disabled={routing || homeUploading || homeAttachments.length > 0} onClick={() => void routeFreeText('/agente Responda somente: ClAuthor conectado.')}>Testar conexão</button>
                    <p role="status" className="ms-mastra-mode-info">Piloto de texto Mastra (somente demo). Pedidos de texto seguem para o agente; álbuns continuam no estúdio. Não envie dados confidenciais.{mastraUsage && <> · Última resposta: {mastraUsage.inputTokens ?? '—'} tokens de entrada, {mastraUsage.outputTokens ?? '—'} de saída.</>}</p>
                  </>}
                </div>
              )}

              {/* Clean, minimalist chat input */}
              <div className="ms-chat-hero" data-tour="composer" hidden={studioComposerCollapsed}>
                {/* Live Shared Album Selection Strip — synced 1:1 with /estudio and Studio panel */}
                {view !== 'studio' && sharedSelection.selectedScenes.length > 0 && (
                  <div
                    role="region"
                    aria-label="Fotos selecionadas do álbum"
                    className="ms-shared-album-selection"
                    style={{
                      marginTop: 0,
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
                      <div className="ms-shared-album-actions" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {isWelcomeHome && <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" aria-expanded={welcomeSelectionExpanded} aria-controls={welcomeSelectionExpanded ? "welcome-album-thumbnails" : undefined} onClick={() => setWelcomeSelectionExpanded(value => !value)}>{welcomeSelectionExpanded ? 'Recolher fotos' : 'Ver fotos'} <ChevronDown size={12} /></button>}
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
                    {(!isWelcomeHome || welcomeSelectionExpanded) && <div id="welcome-album-thumbnails" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
                      {sharedSelection.selectedScenes.map((scene, idx) => (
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
                            alt={albumSceneDisplayTitle(scene.title, idx)}
                            onError={(event) => { event.currentTarget.dataset.imageUnavailable = 'true'; }}
                            onLoad={(event) => { delete event.currentTarget.dataset.imageUnavailable; }}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                          <span className="album-image-unavailable is-thumbnail">Sem prévia</span>
                          <button
                            type="button"
                            aria-label={`Remover ${albumSceneDisplayTitle(scene.title, idx)}`}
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
                    </div>}
                  </div>
                )}

                <div
                  className={cn('ms-chat-hero-box', homeDragOver && 'is-dragover')}
                  onDragOver={(e) => { e.preventDefault(); setHomeDragOver(true); }}
                  onDragLeave={() => setHomeDragOver(false)}
                  onDrop={(e) => { e.preventDefault(); setHomeDragOver(false); handleHomeFileUpload(e.dataTransfer.files); }}
                >
                  {homeAttachments.length > 0 && (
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
                    placeholder={
                      (mastraMode || (showMastraPilot && view === 'home'))
                        ? 'Converse com o ClAuthor Principal…'
                        : view === 'brand-launch'
                        ? 'Descreva a marca que você quer criar (ex.: roupas fitness femininas premium) ou peça ajustes nos nomes…'
                        : view === 'crm-erp'
                          ? 'Digite no chat: "lead Maria 11999998888 1500", "receita Consultoria 2000" ou "pagar para criar página"…'
                          : view === 'ad-video' || activeChatTeamId === CHAT_TEAM_AD_ID
                            ? 'Descreva seu produto, público ou o vídeo publicitário que deseja criar…'
                            : view === 'studio'
                              ? 'Peça no chat: "álbum de pets", "stories" ou envie sua foto…'
                              : 'Peça algo ou envie uma foto…'
                    }
                    rows={1}
                    disabled={routing}
                    autoFocus={!isWelcomeHome && view !== 'studio' && typeof window !== 'undefined' && window.innerWidth >= 768}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); routeFreeText(freeText); } }}
                  />
                  <div className="ms-chat-hero-bar">
                    <div className="ms-chat-hero-tools is-minimal">
                      <label
                        className="ms-chat-icon-btn ms-chat-tool-pill"
                        data-tour="attach-btn"
                        onClick={mastraMode ? (event) => { event.preventDefault(); setHomeUploadError('Desative o modo Agente para enviar arquivos.'); } : albumRestricted ? (event) => { event.preventDefault(); if (view === 'studio') { document.querySelector<HTMLElement>('[data-album-tour="photo"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } else openStudioInChat(); } : undefined}
                        title="Enviar foto do produto, documento, imagem ou vídeo"
                        aria-label="Anexar foto ou arquivo"
                      >
                        {homeUploading ? <LoaderCircle size={15} strokeWidth={1.65} className="ms-spinner" /> : <Paperclip size={15} strokeWidth={1.65} />}
                        <span className="ms-chat-tool-label">Foto</span>
                        <input type="file" disabled={albumRestricted || mastraMode} hidden multiple accept={HOME_ACCEPTED_TYPES.join(',')} onChange={(e) => handleHomeFileUpload(e.target.files)} />
                      </label>
                      <button
                        type="button"
                        className="ms-chat-icon-btn ms-chat-tool-pill"
                        title="Escolher fotos prontas dos álbuns"
                        aria-label="Escolher fotos do álbum"
                        onClick={() => setAlbumPickerOpen(true)}
                      >
                        <Images size={15} strokeWidth={1.65} />
                        <span className="ms-chat-tool-label">Álbuns</span>
                      </button>
                      <button
                        type="button"
                        className="ms-chat-icon-btn"
                        data-tour="library-btn"
                        title={albumRestricted ? 'Biblioteca · Em breve' : 'Abrir Biblioteca de Conhecimento'}
                        aria-label="Abrir Biblioteca"
                        disabled={albumRestricted}
                        onClick={() => setView('library')}
                      >
                        <BookOpen size={15} strokeWidth={1.65} />
                      </button>
                      <button
                        type="button"
                        className="ms-chat-icon-btn"
                        title={activeNiche ? `Segmento: ${activeNiche} (clique para alterar)` : 'Definir segmento da empresa'}
                        aria-label="Configurar segmento da empresa"
                        disabled={albumRestricted}
                        onClick={() => setSegmentModalOpen(true)}
                      >
                        <Compass size={15} strokeWidth={1.65} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="ms-chat-hero-send"
                      onClick={() => routeFreeText(freeText)}
                      disabled={routing || homeUploading || (!freeText.trim() && homeAttachments.length === 0)}
                      title="Enviar mensagem (Enter)"
                      aria-label="Enviar mensagem"
                    >
                      {routing ? <LoaderCircle size={15} className="ms-spinner" /> : <ArrowUp size={16} strokeWidth={1.85} />}
                    </button>
                  </div>
                </div>

                {albumPickerOpen && createPortal(
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Selecionar fotos dos álbuns"
                    className="ms-album-picker-backdrop"
                    onClick={(e) => {
                      if (e.target === e.currentTarget) setAlbumPickerOpen(false);
                    }}
                    style={{
                      position: 'fixed',
                      inset: 0,
                      zIndex: 160,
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
                        maxHeight: '92dvh',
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
                          <strong style={{ fontSize: 15, color: 'var(--text)' }}>Escolha seu álbum</strong>
                          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                            {albumPickerTabId === 'all' ? 'Escolha um álbum para ver suas fotos' : `${sharedSelection.albumId === albumPickerTabId ? sharedSelection.selectedSceneIds.length : 0}/15 selecionadas · depois envie sua foto`}
                          </div>
                        </div>
                        <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setAlbumPickerOpen(false)} aria-label="Fechar seletor">
                          <X size={16} />
                        </button>
                      </div>
                      <div className="ms-album-picker-tabs" style={{ display: 'flex', gap: 6, padding: '10px 18px', borderBottom: '1px solid var(--border)' }}>
                        <button
                          type="button"
                          className={`ds-btn ds-btn-sm ${albumPickerTabId === 'all' ? 'ds-btn-primary' : 'ds-btn-ghost'}`}
                          onClick={() => setAlbumPickerTabId('all')}
                        >
                          Todos os álbuns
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
                      <div className="ms-album-picker-grid" style={{ overflowY: 'auto', minHeight: 0, flex: 1, padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(170px, 100%), 1fr))', gap: 12 }}>
                        {albumPickerTabId === 'all' && publishedAlbums.map(album => (
                          <button key={album.id} type="button" className="ms-album-picker-cover" onClick={() => setAlbumPickerTabId(album.id)}>
                            <img src={album.coverSrc || album.scenes[0]?.src} alt="" loading="lazy" />
                            <strong>{album.title}</strong>
                            <span>{album.scenes.length} cenários · Ver fotos</span>
                          </button>
                        ))}
                        {albumPickerTabId === 'all' && publishedAlbums.length === 0 && <p>Nenhum álbum publicado disponível agora.</p>}
                        {albumPickerTabId !== 'all' && (publishedAlbums.find((a) => a.id === albumPickerTabId)?.scenes ?? []).map((s) => ({ ...s, albumId: albumPickerTabId })).map((scene) => {
                          const picked = sharedSelection.selectedSceneIds.includes(scene.id);
                          return (
                            <button
                              key={`${scene.albumId}-${scene.id}`}
                              type="button"
                              aria-pressed={picked}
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
                                width: '100%',
                                minWidth: 0,
                                minHeight: 0,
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
                              <img src={scene.src} alt={scene.title} loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }} />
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
                        <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => clearSharedAlbumSelection()} disabled={!sharedSelection.selectedSceneIds.length}>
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
                          {sharedSelection.albumId === pickerTargetId && sharedSelection.selectedSceneIds.length ? `Continuar com ${sharedSelection.selectedSceneIds.length} ${sharedSelection.selectedSceneIds.length === 1 ? 'foto' : 'fotos'}` : 'Escolher e enviar foto'} <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>
                  </div>, document.body
                )}

                {homeUploadError && <div className="ms-chat-error" style={{ marginTop: 8 }}><AlertCircle size={13} /> {homeUploadError}</div>}
                {error && <div className="ms-chat-error" style={{ marginTop: 12 }}><AlertCircle size={13} /> {error}</div>}
              </div>



            </div>
            </AgentWorkspaceLayout>
            </div>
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

          {/* ── Minimalist Times de IA directory ── */}
          {view === 'agents' && (
            <TeamsDirectoryView
              teams={allTeams}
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

          {/* Saved projects and conversations are separate from album history. */}
          {view === 'projects' && auth.state === 'authenticated' && (
            <div className="cl-saved-workspace">
              <div className="cl-saved-card">
                <div className="cl-saved-card-icon"><Images size={24} /></div>
                <div className="cl-saved-card-copy"><h2>Meus álbuns</h2><p>Visualize, continue e baixe suas fotos salvas.</p></div>
                <button type="button" className="ds-btn ds-btn-secondary" onClick={openMyAlbums}>Abrir álbuns <ArrowRight size={16} /></button>
              </div>
              {albumRestricted ? (
                <div className="ds-empty cl-saved-empty"><FolderOpen size={28} /><h2>Outros projetos em breve</h2><p>Quando novas soluções forem disponibilizadas, seus projetos aparecerão aqui.</p><button type="button" className="ds-btn ds-btn-secondary" onClick={openSolutionsCatalog}>Explorar soluções</button></div>
              ) : (
                <CreativesLibraryPanel userId={auth.userId ?? undefined} section="creatives"
                  onOpenStudio={() => setView('creatives')}
                  onOpenReels={() => { if (reelsTeam) openTeam(reelsTeam); else setView('reels'); }}
                  onOpenInfluencer={() => { if (influencerTeam) openTeam(influencerTeam); else setView('influencer'); }} />
              )}
            </div>
          )}
          {view === 'history' && auth.state === 'authenticated' && (
            <div className="ms-history-view cl-saved-workspace">
              {conversationMessages.length > 0 && <div className="cl-saved-card">
                <div className="cl-saved-card-icon"><MessageSquare size={24} /></div>
                <div className="cl-saved-card-copy"><h2>Conversa atual</h2><p>{lastUserMessage || 'Retome de onde parou.'}</p></div>
                <button type="button" className="ds-btn ds-btn-secondary" onClick={() => { if (activeStudioAlbumId) { setStudioHistoryOpen(true); setView('studio'); } else setView('home'); }}>Continuar conversa <ArrowRight size={16} /></button>
              </div>}
              {albumRestricted ? (
                <div className="cl-saved-run-list">
                  <h2>Atividades anteriores</h2>
                  {runs.length ? runs.map(run => <details key={run.source + '-' + run.id} className="cl-saved-run">
                    <summary>{run.input_preview || 'Atividade anterior'} <span>{new Date(run.created_at).toLocaleDateString('pt-BR')}</span></summary>
                    <p>{run.output_text || run.error_message || 'Nenhum resultado registrado.'}</p>
                  </details>) : <div className="ds-empty"><MessageSquare size={24} /><p>Nenhuma atividade anterior registrada.</p><button type="button" className="ds-btn ds-btn-secondary" onClick={() => setView('home')}>Abrir chat</button></div>}
                </div>
              ) : (
                <HistoryRunsView runs={runs} search={historySearch} onSearchChange={setHistorySearch}
                  allTeams={allTeams} needs={needs} subscribedTeamIds={subscribedTeamIds}
                  onOpenTeam={openTeam} onSelectNeed={selectNeed} onGoToChat={() => setView('home')} />
              )}
            </div>
          )}

          {/* ── Real WhatsApp conversations, generated videos and current credits ── */}
          {view === 'activity' && auth.userId && (
            <Suspense fallback={<div className="ds-empty"><LoaderCircle size={20} className="ms-spinner" /><p>Carregando acompanhamento…</p></div>}>
              <ActivityDashboard
                userId={auth.userId}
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
            <div className="ds-empty"><p>Escolha um time de agentes para começar o briefing.</p><button className="ds-btn ds-btn-secondary ds-btn-sm" style={{ marginTop: 12 }} onClick={() => setView('agents')}>Ver Times de IA</button></div>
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
                    <p className="bw-footer-caption">Aprove para o time seguir com o próximo passo.</p>
                    <div className="bw-actions">
                      <button type="button" className="bw-ghost" onClick={() => handleApproval('request_changes')}><RefreshCw size={13} /> Pedir ajustes</button>
                      <button type="button" className="bw-ghost" onClick={() => handleApproval('reject')}><X size={13} /> Rejeitar</button>
                      <button type="button" className="bw-send" onClick={() => handleApproval('approve')}><Check size={13} /> Aprovar</button>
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
          {view === 'account' && (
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
                initialTab={accountInitialTab}
                albumOnly={albumRestricted}
                onOpenAlbums={() => { setView('studio'); openStudioInChat(); }}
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
        if (auth.state !== 'authenticated' || softCreditAlertDismissed || userCreditAlert.level === 'ok' || view === 'account' || view === 'studio' || albumRestricted) {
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
        currentView={view}
        companyName={profile.company_name ?? ''}
        lastPrompt={lastUserMessage || freeText}
        hasNiche={Boolean(activeNiche)}
        hasSentMessage={conversationMessages.some((m) => m.role === 'user')}
        suppressAutoInvite={entrySource === 'album'}
        autoStartTour={false}
        onSelectView={(next) => setView(next)}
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
        open={postAlbumOfferOpen && Boolean(albumCheckoutContext)}
        albumId={albumCheckoutContext?.albumId ?? ''}
        albumTitle={albumCheckoutContext?.title ?? 'o seu álbum'}
        launchRestricted={albumRestricted}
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
        userId={auth.userId ?? undefined}
        externalOpen={!albumRestricted && segmentModalOpen}
        onExternalClose={() => setSegmentModalOpen(false)}
        onSaved={(savedNiche) => setActiveNiche(savedNiche)}
        onNavigateFeature={(target) => setView(target)}
      />

      {/* Native-feeling Mobile Bottom Navigation Dock (visible <= 768px) */}
      <nav className="cl-mobile-app-dock cl-workspace-dock" aria-label="Navegação rápida mobile">
        <button type="button" className={`cl-mobile-dock-item${view === 'home' ? ' is-active' : ''}`} onClick={() => setView('home')}><MessageSquare size={19} /><span>Chat</span></button>
        <button type="button" className="cl-mobile-dock-item" onClick={openSolutionsCatalog}><Compass size={19} /><span>Explorar</span></button>
        <button type="button" className="cl-mobile-dock-item cl-dock-create" onClick={openCreate}><span className="cl-dock-plus"><Plus size={20} /></span><span>Criar</span></button>
        <button type="button" className={`cl-mobile-dock-item${view === 'studio' && albumsRequest > 0 ? ' is-active' : ''}`} onClick={openMyAlbums} aria-label="Meus álbuns"><Images size={19} /><span>Álbuns</span></button>
        <button type="button" className={`cl-mobile-dock-item${view === 'projects' ? ' is-active' : ''}`} onClick={() => openSavedView('projects')} aria-label="Meus projetos"><FolderOpen size={19} /><span>Projetos</span></button>
      </nav>

      <QuickAccountModal
        open={quickAuthOpen}
        initialMode="login"
        source="site"
        onClose={() => { const pending = pendingAuthAction.current; pendingAuthAction.current = null; setQuickAuthOpen(false); if (pending?.kind === 'album') { setAlbumPickerTabId(pending.id); setAlbumPickerOpen(true); } }}
        onSuccess={() => {
          setQuickAuthOpen(false);
          setQuickAuthCompleted(true);
          void loadWorkspace();
        }}
      />
    </div>
  );
}

const influencerTeam = productSquads.find((s) => s.id === 'squad-influencer-ia') ?? null;
const reelsTeam = productSquads.find((s) => s.id === 'squad-reels-ia') ?? null;

export default function SpacePage() {
  return (
    <AppShell variant="user">
      <Suspense fallback={<div className="ds-empty"><p>Carregando...</p></div>}>
        <SpaceContent />
      </Suspense>
    </AppShell>
  );
}
