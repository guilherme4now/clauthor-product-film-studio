
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Film, LoaderCircle, X } from 'lucide-react';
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
import { VideoProgressPanel } from '@/components/landing/influencer-video-progress';

interface Props {
  campaignId: string;
  accent: string;
  initialDuration?: number;
  autoStart?: boolean;
  onBack: () => void;
  onDone: () => void;
}

type Phase = 'pick' | 'generating' | 'done' | 'failed';
type Timing = { startedAt: number; endedAt: number | null };

const POLL_INTERVAL_MS = 5000;
const POLL_TIMEOUT_MS = 16 * 60 * 1000;

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Algo deu errado. Tente novamente.';
}

export function InfluencerVideoStep({ campaignId, accent, initialDuration = VIDEO_DURATIONS[1], autoStart = false, onBack, onDone }: Props) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [phase, setPhase] = useState<Phase>('pick');
  const [credits, setCredits] = useState(0);
  const [pricing, setPricing] = useState<Record<number, number>>(CREDIT_COSTS);
  const [generations, setGenerations] = useState<VideoGeneration[]>([]);
  const [duration, setDuration] = useState<number>(initialDuration);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [failure, setFailure] = useState('');
  const [timing, setTiming] = useState<Timing | null>(null);
  const mountedRef = useRef(true);
  const autoStartedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    Promise.all([getUserCredits(), getCreditPricing(), loadVideoGenerations(campaignId)])
      .then(([userCredits, prices, gens]) => {
        if (!mountedRef.current) return;
        setCredits(userCredits);
        setPricing(prices);
        setGenerations(gens);
        if (autoStart && !autoStartedRef.current) {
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
      setGenerations(gens);
    } catch {
      /* the history reloads the next time the step opens */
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
      setFailure('A geração está demorando mais que o esperado. Confira o histórico em alguns minutos.');
      setPhase('failed');
      stopTimer();
    }
  };

  const cost = pricing[duration] ?? CREDIT_COSTS[duration] ?? 1;
  const canGenerate = credits >= cost;

  async function runGeneration(selectedDuration: number) {
    setFailure('');
    setTiming({ startedAt: Date.now(), endedAt: null });
    setPhase('generating');
    try {
      const { generationId } = await generateVideo(campaignId, selectedDuration);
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
    return (
      <div className="infl-live-layout">
        <VideoProgressPanel state="generating" startedAt={timing.startedAt} endedAt={timing.endedAt} accent={accent} />
        <div className="infl-live-preview">
          <LoaderCircle size={22} className="auth-spinner" style={{ color: accent }} />
          <strong>Seu vídeo aparecerá aqui</strong>
          <p>Isso pode levar alguns minutos. Não feche esta janela.</p>
        </div>
      </div>
    );
  }

  if (phase === 'done' && videoUrl && timing) {
    return (
      <div className="infl-live-layout">
        <VideoProgressPanel state="completed" startedAt={timing.startedAt} endedAt={timing.endedAt} accent={accent} />
        <div className="infl-step">
          <div className="infl-plan-banner" style={{ color: 'var(--success)' }}>
            <CheckCircle2 size={18} />
            <span>Vídeo gerado com sucesso!</span>
          </div>

          <video
            src={videoUrl}
            controls
            playsInline
            style={{ width: '100%', maxHeight: 520, borderRadius: 12, background: '#000' }}
          />

          <div className="infl-actions">
            <a className="btn-ghost" href={videoUrl} download="video-influencer.mp4" target="_blank" rel="noreferrer">
              <Download size={15} /> Baixar vídeo
            </a>
            <button className="btn-ghost" onClick={() => { setPhase('pick'); setVideoUrl(null); setTiming(null); }}>
              Gerar outro vídeo
            </button>
            <button className="btn-primary" onClick={onDone}>
              Concluir
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'failed' && timing) {
    return (
      <div className="infl-live-layout">
        <VideoProgressPanel state="failed" startedAt={timing.startedAt} endedAt={timing.endedAt} accent={accent} />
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
      </div>
    );
  }

  return (
    <div className="infl-step">
      <div className="infl-plan-banner" style={{ color: accent }}>
        <CheckCircle2 size={18} />
        <span>Roteiro aprovado! Escolha a duração e gere seu vídeo.</span>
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
