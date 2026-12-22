
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Film, LoaderCircle, X } from 'lucide-react';
import {
  VIDEO_DURATIONS,
  VIDEO_STATUS_LABELS,
  generateVideo,
  getCreditPricing,
  getUserCredits,
  getVideoStatus,
  loadVideoGenerations,
  type VideoGeneration,
} from '@/lib/influencer-campaign';
import { VideoProgressPanel } from '@/components/landing/influencer-video-progress';
import type { InfluencerWorkspaceActivity } from '@/lib/influencer-activity';
import { loadGlobalBrandKit } from '@/lib/brand-kit-store';

interface Props {
  campaignId: string;
  accent: string;
  initialDuration?: number;
  autoStart?: boolean;
  approvedCreditsCost?: number;
  onBack: () => void;
  onDone: () => void;
  chatMode?: boolean;
  onActivityChange?: (activity: InfluencerWorkspaceActivity) => void;
  onCreditsChange?: (credits: number) => void;
}

type Phase = 'pick' | 'generating' | 'done' | 'failed';
type Timing = { startedAt: number; endedAt: number | null };

const POLL_INTERVAL_MS = 5000;
const POLL_TIMEOUT_MS = 16 * 60 * 1000;

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Algo deu errado. Tente novamente.';
}

export function InfluencerVideoStep({ campaignId, accent, initialDuration = VIDEO_DURATIONS[0], autoStart = false, approvedCreditsCost, onBack, onDone, chatMode = false, onActivityChange, onCreditsChange }: Props) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [phase, setPhase] = useState<Phase>('pick');
  const [credits, setCredits] = useState(0);
  const [pricing, setPricing] = useState<Record<number, number>>({});
  const [generations, setGenerations] = useState<VideoGeneration[]>([]);
  const [duration, setDuration] = useState<number>(initialDuration);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [showWatermark, setShowWatermark] = useState(false);
  const [failure, setFailure] = useState('');
  const [timing, setTiming] = useState<Timing | null>(null);
  const [activeGenerationId, setActiveGenerationId] = useState<string | null>(null);
  const [pollPaused, setPollPaused] = useState(false);
  const mountedRef = useRef(true);
  const autoStartedRef = useRef(false);
  const watermarkText = loadGlobalBrandKit().handle || 'clauthor';

  useEffect(() => {
    if (!onActivityChange) return;
    if (!timing) {
      onActivityChange({ state: 'idle', activeStep: 4, request: 'Preparando a geração do vídeo' });
      return;
    }
    onActivityChange({
      state: phase === 'generating' ? 'working' : phase === 'done' ? 'done' : 'idle',
      activeStep: 4,
      request: `Criando um vídeo de ${duration} segundos com a foto real do produto`,
      video: {
        state: phase === 'generating' ? 'generating' : phase === 'done' ? 'completed' : 'failed',
        startedAt: timing.startedAt,
        endedAt: timing.endedAt,
      },
    });
  }, [phase, timing, duration, onActivityChange]);

  useEffect(() => {
    mountedRef.current = true;
    Promise.all([getUserCredits(), getCreditPricing().catch(() => ({} as Record<number, number>)), loadVideoGenerations(campaignId)])
      .then(async ([userCredits, prices, gens]) => {
        if (!mountedRef.current) return;
        setCredits(userCredits);
        setPricing(prices);
        setGenerations(gens);
        const activeGeneration = gens.find((generation) => generation.status === 'processing' || generation.status === 'queued');
        if (activeGeneration) {
          autoStartedRef.current = true;
          setDuration(activeGeneration.durationSeconds);
          setTiming({ startedAt: new Date(activeGeneration.createdAt).getTime(), endedAt: null });
          setPhase('generating');
          void waitForVideo(activeGeneration.id);
        } else if (!autoStart) {
          const completedGeneration = gens.find((generation) => generation.status === 'completed');
          if (completedGeneration) {
            const status = await getVideoStatus(completedGeneration.id);
            if (!mountedRef.current) return;
            if (status.status === 'completed' && status.videoUrl) {
              setDuration(completedGeneration.durationSeconds);
              setVideoUrl(status.videoUrl);
              setTiming({
                startedAt: new Date(completedGeneration.createdAt).getTime(),
                endedAt: new Date(completedGeneration.updatedAt).getTime(),
              });
              setPhase('done');
            }
          }
        } else if (!autoStartedRef.current) {
          autoStartedRef.current = true;
          const requiredCredits = prices[initialDuration];
          if (!requiredCredits || requiredCredits !== approvedCreditsCost) {
            setFailure('O preço mudou. Confira o valor em créditos e confirme novamente.');
            return;
          }
          if (userCredits < requiredCredits) {
            const now = Date.now();
            setFailure(`Saldo insuficiente: são necessários ${requiredCredits} créditos e seu saldo atual é ${userCredits}.`);
            setTiming({ startedAt: now, endedAt: now });
            setPhase('failed');
          } else {
            void runGeneration(initialDuration, requiredCredits);
          }
        }
      })
      .catch((err) => {
        if (mountedRef.current) setLoadError(errorText(err));
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false);
      });
    return () => {
      mountedRef.current = false;
    };
  }, [campaignId, autoStart, initialDuration, approvedCreditsCost]);

  const refreshHistory = async () => {
    try {
      const [userCredits, gens, prices] = await Promise.all([getUserCredits(), loadVideoGenerations(campaignId), getCreditPricing().catch(() => ({} as Record<number, number>))]);
      if (!mountedRef.current) return;
      setCredits(userCredits);
      onCreditsChange?.(userCredits);
      setGenerations(gens);
      setPricing(prices);
    } catch {
      /* the history reloads the next time the step opens */
    }
  };

  const stopTimer = () => {
    setTiming((current) => (current && current.endedAt === null ? { ...current, endedAt: Date.now() } : current));
  };

  const waitForVideo = async (generationId: string) => {
    setActiveGenerationId(generationId);
    setPollPaused(false);
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    while (mountedRef.current && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      if (!mountedRef.current) return;
      let result: Awaited<ReturnType<typeof getVideoStatus>>;
      try {
        result = await getVideoStatus(generationId);
      } catch {
        continue;
      }
      if (result.status === 'completed' && result.videoUrl) {
        setVideoUrl(result.videoUrl);
        setPhase('done');
        stopTimer();
        void refreshHistory();
        return;
      }
      if (result.status === 'completed' || result.status === 'failed' || result.status === 'refunded') {
        setFailure(result.error ?? 'Não foi possível gerar o vídeo.');
        setPhase('failed');
        stopTimer();
        void refreshHistory();
        return;
      }
    }
    if (mountedRef.current) {
      // A connection timeout is not a confirmed provider failure. Keep the same job.
      setPollPaused(true);
    }
  };

  const cost = pricing[duration] ?? 0;
  const canGenerate = cost > 0 && credits >= cost;

  async function runGeneration(selectedDuration: number, confirmedCost: number) {
    if (!Number.isSafeInteger(confirmedCost) || confirmedCost < 1) return;
    setFailure('');
    setActiveGenerationId(null);
    setPollPaused(false);
    setTiming({ startedAt: Date.now(), endedAt: null });
    setPhase('generating');
    try {
      const { generationId } = await generateVideo(campaignId, selectedDuration, confirmedCost);
      await waitForVideo(generationId);
    } catch (err) {
      if (!mountedRef.current) return;
      setFailure(errorText(err));
      setPhase('failed');
      stopTimer();
      void refreshHistory();
    }
  }

  const handleGenerate = async () => {
    if (phase === 'generating') return;
    if (!canGenerate) {
      setFailure(cost > 0 ? `Saldo insuficiente: são necessários ${cost} créditos e seu saldo atual é ${credits}.` : 'Preço indisponível. Volte ao roteiro e tente novamente.');
      return;
    }
    await runGeneration(duration, cost);
  };

  if (loading) {
    return (
      <div className="infl-state">
        <LoaderCircle size={22} className="auth-spinner" style={{ color: accent }} />
        <p>Carregando seus créditos...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="infl-state">
        <p>{loadError}</p>
        <button className="btn-primary" onClick={onBack}>Voltar</button>
      </div>
    );
  }

  if (phase === 'generating' && timing) {
    const preview = (
      <div className="infl-live-preview infl-chat-video-preview">
        <span className="infl-video-orbit"><Film size={28} /></span>
        <strong>{pollPaused ? 'Ainda aguardamos a confirmação do vídeo' : activeGenerationId ? 'A IA está criando seu vídeo agora' : 'Enviando suas referências à IA'}</strong>
        <p>{pollPaused ? 'Não foi possível confirmar a conclusão. Consulte a mesma geração, sem iniciar um novo vídeo ou gastar outros créditos.' : 'A geração pode levar alguns minutos, conforme a fila do motor de vídeo. O player aparece automaticamente quando estiver pronto.'}</p>
        <span className="infl-real-status"><span /> {pollPaused ? 'Status em confirmação' : activeGenerationId ? 'Status real: processando · atualização a cada 5 segundos' : 'Preparando a solicitação'}</span>
        {pollPaused && activeGenerationId && <button className="btn-primary" onClick={() => void waitForVideo(activeGenerationId)} style={{ background: accent }}>Consultar novamente</button>}
      </div>
    );
    return chatMode ? preview : (
      <div className="infl-live-layout">
        <VideoProgressPanel state="generating" startedAt={timing.startedAt} endedAt={timing.endedAt} accent={accent} />
        {preview}
      </div>
    );
  }

  if (phase === 'done' && videoUrl && timing) {
    const result = (
      <div className="infl-step infl-clean-video-step">
        <div className="infl-clean-video-stage">
          <video
            src={videoUrl}
            controls
            playsInline
            className="infl-chat-video infl-pure-video"
          />
          {showWatermark && (
            <span className="infl-subtle-watermark" aria-hidden="true">
              {watermarkText}
            </span>
          )}
        </div>

        <div className="infl-clean-video-controls">
          <label className="infl-watermark-toggle">
            <input
              type="checkbox"
              checked={showWatermark}
              onChange={(e) => setShowWatermark(e.target.checked)}
            />
            <span>Marca d&apos;água discreta ({watermarkText})</span>
          </label>
          <div className="infl-actions">
            <a className="btn-primary" href={videoUrl} download="influencer-clauthor.mp4" target="_blank" rel="noreferrer">
              <Download size={14} /> Baixar vídeo MP4
            </a>
            <button className="btn-ghost" onClick={() => { setPhase('pick'); setVideoUrl(null); setTiming(null); }}>
              Gerar outro vídeo
            </button>
            <button className="btn-ghost" onClick={onDone}>
              Concluir
            </button>
          </div>
        </div>
      </div>
    );
    return chatMode ? result : (
      <div className="infl-live-layout">
        <VideoProgressPanel state="completed" startedAt={timing.startedAt} endedAt={timing.endedAt} accent={accent} />
        {result}
      </div>
    );
  }

  if (phase === 'failed' && timing) {
    const errorContent = (
      <div className="infl-step">
        <div className="infl-plan-banner" style={{ color: 'var(--error)' }}>
          <X size={18} />
          <span>Não foi possível gerar o vídeo</span>
        </div>
        <p className="infl-message" role="status">{failure}</p>
        <p className="infl-plan-notice">Se uma falha técnica ocorreu depois da cobrança, o reembolso é automático. Verifique o saldo antes de tentar novamente.</p>
        <div className="infl-actions">
          <button className="btn-ghost" onClick={onBack}>Voltar ao roteiro</button>
          <button className="btn-primary" onClick={() => { setPhase('pick'); setTiming(null); }} style={{ background: accent }}>
            Tentar novamente
          </button>
        </div>
      </div>
    );
    return chatMode ? errorContent : (
      <div className="infl-live-layout">
        <VideoProgressPanel state="failed" startedAt={timing.startedAt} endedAt={timing.endedAt} accent={accent} />
        {errorContent}
      </div>
    );
  }

  return (
    <div className="infl-step">
      <div className="infl-plan-banner" style={{ color: accent }}>
        <CheckCircle2 size={18} />
        <span>Roteiro aprovado! Confirme para acompanhar a criação aqui no chat.</span>
      </div>

      <div className="infl-field">
        <span className="infl-field-label">Duração do vídeo</span>
        <div className="infl-choice-group" role="radiogroup" aria-label="Duração do vídeo">
          {VIDEO_DURATIONS.map((seconds) => (
            <button
              key={seconds}
              type="button"
              role="radio"
              aria-checked={duration === seconds}
              className={`infl-choice ${duration === seconds ? 'is-selected' : ''}`}
              onClick={() => setDuration(seconds)}
            >
              <strong>{seconds} segundos</strong>
              <span>{pricing[seconds] ?? '?'} crédito(s)</span>
            </button>
          ))}
        </div>
      </div>

      <div className="infl-credit-summary">
        <div className="infl-credit-row">
          <span>Créditos necessários</span>
          <strong>{cost > 0 ? cost : 'Indisponível'}</strong>
        </div>
        <div className="infl-credit-row">
          <span>Seu saldo atual</span>
          <strong>{credits} créditos</strong>
        </div>
        <div className="infl-credit-row">
          <span>Saldo após a geração</span>
          <strong style={{ color: canGenerate ? 'var(--success)' : 'var(--error)' }}>{cost > 0 ? `${Math.max(0, credits - cost)} créditos` : '—'}</strong>
        </div>
      </div>

      {failure && phase === 'pick' && <p className="infl-message" role="status">{failure}</p>}
      {!canGenerate && (
        <div className="time-exec-error" role="alert">
          <AlertCircle size={14} />
          <p>{cost > 0 ? `Saldo insuficiente. Você precisa de ${cost} créditos e tem ${credits}.` : 'Preço de vídeo indisponível. Nenhum crédito será descontado.'}</p>
        </div>
      )}

      <div className="infl-actions">
        <button className="btn-ghost" onClick={onBack}>
          Voltar
        </button>
        <button className="btn-primary" onClick={handleGenerate} disabled={!canGenerate} style={{ background: accent }}>
          <Film size={15} /> Confirmar geração
        </button>
      </div>

      {generations.length > 0 && (
        <div className="infl-gen-history">
          <h4>Histórico de gerações</h4>
          {generations.map((gen) => (
            <div key={gen.id} className="infl-gen-item">
              <span className="infl-gen-status" data-status={gen.status}>
                {VIDEO_STATUS_LABELS[gen.status]}
              </span>
              <span>{gen.durationSeconds}s · {gen.creditsCost} crédito(s)</span>
              <span className="infl-gen-date">
                {new Date(gen.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
