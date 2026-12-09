import '@/styles/workspace.css';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, ChevronRight, Pause, Play, RotateCcw, UserRound } from 'lucide-react';
import { AgentGlyph } from './agent-glyph';
import { agents, timelineMessages, workflowFlow, type AgentId, type AgentStatus } from '@/lib/orchestration-data';
import workspaceLiveImage from '@/assets/clauthor-agent-mascots.png.asset.json';

type ChatMessage = { id: string; sender: 'user' | 'assistant'; text: string; time: string };

const QUICK_PROMPTS = [
  'Analise este contrato inteiro.',
  'Quais são as cláusulas mais arriscadas?',
  'Crie uma lista de pontos para negociar.',
];

const demoChat: ChatMessage[] = [
  { id: 'welcome', sender: 'assistant', text: 'Olá. Sou o coordenador do seu time de agentes. Descreva o que você precisa e eu distribuo o trabalho.', time: 'agora' },
  { id: 'briefing', sender: 'user', text: 'Analise este contrato e destaque o que merece atenção.', time: 'agora' },
  { id: 'plan', sender: 'assistant', text: 'Entendido. Vou separar o documento, buscar o contexto e preparar uma síntese para revisão.', time: 'agora' },
  { id: 'context', sender: 'assistant', text: 'O contexto já foi organizado. Agora estou cruzando os pontos principais entre os agentes.', time: 'agora' },
  { id: 'next-step', sender: 'assistant', text: 'A equipe está preparando os próximos passos para você acompanhar e decidir.', time: 'agora' },
];

const getCurrentTime = () => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date());

export function LiveSimulationSection({ compact = false }: { compact?: boolean }) {
  const [running, setRunning] = useState(true);
  const [paused, setPaused] = useState(false);
  const [visibleMessages, setVisibleMessages] = useState(1);
  const [selectedAgent, setSelectedAgent] = useState<AgentId>('nina');
  const [visibleChatMessages, setVisibleChatMessages] = useState(1);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const timelineRef = useRef<HTMLDivElement>(null);
  const totalMessages = timelineMessages.length;
  const completed = visibleMessages >= totalMessages;

  useEffect(() => {
    if (!running || paused || completed) return;
    const timer = setTimeout(() => setVisibleMessages((v) => Math.min(v + 1, totalMessages)), 1800);
    return () => clearTimeout(timer);
  }, [completed, paused, running, totalMessages, visibleMessages]);

  useEffect(() => {
    timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: 'smooth' });
  }, [visibleMessages]);

  useEffect(() => {
    if (!running || paused || visibleChatMessages >= demoChat.length) return;
    const timer = setTimeout(() => setVisibleChatMessages((value) => Math.min(value + 1, demoChat.length)), 2400);
    return () => clearTimeout(timer);
  }, [paused, running, visibleChatMessages]);

  const statuses = useMemo(() => {
    const next: Record<AgentId, AgentStatus> = { nina: 'idle', caio: 'idle', lia: 'idle', rafa: 'idle' };
    for (let i = 0; i < visibleMessages; i += 1) {
      next[timelineMessages[i].agentId] = i === visibleMessages - 1 && !paused && !completed ? 'working' : 'completed';
    }
    if (visibleMessages < totalMessages && running && !paused) {
      next[timelineMessages[visibleMessages].agentId] = 'working';
    }
    return next;
  }, [completed, paused, running, totalMessages, visibleMessages]);

  const progress = Math.round((visibleMessages / totalMessages) * 100);

  const handleSend = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message) return;
    setChatMessages((c) => [
      ...c,
      { id: `user-${Date.now()}`, sender: 'user', text: message, time: getCurrentTime() },
      { id: `assistant-${Date.now()}`, sender: 'assistant', text: 'Entendi. Vou organizar e mostrar os próximos passos na atividade.', time: 'agora' },
    ]);
    setDraft('');
    setRunning(true);
    setPaused(false);
  };

  const restart = () => { setVisibleMessages(1); setVisibleChatMessages(1); setChatMessages([]); setRunning(true); setPaused(false); };

  const content = (
    <>
      <div className="live-header" style={compact ? { marginBottom: 20 } : undefined}>
        {!compact && (
          <div>
            <p className="section-eyebrow">Espaço de trabalho ao vivo</p>
            <h2>O trabalho acontece aqui.</h2>
            <p>Converse com o time de agentes. Acompanhe cada decisão enquanto os agentes colaboram.</p>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: compact ? 'auto' : undefined }}>
          <span className="live-status"><span className="dot" />{completed ? 'Concluído' : paused ? 'Pausado' : 'Executando'}</span>
          <button className="sim-btn" onClick={() => setPaused((v) => !v)} aria-label={paused ? 'Continuar' : 'Pausar'}>
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
          <button className="sim-btn" onClick={restart} aria-label="Reiniciar"><RotateCcw size={14} /></button>
        </div>
      </div>

      <div className={`live-shell ${compact ? 'live-shell-compact' : ''}`}>
        <aside className="live-rail">
          <div className="live-time-name"><span className="live-time-dot" />Time pronto</div>
          <p className="live-time-sub">Soluções para sua empresa</p>
          <div className="live-rail-label">Agentes</div>
          <div className="live-agents">
            {workflowFlow.map((agentId) => {
              const agent = agents[agentId];
              const status = statuses[agentId];
              return (
                <button key={agentId} className={`live-agent ${selectedAgent === agentId ? 'selected' : ''}`} onClick={() => setSelectedAgent(agentId)}>
                  <AgentGlyph color={agent.color} active={status === 'working'} size="sm" />
                  <span className="live-agent-info"><strong>{agent.name}</strong><small>{agent.role}</small></span>
                  <span className={`live-agent-status ${status}`} />
                </button>
              );
            })}
          </div>
        </aside>

        <main className="live-chat">
          <div className="live-chat-header">
            <p className="section-eyebrow">Conversa</p>
            <h3>Briefing da análise</h3>
          </div>
          <div className="live-chat-msgs">
            {[...demoChat.slice(0, visibleChatMessages), ...chatMessages].map((message) => (
              <div key={message.id} className="live-msg">
                {message.sender === 'user' ? (
                  <span className="live-msg-avatar"><UserRound size={13} /></span>
                ) : (
                  <AgentGlyph color={agents.nina.color} size="sm" />
                )}
                <div className="live-msg-body">
                  <p>{message.text}</p>
                  <small>{message.time}</small>
                </div>
              </div>
            ))}
            {visibleChatMessages < demoChat.length && !paused && <p className="live-typing"><span /><span /><span /> O time de agentes está escrevendo</p>}
          </div>
          {!compact && (
            <div className="live-quick">
              {QUICK_PROMPTS.map((prompt) => <button key={prompt} onClick={() => setDraft(prompt)}>{prompt}<ChevronRight size={12} /></button>)}
            </div>
          )}
          <form className="live-composer" onSubmit={handleSend}>
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Diga ao time de agentes o que precisa..." rows={1} aria-label="Mensagem" />
            <button type="submit" className="live-send" aria-label="Enviar"><ArrowUp size={16} /></button>
          </form>
          <p style={{ marginTop: 8, fontSize: 10, color: 'var(--text-3)' }}>Análises assistidas por IA. Valide conclusões com um profissional.</p>
        </main>

        <aside className="live-activity">
          <div className="live-action-visual">
            <img src={workspaceLiveImage.url} alt="Clauthor e seus quatro agentes em vermelho, preto e branco" />
            <span className="live-action-label"><i /> LIVE ACTION</span>
          </div>
          <div className="live-activity-header">
            <p className="section-eyebrow">Atividade</p>
            <h3>Em tempo real</h3>
          </div>
          <div className="live-progress-meta"><span>Progresso</span><strong>{progress}%</strong></div>
          <div className="live-progress"><span style={{ width: `${progress}%` }} /></div>
          <div className="live-activity-list" ref={timelineRef}>
            <div className="live-activity-item done">
              <span className="live-activity-dot" />
              <strong>Briefing recebido</strong>
              <small>Solicitação organizada</small>
              <time>agora</time>
            </div>
            {timelineMessages.map((message, index) => {
              const agent = agents[message.agentId];
              const isVisible = index < visibleMessages;
              const isCurrent = index === visibleMessages && !completed;
              return (
                <div key={message.id} className={`live-activity-item ${isVisible ? 'done' : isCurrent ? 'current' : ''}`}>
                  <span className="live-activity-dot" />
                  <strong>{message.activity}</strong>
                  <small>{agent.name} · {isVisible ? message.text : isCurrent ? 'Trabalhando agora' : 'Na fila'}</small>
                  <time>{isVisible ? message.timestamp : '—'}</time>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </>
  );

  if (compact) {
    return <div className="live-compact">{content}</div>;
  }

  return (
    <section className="live-section public-dark-section" id="live-simulation">
      <div className="live-inner">{content}</div>
    </section>
  );
}
