
import { useEffect, useState } from 'react';
import { AlertCircle, Check, Clock, LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type VideoProgressState = 'generating' | 'completed' | 'failed';

interface Props {
  state: VideoProgressState;
  startedAt: number;
  endedAt: number | null;
  accent: string;
}

type StageStatus = 'completed' | 'running' | 'pending' | 'failed';

const STAGE_BADGE: Record<StageStatus, string> = {
  completed: 'Concluído',
  running: 'Em andamento',
  pending: 'Aguardando',
  failed: 'Erro',
};

function formatElapsed(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function stagesFor(state: VideoProgressState): { label: string; status: StageStatus }[] {
  const videoStage: StageStatus = state === 'completed' ? 'completed' : state === 'failed' ? 'failed' : 'running';
  const finalStage: StageStatus = state === 'completed' ? 'completed' : state === 'failed' ? 'failed' : 'pending';
  return [
    { label: 'Roteiro aprovado', status: 'completed' },
    { label: 'Enviado para a IA de vídeo', status: 'completed' },
    { label: 'Gerando as cenas', status: videoStage },
    { label: 'Vídeo pronto', status: finalStage },
  ];
}

const HEADINGS: Record<VideoProgressState, string> = {
  generating: 'Gerando seu vídeo',
  completed: 'Vídeo finalizado',
  failed: 'Geração interrompida',
};

export function VideoProgressPanel({ state, startedAt, endedAt, accent }: Props) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endedAt !== null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [endedAt]);

  const elapsedSeconds = Math.max(0, Math.floor(((endedAt ?? now) - startedAt) / 1000));
  const stages = stagesFor(state);

  return (
    <aside className="ms-panel ms-live-panel infl-progress" aria-live="polite">
      <div className="ms-live-header">
        <div className="ms-live-header-top">
          <span className={cn('ms-live-pulse', state === 'generating' && 'is-active')} />
          <h3>{HEADINGS[state]}</h3>
          <span className="ms-live-timer"><Clock size={11} /> {formatElapsed(elapsedSeconds)}</span>
        </div>
        <p className="ms-live-status">
          {state === 'generating' ? 'Atualiza sozinho a cada 5 segundos' : state === 'completed' ? 'Pronto para assistir' : 'Veja o motivo ao lado'}
        </p>
      </div>

      <div className="ms-live-body">
        <div className="ms-live-section-label">Etapas</div>
        <div className="ms-live-agents">
          {stages.map((stage, index) => (
            <div
              key={stage.label}
              className={cn(
                'ms-live-agent',
                stage.status === 'completed' && 'is-done',
                stage.status === 'running' && 'is-active',
                stage.status === 'failed' && 'is-failed',
              )}
              style={{ ['--agent-accent' as string]: accent }}
            >
              <div className="ms-live-agent-top">
                <span className="ms-live-agent-idx">
                  {stage.status === 'completed' ? <Check size={11} /> : stage.status === 'running' ? <LoaderCircle size={11} className="ms-spinner" /> : stage.status === 'failed' ? <AlertCircle size={11} /> : index + 1}
                </span>
                <div className="ms-live-agent-meta">
                  <strong>{stage.label}</strong>
                </div>
                <span className={cn('ms-live-agent-badge', stage.status)}>{STAGE_BADGE[stage.status]}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
