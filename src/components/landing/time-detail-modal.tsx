
import { useEffect } from 'react';
import { ArrowRight, Clock, Play, Sparkles, Users, X } from 'lucide-react';
import type { TeamTemplate } from '@/lib/product-squads-data';

interface Props {
  team: TeamTemplate;
  onClose: () => void;
  onUseTeam: (team: TeamTemplate) => void;
}

export function TimeDetailModal({ team, onClose, onUseTeam }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const Icon = team.icon;

  return (
    <div className="time-modal-overlay" onClick={onClose}>
      <div className="time-modal-panel" onClick={(e) => e.stopPropagation()} style={{ ['--time-accent' as string]: team.accent }}>
        <button className="time-modal-close" onClick={onClose} aria-label="Fechar">
          <X size={18} />
        </button>

        <div className="time-modal-header">
          <span className="time-modal-icon" style={{ color: team.accent }}>
            <Icon size={28} />
          </span>
          <div>
            <h2>{team.name}</h2>
            <p>{team.description}</p>
          </div>
        </div>

        <div className="time-modal-section">
          <span className="time-modal-label">COMO FUNCIONA</span>
          <p className="time-modal-text">{team.howItWorks}</p>
        </div>

        <div className="time-modal-section">
          <span className="time-modal-label">AGENTES PARTICIPANTES</span>
          <div className="time-modal-agents">
            {team.agents.map((agent, i) => (
              <div key={i} className="time-modal-agent">
                <span className="time-modal-agent-icon" style={{ color: team.accent }}>
                  <Users size={14} />
                </span>
                <div>
                  <strong>{agent.name}</strong>
                  <small>{agent.role}</small>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="time-modal-section">
          <span className="time-modal-label">EXEMPLOS DO QUE VOCÊ PODE PEDIR</span>
          <ul className="time-modal-examples">
            {team.examples.map((example, i) => (
              <li key={i}>
                <Sparkles size={13} style={{ color: team.accent, flexShrink: 0 }} />
                {example}
              </li>
            ))}
          </ul>
        </div>

        {team.briefingExample && (
          <div className="time-modal-briefing">
            <span className="time-modal-label">EXEMPLO DE BRIEFING</span>
            <p>&ldquo;{team.briefingExample}&rdquo;</p>
          </div>
        )}

        <div className="time-modal-footer">
          <button className="btn-ghost" onClick={onClose}>Voltar</button>
          {team.comingSoon ? (
            <span className="btn-primary time-modal-soon" aria-disabled="true">
              <Clock size={15} /> Em breve <ArrowRight size={15} />
            </span>
          ) : (
            <button className="btn-primary" onClick={() => onUseTeam(team)}>
              <Play size={15} /> Usar este time de agentes <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
