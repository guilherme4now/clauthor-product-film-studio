import { useCallback, useEffect, useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useRouter, useSearchParams } from '@/lib/next-compat/navigation';
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Film,
  FolderOpen,
  Images,
  LoaderCircle,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { supabase } from '@/lib/supabase';
import {
  getUserPanelSnapshot,
  logUserPanelActivity,
  markUserNotificationRead,
} from '@/lib/space/user-panel.functions';
import type { UserPanelSnapshot } from '@/lib/space/user-panel.server';
import type { ActivityCategory, DashboardPeriod } from '@/lib/space/user-panel';
import {
  deleteMyStudioAlbum,
  duplicateMyStudioAlbum,
} from '@/lib/studio/user-albums.functions';
import {
  getAlbumDaysRemaining,
  getAlbumProgressPercent,
  getAlbumStatusLabel,
  type UserAlbumRecord,
} from '@/lib/studio/user-albums';
import { dataUrlToUint8Array, downloadZipArchive, type ZipEntry } from '@/lib/studio/zip-export';
import { renderArtworkInFormat } from '@/lib/studio/format-export';

interface ActivityDashboardProps {
  userId: string;
  initialCredits: number;
  albumsVisible?: boolean;
  onCreditsChange?: (credits: number) => void;
  onOpenInfluencer?: () => void;
  onConnectWhatsApp?: () => void;
  onOpenStudio?: (albumId?: string) => void;
  onBuyCredits?: () => void;
}

type PanelTab = 'overview' | 'wallet' | 'albums' | 'activities' | 'notifications' | 'channels';

interface WhatsAppRow {
  id: string;
  instance_name: string;
  agent_name: string | null;
  body: string | null;
  direction: string;
  created_at: string;
}

interface VideoRow {
  id: string;
  status: string;
  video_url: string | null;
  credits_cost: number;
  duration_seconds: number;
  created_at: string | null;
}

const PERIOD_OPTIONS: Array<{ id: DashboardPeriod; label: string }> = [
  { id: '7d', label: '7 dias' },
  { id: '30d', label: '30 dias' },
  { id: '90d', label: '90 dias' },
  { id: 'all', label: 'Todo o período' },
];

const ACTIVITY_FILTERS: Array<{ id: ActivityCategory; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'albums', label: 'Álbuns' },
  { id: 'credits', label: 'Créditos' },
  { id: 'generations', label: 'Gerações' },
  { id: 'downloads', label: 'Downloads' },
  { id: 'account', label: 'Conta' },
];

function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);
}

function formatDateTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

function ChartEmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div
      style={{
        height: 220,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '16px 20px',
        color: 'var(--text-2)',
        border: '1px dashed var(--border)',
        borderRadius: 12,
      }}
    >
      <BarChart3 size={22} style={{ opacity: 0.45, marginBottom: 8 }} />
      <strong style={{ fontSize: 13, color: 'var(--text)', marginBottom: 4 }}>{title}</strong>
      <span style={{ fontSize: 12, maxWidth: 320 }}>{description}</span>
    </div>
  );
}

export function ActivityDashboard({
  userId,
  initialCredits,
  albumsVisible = true,
  onCreditsChange,
  onOpenInfluencer,
  onConnectWhatsApp,
  onOpenStudio,
  onBuyCredits,
}: ActivityDashboardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get('tab') as PanelTab | null;

  const [activeTab, setActiveTab] = useState<PanelTab>(
    initialTabParam && ['overview', 'wallet', 'albums', 'activities', 'notifications', 'channels'].includes(initialTabParam)
      ? initialTabParam
      : 'overview',
  );
  useEffect(() => {
    const tab = searchParams.get('tab') as PanelTab | null;
    if (tab && ['overview', 'wallet', 'albums', 'activities', 'notifications', 'channels'].includes(tab)) setActiveTab(tab);
  }, [searchParams]);
  const navigateTab = (tab: PanelTab) => {
    setActiveTab(tab);
    router.replace('/space?view=activity&tab=' + tab);
  };
  const [period, setPeriod] = useState<DashboardPeriod>('30d');
  const [snapshot, setSnapshot] = useState<UserPanelSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Albums state
  const [albumStatusFilter, setAlbumStatusFilter] = useState<string>('all');
  const [confirmDeleteAlbumId, setConfirmDeleteAlbumId] = useState<string | null>(null);
  const [busyAlbumId, setBusyAlbumId] = useState<string | null>(null);
  const [previewAlbum, setPreviewAlbum] = useState<UserAlbumRecord | null>(null);
  const [showNewAlbumModal, setShowNewAlbumModal] = useState(false);

  // Activity filter
  const [activityCategory, setActivityCategory] = useState<ActivityCategory>('all');

  // Legacy channels data (WhatsApp + Video generations)
  const [whatsAppRows, setWhatsAppRows] = useState<WhatsAppRow[]>([]);
  const [videoRows, setVideoRows] = useState<VideoRow[]>([]);

  const fetchSnapshot = useServerFn(getUserPanelSnapshot);
  const markNotifRead = useServerFn(markUserNotificationRead);
  const removeAlbum = useServerFn(deleteMyStudioAlbum);
  const copyAlbum = useServerFn(duplicateMyStudioAlbum);
  const recordActivity = useServerFn(logUserPanelActivity);

  const loadAll = useCallback(
    async (targetPeriod: DashboardPeriod, silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setErrorMsg('');
      try {
        const [snapRes, waRes, vidRes] = await Promise.all([
          fetchSnapshot({ data: { period: targetPeriod } }),
          supabase
            .from('whatsapp_messages')
            .select('id, instance_name, agent_name, body, direction, created_at')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(25),
          supabase
            .from('video_generations')
            .select('id, status, video_url, credits_cost, duration_seconds, created_at')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(20),
        ]);

        if (snapRes?.ok && snapRes.snapshot) {
          setSnapshot(snapRes.snapshot);
          onCreditsChange?.(snapRes.snapshot.wallet.videoCreditsAvailable);
        }
        if (!waRes.error && waRes.data) {
          setWhatsAppRows(waRes.data as WhatsAppRow[]);
        }
        if (!vidRes.error && vidRes.data) {
          setVideoRows(vidRes.data as VideoRow[]);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Não foi possível carregar os dados do painel.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fetchSnapshot, onCreditsChange, userId],
  );

  useEffect(() => {
    void loadAll(period, false);
  }, [loadAll, period]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onCreditsUpdated = () => {
      void loadAll(period, true);
    };
    window.addEventListener('clauthor:credits-updated', onCreditsUpdated);
    return () => window.removeEventListener('clauthor:credits-updated', onCreditsUpdated);
  }, [loadAll, period]);

  const handleOpenCreateAlbum = () => {
    setShowNewAlbumModal(true);
  };

  const handleConfirmStartAlbum = () => {
    setShowNewAlbumModal(false);
    if (onOpenStudio) {
      onOpenStudio();
    } else {
      router.push('/space?view=studio');
    }
  };

  const handleRecharge = () => {
    if (onBuyCredits) {
      onBuyCredits();
    } else {
      router.push('/space?view=account&tab=tokens');
    }
  };

  const handleDownloadAlbum = async (album: UserAlbumRecord) => {
    if (album.images.length === 0) return;
    setBusyAlbumId(album.id);
    try {
      const zipEntries: ZipEntry[] = [];
      let idx = 1;
      for (const img of album.images) {
        const srcUrl = img.imageUrl || img.sceneSrc;
        const formatted = await renderArtworkInFormat(srcUrl, img.format).catch(() => srcUrl);
        let bytes: Uint8Array;
        if (formatted.startsWith('data:')) {
          bytes = dataUrlToUint8Array(formatted);
        } else {
          const resp = await fetch(formatted);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          bytes = new Uint8Array(await resp.arrayBuffer());
        }
        const slug = img.sceneId.replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
        zipEntries.push({
          filename: `${String(idx).padStart(2, '0')}-${slug}-${img.format}.png`,
          data: bytes,
        });
        idx++;
      }
      const albumSlug = album.productName.replace(/[^a-z0-9-_]/gi, '-').toLowerCase() || 'album-clauthor';
      downloadZipArchive(zipEntries, `clauthor-${albumSlug}-${album.images.length}-fotos.zip`);
      void recordActivity({
        data: {
          action: 'album_downloaded',
          albumId: album.id,
          title: album.title,
          description: `Download ZIP com ${album.images.length} imagem(ns).`,
        },
      }).catch(() => undefined);
    } finally {
      setBusyAlbumId(null);
    }
  };

  const handleDuplicateAlbum = async (album: UserAlbumRecord) => {
    setBusyAlbumId(album.id);
    try {
      const res = await copyAlbum({ data: { albumId: album.id } });
      if (res?.ok) {
        await loadAll(period, true);
      }
    } finally {
      setBusyAlbumId(null);
    }
  };

  const handleDeleteAlbum = async (album: UserAlbumRecord) => {
    setBusyAlbumId(album.id);
    try {
      const res = await removeAlbum({ data: { albumId: album.id } });
      if (res?.ok) {
        setConfirmDeleteAlbumId(null);
        void recordActivity({
          data: {
            action: 'album_deleted',
            albumId: album.id,
            title: album.title,
            description: `Álbum "${album.productName}" excluído sem afetar o saldo de créditos.`,
          },
        }).catch(() => undefined);
        await loadAll(period, true);
      }
    } finally {
      setBusyAlbumId(null);
    }
  };

  const handleMarkNotificationRead = async (id: string | 'all') => {
    await markNotifRead({ data: { notificationId: id } }).catch(() => undefined);
    setSnapshot((prev) => {
      if (!prev) return prev;
      const notifications = prev.notifications.map((n) =>
        id === 'all' || n.id === id ? { ...n, read: true } : n,
      );
      return {
        ...prev,
        notifications,
        unreadCount: notifications.filter((n) => !n.read).length,
      };
    });
  };

  const filteredAlbums = useMemo(() => {
    const list = snapshot?.albums ?? [];
    if (albumStatusFilter === 'all') return list;
    return list.filter((a) => a.status === albumStatusFilter);
  }, [snapshot?.albums, albumStatusFilter]);

  const filteredActivities = useMemo(() => {
    const list = snapshot?.activities ?? [];
    if (activityCategory === 'all') return list;
    return list.filter((item) => item.category === activityCategory);
  }, [snapshot?.activities, activityCategory]);

  if (loading && !snapshot) {
    return (
      <div className="ds-empty" style={{ minHeight: 320 }}>
        <LoaderCircle size={22} className="ms-spinner" />
        <p style={{ marginTop: 10 }}>Carregando seu painel financeiro, gráficos e álbuns…</p>
      </div>
    );
  }

  const wallet = snapshot?.wallet;
  const kpis = snapshot?.kpis;
  const charts = snapshot?.charts;
  const estimatedAlbumCredits = 15;
  const currentPhotos = wallet?.photosAvailable ?? 0;
  const hasEnoughForFullAlbum = currentPhotos >= estimatedAlbumCredits;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, paddingBottom: 40 }}>
      {/* Top SaaS Header Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '16px 20px',
          borderRadius: 16,
          background: 'var(--surface)',
          border: '1px solid var(--border)',
        }}
      >
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Painel do Usuário</h1>
          <p style={{ fontSize: 13, color: 'var(--text-2)', margin: '4px 0 0' }}>
            Créditos em tempo real, histórico financeiro, gráficos de consumo e central de álbuns.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          {/* Prominent Live Credits Pill */}
          <button
            type="button"
            onClick={() => navigateTab('wallet')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 14px',
              borderRadius: 999,
              border: '1px solid rgba(239, 68, 68, 0.35)',
              background: 'rgba(239, 68, 68, 0.1)',
              color: 'var(--text)',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
            data-testid="panel-credits-badge"
          >
            <Coins size={15} style={{ color: '#ef4444' }} />
            <span>MEUS CRÉDITOS: {currentPhotos}</span>
            {(wallet?.videoCreditsAvailable ?? initialCredits) > 0 && (
              <span style={{ fontSize: 11, fontWeight: 600, opacity: 0.8 }}>
                · {wallet?.videoCreditsAvailable ?? initialCredits} vídeo
              </span>
            )}
          </button>

          {albumsVisible && <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={handleOpenCreateAlbum}
            data-testid="btn-create-new-album"
          >
            <Plus size={14} /> CRIAR NOVO ÁLBUM
          </button>}

          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            onClick={handleRecharge}
          >
            <Wallet size={14} /> Adicionar créditos
          </button>

          <button
            type="button"
            className="ds-btn ds-btn-ghost ds-btn-sm"
            onClick={() => void loadAll(period, true)}
            disabled={refreshing}
            aria-label="Atualizar painel"
          >
            <RefreshCw size={14} className={refreshing ? 'ms-spinner' : ''} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 12,
            border: '1px solid rgba(239, 68, 68, 0.35)',
            background: 'rgba(239, 68, 68, 0.08)',
            color: 'var(--text)',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertCircle size={16} style={{ color: '#ef4444', flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Seções do painel do usuário"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
          padding: 5,
          borderRadius: 14,
          background: 'var(--surface)',
          border: '1px solid var(--border)',
        }}
      >
        {(
          [
            { id: 'overview', label: 'Visão Geral & Gráficos', icon: BarChart3 },
            { id: 'wallet', label: 'Carteira & Créditos', icon: Wallet },
            { id: 'albums', label: `Meus Álbuns (${snapshot?.albums.length ?? 0})`, icon: Images },
            { id: 'activities', label: 'Atividades', icon: Activity },
            {
              id: 'notifications',
              label: `Notificações${snapshot?.unreadCount ? ` (${snapshot.unreadCount})` : ''}`,
              icon: Bell,
            },
            { id: 'channels', label: 'WhatsApp & Vídeos', icon: MessageSquare },
          ] as const
        ).filter(tab => albumsVisible || tab.id !== 'albums').map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => navigateTab(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '8px 14px',
                borderRadius: 10,
                border: 0,
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                background: active ? 'var(--text)' : 'transparent',
                color: active ? 'var(--bg)' : 'var(--text-2)',
              }}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: OVERVIEW & REAL RECHARTS DASHBOARD                           */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'overview' && kpis && charts && wallet && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Period Filter */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
              Dados reais da sua conta · conversão: <strong>{wallet.conversionLabel}</strong>
            </span>
            <div style={{ display: 'inline-flex', gap: 4, padding: 4, borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: 0,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: period === opt.id ? '#ef4444' : 'transparent',
                    color: period === opt.id ? '#fff' : 'var(--text-2)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 8 Main KPI Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
              gap: 12,
            }}
          >
            {[
              { label: 'Saldo Atual de Créditos', value: String(kpis.currentCredits), sub: `${kpis.videoCredits} crédito(s) de vídeo`, accent: '#ef4444' },
              { label: 'Total Adquirido', value: String(kpis.totalCreditsAcquired), sub: formatBrl(kpis.totalPurchasedBrl) + ' confirmados', accent: '#10b981' },
              { label: 'Total Consumido', value: String(kpis.totalCreditsConsumed), sub: `${wallet.photosRefunded} devolvido(s) por falha`, accent: '#f59e0b' },
              { label: 'Álbuns Criados', value: String(kpis.totalAlbumsCreated), sub: `No período selecionado`, accent: '#3b82f6' },
              { label: 'Imagens Geradas', value: String(kpis.totalImagesGenerated), sub: `Em todos os álbuns do período`, accent: '#8b5cf6' },
              { label: 'Em Andamento', value: String(kpis.generationsInProgress), sub: `${wallet.photosReserved} crédito(s) reservado(s)`, accent: '#06b6d4' },
              { label: 'Gerações Concluídas', value: String(kpis.generationsCompleted), sub: `Álbuns e vídeos finalizados`, accent: '#22c55e' },
              { label: 'Gerações com Falha', value: String(kpis.generationsFailed), sub: `Créditos protegidos / estornados`, accent: '#ef4444' },
            ].map((card) => (
              <div
                key={card.label}
                style={{
                  padding: '14px 16px',
                  borderRadius: 14,
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>{card.label}</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: card.accent, lineHeight: 1.1 }}>{card.value}</div>
                <div style={{ fontSize: 11, color: 'var(--text-2)', marginTop: 6 }}>{card.sub}</div>
              </div>
            ))}
          </div>

          {/* 5 Real Recharts Graphs */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
              gap: 14,
            }}
          >
            {/* Chart 1: Daily credit consumption */}
            <section style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <h2 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 12px' }}>Consumo de créditos ao longo dos dias</h2>
              {charts.dailyCreditConsumption.length === 0 ? (
                <ChartEmptyState
                  title="Sem consumo registrado no período"
                  description="Os gráficos serão preenchidos automaticamente conforme você gerar álbuns e imagens."
                />
              ) : (
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={charts.dailyCreditConsumption}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                      <XAxis dataKey="label" stroke="#9ca3af" fontSize={11} />
                      <YAxis allowDecimals={false} stroke="#9ca3af" fontSize={11} />
                      <Tooltip />
                      <Area type="monotone" dataKey="credits" name="Créditos consumidos" stroke="#ef4444" fill="rgba(239,68,68,0.22)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Chart 2: Purchased vs Consumed */}
            <section style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <h2 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 12px' }}>Créditos comprados vs. consumidos</h2>
              {charts.purchasedVsConsumed.length === 0 ? (
                <ChartEmptyState
                  title="Sem movimentações no período"
                  description="Quando você comprar créditos ou gerar imagens, o comparativo real aparecerá aqui."
                />
              ) : (
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.purchasedVsConsumed}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                      <XAxis dataKey="label" stroke="#9ca3af" fontSize={11} />
                      <YAxis allowDecimals={false} stroke="#9ca3af" fontSize={11} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="purchased" name="Comprados" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="consumed" name="Consumidos" fill="#ef4444" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Chart 3: Generation history */}
            <section style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <h2 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 12px' }}>Histórico de gerações</h2>
              {charts.generationHistory.length === 0 ? (
                <ChartEmptyState
                  title="Nenhuma geração concluída neste período"
                  description="Crie seu primeiro álbum para acompanhar conclusões e falhas ao longo do tempo."
                />
              ) : (
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.generationHistory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                      <XAxis dataKey="label" stroke="#9ca3af" fontSize={11} />
                      <YAxis allowDecimals={false} stroke="#9ca3af" fontSize={11} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="completed" name="Concluídas" fill="#22c55e" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="failed" name="Com falha" fill="#f97316" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Chart 4: Albums created by period */}
            {albumsVisible && <section style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <h2 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 12px' }}>Álbuns e imagens criados por período</h2>
              {charts.albumsByPeriod.length === 0 ? (
                <ChartEmptyState
                  title="Nenhum álbum criado neste período"
                  description="Clique em + CRIAR NOVO ÁLBUM para começar e acompanhar sua produção real."
                />
              ) : (
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.albumsByPeriod}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                      <XAxis dataKey="label" stroke="#9ca3af" fontSize={11} />
                      <YAxis allowDecimals={false} stroke="#9ca3af" fontSize={11} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="albums" name="Álbuns" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="images" name="Imagens" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>}

            {/* Chart 5: Usage distribution by feature */}
            <section style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <h2 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 12px' }}>Distribuição por funcionalidade</h2>
              {charts.featureDistribution.length === 0 ? (
                <ChartEmptyState
                  title="Sem uso registrado neste período"
                  description="A distribuição entre Álbuns, Vídeos e Agentes IA aparecerá conforme você usar a plataforma."
                />
              ) : (
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts.featureDistribution}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {charts.featureDistribution.map((entry) => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: COMPLETE CREDITS & WALLET SYSTEM                             */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'wallet' && wallet && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
              gap: 12,
            }}
          >
            <div style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid rgba(239,68,68,0.35)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-2)' }}>Saldo Disponível (Fotos)</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#ef4444', marginTop: 4 }}>{wallet.photosAvailable}</div>
              <div style={{ fontSize: 11, color: 'var(--text-2)', marginTop: 4 }}>
                {wallet.tokensRemaining.toLocaleString('pt-BR')} tokens livres
              </div>
            </div>

            <div style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-2)' }}>Valor Total Comprado</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#10b981', marginTop: 4 }}>{formatBrl(wallet.totalPurchasedBrl)}</div>
              <div style={{ fontSize: 11, color: 'var(--text-2)', marginTop: 4 }}>
                {wallet.photosPurchased} crédito(s) na carteira
              </div>
            </div>

            <div style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-2)' }}>Créditos Consumidos</div>
              <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{wallet.photosConsumed}</div>
              <div style={{ fontSize: 11, color: 'var(--text-2)', marginTop: 4 }}>
                {wallet.tokensUsed.toLocaleString('pt-BR')} tokens utilizados
              </div>
            </div>

            <div style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-2)' }}>Reservados em Andamento</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#06b6d4', marginTop: 4 }}>{wallet.photosReserved}</div>
              <div style={{ fontSize: 11, color: 'var(--text-2)', marginTop: 4 }}>
                Confirmados só após sucesso
              </div>
            </div>

            <div style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-2)' }}>Créditos Devolvidos (Estornos)</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#f59e0b', marginTop: 4 }}>{wallet.photosRefunded}</div>
              <div style={{ fontSize: 11, color: 'var(--text-2)', marginTop: 4 }}>
                Estorno automático em falhas
              </div>
            </div>

            <div style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-2)' }}>Créditos de Vídeo</div>
              <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{wallet.videoCreditsAvailable}</div>
              <div style={{ fontSize: 11, color: 'var(--text-2)', marginTop: 4 }}>
                Plano atual: {wallet.plan}
              </div>
            </div>
          </div>

          {wallet.pendingPurchasedBrl > 0 && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 12,
                background: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                fontSize: 13,
              }}
            >
              <strong>Pagamento pendente de confirmação:</strong> {formatBrl(wallet.pendingPurchasedBrl)}. Os créditos só são liberados na carteira após a confirmação válida do pagamento.
            </div>
          )}

          <div
            style={{
              padding: 16,
              borderRadius: 14,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
              <div>
                <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Extrato Financeiro e Movimentações</h2>
                <p style={{ fontSize: 12, color: 'var(--text-2)', margin: '2px 0 0' }}>
                  Regra de conversão do sistema: {wallet.conversionLabel}. Saldo sincronizado com o backend.
                </p>
              </div>
              <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={handleRecharge}>
                <Plus size={14} /> Recarregar créditos
              </button>
            </div>

            {wallet.transactions.length === 0 ? (
              <div className="ds-empty" style={{ padding: '28px 16px' }}>
                <Wallet size={24} style={{ opacity: 0.45, marginBottom: 8 }} />
                <p>Nenhuma movimentação registrada ainda na sua carteira.</p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-2)', fontSize: 12 }}>
                      <th style={{ padding: '10px 8px' }}>Data</th>
                      <th style={{ padding: '10px 8px' }}>Movimentação</th>
                      <th style={{ padding: '10px 8px' }}>Valor (R$)</th>
                      <th style={{ padding: '10px 8px' }}>Créditos</th>
                      <th style={{ padding: '10px 8px' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wallet.transactions.map((tx) => (
                      <tr key={tx.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '10px 8px', whiteSpace: 'nowrap', color: 'var(--text-2)', fontSize: 12 }}>
                          {formatDateTime(tx.date)}
                        </td>
                        <td style={{ padding: '10px 8px' }}>
                          <div style={{ fontWeight: 600 }}>{tx.title}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-2)' }}>{tx.description}</div>
                        </td>
                        <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                          {typeof tx.amountBrl === 'number' ? formatBrl(tx.amountBrl) : '—'}
                        </td>
                        <td
                          style={{
                            padding: '10px 8px',
                            whiteSpace: 'nowrap',
                            fontWeight: 700,
                            color: tx.creditsDelta > 0 ? '#10b981' : tx.creditsDelta < 0 ? '#ef4444' : 'var(--text-2)',
                          }}
                        >
                          {tx.creditsDelta > 0 ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <ArrowUpRight size={13} /> +{tx.creditsDelta}
                            </span>
                          ) : tx.creditsDelta < 0 ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <ArrowDownRight size={13} /> {tx.creditsDelta}
                            </span>
                          ) : (
                            '0'
                          )}
                        </td>
                        <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                          <span
                            style={{
                              padding: '3px 8px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 600,
                              background:
                                tx.status === 'confirmed'
                                  ? 'rgba(16,185,129,0.14)'
                                  : tx.status === 'refunded'
                                    ? 'rgba(245,158,11,0.14)'
                                    : tx.status === 'pending'
                                      ? 'rgba(59,130,246,0.14)'
                                      : 'rgba(239,68,68,0.14)',
                              color:
                                tx.status === 'confirmed'
                                  ? '#10b981'
                                  : tx.status === 'refunded'
                                    ? '#f59e0b'
                                    : tx.status === 'pending'
                                      ? '#3b82f6'
                                      : '#ef4444',
                            }}
                          >
                            {tx.status === 'confirmed'
                              ? 'Confirmado'
                              : tx.status === 'refunded'
                                ? 'Estornado'
                                : tx.status === 'pending'
                                  ? 'Pendente'
                                  : 'Falhou'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: MEUS ÁLBUNS — COMPLETE ALBUM HUB                             */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'albums' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {[
                { id: 'all', label: 'Todos' },
                { id: 'completed', label: 'Concluídos' },
                { id: 'processing', label: 'Processando' },
                { id: 'partial', label: 'Parciais' },
                { id: 'failed', label: 'Com erro' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setAlbumStatusFilter(st.id)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: '1px solid var(--border)',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: albumStatusFilter === st.id ? 'var(--text)' : 'var(--surface)',
                    color: albumStatusFilter === st.id ? 'var(--bg)' : 'var(--text-2)',
                  }}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {albumsVisible && <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={handleOpenCreateAlbum}>
              <Plus size={14} /> CRIAR NOVO ÁLBUM
            </button>}
          </div>

          {filteredAlbums.length === 0 ? (
            <div className="ds-empty" style={{ padding: '40px 20px', border: '1px dashed var(--border)', borderRadius: 16 }}>
              <FolderOpen size={28} style={{ opacity: 0.5, marginBottom: 10 }} />
              <strong style={{ fontSize: 15 }}>Nenhum álbum encontrado</strong>
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 4 }}>
                Crie seu primeiro álbum profissional e ele ficará salvo automaticamente aqui por 30 dias.
              </p>
              {albumsVisible && <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                style={{ marginTop: 14 }}
                onClick={handleOpenCreateAlbum}
              >
                <Plus size={14} /> CRIAR NOVO ÁLBUM
              </button>}
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: 14,
              }}
            >
              {filteredAlbums.map((album) => {
                const pct = getAlbumProgressPercent(album);
                const daysLeft = getAlbumDaysRemaining(album);
                const isBusy = busyAlbumId === album.id;
                const canContinue =
                  album.status === 'partial' ||
                  album.status === 'failed' ||
                  album.status === 'creating' ||
                  album.status === 'queued' ||
                  album.status === 'processing';

                return (
                  <article
                    key={album.id}
                    style={{
                      borderRadius: 16,
                      overflow: 'hidden',
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <div style={{ position: 'relative', aspectRatio: '16 / 10', background: 'rgba(0,0,0,0.25)' }}>
                      {album.thumbnailUrl || album.images[0]?.imageUrl ? (
                        <img
                          src={album.thumbnailUrl || album.images[0]?.imageUrl}
                          alt={album.title}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      ) : (
                        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Images size={26} style={{ opacity: 0.4 }} />
                        </div>
                      )}
                      <span
                        style={{
                          position: 'absolute',
                          top: 10,
                          left: 10,
                          padding: '4px 10px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          background: 'rgba(0,0,0,0.75)',
                          color: '#fff',
                        }}
                      >
                        {getAlbumStatusLabel(album.status)} · {pct}%
                      </span>
                      <span
                        style={{
                          position: 'absolute',
                          bottom: 10,
                          right: 10,
                          padding: '3px 8px',
                          borderRadius: 999,
                          fontSize: 11,
                          background: 'rgba(0,0,0,0.7)',
                          color: '#e5e7eb',
                        }}
                      >
                        {album.imageCount}/{album.expectedCount} fotos
                      </span>
                    </div>

                    <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                      <div>
                        <strong style={{ fontSize: 14, display: 'block' }}>{album.title}</strong>
                        <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{album.productName}</span>
                      </div>

                      {/* Real Progress Bar */}
                      <div style={{ width: '100%', height: 6, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            background: album.status === 'failed' ? '#ef4444' : '#10b981',
                            transition: 'width 0.3s ease',
                          }}
                        />
                      </div>

                      <div style={{ fontSize: 11, color: 'var(--text-2)', display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <span>Criado em: {formatDateTime(album.createdAt)}</span>
                        <span>Atualizado: {formatDateTime(album.updatedAt)} · Retenção: {daysLeft}d</span>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 'auto', paddingTop: 6 }}>
                        <button
                          type="button"
                          className="ds-btn ds-btn-secondary ds-btn-sm"
                          onClick={() => setPreviewAlbum(album)}
                        >
                          <Eye size={13} /> Visualizar
                        </button>

                        {canContinue && (
                          <button
                            type="button"
                            className="ds-btn ds-btn-primary ds-btn-sm"
                            onClick={() => (onOpenStudio ? onOpenStudio(album.id) : router.push(`/space?view=studio&album=${encodeURIComponent(album.catalogAlbumId)}`))}
                          >
                            <Play size={13} /> Continuar
                          </button>
                        )}

                        <button
                          type="button"
                          className="ds-btn ds-btn-ghost ds-btn-sm"
                          disabled={isBusy || album.images.length === 0}
                          onClick={() => void handleDownloadAlbum(album)}
                        >
                          <Download size={13} /> Baixar
                        </button>

                        <button
                          type="button"
                          className="ds-btn ds-btn-ghost ds-btn-sm"
                          disabled={isBusy}
                          onClick={() => void handleDuplicateAlbum(album)}
                        >
                          <Copy size={13} /> Copiar
                        </button>

                        {confirmDeleteAlbumId === album.id ? (
                          <button
                            type="button"
                            className="ds-btn ds-btn-sm"
                            style={{ background: '#ef4444', color: '#fff', border: 0 }}
                            disabled={isBusy}
                            onClick={() => void handleDeleteAlbum(album)}
                          >
                            Confirmar exclusão
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="ds-btn ds-btn-ghost ds-btn-sm"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteAlbumId(album.id)}
                          >
                            <Trash2 size={13} /> Excluir
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 4: UNIFIED ACTIVITY HISTORY CENTER                              */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'activities' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {ACTIVITY_FILTERS.filter(f => albumsVisible || f.id !== 'albums').map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActivityCategory(f.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 999,
                  border: '1px solid var(--border)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: activityCategory === f.id ? 'var(--text)' : 'var(--surface)',
                  color: activityCategory === f.id ? 'var(--bg)' : 'var(--text-2)',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredActivities.length === 0 ? (
            <div className="ds-empty" style={{ padding: '32px 16px', border: '1px dashed var(--border)', borderRadius: 14 }}>
              <Clock size={22} style={{ opacity: 0.45, marginBottom: 8 }} />
              <p>Nenhuma atividade encontrada para este filtro.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filteredActivities.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0, flex: 1 }}>
                    {item.status === 'success' ? (
                      <CheckCircle2 size={16} style={{ color: '#10b981', marginTop: 2, flexShrink: 0 }} />
                    ) : item.status === 'error' ? (
                      <AlertCircle size={16} style={{ color: '#ef4444', marginTop: 2, flexShrink: 0 }} />
                    ) : item.status === 'warning' ? (
                      <RotateCcw size={16} style={{ color: '#f59e0b', marginTop: 2, flexShrink: 0 }} />
                    ) : (
                      <Activity size={16} style={{ color: '#3b82f6', marginTop: 2, flexShrink: 0 }} />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{item.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 2 }}>{item.description}</div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: 11, color: 'var(--text-2)', flexShrink: 0 }}>
                    <div>{formatDateTime(item.timestamp)}</div>
                    {typeof item.amountBrl === 'number' && (
                      <div style={{ fontWeight: 700, color: '#10b981', marginTop: 2 }}>{formatBrl(item.amountBrl)}</div>
                    )}
                    {typeof item.creditsDelta === 'number' && (
                      <div
                        style={{
                          fontWeight: 700,
                          color: item.creditsDelta > 0 ? '#10b981' : '#ef4444',
                          marginTop: 2,
                        }}
                      >
                        {item.creditsDelta > 0 ? `+${item.creditsDelta}` : item.creditsDelta} crédito(s)
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 5: PERSISTENT SMART NOTIFICATIONS                               */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'notifications' && snapshot && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
              {snapshot.unreadCount} notificação(ões) não lida(s)
            </span>
            {snapshot.unreadCount > 0 && (
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => void handleMarkNotificationRead('all')}
              >
                <CheckCheck size={14} /> Marcar todas como lidas
              </button>
            )}
          </div>

          {snapshot.notifications.length === 0 ? (
            <div className="ds-empty" style={{ padding: '32px 16px', border: '1px dashed var(--border)', borderRadius: 14 }}>
              <Bell size={22} style={{ opacity: 0.45, marginBottom: 8 }} />
              <p>Você ainda não recebeu notificações.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {snapshot.notifications.map((notif) => (
                <div
                  key={notif.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: notif.read ? 'var(--surface)' : 'rgba(239, 68, 68, 0.06)',
                    border: notif.read ? '1px solid var(--border)' : '1px solid rgba(239, 68, 68, 0.3)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {!notif.read && (
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444', flexShrink: 0 }} />
                      )}
                      <strong style={{ fontSize: 13 }}>{notif.title}</strong>
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--text-2)', margin: '4px 0 0' }}>{notif.message}</p>
                    <span style={{ fontSize: 11, color: 'var(--text-2)' }}>{formatDateTime(notif.createdAt)}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {!notif.read && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-ghost ds-btn-sm"
                        onClick={() => void handleMarkNotificationRead(notif.id)}
                      >
                        <Check size={13} /> Marcar como lida
                      </button>
                    )}
                    {notif.href && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        onClick={() => router.push(notif.href!)}
                      >
                        <ExternalLink size={13} /> Abrir
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 6: WHATSAPP & VIDEOS (EXISTING INTEGRATIONS PRESERVED)          */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'channels' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
          <section style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 style={{ fontSize: 14, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                <MessageSquare size={15} /> Conversas WhatsApp
              </h2>
              {onConnectWhatsApp && (
                <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={onConnectWhatsApp}>
                  Conectar
                </button>
              )}
            </div>
            {whatsAppRows.length === 0 ? (
              <p style={{ fontSize: 12, color: 'var(--text-2)' }}>Nenhuma mensagem de WhatsApp registrada ainda.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
                {whatsAppRows.map((row) => (
                  <div key={row.id} style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid var(--border)', fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                      <strong>{row.agent_name || row.instance_name}</strong>
                      <span style={{ color: 'var(--text-2)', fontSize: 11 }}>{formatDateTime(row.created_at)}</span>
                    </div>
                    <div style={{ color: 'var(--text-2)' }}>{(row.body || 'Mensagem de mídia').slice(0, 140)}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section style={{ padding: 16, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 style={{ fontSize: 14, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Film size={15} /> Vídeos Gerados
              </h2>
              {onOpenInfluencer && (
                <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={onOpenInfluencer}>
                  Novo vídeo
                </button>
              )}
            </div>
            {videoRows.length === 0 ? (
              <p style={{ fontSize: 12, color: 'var(--text-2)' }}>Nenhum vídeo gerado ainda.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
                {videoRows.map((v) => (
                  <div key={v.id} style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid var(--border)', fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                      <strong>{v.status}</strong>
                      <span style={{ color: 'var(--text-2)', fontSize: 11 }}>{v.created_at ? formatDateTime(v.created_at) : '—'}</span>
                    </div>
                    <div style={{ color: 'var(--text-2)' }}>
                      {v.duration_seconds}s · {v.credits_cost} crédito(s) de vídeo
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: + CRIAR NOVO ÁLBUM (PRE-CHECK BALANCE & CREDITS)             */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {albumsVisible && showNewAlbumModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Criar Novo Álbum"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 120,
            background: 'rgba(0, 0, 0, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 460,
              borderRadius: 16,
              padding: 20,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Criar Novo Álbum</h2>
            <p style={{ fontSize: 13, color: 'var(--text-2)', margin: 0 }}>
              Um álbum completo gera até <strong>{estimatedAlbumCredits} imagens em 2K</strong> (1 crédito por foto). Seu projeto é salvo automaticamente em <strong>Meus Álbuns</strong>.
            </p>

            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: hasEnoughForFullAlbum ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.12)',
                border: hasEnoughForFullAlbum ? '1px solid rgba(16,185,129,0.35)' : '1px solid rgba(245,158,11,0.35)',
                fontSize: 13,
              }}
            >
              <div>
                Seu saldo atual: <strong>{currentPhotos} crédito(s) de foto</strong>
              </div>
              <div>
                Estimado para álbum completo: <strong>{estimatedAlbumCredits} créditos</strong>
              </div>
              {!hasEnoughForFullAlbum && (
                <div style={{ marginTop: 6, color: '#f59e0b', fontWeight: 600 }}>
                  Faltam {Math.max(0, estimatedAlbumCredits - currentPhotos)} crédito(s) para um álbum completo de 15 fotos. Você pode adicionar créditos agora ou gerar com o saldo disponível.
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setShowNewAlbumModal(false)}>
                Cancelar
              </button>
              {!hasEnoughForFullAlbum && (
                <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={handleRecharge}>
                  <Wallet size={14} /> Adicionar créditos
                </button>
              )}
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={currentPhotos === 0 && (snapshot?.albums.length ?? 0) > 0}
                onClick={handleConfirmStartAlbum}
              >
                <Plus size={14} /> Abrir Estúdio de Álbuns
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: VIEW SAVED ALBUM GALLERY                                     */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {previewAlbum && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Visualizar ${previewAlbum.title}`}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 120,
            background: 'rgba(0, 0, 0, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 840,
              maxHeight: '88vh',
              overflowY: 'auto',
              borderRadius: 16,
              padding: 20,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>{previewAlbum.title}</h2>
                <span style={{ fontSize: 12, color: 'var(--text-2)' }}>
                  {previewAlbum.productName} · {previewAlbum.imageCount} imagem(ns) · {getAlbumStatusLabel(previewAlbum.status)}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  disabled={previewAlbum.images.length === 0}
                  onClick={() => void handleDownloadAlbum(previewAlbum)}
                >
                  <Download size={14} /> Baixar ZIP
                </button>
                <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setPreviewAlbum(null)}>
                  Fechar
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10 }}>
              {previewAlbum.images.map((img) => (
                <div key={img.id} style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border)' }}>
                  <img
                    src={img.imageUrl || img.sceneSrc}
                    alt={img.sceneTitle}
                    style={{ width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', display: 'block' }}
                  />
                  <div style={{ padding: '6px 8px', fontSize: 11, color: 'var(--text-2)' }}>{img.sceneTitle}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
