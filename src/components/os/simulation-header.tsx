
import { Play, Pause, Square, RotateCcw } from 'lucide-react';
import { executionId } from '@/lib/orchestration-data';

export function SimulationHeader({
  running,
  paused,
  completed,
  onPlay,
  onPause,
  onStop,
  onRestart,
}: {
  running: boolean;
  paused: boolean;
  completed: boolean;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onRestart: () => void;
}) {
  return (
    <div className="sim-header-bar">
      <div className="sim-header-meta">
        <div className="sim-header-eyebrow">Live Simulation</div>
        <h1 className="sim-header-title">Simulação ao vivo</h1>
        <p className="sim-header-subtitle">
          Acompanhe a colaboração entre seus agentes de IA.
        </p>
        <div className="sim-header-exec-id">
          Execution ID: <span className="mono">{executionId}</span>
        </div>
      </div>

      <div className="sim-header-controls">
        <span className={`sim-status-badge ${completed ? 'completed' : running && !paused ? 'working' : 'completed'}`}>
          <span className="dot" />
          {completed ? 'Completed' : running && !paused ? 'Running' : paused ? 'Paused' : 'Ready'}
        </span>

        {!running || paused ? (
          <button className="sim-ctrl-btn primary" onClick={onPlay} aria-label="Iniciar simulação">
            <Play size={15} />
          </button>
        ) : (
          <button className="sim-ctrl-btn" onClick={onPause} aria-label="Pausar simulação">
            <Pause size={15} />
          </button>
        )}

        <button
          className="sim-ctrl-btn"
          onClick={onStop}
          disabled={!running && !paused}
          aria-label="Parar simulação"
        >
          <Square size={14} />
        </button>

        <button
          className="sim-ctrl-btn"
          onClick={onRestart}
          aria-label="Reiniciar simulação"
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  );
}
