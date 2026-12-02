
import { useServerFn } from '@tanstack/react-start';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Send, Sparkles, LoaderCircle, MessageSquare, Plus, Trash2, Bot, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { askAdminAssistant } from '@/lib/admin/admin-assistant.functions';

type ChatSession = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

type ChatMessage = {
  id: string;
  session_id: string;
  role: 'user' | 'assistant';
  content: string;
  metadata: Record<string, unknown> | null;
  tokens_used: number;
  created_at: string;
};

const QUICK_QUESTIONS = [
  'Quais contas apresentam maior risco de cancelamento ou estão inativas?',
  'Qual é o resumo atual de receita (MRR), planos e assinaturas?',
  'Quais chamados de suporte estão abertos no momento?',
  'Quais foram os principais problemas técnicos não resolvidos?',
  'Qual o panorama de consumo e reserva de tokens?',
];

export function AdminAssistant({ adminId }: { adminId: string }) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const dispatchAsk = useServerFn(askAdminAssistant);

  const loadSessions = useCallback(async () => {
    setError('');
    const { data, error: queryErr } = await supabase
      .from('admin_chat_sessions')
      .select('*')
      .order('updated_at', { ascending: false });
    if (queryErr) {
      setError('Não foi possível carregar as conversas.');
      setLoading(false);
      return;
    }
    const list = (data as ChatSession[]) ?? [];
    setSessions(list);
    setActiveSession((current) => current ?? list[0]?.id ?? null);
    setLoading(false);
  }, []);

  useEffect(() => { loadSessions(); }, [loadSessions]);

  const loadMessages = useCallback(async (sessionId: string) => {
    const { data, error: msgErr } = await supabase
      .from('admin_chat_messages')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true });
    if (msgErr) {
      setError('Não foi possível carregar as mensagens desta conversa.');
      return;
    }
    setMessages((data as ChatMessage[]) ?? []);
  }, []);

  useEffect(() => {
    if (activeSession) loadMessages(activeSession);
    else setMessages([]);
  }, [activeSession, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const createSession = async (initialTitle = 'Nova conversa'): Promise<string | null> => {
    setError('');
    if (!adminId) {
      setError('Sessão administrativa indisponível. Recarregue a página.');
      return null;
    }
    const { data, error: insErr } = await supabase
      .from('admin_chat_sessions')
      .insert({ admin_id: adminId, title: initialTitle })
      .select()
      .single();
    if (insErr || !data) {
      setError('Não foi possível criar a conversa.');
      return null;
    }
    const newSession = data as ChatSession;
    setSessions((prev) => [newSession, ...prev]);
    setActiveSession(newSession.id);
    return newSession.id;
  };

  const deleteSession = async (id: string) => {
    setError('');
    const { error: delErr } = await supabase.from('admin_chat_sessions').delete().eq('id', id);
    if (delErr) {
      setError('Não foi possível excluir a conversa.');
      return;
    }
    setSessions((prev) => {
      const remaining = prev.filter((sess) => sess.id !== id);
      if (activeSession === id) {
        setActiveSession(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;
    setSending(true);
    setError('');

    let targetSessionId = activeSession;
    if (!targetSessionId) {
      targetSessionId = await createSession(text.slice(0, 60));
      if (!targetSessionId) {
        setSending(false);
        return;
      }
    }

    const userMsg = { session_id: targetSessionId, role: 'user' as const, content: text };
    const { error: insErr } = await supabase.from('admin_chat_messages').insert(userMsg);
    if (insErr) {
      setError('Não foi possível enviar a mensagem.');
      setSending(false);
      return;
    }
    setInput('');
    await loadMessages(targetSessionId);

    try {
      const aiResp = await dispatchAsk({
        data: { message: text, sessionId: targetSessionId },
      });

      if (!aiResp.ok) {
        setError(aiResp.error);
        await supabase.from('admin_chat_messages').insert({
          session_id: targetSessionId,
          role: 'assistant',
          content: `Desculpe, não consegui concluir a consulta: ${aiResp.error}`,
          tokens_used: 0,
        });
      } else {
        await supabase.from('admin_chat_messages').insert({
          session_id: targetSessionId,
          role: 'assistant',
          content: aiResp.response,
          tokens_used: aiResp.tokensUsed ?? 0,
        });
        if (aiResp.updatedTitle) {
          setSessions((prev) =>
            prev.map((s) => (s.id === targetSessionId ? { ...s, title: aiResp.updatedTitle! } : s)),
          );
        }
      }
    } catch {
      const fallbackMsg = 'Não foi possível conectar ao assistente de IA agora.';
      setError(fallbackMsg);
      await supabase.from('admin_chat_messages').insert({
        session_id: targetSessionId,
        role: 'assistant',
        content: `Desculpe, ocorreu um erro: ${fallbackMsg}`,
        tokens_used: 0,
      });
    }

    await loadMessages(targetSessionId);
    setSending(false);
  };

  if (loading) return (
    <div className="ds-empty" style={{ minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <LoaderCircle size={20} className="ds-spinner" />
      <p>Carregando assistente</p>
    </div>
  );

  return (
    <div className="admin-pane">
      {error && (
        <div
          role="alert"
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '10px 14px', borderRadius: 8, flexShrink: 0,
            background: 'hsl(var(--scheme-destructive) / 0.08)',
            border: '1px solid hsl(var(--scheme-destructive) / 0.2)',
            color: 'hsl(var(--scheme-destructive))', fontSize: 13,
          }}
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Fechar erro"><X size={14} /></button>
        </div>
      )}

      <div style={{ display: 'flex', gap: 14, flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {/* Sessions sidebar */}
        <div className="admin-scroll-area" style={{ width: 220, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={() => void createSession()}>
            <Plus size={14} /> Nova conversa
          </button>
          {sessions.map((sess) => (
            <div key={sess.id} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '10px 12px', borderRadius: 8, cursor: 'pointer',
              background: activeSession === sess.id ? 'hsl(var(--scheme-muted) / 0.5)' : 'transparent',
              border: '1px solid', borderColor: activeSession === sess.id ? 'hsl(var(--scheme-border))' : 'transparent',
              transition: 'all .15s ease',
            }} onClick={() => setActiveSession(sess.id)}>
              <MessageSquare size={14} style={{ color: 'hsl(var(--scheme-muted-foreground))', flexShrink: 0 }} />
              <span style={{ fontSize: 12, fontWeight: 500, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sess.title}</span>
              <button type="button" onClick={(e) => { e.stopPropagation(); void deleteSession(sess.id); }} style={{ color: 'hsl(var(--scheme-muted-foreground))', flexShrink: 0 }} aria-label="Excluir conversa">
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          {sessions.length === 0 && (
            <p style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))', padding: 12 }}>Nenhuma conversa ainda.</p>
          )}
        </div>

        {/* Chat area */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', border: '1px solid hsl(var(--scheme-border))', borderRadius: 12, overflow: 'hidden', minHeight: 400 }}>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px', borderBottom: '1px solid hsl(var(--scheme-border))' }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: 'hsl(var(--scheme-chart-1) / 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Bot size={16} style={{ color: 'hsl(var(--scheme-chart-1))' }} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Assistente inteligente</div>
              <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>Pergunte sobre usuários, receita, suporte, tokens e monitoramento</div>
            </div>
          </div>

          {/* Messages */}
          <div style={{ flex: 1, overflowY: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {messages.length === 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', justifyContent: 'center', flex: 1 }}>
                <Sparkles size={28} style={{ color: 'hsl(var(--scheme-chart-1))' }} />
                <p style={{ fontSize: 14, fontWeight: 600 }}>Faça uma pergunta</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 420, width: '100%' }}>
                  {QUICK_QUESTIONS.map((q) => (
                    <button key={q} type="button" className="ds-btn ds-btn-ghost ds-btn-sm" style={{ justifyContent: 'flex-start', textAlign: 'left', fontSize: 12 }} disabled={sending} onClick={() => void sendMessage(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((msg) => (
              <div key={msg.id} style={{ display: 'flex', gap: 10, flexDirection: msg.role === 'user' ? 'row-reverse' : 'row' }}>
                <div style={{
                  width: 28, height: 28, borderRadius: 6, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700,
                  background: msg.role === 'user' ? 'hsl(var(--scheme-chart-2) / 0.15)' : 'hsl(var(--scheme-chart-1) / 0.1)',
                  color: msg.role === 'user' ? 'hsl(var(--scheme-chart-2))' : 'hsl(var(--scheme-chart-1))',
                }}>
                  {msg.role === 'user' ? 'VC' : <Bot size={14} />}
                </div>
                <div style={{
                  maxWidth: '75%', padding: '10px 14px', borderRadius: 12,
                  background: msg.role === 'user' ? 'hsl(var(--scheme-chart-2) / 0.08)' : 'hsl(var(--scheme-muted) / 0.4)',
                  fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap',
                }}>
                  {msg.content}
                  {msg.tokens_used > 0 && (
                    <div style={{ fontSize: 10, color: 'hsl(var(--scheme-muted-foreground))', marginTop: 6 }}>{msg.tokens_used} tokens</div>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div style={{ display: 'flex', gap: 10 }}>
                <div style={{ width: 28, height: 28, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'hsl(var(--scheme-chart-1) / 0.1)' }}>
                  <LoaderCircle size={14} className="ds-spinner" style={{ color: 'hsl(var(--scheme-chart-1))' }} />
                </div>
                <div style={{ padding: '10px 14px', borderRadius: 12, background: 'hsl(var(--scheme-muted) / 0.4)', fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))' }}>
                  Analisando dados da plataforma...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div style={{ display: 'flex', gap: 8, padding: 12, borderTop: '1px solid hsl(var(--scheme-border))' }}>
            <input
              className="ds-input"
              style={{ flex: 1 }}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendMessage(input); } }}
              placeholder="Pergunte algo sobre a plataforma..."
              disabled={sending}
            />
            <button type="button" className="ds-btn ds-btn-primary" disabled={sending || !input.trim()} onClick={() => void sendMessage(input)}>
              {sending ? <LoaderCircle size={14} className="ds-spinner" /> : <Send size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
