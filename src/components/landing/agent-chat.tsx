
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, LoaderCircle, Zap } from 'lucide-react';
import type { TeamTemplate } from '@/lib/product-squads-data';

export interface ChatOption {
  label: string;
  value: string;
  selected?: boolean;
}

export interface AgentQuestion {
  agentIndex: number;
  agentName: string;
  question: string;
  options: ChatOption[];
  allowFreeText: boolean;
  placeholder?: string;
}

interface ChatMessage {
  id: string;
  role: 'agent' | 'user';
  agentName?: string;
  text: string;
  options?: ChatOption[];
  allowFreeText?: boolean;
  placeholder?: string;
  answered?: boolean;
  selectedOption?: string;
  selectedText?: string;
}

interface Props {
  team: TeamTemplate;
  onComplete: (answers: Record<number, string>) => void;
  onRun: (briefing: string) => void;
  isRunning: boolean;
  accent: string;
}

function buildQuestions(team: TeamTemplate): AgentQuestion[] {
  const questions: AgentQuestion[] = [];

  if (team.agents.length === 0) return questions;

  const firstAgent = team.agents[0];
  const lastAgent = team.agents[team.agents.length - 1];

  questions.push({
    agentIndex: 0,
    agentName: firstAgent.name,
    question: `Olá! Sou ${firstAgent.name}. ${team.welcomeMessage?.replace(/^(Olá!?\s*(Sou[^.]+\.?\s*)?)/i, '').trim() || `Vou coordenar o time ${team.name}.`} O que você precisa?`,
    options: team.quickPrompts?.slice(0, 4).map((p) => ({ label: p, value: p })) ?? [
      { label: team.briefingExample.slice(0, 60) + '...', value: team.briefingExample },
    ],
    allowFreeText: true,
    placeholder: team.chatPlaceholder || 'Ou descreva do seu jeito...',
  });

  if (team.formatOptions && team.formatOptions.length > 0) {
    questions.push({
      agentIndex: Math.min(1, team.agents.length - 1),
      agentName: team.agents[1]?.name || firstAgent.name,
      question: 'Qual formato você prefere?',
      options: team.formatOptions.map((f) => ({ label: f, value: f })),
      allowFreeText: false,
      placeholder: 'Outro formato...',
    });
  }

  if (team.id === 'squad-juridico') {
    questions.push({
      agentIndex: 2,
      agentName: team.agents[2]?.name || 'Íris',
      question: 'Qual é o foco principal da análise?',
      options: [
        { label: 'Identificar cláusulas de risco', value: 'Identificar cláusulas de risco' },
        { label: 'Verificar conformidade legal', value: 'Verificar conformidade legal' },
        { label: 'Preparar pontos para negociar', value: 'Preparar pontos para negociar' },
        { label: 'Análise completa do documento', value: 'Análise completa do documento' },
      ],
      allowFreeText: true,
      placeholder: 'Descreva outra necessidade...',
    });
  }

  if (team.id === 'squad-marketing' || team.id === 'squad-conteudo') {
    questions.push({
      agentIndex: Math.min(2, team.agents.length - 1),
      agentName: team.agents[2]?.name || firstAgent.name,
      question: 'Qual o tom desejado?',
      options: [
        { label: 'Profissional', value: 'Profissional' },
        { label: 'Descontraído', value: 'Descontraído' },
        { label: 'Urgente', value: 'Urgente' },
        { label: 'Inspirador', value: 'Inspirador' },
      ],
      allowFreeText: true,
      placeholder: 'Outro tom...',
    });
  }

  questions.push({
    agentIndex: team.agents.length - 1,
    agentName: lastAgent.name,
    question: 'Pronto! Com essas informações o time vai trabalhar. Confirma ou quer ajustar algo?',
    options: [
      { label: 'Está bom, executar agora', value: '__confirm__' },
      { label: 'Quero ajustar', value: '__adjust__' },
    ],
    allowFreeText: true,
    placeholder: 'Escreva um ajuste ou observação...',
  });

  return questions;
}

export function AgentChat({ team, onComplete, onRun, isRunning, accent }: Props) {
  const [questions] = useState<AgentQuestion[]>(() => buildQuestions(team));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [freeText, setFreeText] = useState('');
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (questions.length > 0 && messages.length === 0) {
      setMessages([agentMessage(questions[0])]);
    }
  }, [questions, messages.length]);

  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  function agentMessage(q: AgentQuestion): ChatMessage {
    return {
      id: `agent-${q.agentIndex}-${Math.random().toString(36).slice(2)}`,
      role: 'agent',
      agentName: q.agentName,
      text: q.question,
      options: q.options,
      allowFreeText: q.allowFreeText,
      placeholder: q.placeholder,
    };
  }

  function userMessage(text: string, optionLabel?: string): ChatMessage {
    return {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      role: 'user',
      text: optionLabel || text,
      answered: true,
    };
  }

  function handleOptionClick(option: ChatOption, msgId: string) {
    const msg = messages.find((m) => m.id === msgId);
    if (!msg || msg.answered) return;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? { ...m, answered: true, options: m.options?.map((o) => ({ ...o, selected: o.value === option.value })) }
          : m,
      ),
    );

    setTimeout(() => {
      setMessages((prev) => [...prev, userMessage(option.value, option.label)]);
      processAnswer(option.value);
    }, 300);
  }

  function handleFreeTextSubmit(msgId: string) {
    const text = freeText.trim();
    if (!text) return;

    const msg = messages.find((m) => m.id === msgId);
    if (!msg || msg.answered) return;

    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, answered: true } : m)));
    setFreeText('');

    setTimeout(() => {
      setMessages((prev) => [...prev, userMessage(text)]);
      processAnswer(text);
    }, 300);
  }

  function processAnswer(value: string) {
    const q = questions[currentQuestionIdx];
    const newAnswers = { ...answers, [q.agentIndex]: value };
    setAnswers(newAnswers);

    if (value === '__adjust__') {
      setCurrentQuestionIdx(0);
      setAnswers({});
      setBusy(true);
      setTimeout(() => {
        setMessages([agentMessage(questions[0])]);
        setBusy(false);
        setCurrentQuestionIdx(0);
      }, 600);
      return;
    }

    if (value === '__confirm__') {
      onComplete(newAnswers);
      const briefing = Object.values(newAnswers)
        .filter((v) => v !== '__confirm__' && v !== '__adjust__')
        .join('\n\n');
      onRun(briefing);
      return;
    }

    const nextIdx = currentQuestionIdx + 1;
    if (nextIdx < questions.length) {
      setBusy(true);
      setTimeout(() => {
        setMessages((prev) => [...prev, agentMessage(questions[nextIdx])]);
        setCurrentQuestionIdx(nextIdx);
        setBusy(false);
      }, 700);
    } else {
      onComplete(newAnswers);
      const briefing = Object.values(newAnswers)
        .filter((v) => v !== '__confirm__' && v !== '__adjust__')
        .join('\n\n');
      onRun(briefing);
    }
  }

  return (
    <div className="agent-chat">
      <div className="agent-chat-thread" ref={threadRef}>
        {messages.map((msg) => (
          <div key={msg.id} className={`agent-chat-msg ${msg.role}`}>
            {msg.role === 'agent' && (
              <div className="agent-chat-avatar" style={{ background: `color-mix(in srgb, ${accent} 12%, transparent)`, color: accent, borderColor: `color-mix(in srgb, ${accent} 30%, transparent)` }}>
                <Zap size={13} fill="currentColor" />
              </div>
            )}
            <div className="agent-chat-bubble">
              {msg.agentName && <strong>{msg.agentName}</strong>}
              <p>{msg.text}</p>
              {msg.role === 'agent' && msg.options && !msg.answered && (
                <div className="agent-chat-options">
                  {msg.options.map((opt) => (
                    <button
                      key={opt.value}
                      className="agent-chat-option"
                      onClick={() => handleOptionClick(opt, msg.id)}
                      disabled={busy || isRunning}
                      style={{ ['--opt-accent' as string]: accent }}
                    >
                      {opt.label}
                    </button>
                  ))}
                  {msg.allowFreeText && (
                    <div className="agent-chat-freetext">
                      <input
                        type="text"
                        value={freeText}
                        onChange={(e) => setFreeText(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') handleFreeTextSubmit(msg.id); }}
                        placeholder={msg.placeholder || 'Ou escreva do seu jeito...'}
                        disabled={busy || isRunning}
                        autoFocus
                      />
                      <button onClick={() => handleFreeTextSubmit(msg.id)} disabled={!freeText.trim() || busy || isRunning}>
                        <ArrowRight size={15} />
                      </button>
                    </div>
                  )}
                </div>
              )}
              {msg.role === 'agent' && msg.answered && msg.options && (
                <div className="agent-chat-options agent-chat-options-answered">
                  {msg.options.map((opt) => (
                    <span key={opt.value} className={`agent-chat-option-done ${opt.selected ? 'is-selected' : ''}`}>
                      {opt.selected && <Check size={12} />}
                      {opt.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {msg.role === 'user' && (
              <div className="agent-chat-user-mark" style={{ background: `color-mix(in srgb, ${accent} 10%, transparent)`, color: accent }}>
                <Check size={13} />
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div className="agent-chat-msg agent">
            <div className="agent-chat-avatar" style={{ background: `color-mix(in srgb, ${accent} 12%, transparent)`, color: accent, borderColor: `color-mix(in srgb, ${accent} 30%, transparent)` }}>
              <LoaderCircle size={13} className="auth-spinner" />
            </div>
            <div className="agent-chat-typing">
              <i /><i /><i />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
