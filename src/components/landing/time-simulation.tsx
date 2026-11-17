
import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, RotateCcw, ChevronLeft, ChevronRight, X, ArrowRight } from 'lucide-react';
import { AgentGlyph } from './agent-glyph';
import type { Team, Scene, AgentCharacter } from '@/lib/squads-data';

const SCENE_DURATION = 4000;
const MSG_DELAY = 600;

export function TimeSimulation({
  team,
  scenes,
  agents,
  autoStart = false,
  onClose,
}: {
  team?: Team;
  scenes: Scene[];
  agents: AgentCharacter[];
  autoStart?: boolean;
  onClose?: () => void;
}) {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [visibleMsgs, setVisibleMsgs] = useState(0);
  const [paused, setPaused] = useState(!autoStart);
  const [started, setStarted] = useState(autoStart);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const msgTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const totalScenes = scenes.length;
  const currentScene = scenes[sceneIdx];

  const clearTimers = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
  }, []);

  useEffect(() => {
    if (paused || !started) return;
    const scene = scenes[sceneIdx];
    if (visibleMsgs < scene.messages.length) {
      msgTimerRef.current = setTimeout(() => setVisibleMsgs((p) => Math.min(p + 1, scene.messages.length)), MSG_DELAY);
      return;
    }
    timerRef.current = setTimeout(() => {
      if (sceneIdx < totalScenes - 1) { setSceneIdx((i) => i + 1); setVisibleMsgs(0); }
    }, SCENE_DURATION - scene.messages.length * MSG_DELAY);
    return clearTimers;
  }, [paused, started, visibleMsgs, sceneIdx, scenes, totalScenes, clearTimers]);

  const togglePause = () => { if (!started) { setStarted(true); setPaused(false); return; } setPaused((p) => !p); };
  const restart = () => { clearTimers(); setSceneIdx(0); setVisibleMsgs(0); setPaused(false); setStarted(true); };
  const goPrev = () => { clearTimers(); if (sceneIdx > 0) { setSceneIdx((i) => i - 1); setVisibleMsgs(scenes[sceneIdx - 1].messages.length); } else { setVisibleMsgs(0); } };
  const goNext = () => { clearTimers(); if (sceneIdx < totalScenes - 1) { setSceneIdx((i) => i + 1); setVisibleMsgs(0); } else { setVisibleMsgs(scenes[sceneIdx].messages.length); } };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === ' ') { e.preventDefault(); togglePause(); }
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneIdx, started, paused, onClose]);

  useEffect(() => clearTimers, [clearTimers]);

  const touchStartX = useRef(0);
  const getAgent = (id: string) => agents.find((a) => a.id === id)!;
  const allDone = sceneIdx === totalScenes - 1 && visibleMsgs >= currentScene.messages.length;

  return (
    <div className="sim-container" ref={containerRef} role="dialog" aria-modal="true" aria-label={`${team?.name ?? 'Time de agentes'} — simulação`} onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - touchStartX.current; if (Math.abs(dx) > 50) { dx < 0 ? goNext() : goPrev(); } }}>
      <div className="sim-progress-bars">
        {scenes.map((_, i) => (
          <div key={i} className="sim-progress-track">
            <div className={`sim-progress-fill ${i < sceneIdx ? 'full' : ''} ${i === sceneIdx && started ? 'active' : ''}`} style={{ width: i < sceneIdx ? '100%' : i === sceneIdx ? `${(visibleMsgs / currentScene.messages.length) * 100}%` : '0%' }} />
          </div>
        ))}
      </div>

      <div className="sim-header">
        <div className="sim-header-info">
          {team && <span className="sim-time-name" style={{ color: team.accent }}>{team.name}</span>}
          <span className="sim-scene-title">{currentScene.title}</span>
        </div>
        {onClose && <button className="sim-close" onClick={onClose} aria-label="Fechar"><X size={18} /></button>}
      </div>

      <div className="sim-demo-badge"><span>Simulação demonstrativa</span></div>

      <div className="sim-agents-row">
        {agents.map((agent) => {
          const isSpeaking = currentScene.messages.slice(0, visibleMsgs).some((m) => m.agentId === agent.id);
          return (
            <div key={agent.id} className={`sim-agent ${isSpeaking ? 'active' : ''}`}>
              <AgentGlyph color={agent.color} active={isSpeaking} size="md" />
              <span className="sim-agent-name">{agent.name}</span>
              <span className="sim-agent-role">{agent.role}</span>
            </div>
          );
        })}
      </div>

      <div className="sim-messages">
        <AnimatePresence mode="popLayout">
          {currentScene.messages.slice(0, visibleMsgs).map((msg, i) => {
            const agent = getAgent(msg.agentId);
            return (
              <motion.div key={`${sceneIdx}-${i}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="sim-message">
                <AgentGlyph color={agent.color} active size="sm" />
                <div className="sim-message-body">
                  <span className="sim-message-name" style={{ color: agent.color }}>{agent.name} <span style={{ color: 'rgba(255,255,255,0.3)' }}>· {agent.role}</span></span>
                  <p className="sim-message-text">{msg.text}</p>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {visibleMsgs < currentScene.messages.length && started && !paused && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="sim-typing"><i /><i /><i /></motion.div>
        )}
      </div>

      {currentScene.result && visibleMsgs >= currentScene.messages.length && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`sim-result ${currentScene.result.status === 'pending' ? 'pending' : 'done'}`}>
          <span className="sim-result-label">{currentScene.result.label}</span>
          <span className="sim-result-value">{currentScene.result.status === 'pending' ? <Pause size={11} /> : null}{currentScene.result.value}</span>
        </motion.div>
      )}

      <div className="sim-controls">
        <button className="sim-btn" onClick={goPrev} disabled={sceneIdx === 0 && visibleMsgs === 0} aria-label="Cena anterior"><ChevronLeft size={18} /></button>
        <button className="sim-btn sim-btn-main" onClick={togglePause} aria-label={paused ? 'Continuar' : 'Pausar'}>{!started || paused ? <Play size={18} /> : <Pause size={18} />}</button>
        <button className="sim-btn" onClick={restart} aria-label="Reiniciar"><RotateCcw size={16} /></button>
        <button className="sim-btn" onClick={goNext} disabled={allDone} aria-label="Próxima cena"><ChevronRight size={18} /></button>
      </div>

      <div className="sim-scene-counter">{sceneIdx + 1} / {totalScenes}{!started && <span className="sim-start-hint"> · clique em play</span>}</div>
    </div>
  );
}
