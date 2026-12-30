
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Film, LoaderCircle } from 'lucide-react';
import {
  CREDIT_COSTS,
  VIDEO_DURATIONS,
  VIDEO_STATUS_LABELS,
  generateVideo,
  getCreditPricing,
  getUserCredits,
  getVideoStatus,
  loadVideoGenerations,
  type VideoGeneration,
} from '@/lib/influencer-campaign';
import { VideoQualityReview } from '@/components/shared/video-quality-review';
import { VideoProgressPanel } from '@/components/landing/influencer-video-progress';
import type { InfluencerWorkspaceActivity } from '@/lib/influencer-activity';
import { loadGlobalBrandKit } from '@/lib/brand-kit-store';

interface Props {
  campaignId: string;
  accent: string;
  initialDuration?: number;
  autoStart?: boolean;
  onBack: () => void;
  onDone: () => void;
  onRepairReference?: () => void;
  chatMode?: boolean;
  onActivityChange?: (activity: InfluencerWorkspaceActivity) => void;
  onCreditsChange?: (credits: number) => void;
}

type Phase = 'pick' | 'generating' | 'waiting' | 'done' | 'failed';
type Timing = { startedAt: number; endedAt: number | null };

const POLL_INTERVAL_MS = 5000;
const POLL_TIMEOUT_MS = 16 * 60 * 1000;

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Algo deu errado. Tente novamente.';
}

export function InfluencerVideoStep({ campaignId, accent, initialDuration = VIDEO_DURATIONS[0], autoStart = false, onBack, onDone, onRepairReference, chatMode = false, onActivityChange, onCreditsChange }: Props) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [phase, setPhase] = useState<Phase>('pick');
  const [credits, setCredits] = useState(0);
  const [pricing, setPricing] = useState<Record<number, number>>(CREDIT_COSTS);
  const [generations, setGenerations] = useState<VideoGeneration[]>([]);
  const [duration, setDuration] = useState<number>(initialDuration);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const completedVideoRef = useRef<HTMLVideoElement | null>(null);
  const [showWatermark, setShowWatermark] = useState(false);
  const [failure, setFailure] = useState('');
  const [referenceFailure, setReferenceFailure] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [activeGenerationId, setActiveGenerationId] = useState<string | null>(null);
  const requestLock = useRef(false);
  const [timing, setTiming] = useState<Timing | null>(null);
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
      state: (phase === 'generating' || phase === 'waiting') ? 'working' : phase === 'done' ? 'done' : 'idle',
      activeStep: 4,
      request: `Criando um vídeo de ${duration} segundos com a foto real do produto`,
      video: {
        state: (phase === 'generating' || phase === 'waiting') ? 'generating' : phase === 'done' ? 'completed' : 'failed',
        startedAt: timing.startedAt,
        endedAt: timing.endedAt,
      },
    });
  }, [phase, timing, duration, onActivityChange]);

  useEffect(() => {
    mountedRef.current = true;
    Promise.all([getUserCredits(), getCreditPricing(true), loadVideoGenerations(campaignId)])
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
          setActiveGenerationId(activeGeneration.id);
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
          const requiredCredits = prices[initialDuration] ?? CREDIT_COSTS[initialDuration] ?? 1;
          if (userCredits < requiredCredits) {
            const now = Date.now();
            setFailure(`Saldo insuficiente: são necessários ${requiredCredits} créditos e seu saldo atual é ${userCredits}.`);
            setTiming({ startedAt: now, endedAt: now });
            setPhase('failed');
          } else {
            void runGeneration(initialDuration);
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
  }, [campaignId, autoStart, initialDuration]);

  const refreshHistory = async () => {
    try {
      const [userCredits, gens] = await Promise.all([getUserCredits(), loadVideoGenerations(campaignId)]);
      if (!mountedRef.current) return;
      setCredits(userCredits);
      onCreditsChange?.(userCredits);
      setGenerations(gens);
      return gens;
    } catch {
      return null;
    }
  };

  const stopTimer = () => {
    setTiming((current) => (current && current.endedAt === null ? { ...current, endedAt: Date.now() } : current));
  };

  const waitForVideo = async (generationId: string) => {
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    while (mountedRef.current && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      if (!mountedRef.current) return;
      let result: Awaited<ReturnType<typeof getVideoStatus>>;
      try {
        result = await getVideoStatus(generationId);
      } catch {
        if (mountedRef.current) setStatusMessage('Conexão temporariamente indisponível. Consultando novamente…');
        continue;
      }
      if (!mountedRef.current) return;
      setStatusMessage(result.message ?? '');
      if (result.status === 'completed' && result.videoUrl) {
        setVideoUrl(result.videoUrl);
        setPhase('done');
        stopTimer();
        void refreshHistory();
        return;
      }
      if (result.status === 'failed' || result.status === 'refunded') {
        setFailure(result.error ?? 'Não foi possível gerar o vídeo.');
        setPhase('failed');
        stopTimer();
        void refreshHistory();
        return;
      }
    }
    if (mountedRef.current) {
      setStatusMessage('A geração continua sem confirmação. Consulte o status para retomar o acompanhamento, sem iniciar outro vídeo.');
      setPhase('waiting');
    }
  };

  const cost = pricing[duration] ?? CREDIT_COSTS[duration] ?? 1;
  const canGenerate = credits >= cost;

  async function runGeneration(selectedDuration: number) {
    if (requestLock.current) return;
    requestLock.current = true;
    setFailure('');
    setReferenceFailure(false);
    setStatusMessage('');
    setActiveGenerationId(null);
    setTiming({ startedAt: Date.now(), endedAt: null });
    setPhase('generating');
    try {
      const { generationId } = await generateVideo(campaignId, selectedDuration);
      if (!mountedRef.current) return;
      setActiveGenerationId(generationId);
      await waitForVideo(generationId);
    } catch (err) {
      if (!mountedRef.current) return;
      const referenceError = err instanceof Error && 'referenceProblem' in err;
      if (referenceError) {
        setReferenceFailure(true); setFailure(errorText(err)); setPhase('failed'); stopTimer(); return;
      }
      const gens = await refreshHistory();
      if (!mountedRef.current) return;
      const active = gens?.find(g => g.status === 'processing' || g.status === 'queued');
      if (active) {
        setActiveGenerationId(active.id);
        setTiming({startedAt: new Date(active.createdAt).getTime(), endedAt:null});
        setStatusMessage('Pedido encontrado no histórico. Acompanhando sem nova cobrança.');
        await waitForVideo(active.id);
      } else if (!gens) {
        setStatusMessage('Não conseguimos confirmar o pedido. Verifique o histórico antes de tentar novamente.');
        setPhase('waiting');
      } else {
        setFailure(errorText(err));
        setPhase('failed');
        stopTimer();
      }
    } finally {
      requestLock.current = false;
    }
  }

  const resumeStatus = async () => {
    if (requestLock.current) return;
    requestLock.current = true;
    try {
      const gens = await refreshHistory();
      if (!mountedRef.current) return;
      if (!gens && !activeGenerationId) {
        setStatusMessage('O histórico está indisponível. Tente consultar novamente.');
        return;
      }
      const active = gens?.find(g => g.id === activeGenerationId) ?? gens?.find(g => g.status === 'processing' || g.status === 'queued');
      const id = active?.id ?? activeGenerationId;
      if (!id) {
        setFailure('Nenhum pedido ativo foi encontrado no histórico. Confira seu saldo antes de iniciar novamente.');
        setPhase('failed'); stopTimer(); return;
      }
      setActiveGenerationId(id);
      setPhase('generating');
      await waitForVideo(id);
    } finally {
      requestLock.current = false;
    }
  };

  const handleGenerate = async () => {
    if (phase === 'generating' || phase === 'waiting' || requestLock.current) return;
    if (!canGenerate) {
      setFailure(`Saldo insuficiente: são necessários ${cost} créditos e seu saldo atual é ${credits}.`);
      return;
    }
    await runGeneration(duration);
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
        <strong>A IA está criando seu vídeo agora</strong>
        <p>Estamos preservando a embalagem da foto e criando movimento, expressões e fala naturais. O player aparece aqui automaticamente.</p>
        <span className="infl-real-status" role="status"><span /> {statusMessage || 'Processando · consultando a cada 5 segundos'}</span>
      </div>
    );
    return chatMode ? preview : (
      <div className="infl-live-layout">
        <VideoProgressPanel state="generating" startedAt={timing.startedAt} endedAt={timing.endedAt} accent={accent} />
        {preview}
      </div>
    );
  }

  if (phase === 'waiting') return (
    <div className="infl-step infl-status-card" aria-live="polite">
      <Film size={24} />
      <h3>Seu pedido está em verificação</h3>
      <p>{statusMessage}</p>
      <button type="button" className="btn-primary" onClick={() => void resumeStatus()}>Consultar status</button>
      <p>Você pode fechar o estúdio e retomar este projeto. Não gere outro vídeo enquanto o status estiver pendente.</p>
    </div>
  );

  if (phase === 'done' && videoUrl && timing) {
    const result = (
      <div className="infl-step infl-clean-video-step">
        <div className="infl-clean-video-stage">
          <video
            ref={completedVideoRef}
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

        <VideoQualityReview key={videoUrl} source={videoUrl} player={completedVideoRef} expectedSeconds={duration} />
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
      <section className="infl-repair-card infl-failed-video" aria-label="Recuperar vídeo">
        <div className="infl-repair-intro">
          <div className="infl-repair-icon"><AlertCircle size={24}/></div>
          <div><h3>{referenceFailure ? 'A foto precisa de um ajuste' : 'Não conseguimos concluir o vídeo'}</h3>
          <p role="alert">{failure}</p>
          <p className="infl-repair-note">{referenceFailure ? 'O roteiro foi preservado. Nenhuma nova geração foi iniciada.' : 'Seu roteiro continua salvo. Confira o saldo e histórico antes de fazer um novo pedido.'}</p></div>
        </div>
        <div className="infl-repair-footer">
          <button type="button" className="btn-ghost" onClick={onBack}>Voltar ao roteiro</button>
          {referenceFailure && onRepairReference ? <button className="infl-primary-action" onClick={onRepairReference}>Corrigir foto</button> :
          <button className="infl-primary-action" onClick={() => { setPhase('pick'); setTiming(null); }}>Revisar e tentar novamente</button>}
        </div>
      </section>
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
              <span>{pricing[seconds] ?? CREDIT_COSTS[seconds] ?? '?'} crédito(s)</span>
            </button>
          ))}
        </div>
      </div>

      <div className="infl-credit-summary">
        <div className="infl-credit-row">
          <span>Créditos necessários</span>
          <strong>{cost}</strong>
        </div>
        <div className="infl-credit-row">
          <span>Seu saldo atual</span>
          <strong>{credits} créditos</strong>
        </div>
        <div className="infl-credit-row">
          <span>Saldo após a geração</span>
          <strong style={{ color: canGenerate ? 'var(--success)' : 'var(--error)' }}>{Math.max(0, credits - cost)} créditos</strong>
        </div>
      </div>

      {!canGenerate && (
        <div className="time-exec-error" role="alert">
          <AlertCircle size={14} />
          <p>Saldo insuficiente. Você precisa de {cost} créditos e tem {credits}.</p>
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
