import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Film,
  LoaderCircle,
  MessageCircle,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { invokeFunction } from '@/lib/backend/invoke';
import { digitsOf, samePhone } from '@/lib/whatsapp/reply-rules';
import {
  groupConversationThreads,
  type ActivityMessage,
  type ConversationThread,
} from '@/lib/whatsapp/activity';
import { cn } from '@/lib/utils';

type VideoRow = {
  id: string;
  duration_seconds: number;
  credits_cost: number;
  status: string;
  video_url: string | null;
  error_message: string | null;
  created_at: string | null;
  updated_at: string | null;
};

type Props = {
  userId: string;
  initialCredits: number;
  onCreditsChange: (credits: number) => void;
  onOpenInfluencer: () => void;
  onConnectWhatsApp: () => void;
};

const REFRESH_INTERVAL_MS = 30_000;
const SIGNED_URL_CACHE_MS = 50 * 60 * 1000;

function formatDateTime(value: string | null): string {
  if (!value) return 'Data não disponível';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function messagePreview(message: ActivityMessage): string {
  if (message.body?.trim()) return message.body;
  if (message.message_type === 'image') return 'Imagem';
  if (message.message_type === 'video') return 'Vídeo';
  return 'Mensagem sem texto';
}

function contactLabel(remoteJid: string, ownerPhone: string | null): string {
  const phone = digitsOf(remoteJid);
  if (ownerPhone && samePhone(phone, ownerPhone)) return 'Você · conversa com os agentes';
  return phone ? `+${phone}` : remoteJid;
}

function videoStatusLabel(status: string): string {
  if (status === 'completed') return 'Concluído';
  if (status === 'processing') return 'Gerando';
  if (status === 'failed') return 'Falhou · créditos estornados';
  return status;
}

export function ActivityDashboard({
  userId,
  initialCredits,
  onCreditsChange,
  onOpenInfluencer,
  onConnectWhatsApp,
}: Props) {
  const [messages, setMessages] = useState<ActivityMessage[]>([]);
  const [videos, setVideos] = useState<VideoRow[]>([]);
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({});
  const [credits, setCredits] = useState(initialCredits);
  const [ownerPhone, setOwnerPhone] = useState<string | null>(null);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const onCreditsChangeRef = useRef(onCreditsChange);
  const signedUrlCache = useRef<{ urls: Record<string, string>; createdAt: number }>({ urls: {}, createdAt: 0 });
  onCreditsChangeRef.current = onCreditsChange;

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    setError('');

    try {
      const [messagesResult, videosResult, connectionResult] = await Promise.all([
        supabase.from('whatsapp_messages')
          .select('id, remote_jid, direction, body, agent_name, message_type, status, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(500),
        supabase.from('video_generations')
          .select('id, duration_seconds, credits_cost, status, video_url, error_message, created_at, updated_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(50),
        supabase.from('whatsapp_connections').select('phone_number').eq('user_id', userId).maybeSingle(),
      ]);

      let nextVideos = (videosResult.data ?? []) as VideoRow[];
      const directVideoUrls: Record<string, string> = {};
      const cacheIsFresh = Date.now() - signedUrlCache.current.createdAt < SIGNED_URL_CACHE_MS;

      // Active jobs reconcile their status; completed jobs receive the same secure playback URL used in chat.
      await Promise.all(nextVideos.filter((video) => video.status === 'processing' || video.status === 'completed').map(async (video) => {
        const cachedUrl = signedUrlCache.current.urls[video.id];
        if (video.status === 'completed' && cacheIsFresh && cachedUrl) {
          directVideoUrls[video.id] = cachedUrl;
          return;
        }
        const { data } = await invokeFunction('generate-influencer-video', {
          body: { action: 'status', generationId: video.id },
        });
        if (!data?.status) return;
        nextVideos = nextVideos.map((item) => item.id === video.id ? {
          ...item,
          status: data.status,
          error_message: typeof data.error === 'string' ? data.error : item.error_message,
        } : item);
        if (data.status === 'completed' && typeof data.videoUrl === 'string') directVideoUrls[video.id] = data.videoUrl;
      }));

      const profileResult = await supabase.from('company_profiles').select('credits').eq('id', userId).maybeSingle();

      if (!mounted.current) return;
      signedUrlCache.current = { urls: directVideoUrls, createdAt: cacheIsFresh ? signedUrlCache.current.createdAt : Date.now() };
      setMessages((messagesResult.data ?? []) as ActivityMessage[]);
      setVideos(nextVideos);
      setVideoUrls(directVideoUrls);
      setOwnerPhone(connectionResult.data?.phone_number ?? null);
      if (profileResult.data) {
        setCredits(profileResult.data.credits);
        onCreditsChangeRef.current(profileResult.data.credits);
      }
      setLastUpdated(new Date());

      const errors = [messagesResult.error, videosResult.error, profileResult.error].filter(Boolean);
      if (errors.length > 0) setError('Alguns dados não puderam ser atualizados. Tente novamente.');
    } catch {
      if (mounted.current) setError('Não foi possível atualizar o acompanhamento agora.');
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    mounted.current = true;
    void load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_INTERVAL_MS);
    return () => {
      mounted.current = false;
      window.clearInterval(interval);
    };
  }, [load]);

  const threads = useMemo(() => groupConversationThreads(messages, new Date()), [messages]);
  const visibleThreads = filter === 'open' ? threads.filter((thread) => thread.isOpen) : threads;
  const selectedThread: ConversationThread | null = visibleThreads.find((thread) => thread.id === selectedThreadId) ?? visibleThreads[0] ?? null;
  const openCount = threads.filter((thread) => thread.isOpen).length;
  const completedVideoCount = videos.filter((video) => video.status === 'completed').length;

  if (loading) {
    return <div className="ds-empty" style={{ minHeight: '50vh' }}><LoaderCircle size={24} className="ms-spinner" /><p>Carregando seu acompanhamento...</p></div>;
  }

  return (
    <div className="activity-dashboard">
      <div className="activity-toolbar">
        <div>
          <p>Acompanhe o WhatsApp e as criações do seu time em um só lugar.</p>
          {lastUpdated && <span>Atualizado às {lastUpdated.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · atualização automática a cada 30 segundos</span>}
        </div>
        <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => void load()} disabled={refreshing}>
          <RefreshCw size={13} className={refreshing ? 'ms-spinner' : undefined} /> Atualizar agora
        </button>
      </div>

      {error && <div className="ms-chat-error" role="alert"><AlertCircle size={14} /> {error}</div>}

      <div className="activity-stats" aria-label="Resumo da conta">
        <div className="ds-stat">
          <div className="ds-stat-header"><span className="ds-stat-label">Conversas abertas</span><span className="ds-stat-icon"><MessageCircle size={16} /></span></div>
          <div className="ds-stat-value">{openCount}</div>
          <div className="activity-stat-note">Com atividade nas últimas 24 horas</div>
        </div>
        <div className="ds-stat">
          <div className="ds-stat-header"><span className="ds-stat-label">Vídeos gerados</span><span className="ds-stat-icon"><Film size={16} /></span></div>
          <div className="ds-stat-value">{completedVideoCount}</div>
          <div className="activity-stat-note">{videos.length === completedVideoCount ? 'Todos concluídos' : `${videos.length} gerações no histórico`}</div>
        </div>
        <div className="ds-stat activity-credit-stat">
          <div className="ds-stat-header"><span className="ds-stat-label">Saldo de créditos</span><span className="ds-stat-icon"><Sparkles size={16} /></span></div>
          <div className="ds-stat-value">{credits}</div>
          <div className="activity-stat-note">Disponíveis para criar novos vídeos</div>
        </div>
      </div>

      <section className="ds-card activity-conversations" aria-labelledby="activity-conversations-title">
        <div className="activity-section-header">
          <div>
            <h2 id="activity-conversations-title">Conversas do WhatsApp</h2>
            <p>Somente as conversas que seus agentes atendem aparecem aqui.</p>
          </div>
          <div className="activity-filter" aria-label="Filtrar conversas">
            <button type="button" className={filter === 'open' ? 'is-active' : undefined} aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>Abertas ({openCount})</button>
            <button type="button" className={filter === 'all' ? 'is-active' : undefined} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Todas ({threads.length})</button>
          </div>
        </div>

        {threads.length === 0 ? (
          <div className="ds-empty activity-empty">
            <MessageCircle size={25} />
            <h3>Nenhuma conversa atendida ainda</h3>
            <p>Conecte seu WhatsApp e envie uma mensagem para começar.</p>
            <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={onConnectWhatsApp}>Conectar WhatsApp</button>
          </div>
        ) : visibleThreads.length === 0 ? (
          <div className="ds-empty activity-empty">
            <Clock3 size={25} />
            <h3>Nenhuma conversa aberta nas últimas 24 horas</h3>
            <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => setFilter('all')}>Ver todo o histórico</button>
          </div>
        ) : (
          <div className="activity-conversation-grid">
            <div className="activity-thread-list" aria-label="Lista de conversas">
              {visibleThreads.map((thread) => (
                <button
                  type="button"
                  key={thread.id}
                  className={cn('activity-thread-button', selectedThread?.id === thread.id && 'is-selected')}
                  onClick={() => setSelectedThreadId(thread.id)}
                >
                  <span className="activity-contact-icon"><MessageCircle size={15} /></span>
                  <span className="activity-thread-copy">
                    <strong>{contactLabel(thread.id, ownerPhone)}</strong>
                    <span>{thread.lastMessage.direction === 'out' ? 'Agente: ' : ''}{messagePreview(thread.lastMessage)}</span>
                    <small>{formatDateTime(thread.lastMessage.created_at)} · {thread.messages.length} mensagens</small>
                  </span>
                  {thread.isOpen && <span className="activity-open-dot" aria-label="Aberta" />}
                </button>
              ))}
            </div>

            {selectedThread && (
              <div className="activity-chat" aria-label={`Conversa com ${contactLabel(selectedThread.id, ownerPhone)}`}>
                <div className="activity-chat-header">
                  <div><strong>{contactLabel(selectedThread.id, ownerPhone)}</strong><span>{selectedThread.isOpen ? 'Conversa aberta' : 'Sem atividade nas últimas 24 horas'}</span></div>
                  <span className={cn('ds-badge', selectedThread.isOpen && 'ds-badge-success')}>{selectedThread.isOpen ? 'Aberta' : 'Inativa'}</span>
                </div>
                <div className="activity-message-list">
                  {selectedThread.messages.map((message) => (
                    <div key={message.id} className={cn('activity-message', message.direction === 'out' && 'is-agent')}>
                      <span>{message.direction === 'out' ? (message.agent_name ?? 'Clauthor') : 'Mensagem recebida'}</span>
                      <p>{messagePreview(message)}</p>
                      <small>{formatDateTime(message.created_at)}{message.direction === 'out' && message.status === 'failed' ? ' · falha no envio' : ''}</small>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="activity-videos" aria-labelledby="activity-videos-title">
        <div className="activity-section-header">
          <div><h2 id="activity-videos-title">Vídeos gerados</h2><p>Assista às criações do Time de Influencer IA sem sair do painel.</p></div>
          <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={onOpenInfluencer}><Plus size={14} /> Criar vídeo</button>
        </div>

        {videos.length === 0 ? (
          <div className="ds-empty ds-card activity-empty">
            <Film size={26} />
            <h3>Seu primeiro vídeo começa no chat</h3>
            <p>Crie com o Time de Influencer IA e acompanhe o resultado aqui.</p>
            <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={onOpenInfluencer}>Abrir Time de Influencer IA</button>
          </div>
        ) : (
          <div className="activity-video-grid">
            {videos.map((video) => {
              const url = videoUrls[video.id];
              return (
                <article key={video.id} className="ds-card activity-video-card">
                  <div className="activity-video-player">
                    {video.status === 'completed' && url ? (
                      <video src={url} controls playsInline preload="metadata" aria-label={`Vídeo de ${video.duration_seconds} segundos`} />
                    ) : video.status === 'processing' ? (
                      <div className="activity-video-state"><LoaderCircle size={24} className="ms-spinner" /><strong>Criando seu vídeo</strong><span>O status é atualizado automaticamente.</span></div>
                    ) : video.status === 'failed' ? (
                      <div className="activity-video-state is-error"><AlertCircle size={24} /><strong>Não foi possível gerar</strong><span>{video.error_message ?? 'Tente criar novamente no chat.'}</span></div>
                    ) : (
                      <div className="activity-video-state"><LoaderCircle size={24} className="ms-spinner" /><span>Preparando o vídeo...</span></div>
                    )}
                  </div>
                  <div className="activity-video-info">
                    <div><strong>Vídeo de {video.duration_seconds} segundos</strong><span>{formatDateTime(video.created_at)}</span></div>
                    <span className={cn('ds-badge', video.status === 'completed' && 'ds-badge-success', video.status === 'failed' && 'ds-badge-danger')}>
                      {video.status === 'completed' && <CheckCircle2 size={11} />}{videoStatusLabel(video.status)}
                    </span>
                  </div>
                  <div className="activity-video-cost"><Sparkles size={12} /> {video.credits_cost} créditos{video.status === 'failed' ? ' devolvidos' : ' usados'}</div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
