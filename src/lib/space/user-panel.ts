import { TOKENS_PER_ALBUM_PHOTO } from '@/lib/billing/pricing-catalog';
import type { UserAlbumRecord } from '@/lib/studio/user-albums';

export type DashboardPeriod = '7d' | '30d' | '90d' | 'all';

export type WalletTransactionType = 'purchase' | 'consumption' | 'refund' | 'adjustment';
export type WalletTransactionStatus = 'confirmed' | 'pending' | 'failed' | 'refunded';

export interface WalletTransaction {
  id: string;
  date: string;
  type: WalletTransactionType;
  title: string;
  description: string;
  amountBrl?: number;
  creditsDelta: number;
  tokensDelta?: number;
  unit: 'photo_credits' | 'video_credits' | 'brl';
  status: WalletTransactionStatus;
  referenceId?: string;
}

export interface UserWalletSummary {
  plan: string;
  subscriptionStatus: string;
  tokensLimit: number;
  tokensUsed: number;
  tokensRemaining: number;
  photosAvailable: number;
  photosPurchased: number;
  photosConsumed: number;
  photosReserved: number;
  photosRefunded: number;
  videoCreditsAvailable: number;
  totalPurchasedBrl: number;
  pendingPurchasedBrl: number;
  conversionLabel: string;
  tokensPerPhoto: number;
  transactions: WalletTransaction[];
}

export interface DashboardKpis {
  currentCredits: number;
  videoCredits: number;
  totalCreditsAcquired: number;
  totalCreditsConsumed: number;
  totalPurchasedBrl: number;
  totalAlbumsCreated: number;
  totalImagesGenerated: number;
  generationsInProgress: number;
  generationsCompleted: number;
  generationsFailed: number;
}

export interface DailyConsumptionPoint {
  date: string;
  label: string;
  credits: number;
}

export interface PurchasedVsConsumedPoint {
  date: string;
  label: string;
  purchased: number;
  consumed: number;
}

export interface GenerationHistoryPoint {
  date: string;
  label: string;
  completed: number;
  failed: number;
}

export interface AlbumsByPeriodPoint {
  date: string;
  label: string;
  albums: number;
  images: number;
}

export interface FeatureDistributionPoint {
  name: string;
  key: string;
  count: number;
  color: string;
}

export interface DashboardCharts {
  dailyCreditConsumption: DailyConsumptionPoint[];
  purchasedVsConsumed: PurchasedVsConsumedPoint[];
  generationHistory: GenerationHistoryPoint[];
  albumsByPeriod: AlbumsByPeriodPoint[];
  featureDistribution: FeatureDistributionPoint[];
}

export type ActivityCategory = 'all' | 'albums' | 'credits' | 'generations' | 'downloads' | 'account';

export interface UserActivityItem {
  id: string;
  timestamp: string;
  category: Exclude<ActivityCategory, 'all'>;
  eventType: string;
  title: string;
  description: string;
  status: 'info' | 'success' | 'warning' | 'error';
  creditsDelta?: number;
  amountBrl?: number;
  relatedId?: string;
}

export type UserNotificationType =
  | 'album_completed'
  | 'generation_finished'
  | 'generation_error'
  | 'low_credits'
  | 'credits_added'
  | 'refund_issued'
  | 'payment_confirmed';

export interface UserNotification {
  id: string;
  userId: string;
  type: UserNotificationType;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  relatedId?: string;
  href?: string;
}

export interface RawProfileInput {
  id: string;
  plan?: string | null;
  subscription_status?: string | null;
  tokens_limit?: number | null;
  tokens_used?: number | null;
  tokens_reserved?: number | null;
  credits?: number | null;
}

export interface RawPaymentRecordInput {
  id: string;
  userId?: string | null;
  createdAt: string;
  status: 'approved' | 'pending' | 'rejected' | 'refunded';
  amountBrl: number;
  totalPaidBrl?: number;
  paymentMethod?: string;
  albumTitle?: string;
  albumId?: string;
  photoCount?: number;
  gateway?: string;
}

export interface RawAuditLogInput {
  id: string;
  user_id?: string | null;
  action: string;
  details?: Record<string, unknown> | null;
  created_at: string;
}

export interface RawSubscriptionEventInput {
  id: string;
  user_id?: string | null;
  event: string;
  detail?: string | null;
  created_at: string;
}

export interface RawVideoGenerationInput {
  id: string;
  user_id?: string | null;
  status: string;
  credits_used?: number | null;
  prompt?: string | null;
  created_at: string;
}

export interface RawAgentRunInput {
  id: string;
  user_id?: string | null;
  agent_slug?: string | null;
  status: string;
  tokens_used?: number | null;
  input_preview?: string | null;
  created_at: string;
}

export interface UserPanelAggregationInput {
  userId: string;
  profile: RawProfileInput;
  payments: RawPaymentRecordInput[];
  auditLogs: RawAuditLogInput[];
  subscriptionEvents: RawSubscriptionEventInput[];
  albums: UserAlbumRecord[];
  videos: RawVideoGenerationInput[];
  agentRuns: RawAgentRunInput[];
}

export function getPeriodCutoffMs(period: DashboardPeriod, nowMs = Date.now()): number | null {
  if (period === 'all') return null;
  const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  return nowMs - days * 24 * 60 * 60 * 1000;
}

function toDayKey(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return new Date().toISOString().slice(0, 10);
  return new Date(ms).toISOString().slice(0, 10);
}

function formatDayLabel(dayKey: string): string {
  const parts = dayKey.split('-');
  if (parts.length !== 3) return dayKey;
  return `${parts[2]}/${parts[1]}`;
}

function parseDetails(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function parseTokensFromDetail(detail: string | null | undefined, detailsObj?: Record<string, unknown>): number {
  if (detailsObj) {
    const direct = Number(detailsObj.tokens ?? detailsObj.tokensGranted ?? detailsObj.tokensAdded ?? detailsObj.tokensUsed ?? 0);
    if (Number.isFinite(direct) && direct > 0) return direct;
  }
  if (!detail) return 0;
  const m = detail.match(/(\d[\d_]*)\s*tokens/i);
  if (m) {
    const n = Number(m[1].replace(/_/g, ''));
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

const WALLET_PURCHASE_ACTIONS = new Set([
  'mp_pack_credited',
  'mp_token_purchase',
  'mp_credit_purchase',
  'mp_plan_pix',
  'mp_plan_subscription',
  'mp_addon_purchase',
  'mercadopago_pix_album_paid',
  'tokens_purchased',
  'credits_added',
  'stripe_tokens_credited',
  'stripe_token_purchase',
  'stripe_plan_upgrade',
  'stripe_plan_renewal',
]);

/**
 * Pure financial & wallet aggregator.
 * Enforces owner scoping, ignores pending/rejected payments when crediting balance,
 * prevents negative balances, and deduplicates transactions by reference ID.
 */
export function buildUserWalletSummary(input: UserPanelAggregationInput): UserWalletSummary {
  const { userId, profile } = input;
  const tokensLimit = Math.max(0, Number(profile.tokens_limit ?? 0));
  const tokensUsed = Math.max(0, Number(profile.tokens_used ?? 0));
  const tokensReserved = Math.max(0, Number(profile.tokens_reserved ?? 0));
  const tokensRemaining = Math.max(0, tokensLimit - tokensUsed - tokensReserved);
  const videoCreditsAvailable = Math.max(0, Number(profile.credits ?? 0));

  const ownAlbums = input.albums.filter((a) => a.ownerUserId === userId);
  const photosReserved = ownAlbums
    .filter((a) => a.status === 'processing' || a.status === 'queued' || a.status === 'creating')
    .reduce((sum, a) => sum + Math.max(0, a.expectedCount - a.imageCount), 0);

  const photosAvailable = Math.max(0, Math.floor(tokensRemaining / TOKENS_PER_ALBUM_PHOTO) - photosReserved);
  const photosConsumed = Math.max(0, Math.floor(tokensUsed / TOKENS_PER_ALBUM_PHOTO));
  const photosPurchased = Math.max(0, Math.floor(tokensLimit / TOKENS_PER_ALBUM_PHOTO));

  const ownPayments = input.payments.filter((p) => p.userId === userId);
  const ownAuditLogs = input.auditLogs.filter((l) => !l.user_id || l.user_id === userId);
  const ownSubEvents = input.subscriptionEvents.filter((e) => !e.user_id || e.user_id === userId);

  let totalPurchasedBrl = 0;
  let pendingPurchasedBrl = 0;
  const txMap = new Map<string, WalletTransaction>();

  for (const p of ownPayments) {
    const paid = Number(p.totalPaidBrl ?? p.amountBrl ?? 0);
    if (p.status === 'approved') {
      totalPurchasedBrl += paid;
    } else if (p.status === 'pending') {
      pendingPurchasedBrl += paid;
    }
    const txId = `pay_${p.id}`;
    if (!txMap.has(txId)) {
      const photosCount = Number(p.photoCount ?? 0);
      txMap.set(txId, {
        id: txId,
        date: p.createdAt,
        type: p.status === 'refunded' ? 'refund' : 'purchase',
        title: p.albumTitle ? `Compra · ${p.albumTitle}` : 'Recarga de créditos',
        description:
          p.status === 'approved'
            ? `Pagamento confirmado (${p.paymentMethod ?? p.gateway ?? 'Pix/Cartão'})`
            : p.status === 'pending'
              ? 'Pagamento pendente de confirmação (créditos ainda não liberados)'
              : p.status === 'refunded'
                ? 'Pagamento estornado'
                : 'Pagamento recusado/cancelado',
        amountBrl: paid,
        creditsDelta: p.status === 'approved' ? photosCount : 0,
        unit: photosCount > 0 ? 'photo_credits' : 'brl',
        status:
          p.status === 'approved'
            ? 'confirmed'
            : p.status === 'pending'
              ? 'pending'
              : p.status === 'refunded'
                ? 'refunded'
                : 'failed',
        referenceId: p.id,
      });
    }
  }

  let photosRefunded = 0;

  for (const log of ownAuditLogs) {
    const details = parseDetails(log.details);
    const refId = typeof details.paymentId === 'string'
      ? details.paymentId
      : typeof details.referenceId === 'string'
        ? details.referenceId
        : log.id;

    if (log.action === 'studio_photo_refunded' || log.action === 'credits_refunded') {
      const tokens = Number(details.tokensReleased ?? details.tokens ?? TOKENS_PER_ALBUM_PHOTO);
      const photoQty = Math.max(1, Math.round(tokens / TOKENS_PER_ALBUM_PHOTO));
      photosRefunded += photoQty;
      const txId = `ref_${log.id}`;
      txMap.set(txId, {
        id: txId,
        date: log.created_at,
        type: 'refund',
        title: 'Estorno automático de crédito',
        description:
          typeof details.reason === 'string' && details.reason.trim()
            ? details.reason
            : 'Crédito devolvido automaticamente após falha na geração.',
        creditsDelta: photoQty,
        tokensDelta: tokens,
        unit: 'photo_credits',
        status: 'refunded',
        referenceId: refId,
      });
    } else if (log.action === 'studio_photo_generated' || log.action === 'album_photo_billed') {
      const tokens = Number(details.tokensUsed ?? details.tokens ?? TOKENS_PER_ALBUM_PHOTO);
      const photoQty = Math.max(1, Math.round(tokens / TOKENS_PER_ALBUM_PHOTO));
      const txId = `use_${log.id}`;
      txMap.set(txId, {
        id: txId,
        date: log.created_at,
        type: 'consumption',
        title: 'Geração de foto no Estúdio',
        description:
          typeof details.sceneTitle === 'string'
            ? `Cena: ${details.sceneTitle}`
            : 'Consumo confirmado após geração concluída.',
        creditsDelta: -photoQty,
        tokensDelta: -tokens,
        unit: 'photo_credits',
        status: 'confirmed',
        referenceId: refId,
      });
    } else if (WALLET_PURCHASE_ACTIONS.has(log.action)) {
      const amountBrl = Number(details.amountBrl ?? details.priceBrl ?? 0);
      const tokens = parseTokensFromDetail(undefined, details);
      const photosFromMeta = Number(details.photosGranted ?? 0);
      const photoQty =
        photosFromMeta > 0
          ? Math.round(photosFromMeta)
          : tokens > 0
            ? Math.max(1, Math.round(tokens / TOKENS_PER_ALBUM_PHOTO))
            : Number(details.credits ?? 0);
      const normalizedRef = refId.replace(/^mp:/, '');
      const dedupeKey = `pay_${normalizedRef}`;
      const existingPay = txMap.get(dedupeKey);
      if (existingPay) {
        // Hydrate photo credits onto matching ledger record if it lacked photoCount
        if (existingPay.status === 'confirmed' && existingPay.creditsDelta === 0 && photoQty > 0) {
          existingPay.creditsDelta = photoQty;
          existingPay.unit = log.action === 'mp_credit_purchase' || (log.action === 'credits_added' && tokens === 0) ? 'video_credits' : 'photo_credits';
        }
      } else {
        if (amountBrl > 0) totalPurchasedBrl += amountBrl;
        txMap.set(dedupeKey, {
          id: dedupeKey,
          date: log.created_at,
          type: 'purchase',
          title: typeof details.label === 'string' ? details.label : 'Recarga de créditos confirmada',
          description:
            typeof details.provider === 'string'
              ? `Créditos liberados via ${details.provider}`
              : 'Créditos adicionados à sua carteira.',
          amountBrl: amountBrl > 0 ? amountBrl : undefined,
          creditsDelta: photoQty,
          tokensDelta: tokens > 0 ? tokens : undefined,
          unit: log.action === 'mp_credit_purchase' || (log.action === 'credits_added' && tokens === 0) ? 'video_credits' : 'photo_credits',
          status: 'confirmed',
          referenceId: normalizedRef,
        });
      }
    }
  }

  for (const ev of ownSubEvents) {
    const cleanRef = (ev.detail ?? ev.id).replace(/^mp:/, '');
    if (txMap.has(`pay_${cleanRef}`)) continue;
    const dedupeKey = `sub_${ev.event}_${ev.detail ?? ev.id}`;
    if (txMap.has(dedupeKey)) continue;
    const isPurchaseEv =
      ev.event.startsWith('mp_') ||
      ev.event.startsWith('mercadopago_') ||
      ev.event.startsWith('stripe_') ||
      ev.event === 'credits_grant' ||
      ev.event === 'tokens_grant' ||
      ev.event === 'admin_token_grant';
    if (!isPurchaseEv) continue;
    const tokens = parseTokensFromDetail(ev.detail);
    const photos = tokens > 0 ? Math.max(1, Math.round(tokens / TOKENS_PER_ALBUM_PHOTO)) : 0;
    const isVideoEv = ev.event.includes('credit_purchase') || ev.event.includes('video_credits');
    txMap.set(dedupeKey, {
      id: dedupeKey,
      date: ev.created_at,
      type: 'purchase',
      title: isVideoEv ? 'Créditos de vídeo adicionados' : 'Crédito de pacote / assinatura',
      description: ev.detail ? `Ref: ${ev.detail}` : ev.event,
      creditsDelta: photos,
      tokensDelta: tokens > 0 ? tokens : undefined,
      unit: isVideoEv ? 'video_credits' : 'photo_credits',
      status: 'confirmed',
      referenceId: ev.detail ?? ev.id,
    });
  }

  const transactions = Array.from(txMap.values()).sort(
    (a, b) => Date.parse(b.date) - Date.parse(a.date),
  );

  return {
    plan: profile.plan || 'free',
    subscriptionStatus: profile.subscription_status || 'inactive',
    tokensLimit,
    tokensUsed,
    tokensRemaining,
    photosAvailable,
    photosPurchased,
    photosConsumed,
    photosReserved,
    photosRefunded,
    videoCreditsAvailable,
    totalPurchasedBrl: Math.round(totalPurchasedBrl * 100) / 100,
    pendingPurchasedBrl: Math.round(pendingPurchasedBrl * 100) / 100,
    conversionLabel: `1 crédito de foto = ${TOKENS_PER_ALBUM_PHOTO.toLocaleString('pt-BR')} tokens`,
    tokensPerPhoto: TOKENS_PER_ALBUM_PHOTO,
    transactions,
  };
}

/**
 * Computes real KPIs and all 5 dashboard charts from real persisted records.
 * Never invents numbers or fills synthetic series when data is absent.
 */
export function buildUserDashboardAnalytics(
  input: UserPanelAggregationInput,
  period: DashboardPeriod = '30d',
  nowMs = Date.now(),
): { kpis: DashboardKpis; charts: DashboardCharts } {
  const wallet = buildUserWalletSummary(input);
  const cutoff = getPeriodCutoffMs(period, nowMs);
  const inPeriod = (iso: string) => {
    if (cutoff === null) return true;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) && ms >= cutoff;
  };

  const ownAlbums = input.albums.filter((a) => a.ownerUserId === input.userId && inPeriod(a.createdAt));
  const ownVideos = input.videos.filter((v) => (!v.user_id || v.user_id === input.userId) && inPeriod(v.created_at));
  const ownRuns = input.agentRuns.filter((r) => (!r.user_id || r.user_id === input.userId) && inPeriod(r.created_at));
  const periodTxs = wallet.transactions.filter((t) => inPeriod(t.date));

  const totalAlbumsCreated = ownAlbums.length;
  const totalImagesGenerated = ownAlbums.reduce((sum, a) => sum + a.imageCount, 0);

  const albumInProgress = ownAlbums.filter((a) => a.status === 'creating' || a.status === 'queued' || a.status === 'processing').length;
  const videoInProgress = ownVideos.filter((v) => v.status === 'pending' || v.status === 'processing' || v.status === 'queued').length;
  const generationsInProgress = albumInProgress + videoInProgress;

  const albumCompleted = ownAlbums.filter((a) => a.status === 'completed' || a.status === 'partial' || a.status === 'preview').length;
  const videoCompleted = ownVideos.filter((v) => v.status === 'completed' || v.status === 'done').length;
  const generationsCompleted = albumCompleted + videoCompleted;

  const albumFailed = ownAlbums.filter((a) => a.status === 'failed' || a.status === 'cancelled').length;
  const videoFailed = ownVideos.filter((v) => v.status === 'failed' || v.status === 'error').length;
  const generationsFailed = albumFailed + videoFailed;

  // 1. Daily credit consumption & 2. Purchased vs Consumed
  const dailyMap = new Map<string, { purchased: number; consumed: number }>();
  const ensureDay = (day: string) => {
    if (!dailyMap.has(day)) dailyMap.set(day, { purchased: 0, consumed: 0 });
    return dailyMap.get(day)!;
  };

  for (const tx of periodTxs) {
    const day = toDayKey(tx.date);
    const bucket = ensureDay(day);
    if (tx.type === 'purchase' && tx.status === 'confirmed' && tx.creditsDelta > 0) {
      bucket.purchased += tx.creditsDelta;
    } else if (tx.type === 'consumption' && tx.creditsDelta < 0) {
      bucket.consumed += Math.abs(tx.creditsDelta);
    }
  }
  // Also include album creditsUsed on days without granular photo audit logs
  const auditDaysWithConsumption = new Set(
    periodTxs.filter((t) => t.type === 'consumption').map((t) => toDayKey(t.date)),
  );
  for (const album of ownAlbums) {
    const day = toDayKey(album.createdAt);
    if (!auditDaysWithConsumption.has(day) && album.creditsUsed > 0) {
      ensureDay(day).consumed += album.creditsUsed;
    }
  }

  const sortedDays = Array.from(dailyMap.keys()).sort();
  const dailyCreditConsumption: DailyConsumptionPoint[] = sortedDays.map((date) => ({
    date,
    label: formatDayLabel(date),
    credits: dailyMap.get(date)!.consumed,
  }));
  const purchasedVsConsumed: PurchasedVsConsumedPoint[] = sortedDays.map((date) => ({
    date,
    label: formatDayLabel(date),
    purchased: dailyMap.get(date)!.purchased,
    consumed: dailyMap.get(date)!.consumed,
  }));

  // 3. Generation history (completed vs failed by day)
  const genMap = new Map<string, { completed: number; failed: number }>();
  const ensureGenDay = (day: string) => {
    if (!genMap.has(day)) genMap.set(day, { completed: 0, failed: 0 });
    return genMap.get(day)!;
  };
  for (const album of ownAlbums) {
    const day = toDayKey(album.createdAt);
    if (album.status === 'failed' || album.status === 'cancelled') {
      ensureGenDay(day).failed += 1;
    } else if (album.status === 'completed' || album.status === 'partial' || album.status === 'preview') {
      ensureGenDay(day).completed += 1;
    }
  }
  for (const video of ownVideos) {
    const day = toDayKey(video.created_at);
    if (video.status === 'failed' || video.status === 'error') {
      ensureGenDay(day).failed += 1;
    } else if (video.status === 'completed' || video.status === 'done') {
      ensureGenDay(day).completed += 1;
    }
  }
  const generationHistory: GenerationHistoryPoint[] = Array.from(genMap.keys())
    .sort()
    .map((date) => ({
      date,
      label: formatDayLabel(date),
      completed: genMap.get(date)!.completed,
      failed: genMap.get(date)!.failed,
    }));

  // 4. Albums created by period
  const albumDayMap = new Map<string, { albums: number; images: number }>();
  for (const album of ownAlbums) {
    const day = toDayKey(album.createdAt);
    const cur = albumDayMap.get(day) ?? { albums: 0, images: 0 };
    cur.albums += 1;
    cur.images += album.imageCount;
    albumDayMap.set(day, cur);
  }
  const albumsByPeriod: AlbumsByPeriodPoint[] = Array.from(albumDayMap.keys())
    .sort()
    .map((date) => ({
      date,
      label: formatDayLabel(date),
      albums: albumDayMap.get(date)!.albums,
      images: albumDayMap.get(date)!.images,
    }));

  // 5. Usage distribution by feature
  const featureDistribution: FeatureDistributionPoint[] = [
    { name: 'Álbuns de Fotos', key: 'albums', count: ownAlbums.length, color: '#ef4444' },
    { name: 'Vídeos & Influencer', key: 'videos', count: ownVideos.length, color: '#f59e0b' },
    { name: 'Agentes & Chat IA', key: 'agents', count: ownRuns.length, color: '#3b82f6' },
  ].filter((item) => item.count > 0);

  return {
    kpis: {
      currentCredits: wallet.photosAvailable,
      videoCredits: wallet.videoCreditsAvailable,
      totalCreditsAcquired: wallet.photosPurchased,
      totalCreditsConsumed: wallet.photosConsumed,
      totalPurchasedBrl: wallet.totalPurchasedBrl,
      totalAlbumsCreated,
      totalImagesGenerated,
      generationsInProgress,
      generationsCompleted,
      generationsFailed,
    },
    charts: {
      dailyCreditConsumption,
      purchasedVsConsumed,
      generationHistory,
      albumsByPeriod,
      featureDistribution,
    },
  };
}

/**
 * Builds the unified, filterable Activity History Center from real backend records.
 */
export function buildUserActivityFeed(input: UserPanelAggregationInput): UserActivityItem[] {
  const { userId } = input;
  const items: UserActivityItem[] = [];

  for (const album of input.albums.filter((a) => a.ownerUserId === userId)) {
    items.push({
      id: `act_album_${album.id}`,
      timestamp: album.updatedAt || album.createdAt,
      category: 'albums',
      eventType:
        album.status === 'completed'
          ? 'generation_completed'
          : album.status === 'failed'
            ? 'generation_failed'
            : 'album_created',
      title:
        album.status === 'completed'
          ? `Álbum concluído: ${album.title}`
          : album.status === 'failed'
            ? `Falha na geração: ${album.title}`
            : `Álbum salvo: ${album.title}`,
      description: `${album.productName} · ${album.imageCount}/${album.expectedCount} imagem(ns) · ${album.creditsUsed} crédito(s)`,
      status:
        album.status === 'completed'
          ? 'success'
          : album.status === 'failed'
            ? 'error'
            : 'info',
      creditsDelta: album.creditsUsed > 0 ? -album.creditsUsed : undefined,
      relatedId: album.id,
    });
  }

  for (const pay of input.payments.filter((p) => p.userId === userId)) {
    const amount = Number(pay.totalPaidBrl ?? pay.amountBrl ?? 0);
    items.push({
      id: `act_pay_${pay.id}`,
      timestamp: pay.createdAt,
      category: 'credits',
      eventType: pay.status === 'approved' ? 'credits_added' : pay.status === 'refunded' ? 'credits_refunded' : 'payment_status',
      title:
        pay.status === 'approved'
          ? `Pagamento confirmado · R$ ${amount.toFixed(2).replace('.', ',')}`
          : pay.status === 'pending'
            ? `Pagamento pendente · R$ ${amount.toFixed(2).replace('.', ',')}`
            : `Pagamento ${pay.status === 'refunded' ? 'estornado' : 'não aprovado'}`,
      description: pay.albumTitle || `Recarga via ${pay.paymentMethod ?? pay.gateway ?? 'Mercado Pago'}`,
      status: pay.status === 'approved' ? 'success' : pay.status === 'pending' ? 'warning' : 'error',
      amountBrl: amount,
      creditsDelta: pay.status === 'approved' ? pay.photoCount : undefined,
      relatedId: pay.id,
    });
  }

  for (const log of input.auditLogs.filter((l) => !l.user_id || l.user_id === userId)) {
    const details = parseDetails(log.details);
    let category: UserActivityItem['category'] = 'account';
    let title = log.action;
    let status: UserActivityItem['status'] = 'info';
    let creditsDelta: number | undefined;

    if (log.action === 'studio_photo_refunded' || log.action === 'credits_refunded') {
      category = 'credits';
      title = 'Crédito devolvido automaticamente';
      status = 'warning';
      creditsDelta = 1;
    } else if (log.action === 'studio_photo_generated') {
      category = 'generations';
      title = 'Imagem gerada no Estúdio';
      status = 'success';
      creditsDelta = -1;
    } else if (log.action === 'album_downloaded') {
      category = 'downloads';
      title = 'Download de álbum realizado';
      status = 'info';
    } else if (log.action === 'album_deleted') {
      category = 'albums';
      title = 'Projeto excluído';
      status = 'warning';
    } else if (log.action === 'plan_changed' || log.action === 'subscription_updated') {
      category = 'account';
      title = 'Alteração de plano';
      status = 'success';
    } else if (log.action === 'mp_pack_credited' || log.action === 'tokens_purchased') {
      category = 'credits';
      title = 'Créditos adicionados à conta';
      status = 'success';
    } else {
      continue;
    }

    items.push({
      id: `act_log_${log.id}`,
      timestamp: log.created_at,
      category,
      eventType: log.action,
      title,
      description:
        typeof details.description === 'string'
          ? details.description
          : typeof details.title === 'string'
            ? details.title
            : typeof details.sceneTitle === 'string'
              ? details.sceneTitle
              : 'Registro auditado na sua conta.',
      status,
      creditsDelta,
      relatedId: typeof details.albumId === 'string' ? details.albumId : log.id,
    });
  }

  for (const video of input.videos.filter((v) => !v.user_id || v.user_id === userId)) {
    items.push({
      id: `act_vid_${video.id}`,
      timestamp: video.created_at,
      category: 'generations',
      eventType: video.status === 'failed' ? 'generation_failed' : 'video_generation',
      title: video.status === 'failed' ? 'Falha na geração de vídeo' : 'Geração de vídeo',
      description: (video.prompt || 'Vídeo de campanha').slice(0, 100),
      status: video.status === 'completed' || video.status === 'done' ? 'success' : video.status === 'failed' ? 'error' : 'info',
      creditsDelta: video.credits_used ? -Math.abs(video.credits_used) : undefined,
      relatedId: video.id,
    });
  }

  return items.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0, 120);
}

/**
 * Synthesizes persistent user notifications from real account state without duplicating existing IDs.
 */
export function mergeDerivedNotifications(
  userId: string,
  wallet: UserWalletSummary,
  albums: UserAlbumRecord[],
  existing: UserNotification[],
  nowIso = new Date().toISOString(),
): UserNotification[] {
  const byId = new Map<string, UserNotification>();
  for (const n of existing) {
    if (n.userId === userId) byId.set(n.id, n);
  }

  const upsertIfNew = (n: UserNotification) => {
    if (!byId.has(n.id)) byId.set(n.id, n);
  };

  // Low credits alert when user has history/purchased and balance <= 3
  if (wallet.photosAvailable <= 3 && (wallet.photosPurchased > 0 || wallet.photosConsumed > 0)) {
    const lowId = `notif_low_credits_${wallet.photosAvailable}`;
    upsertIfNew({
      id: lowId,
      userId,
      type: 'low_credits',
      title: wallet.photosAvailable === 0 ? 'Seus créditos acabaram' : 'Seus créditos estão acabando',
      message:
        wallet.photosAvailable === 0
          ? 'Adicione créditos na sua carteira para gerar novos álbuns.'
          : `Você possui apenas ${wallet.photosAvailable} crédito(s) de foto disponível(is).`,
      createdAt: nowIso,
      read: false,
      href: '/space?view=activity&tab=wallet',
    });
  }

  for (const album of albums.filter((a) => a.ownerUserId === userId).slice(0, 10)) {
    if (album.status === 'completed') {
      upsertIfNew({
        id: `notif_album_done_${album.id}`,
        userId,
        type: 'album_completed',
        title: `Álbum concluído: ${album.title}`,
        message: `${album.imageCount} imagem(ns) pronta(s) para visualizar e baixar em Meus Álbuns.`,
        createdAt: album.updatedAt || album.createdAt,
        read: false,
        relatedId: album.id,
        href: '/space?view=activity&tab=albums',
      });
    } else if (album.status === 'failed') {
      upsertIfNew({
        id: `notif_album_err_${album.id}`,
        userId,
        type: 'generation_error',
        title: `Problema na geração: ${album.title}`,
        message: 'Os créditos das imagens com falha foram devolvidos. Você pode continuar ou tentar novamente.',
        createdAt: album.updatedAt || album.createdAt,
        read: false,
        relatedId: album.id,
        href: '/space?view=activity&tab=albums',
      });
    }
  }

  for (const tx of wallet.transactions.slice(0, 15)) {
    if (tx.type === 'purchase' && tx.status === 'confirmed') {
      upsertIfNew({
        id: `notif_pay_${tx.id}`,
        userId,
        type: 'payment_confirmed',
        title: tx.amountBrl
          ? `Pagamento confirmado · R$ ${tx.amountBrl.toFixed(2).replace('.', ',')}`
          : 'Créditos adicionados à carteira',
        message: tx.description,
        createdAt: tx.date,
        read: false,
        relatedId: tx.referenceId,
        href: '/space?view=activity&tab=wallet',
      });
    } else if (tx.type === 'refund') {
      upsertIfNew({
        id: `notif_ref_${tx.id}`,
        userId,
        type: 'refund_issued',
        title: 'Estorno de crédito realizado',
        message: tx.description,
        createdAt: tx.date,
        read: false,
        relatedId: tx.referenceId,
        href: '/space?view=activity&tab=wallet',
      });
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 50);
}
