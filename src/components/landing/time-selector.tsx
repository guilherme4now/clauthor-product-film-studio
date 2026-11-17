
import { useState } from 'react';
import { ArrowRight, Clock, MoreHorizontal } from 'lucide-react';
import { squads } from '@/lib/squads-data';
import { AgentGlyph } from './agent-glyph';
import { TimeSimulation } from './time-simulation';

const COMING_SOON_IDS = ['reputacao'];

export function TimeSelector() {
  const [activeTeamId, setActiveTeamId] = useState<string | null>(null);
  const visibleTeams = squads;
  const activeTeam = activeTeamId ? squads.find((s) => s.id === activeTeamId) ?? null : null;

  return (
    <section className="section" id="times">
      <div className="section-inner">
        <p className="section-eyebrow">Escolha por objetivo · demonstrações guiadas</p>
        <h2 className="section-title">Escolha um time de agentes.<br />Veja como ele trabalha.</h2>
        <p className="section-sub">Comece pela situação mais próxima do seu desafio. Você acompanha cada decisão antes de entrar no seu espaço.</p>
        <div className="times-grid">
          {visibleTeams.map((team, index) => {
            const isComingSoon = COMING_SOON_IDS.includes(team.id);
            if (isComingSoon) {
              return (
                <div key={team.id} className="time-card time-card-coming">
                  <div className="time-card-top">
                    <span className="time-card-num">0{index + 1}</span>
                    <span className="time-card-demo">EM BREVE</span>
                    <div className="time-card-icon"><AgentGlyph color={team.accent} size="md" /></div>
                  </div>
                  <h3>{team.name}</h3>
                  <p>{team.promise}</p>
                  <div className="time-card-meta">
                    <span>{team.agents.length} agentes</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginLeft: 'auto', color: 'var(--text-2)' }}><Clock size={13} /> Em breve</span>
                  </div>
                </div>
              );
            }
            return (
              <button key={team.id} className="time-card" onClick={() => setActiveTeamId(team.id)} style={{ ['--time-accent' as string]: team.accent }}>
                <div className="time-card-top">
                  <span className="time-card-num">0{index + 1}</span>
                  <span className="time-card-demo">DEMO GUIADA</span>
                  <div className="time-card-icon"><AgentGlyph color={team.accent} size="md" /></div>
                </div>
                <h3>{team.name}</h3>
                <p>{team.promise}</p>
                <div className="time-card-meta">
                  <span>{team.agents.length} agentes</span>
                  <span>Ver percurso</span>
                  <ArrowRight size={16} className="time-card-arrow" />
                </div>
              </button>
            );
          })}
          {/* Coming soon card */}
          <div className="time-card time-card-coming">
            <div className="time-card-top">
              <span className="time-card-num">+25</span>
              <span className="time-card-demo">EM BREVE</span>
              <div className="time-card-icon"><MoreHorizontal size={22} /></div>
            </div>
            <h3>Mais times de agentes a caminho</h3>
            <p>Vendas, marketing, financeiro, RH e mais. Entrando no catálogo toda semana.</p>
          </div>
        </div>
      </div>
      {activeTeam && (
        <div className="sim-modal" onClick={() => setActiveTeamId(null)}>
          <div className="sim-modal-panel" onClick={(e) => e.stopPropagation()}>
            <TimeSimulation team={activeTeam} scenes={activeTeam.scenes} agents={activeTeam.agents} autoStart onClose={() => setActiveTeamId(null)} />
          </div>
        </div>
      )}
    </section>
  );
}
