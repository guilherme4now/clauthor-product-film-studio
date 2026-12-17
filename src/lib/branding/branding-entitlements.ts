/**
 * Branding & NPI Trial Credits, Subscription Download Lock, and 2-Variation Limit Rules (Pure).
 *
 * Rules enforced identically on frontend and backend:
 *  - Every new user receives exactly 2 free trial credits (individual per user, granted once).
 *  - Navigation, viewing, text editing and configuration consume 0 credits.
 *  - Credits are deducted ONLY after a generation succeeds; technical failures never deduct.
 *  - Duplicate clicks / concurrent duplicate requests never double-charge or double-count.
 *  - Trial users can generate, view and inspect their logo, but cannot download/export originals
 *    until an active paid subscription is confirmed on the backend.
 *  - Every image/art has a strict individual limit of 2 successful variations (0..2).
 */

export const TRIAL_FREE_CREDITS = 2 as const;
export const MAX_IMAGE_VARIATIONS = 2 as const;

export const TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE =
  'Você pode visualizar sua logo gratuitamente. Assine um plano para baixar o arquivo.';

export const VARIATION_LIMIT_REACHED_MESSAGE =
  'Você atingiu o limite de 2 variações para esta imagem.';

export const TRIAL_CREDITS_EXHAUSTED_MESSAGE =
  'Seus 2 créditos gratuitos de teste acabaram. Assine um plano para continuar gerando e baixar seus arquivos.';

export type BrandingCreditEventKind =
  | 'trial_grant'
  | 'generation_charge'
  | 'generation_refund'
  | 'download_blocked'
  | 'download_authorized';

export type BrandingCreditEvent = {
  id: string;
  at: string;
  kind: BrandingCreditEventKind;
  delta: number;
  balanceAfter: number;
  projectId?: string;
  assetKey?: string;
  requestId?: string;
  detail: string;
};

export type BrandingEntitlementRecord = {
  version: 1;
  userId: string;
  initializedAt: string;
  trialCreditsGranted: number;
  trialCreditsUsed: number;
  /** Per-asset successful variation count keyed by `${projectId}:${assetKey}`. */
  variationCounts: Record<string, number>;
  /** Processed request IDs for idempotency against duplicate requests / retries. */
  committedRequestIds: string[];
  creditHistory: BrandingCreditEvent[];
  updatedAt: string;
};

export type BrandingEntitlementState = {
  userId: string;
  plan: string;
  subscriptionStatus: string;
  hasActiveSubscription: boolean;
  isAdmin: boolean;
  isTrialMode: boolean;
  trialCreditsGranted: number;
  trialCreditsUsed: number;
  trialCreditsRemaining: number;
  paidCreditsRemaining: number;
  availableCredits: number;
  canDownloadOriginals: boolean;
  downloadLockMessage: string | null;
  variationCounts: Record<string, number>;
  creditHistory: BrandingCreditEvent[];
  initializedAt: string;
};

export type BrandingCreditQuote = {
  availableCredits: number;
  operationCost: number;
  remainingAfter: number;
  canAfford: boolean;
  requiresSubscription: boolean;
  isTrialMode: boolean;
  message: string;
};

export type BrandingVariationStatus = {
  assetKey: string;
  used: number;
  max: number;
  remaining: number;
  canRegenerate: boolean;
  counterLabel: string;
  limitMessage: string | null;
};

export type BrandingDownloadDecision = {
  allowed: boolean;
  status: 200 | 403;
  message: string | null;
  upgradeUrl: string | null;
};

export function buildVariationStorageKey(projectId: string, assetKey: string): string {
  const cleanProject = projectId.trim().slice(0, 80) || 'default';
  const cleanAsset = assetKey.trim().slice(0, 120) || 'asset';
  return `${cleanProject}:${cleanAsset}`;
}

export function createInitialBrandingEntitlementRecord(
  userId: string,
  now = new Date().toISOString(),
): BrandingEntitlementRecord {
  return {
    version: 1,
    userId,
    initializedAt: now,
    trialCreditsGranted: TRIAL_FREE_CREDITS,
    trialCreditsUsed: 0,
    variationCounts: {},
    committedRequestIds: [],
    creditHistory: [
      {
        id: `trial-grant-${userId.slice(0, 8)}`,
        at: now,
        kind: 'trial_grant',
        delta: TRIAL_FREE_CREDITS,
        balanceAfter: TRIAL_FREE_CREDITS,
        detail: `Créditos iniciais de teste gratuito (${TRIAL_FREE_CREDITS} créditos NPI/Branding).`,
      },
    ],
    updatedAt: now,
  };
}

export function normalizeBrandingEntitlementRecord(
  userId: string,
  raw: Partial<BrandingEntitlementRecord> | null | undefined,
): BrandingEntitlementRecord {
  if (!raw || !raw.initializedAt) {
    return createInitialBrandingEntitlementRecord(userId);
  }
  const granted = TRIAL_FREE_CREDITS;
  const used = Math.max(0, Math.min(granted, Math.floor(Number(raw.trialCreditsUsed ?? 0))));
  const variationCounts: Record<string, number> = {};
  if (raw.variationCounts && typeof raw.variationCounts === 'object') {
    for (const [k, v] of Object.entries(raw.variationCounts)) {
      const n = Math.max(0, Math.min(MAX_IMAGE_VARIATIONS, Math.floor(Number(v ?? 0))));
      if (Number.isFinite(n)) variationCounts[k] = n;
    }
  }
  return {
    version: 1,
    userId,
    initializedAt: String(raw.initializedAt),
    trialCreditsGranted: granted,
    trialCreditsUsed: used,
    variationCounts,
    committedRequestIds: Array.isArray(raw.committedRequestIds)
      ? raw.committedRequestIds.map(String).slice(-200)
      : [],
    creditHistory: Array.isArray(raw.creditHistory) ? raw.creditHistory.slice(-100) : [],
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

export function computeBrandingEntitlementState(input: {
  record: BrandingEntitlementRecord;
  plan?: string | null;
  subscriptionStatus?: string | null;
  isAdmin?: boolean;
  paidCreditsRemaining?: number;
}): BrandingEntitlementState {
  const plan = (input.plan || 'essential').toLowerCase();
  const subscriptionStatus = (input.subscriptionStatus || 'none').toLowerCase();
  const isAdmin = Boolean(input.isAdmin);
  const hasActiveSubscription =
    isAdmin ||
    subscriptionStatus === 'active' ||
    subscriptionStatus === 'trialing_paid' ||
    (subscriptionStatus === 'none' && plan !== 'essential' && plan !== 'free');

  const trialCreditsGranted = TRIAL_FREE_CREDITS;
  const trialCreditsUsed = Math.max(
    0,
    Math.min(trialCreditsGranted, Math.floor(input.record.trialCreditsUsed)),
  );
  const trialCreditsRemaining = Math.max(0, trialCreditsGranted - trialCreditsUsed);
  const paidCreditsRemaining = hasActiveSubscription
    ? Math.max(0, Math.floor(input.paidCreditsRemaining ?? 100))
    : 0;
  const isTrialMode = !hasActiveSubscription;
  const availableCredits = isTrialMode ? trialCreditsRemaining : paidCreditsRemaining;
  const canDownloadOriginals = hasActiveSubscription;

  return {
    userId: input.record.userId,
    plan,
    subscriptionStatus,
    hasActiveSubscription,
    isAdmin,
    isTrialMode,
    trialCreditsGranted,
    trialCreditsUsed,
    trialCreditsRemaining,
    paidCreditsRemaining,
    availableCredits,
    canDownloadOriginals,
    downloadLockMessage: canDownloadOriginals ? null : TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE,
    variationCounts: { ...input.record.variationCounts },
    creditHistory: [...input.record.creditHistory],
    initializedAt: input.record.initializedAt,
  };
}

export function computeBrandingCreditQuote(
  state: Pick<
    BrandingEntitlementState,
    'availableCredits' | 'isTrialMode' | 'hasActiveSubscription'
  >,
  operationCost = 1,
): BrandingCreditQuote {
  const cost = Math.max(0, Math.floor(operationCost));
  const available = Math.max(0, Math.floor(state.availableCredits));
  const canAfford = cost === 0 || available >= cost;
  const remainingAfter = Math.max(0, available - cost);
  const requiresSubscription = !canAfford && state.isTrialMode;

  let message: string;
  if (cost === 0) {
    message = 'Ação gratuita — não consome créditos.';
  } else if (canAfford) {
    message = `Custo: ${cost} crédito${cost > 1 ? 's' : ''} · Disponível: ${available} · Saldo após gerar: ${remainingAfter}`;
  } else if (state.isTrialMode) {
    message = TRIAL_CREDITS_EXHAUSTED_MESSAGE;
  } else {
    message = 'Créditos insuficientes para esta geração. Recarregue ou faça upgrade do plano.';
  }

  return {
    availableCredits: available,
    operationCost: cost,
    remainingAfter,
    canAfford,
    requiresSubscription,
    isTrialMode: state.isTrialMode,
    message,
  };
}

export function getBrandingVariationStatus(
  variationCounts: Record<string, number>,
  projectId: string,
  assetKey: string,
): BrandingVariationStatus {
  const storageKey = buildVariationStorageKey(projectId, assetKey);
  const used = Math.max(0, Math.min(MAX_IMAGE_VARIATIONS, Math.floor(variationCounts[storageKey] ?? 0)));
  const remaining = Math.max(0, MAX_IMAGE_VARIATIONS - used);
  const canRegenerate = used < MAX_IMAGE_VARIATIONS;
  return {
    assetKey: storageKey,
    used,
    max: MAX_IMAGE_VARIATIONS,
    remaining,
    canRegenerate,
    counterLabel: `Variações utilizadas: ${used} de ${MAX_IMAGE_VARIATIONS}`,
    limitMessage: canRegenerate ? null : VARIATION_LIMIT_REACHED_MESSAGE,
  };
}

export function formatVariationCounterLabel(used: number, max = MAX_IMAGE_VARIATIONS): string {
  const clamped = Math.max(0, Math.min(max, Math.floor(used)));
  return `Variações utilizadas: ${clamped} de ${max}`;
}

export function evaluateBrandingDownloadAccess(
  state: Pick<BrandingEntitlementState, 'hasActiveSubscription' | 'canDownloadOriginals'>,
): BrandingDownloadDecision {
  if (state.hasActiveSubscription && state.canDownloadOriginals) {
    return {
      allowed: true,
      status: 200,
      message: null,
      upgradeUrl: null,
    };
  }
  return {
    allowed: false,
    status: 403,
    message: TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE,
    upgradeUrl: '/pricing',
  };
}

/**
 * Adds a non-destructive diagonal preview watermark to an SVG string when displayed in trial mode.
 * Does NOT alter the stored original SVG so unlocking after subscription delivers the clean file.
 */
export function applyTrialWatermarkToSvg(svg: string, label = 'PRÉVIA GRATUITA · CLAUTHOR'): string {
  if (!svg || !svg.includes('</svg>')) return svg;
  const safeLabel = label.replace(/[<>&"]/g, '');
  const overlay = `<g pointer-events="none" opacity="0.22" aria-hidden="true">
    <text x="50%" y="32%" text-anchor="middle" fill="#64748B" font-family="Inter, sans-serif" font-size="16" font-weight="700" transform="rotate(-24 200 150)">${safeLabel}</text>
    <text x="50%" y="68%" text-anchor="middle" fill="#64748B" font-family="Inter, sans-serif" font-size="16" font-weight="700" transform="rotate(-24 200 150)">${safeLabel}</text>
  </g></svg>`;
  return svg.replace(/<\/svg>\s*$/i, overlay);
}
