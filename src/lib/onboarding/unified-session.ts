import type { GlobalPlanId } from "@/lib/billing/pricing-catalog";
import { NATAL_ALBUM_ID, PET_ALBUM_ID } from "@/lib/studio/albums-catalog";
import type { WorkspaceConversationMessage } from "@/lib/workspace-conversation";
import { archiveConversation, sameConversation } from "@/lib/chat/conversation-archive";

export type OnboardingEntrySource = "site" | "album";
export type PostAlbumOfferState = "pending" | "dismissed" | "chose_plan" | "chose_album";

export interface SelectedPlanDraft {
  planId: GlobalPlanId;
  billing: "monthly" | "annual";
  planName?: string;
}

export interface StudioAlbumDraftSnapshot {
  albumId: string;
  publicAlbumSlug?: string;
  stage?: "config" | "result" | "checkout";
  step?: string;
  typeId?: string | null;
  actionId?: string | null;
  themeId?: string | null;
  themeName?: string;
  typeTitle?: string;
  imageCount?: number;
  prompt?: string;
  uploadedImageDataUrl?: string;
  uploadedImageName?: string;
  ownerUserId?: string;
  generatedImages?: Array<{ id: string; title: string; url: string }>;
  updatedAt: string;
}

export interface SingleAlbumEntitlementDraft {
  albumId: string;
  postsCount: number;
  status: "none" | "pending_pix" | "paid";
  updatedAt: string;
}

export interface UnifiedOnboardingSession {
  entrySource: OnboardingEntrySource | null;
  selectedPlan: SelectedPlanDraft | null;
  albumDraft: StudioAlbumDraftSnapshot | null;
  conversation: WorkspaceConversationMessage[];
  conversationOwnerId?: string;
  conversationBrandProjectId?: string | null;
  conversationResetAt?: string;
  previousConversation?: { messages: WorkspaceConversationMessage[]; endedAt: string };
  offerState: PostAlbumOfferState;
  albumEntitlement: SingleAlbumEntitlementDraft | null;
  updatedAt: string;
}

export const UNIFIED_SESSION_KEY = "clauthor_unified_onboarding_v1";
export const GUIDED_TOUR_COMPLETED_KEY = "clauthor_spotlight_tour_seen_v2";

const MAX_CONVERSATION_ITEMS = 40;
function validConversationBrand(value: unknown): string | null | undefined {
  return value === null ? null : typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value) ? value : undefined;
}
const MAX_GENERATED_PREVIEW_ITEMS = 12;

function createEmptySession(): UnifiedOnboardingSession {
  return {
    entrySource: null,
    selectedPlan: null,
    albumDraft: null,
    conversation: [],
    offerState: "pending",
    albumEntitlement: null,
    updatedAt: new Date().toISOString(),
  };
}

export function loadOnboardingSession(): UnifiedOnboardingSession {
  if (typeof window === "undefined") return createEmptySession();
  try {
    const raw = window.localStorage.getItem(UNIFIED_SESSION_KEY);
    if (!raw) return createEmptySession();
    const parsed = JSON.parse(raw) as Partial<UnifiedOnboardingSession>;
    return {
      entrySource:
        parsed.entrySource === "site" || parsed.entrySource === "album" ? parsed.entrySource : null,
      selectedPlan: parsed.selectedPlan ?? null,
      albumDraft: parsed.albumDraft ?? null,
      conversation: Array.isArray(parsed.conversation)
        ? parsed.conversation.slice(-MAX_CONVERSATION_ITEMS)
        : [],
      conversationOwnerId: typeof parsed.conversationOwnerId === "string" ? parsed.conversationOwnerId : undefined,
      conversationBrandProjectId: validConversationBrand(parsed.conversationBrandProjectId),
      conversationResetAt: typeof parsed.conversationResetAt === "string" ? parsed.conversationResetAt : undefined,
      previousConversation: parsed.previousConversation && Array.isArray(parsed.previousConversation.messages)
        ? { messages: parsed.previousConversation.messages.slice(-MAX_CONVERSATION_ITEMS), endedAt: parsed.previousConversation.endedAt }
        : undefined,
      offerState:
        parsed.offerState === "dismissed" ||
        parsed.offerState === "chose_plan" ||
        parsed.offerState === "chose_album"
          ? parsed.offerState
          : "pending",
      albumEntitlement: parsed.albumEntitlement ?? null,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createEmptySession();
  }
}

export function saveOnboardingSession(session: UnifiedOnboardingSession): void {
  if (typeof window === "undefined") return;
  try {
    const sanitized: UnifiedOnboardingSession = {
      ...session,
      conversation: session.conversation.slice(-MAX_CONVERSATION_ITEMS),
      albumDraft: session.albumDraft
        ? {
            ...session.albumDraft,
            generatedImages: session.albumDraft.generatedImages?.slice(
              0,
              MAX_GENERATED_PREVIEW_ITEMS,
            ),
          }
        : null,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(UNIFIED_SESSION_KEY, JSON.stringify(sanitized));
  } catch {
    // Quota fallback: drop heavy data URL if localStorage is tight, preserving everything else
    try {
      const compact: UnifiedOnboardingSession = {
        ...session,
        conversation: session.conversation.slice(-20),
        albumDraft: session.albumDraft
          ? {
              ...session.albumDraft,
              uploadedImageDataUrl: undefined,
              generatedImages: session.albumDraft.generatedImages?.slice(0, 6),
            }
          : null,
        updatedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(UNIFIED_SESSION_KEY, JSON.stringify(compact));
    } catch {
      /* ignore storage errors */
    }
  }
}

export function patchOnboardingSession(
  updater: (current: UnifiedOnboardingSession) => Partial<UnifiedOnboardingSession>,
): UnifiedOnboardingSession {
  const current = loadOnboardingSession();
  const next: UnifiedOnboardingSession = {
    ...current,
    ...updater(current),
    updatedAt: new Date().toISOString(),
  };
  saveOnboardingSession(next);
  return next;
}

export function saveSitePlanSelection(plan: SelectedPlanDraft): UnifiedOnboardingSession {
  return patchOnboardingSession(() => ({
    entrySource: "site",
    selectedPlan: plan,
  }));
}

export function saveStudioAlbumDraft(
  draft: Omit<StudioAlbumDraftSnapshot, "updatedAt">,
): UnifiedOnboardingSession {
  return patchOnboardingSession((current) => ({
    entrySource: "album",
    albumDraft: {
      ...current.albumDraft,
      ...draft,
      updatedAt: new Date().toISOString(),
    },
  }));
}

export function clearStudioAlbumDraft(): UnifiedOnboardingSession {
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem("clauthor_express_upload_v1");
    } catch {
      // ignore storage errors
    }
  }
  return patchOnboardingSession(() => ({
    albumDraft: null,
  }));
}

export function appendUnifiedConversation(
  role: "user" | "assistant",
  text: string,
): WorkspaceConversationMessage[] {
  const trimmed = text.trim();
  if (!trimmed) return loadOnboardingSession().conversation;
  const next = patchOnboardingSession((current) => {
    const last = current.conversation[current.conversation.length - 1];
    if (last && last.role === role && last.text === trimmed) {
      return { conversation: current.conversation };
    }
    const msg: WorkspaceConversationMessage = {
      id: `unified-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role,
      text: trimmed,
    };
    return {
      conversation: [...current.conversation, msg].slice(-MAX_CONVERSATION_ITEMS),
    };
  });
  return next.conversation;
}

/** Start a new active chat without deleting saved projects, album state or the previous transcript. */
export function startNewUnifiedConversation(messages?: WorkspaceConversationMessage[]): UnifiedOnboardingSession {
  return patchOnboardingSession((current) => {
    const previous = messages?.length ? messages : current.conversation;
    const endedAt = new Date().toISOString();
    return {
      conversation: [],
      conversationResetAt: endedAt,
      previousConversation: previous.length
        ? { messages: previous.slice(-MAX_CONVERSATION_ITEMS), endedAt }
        : current.previousConversation,
    };
  });
}

export function syncUnifiedConversation(messages: WorkspaceConversationMessage[], ownerId?: string): void {
  if (messages.length === 0) return;
  patchOnboardingSession(() => ({
    conversation: messages.slice(-MAX_CONVERSATION_ITEMS),
    ...(ownerId ? { conversationOwnerId: ownerId } : {}),
  }));
}

/** Persist only the selection for the hydrated owner. Project ownership is still
 * verified by the server before the chat can use this ID. */
export function syncChatBrandSelection(ownerId: string, projectId: string | null): void {
  const current = loadOnboardingSession();
  if (current.conversationOwnerId !== ownerId || current.conversationBrandProjectId === projectId) return;
  patchOnboardingSession(() => ({ conversationBrandProjectId: validConversationBrand(projectId) }));
}

export function setPostAlbumOfferState(state: PostAlbumOfferState): UnifiedOnboardingSession {
  return patchOnboardingSession(() => ({
    offerState: state,
  }));
}

export function mapStudioTypeToAlbumId(typeId?: string | null): string {
  if (typeId === "pet") return PET_ALBUM_ID;
  return NATAL_ALBUM_ID;
}

export function isGuidedTourCompleted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(GUIDED_TOUR_COMPLETED_KEY) === "true";
  } catch {
    return false;
  }
}

export function markGuidedTourCompleted(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUIDED_TOUR_COMPLETED_KEY, "true");
  } catch {
    /* ignore */
  }
}

/**
 * Flow A (site): show guided tour on first visit.
 * Flow B (album): skip generic tour so user resumes their album immediately.
 */
export function shouldAutoStartGuidedTour(entrySource: OnboardingEntrySource | null): boolean {
  if (entrySource === "album") return false;
  if (isGuidedTourCompleted()) return false;
  return entrySource === "site";
}

export function shouldShowPostAlbumOffer(
  entrySource: OnboardingEntrySource | null,
  session: UnifiedOnboardingSession,
): boolean {
  const isAlbumFlow = entrySource === "album" || Boolean(session.albumDraft);
  if (!isAlbumFlow) return false;
  return session.offerState === "pending";
}

/**
 * Downscales an image File to a lightweight JPEG data URL for safe localStorage continuity
 * between /estudio (pre-login) and /space (post-login).
 */
export async function createCompactPreviewDataUrl(
  file: File,
  maxDimension = 960,
): Promise<string | undefined> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) return undefined;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(undefined);
    reader.onload = () => {
      const src = typeof reader.result === "string" ? reader.result : "";
      if (!src) {
        resolve(undefined);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(src.length <= 450_000 ? src : undefined);
      img.onload = () => {
        try {
          const attempts: Array<{ dim: number; quality: number }> = [
            { dim: maxDimension, quality: 0.84 },
            { dim: Math.min(maxDimension, 960), quality: 0.78 },
            { dim: 720, quality: 0.72 },
            { dim: 520, quality: 0.65 },
          ];
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(src.length <= 450_000 ? src : undefined);
            return;
          }
          for (const attempt of attempts) {
            const scale = Math.min(1, attempt.dim / Math.max(img.width || 1, img.height || 1));
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL("image/jpeg", attempt.quality);
            if (dataUrl.length <= 650_000) {
              resolve(dataUrl);
              return;
            }
          }
          resolve(canvas.toDataURL("image/jpeg", 0.55));
        } catch {
          resolve(undefined);
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export interface CloudContinuitySnapshot {
  entrySource: OnboardingEntrySource | null;
  selectedPlan: SelectedPlanDraft | null;
  albumDraft: Omit<StudioAlbumDraftSnapshot, "uploadedImageDataUrl"> | null;
  conversation: WorkspaceConversationMessage[];
  conversationBrandProjectId?: string | null;
  conversationResetAt?: string;
  offerState: PostAlbumOfferState;
  updatedAt: string;
}

/**
 * Builds a compact, cloud-safe continuity payload (without heavy base64 data URLs)
 * suitable for storing in Supabase Auth `user_metadata.clauthor_continuity` so the
 * user can resume their album, plan, and conversation across mobile and desktop.
 */
export function buildCloudContinuityPayload(
  session: UnifiedOnboardingSession = loadOnboardingSession(),
): CloudContinuitySnapshot {
  const compactDraft = session.albumDraft
    ? {
        albumId: session.albumDraft.albumId,
        publicAlbumSlug: session.albumDraft.publicAlbumSlug,
        stage: session.albumDraft.stage,
        step: session.albumDraft.step,
        typeId: session.albumDraft.typeId,
        actionId: session.albumDraft.actionId,
        themeId: session.albumDraft.themeId,
        themeName: session.albumDraft.themeName,
        typeTitle: session.albumDraft.typeTitle,
        imageCount: session.albumDraft.imageCount,
        prompt: session.albumDraft.prompt,
        uploadedImageName: session.albumDraft.uploadedImageName,
        generatedImages: session.albumDraft.generatedImages?.slice(0, 4),
        updatedAt: session.albumDraft.updatedAt,
      }
    : null;

  return {
    entrySource: session.entrySource,
    selectedPlan: session.selectedPlan,
    albumDraft: compactDraft,
    conversation: session.conversation.slice(-12),
    conversationBrandProjectId: session.conversationBrandProjectId,
    conversationResetAt: session.conversationResetAt,
    offerState: session.offerState,
    updatedAt: session.updatedAt,
  };
}

/**
 * Hydrates local onboarding session from cloud `user_metadata.clauthor_continuity`
 * when logging in on a different device (e.g. created on mobile, resumed on desktop).
 */
export function hydrateOnboardingFromCloud(
  userMetadata: Record<string, unknown> | null | undefined,
  ownerId?: string,
): UnifiedOnboardingSession {
  let local = loadOnboardingSession();
  const raw = userMetadata?.clauthor_continuity as Partial<CloudContinuitySnapshot> | undefined;
  if (ownerId && local.conversationOwnerId !== ownerId) {
    const cloudMessages = Array.isArray(raw?.conversation) ? raw.conversation : [];
    const verifiedLegacy = !local.conversationOwnerId && sameConversation(local.conversation, cloudMessages);
    if (!verifiedLegacy) {
      // Preserve known-owner history in that owner's local archive instead of
      // assigning it to whoever signs in next. Unknown legacy transcripts may
      // not be shown to another account.
      if (local.conversation.length) {
        if (local.conversationOwnerId) {
          if (!archiveConversation(local.conversationOwnerId, local.conversation)) throw new Error("Não foi possível preservar a conversa da conta anterior.");
        } else {
          // Keep the legacy copy recoverable without assigning it to an unverified account.
          window.localStorage.setItem("clauthor:chat:legacy-unassigned:" + crypto.randomUUID(),
            JSON.stringify({ messages: local.conversation, previous: local.previousConversation }));
        }
      }
      local = { ...local, conversation: [], previousConversation: undefined, conversationResetAt: undefined, conversationBrandProjectId: undefined };
    }
    local = { ...local, conversationOwnerId: ownerId, conversationBrandProjectId: undefined };
    saveOnboardingSession(local);
  }
  if (!raw || typeof raw !== "object") return local;

  const localTs = Date.parse(local.updatedAt || "") || 0;
  const cloudTs = Date.parse(raw.updatedAt || "") || 0;
  const localEmpty = !local.albumDraft && !local.selectedPlan && local.conversation.length === 0;

  const localReset = Date.parse(local.conversationResetAt || "") || 0;
  const cloudReset = Date.parse(raw.conversationResetAt || "") || 0;
  // An explicit new chat is not an uninitialized empty session. Never revive an
  // older cloud transcript simply because the fresh conversation has no messages.
  if ((!localEmpty || localReset > cloudReset) && localTs >= cloudTs && cloudReset <= localReset && (!ownerId || local.conversation.length > 0 || localReset > 0)) {
    return local;
  }
  const preferCloudConversation = cloudReset > localReset ||
    (cloudReset === localReset && local.conversation.length === 0);
  const cloudConversation = Array.isArray(raw.conversation) ? raw.conversation.slice(-12) : [];

  const merged: UnifiedOnboardingSession = {
    entrySource:
      local.entrySource ??
      (raw.entrySource === "album" || raw.entrySource === "site" ? raw.entrySource : null),
    selectedPlan: local.selectedPlan ?? raw.selectedPlan ?? null,
    albumDraft: local.albumDraft ?? (raw.albumDraft ? { ...raw.albumDraft } : null),
    conversation: preferCloudConversation ? cloudConversation : local.conversation,
    conversationOwnerId: ownerId ?? local.conversationOwnerId,
    conversationBrandProjectId: preferCloudConversation || cloudTs >= localTs ? validConversationBrand(raw.conversationBrandProjectId) : local.conversationBrandProjectId,
    conversationResetAt: cloudReset > localReset ? raw.conversationResetAt : local.conversationResetAt,
    previousConversation: cloudReset > localReset && local.conversation.length
      ? { messages: local.conversation, endedAt: raw.conversationResetAt! }
      : local.previousConversation,
    offerState:
      local.offerState !== "pending"
        ? local.offerState
        : raw.offerState === "dismissed" ||
            raw.offerState === "chose_plan" ||
            raw.offerState === "chose_album"
          ? raw.offerState
          : "pending",
    albumEntitlement: local.albumEntitlement,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };

  saveOnboardingSession(merged);
  return merged;
}
