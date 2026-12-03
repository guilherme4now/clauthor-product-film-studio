import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Paperclip,
  FileText,
  X,
  LoaderCircle,
  AlertCircle,
  Edit3,
  Check,
  PanelLeft,
  ListChecks,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import type { BriefingField, NeedConfig } from '@/lib/need-config';
import { agents, workflowFlow } from '@/lib/orchestration-data';
import { AgentGlyph } from '@/components/landing/agent-glyph';
import type { TeamTemplate } from '@/lib/product-squads-data';

type Props = {
  need: NeedConfig;
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onSubmit: () => void;
  onBack: () => void;
  team?: TeamTemplate;
};

const ACCEPTED_TYPES = [
  'image/png', 'image/jpeg', 'image/webp',
  'application/pdf', 'text/plain', 'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];
const MAX_SIZE = 10 * 1024 * 1024;

type ChatMessage = {
  id: string;
  role: 'agent' | 'user';
  text: string;
  fieldKey?: string;
};

type ProductionCard = {
  id: string;
  label: string;
  status: 'pending' | 'working' | 'done';
  detail: string;
};

function buildProductionCards(fields: BriefingField[], currentIndex: number, values: Record<string, string>): ProductionCard[] {
  return fields.map((field, i) => {
    const answered = (values[field.key] ?? '').trim();
    const status: ProductionCard['status'] = i < currentIndex || answered ? 'done' : i === currentIndex ? 'working' : 'pending';
    const detail = answered
      ? answered.length > 52 ? answered.slice(0, 52) + '…' : answered
      : field.placeholder || 'Aguardando resposta';
    return { id: field.key, label: field.label, status, detail };
  });
}

export function BriefingWorkspace({ need, values, onChange, onSubmit, onBack, team }: Props) {
  const lead = agents[workflowFlow[0]];
  const fields = need.briefingFields;
  const totalSteps = fields.length;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [agentThinking, setAgentThinking] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [showSummary, setShowSummary] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [fileName, setFileName] = useState('');
  const [filePath, setFilePath] = useState('');
  const [rosterCollapsed, setRosterCollapsed] = useState(false);
  const [mobileRosterOpen, setMobileRosterOpen] = useState(false);
  const [liveDrawerOpen, setLiveDrawerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const initialMessageRef = useRef(false);

  const rosterAgents = team?.agents?.length
    ? team.agents.map((a) => ({ name: a.name, role: a.role, color: team.accent }))
    : workflowFlow.map((id) => ({ name: agents[id].name, role: agents[id].role, color: agents[id].color }));

  const missingRequired = useMemo(
    () => fields.some((field) => field.required && !(values[field.key] ?? '').trim()),
    [fields, values]
  );

  const productionCards = useMemo(
    () => buildProductionCards(fields, currentIndex, values),
    [fields, currentIndex, values]
  );

  const answeredCount = fields.filter((f) => (values[f.key] ?? '').trim()).length;
  const progressPct = Math.round((answeredCount / Math.max(1, totalSteps)) * 100);

  useEffect(() => {
    if (initialMessageRef.current) return;
    initialMessageRef.current = true;
    const firstField = fields[0];
    if (firstField) {
      setMessages([{ id: 'agent-0', role: 'agent', text: firstField.label, fieldKey: firstField.key }]);
    }
  }, [fields]);

  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, agentThinking, showSummary]);

  // Smooth auto-height textarea (no ugly browser resize grip)
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(132, Math.max(24, ta.scrollHeight))}px`;
  }, [inputValue, currentIndex]);

  const currentField = fields[currentIndex];
  const isFileField = currentField?.type === 'file';
  const isSelectField = currentField?.type === 'select';

  const sendAnswer = useCallback((answer: string) => {
    if (!answer.trim() || !currentField) return;
    const userMsg: ChatMessage = {
      id: `user-${currentField.key}-${Date.now()}`,
      role: 'user',
      text: answer,
      fieldKey: currentField.key,
    };
    setMessages((prev) => [...prev, userMsg]);
    onChange(currentField.key, answer);
    setInputValue('');
    setEditingKey(null);
    setAgentThinking(true);

    const nextIndex = currentIndex + 1;
    setTimeout(() => {
      setAgentThinking(false);
      if (nextIndex < totalSteps) {
        const nextField = fields[nextIndex];
        setMessages((prev) => [...prev, {
          id: `agent-${nextIndex}`,
          role: 'agent',
          text: nextField.label,
          fieldKey: nextField.key,
        }]);
        setCurrentIndex(nextIndex);
      } else {
        setShowSummary(true);
        setMessages((prev) => [...prev, {
          id: 'agent-summary',
          role: 'agent',
          text: 'Pronto! Revise o resumo do seu briefing abaixo e confirme para o time começar.',
        }]);
      }
    }, 520);
  }, [currentIndex, currentField, fields, onChange, totalSteps]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isFileField) return;
    if (isSelectField) {
      sendAnswer(inputValue);
      return;
    }
    sendAnswer(inputValue);
  };

  const handleFileUpload = useCallback(async (file: File) => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setUploadError('Tipo não suportado. Use PDF, Word, Excel, imagem ou texto.');
      return;
    }
    if (file.size > MAX_SIZE) {
      setUploadError('Máximo 10MB.');
      return;
    }
    setUploading(true);
    setUploadError('');
    try {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) throw new Error('Faça login para anexar.');
      const userId = session.session.user.id;
      const ext = (file.name.split('.').pop() || 'file').toLowerCase().replace(/[^a-z0-9]/g, '') || 'file';
      const path = `${userId}/briefing/${Date.now()}-${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from('squad-attachments').upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error('Falha no upload.');
      setFileName(file.name);
      setFilePath(path);
      const answer = `${file.name}|${path}`;
      onChange(currentField.key, answer);
      sendAnswer(file.name);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro ao enviar.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [currentField, onChange, sendAnswer]);

  const handleEditAnswer = (fieldKey: string, msgIndex: number) => {
    const field = fields.find((f) => f.key === fieldKey);
    if (!field) return;
    const idx = fields.findIndex((f) => f.key === fieldKey);
    setCurrentIndex(idx);
    setShowSummary(false);
    setEditingKey(fieldKey);
    setInputValue(field.type === 'file' ? '' : (values[fieldKey] ?? ''));
    setMessages((prev) => prev.slice(0, msgIndex + 1));
  };

  const skipOptional = () => {
    if (!currentField || currentField.required) return;
    sendAnswer('—');
  };

  const confirmBriefing = () => {
    if (missingRequired) return;
    onSubmit();
  };

  return (
    <div
      className={cn(
        'bw bw-3col bw-briefing-modern',
        rosterCollapsed && 'is-roster-collapsed',
        mobileRosterOpen && 'is-mobile-roster-open',
        liveDrawerOpen && 'is-live-drawer-open',
      )}
    >
      {(mobileRosterOpen || liveDrawerOpen) && (
        <button
          type="button"
          className="bw-mobile-backdrop"
          aria-label="Fechar painel lateral"
          onClick={() => {
            setMobileRosterOpen(false);
            setLiveDrawerOpen(false);
          }}
        />
      )}

      {/* Left column: Agent roster */}
      <aside className="bw-roster" aria-label="Agentes do time">
        <div className="bw-roster-header">
          <p className="bw-roster-label">Agentes</p>
          <span className="bw-roster-count">{rosterAgents.length}</span>
          <button
            type="button"
            className="bw-roster-close-mobile"
            aria-label="Fechar agentes"
            onClick={() => setMobileRosterOpen(false)}
          >
            <X size={14} />
          </button>
        </div>
        <div className="bw-roster-list">
          {rosterAgents.map((agent, i) => (
            <div key={agent.name} className={cn('bw-agent', i === 0 ? 'is-active' : 'bw-agent-idle')}>
              <div className="bw-agent-glyph">
                {i === 0 ? <LoaderCircle size={15} className="bw-spinner" /> : <AgentGlyph color={agent.color} size="sm" />}
              </div>
              <div className="bw-agent-info">
                <strong>{agent.name}</strong>
                <small>{agent.role}</small>
              </div>
              <span
                className={cn('bw-agent-dot', i === 0 && 'is-live')}
                title={i === 0 ? 'Conduzindo briefing' : 'Pronto'}
              />
            </div>
          ))}
        </div>
      </aside>

      {/* Center column: Conversational briefing */}
      <section className="bw-chat">
        <header className="bw-head">
          <div className="bw-head-left-group">
            <button
              type="button"
              className="bw-roster-toggle is-desktop"
              onClick={() => setRosterCollapsed((v) => !v)}
              title={rosterCollapsed ? 'Mostrar agentes' : 'Recolher agentes'}
              aria-label={rosterCollapsed ? 'Mostrar agentes' : 'Recolher agentes'}
            >
              <PanelLeft size={14} />
            </button>
            <button
              type="button"
              className="bw-roster-toggle is-mobile"
              onClick={() => {
                setLiveDrawerOpen(false);
                setMobileRosterOpen((v) => !v);
              }}
              aria-label="Ver agentes do time"
            >
              <PanelLeft size={14} />
            </button>
            <button type="button" className="bw-back" onClick={onBack}>
              <ArrowLeft size={14} /> <span>Voltar</span>
            </button>
          </div>
          <div className="bw-head-info">
            <h2>{need.title}</h2>
            <p>{need.description}</p>
          </div>
          <div className="bw-head-actions">
            <span className="bw-step-pill">
              {showSummary ? 'Revisão' : `${Math.min(currentIndex + 1, totalSteps)}/${totalSteps}`}
            </span>
            <button
              type="button"
              className="bw-live-drawer-btn"
              onClick={() => {
                setMobileRosterOpen(false);
                setLiveDrawerOpen((v) => !v);
              }}
              aria-label="Ver etapas do briefing"
            >
              <ListChecks size={14} />
              <span>Etapas</span>
            </button>
          </div>
        </header>

        {/* Sleek hairline progress bar */}
        <div className="bw-progress-line" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${progressPct}%` }} />
        </div>

        {/* Internal scrollable chat thread */}
        <div className="bw-thread" ref={threadRef}>
          <div className="bw-thread-inner">
            <div className="bw-msg bw-msg-agent bw-msg-intro">
              <span className="bw-author">{lead.name} · {lead.role}</span>
              <p>Vou montar o briefing com você — uma pergunta por vez, bem direto ao ponto.</p>
              <div className="bw-trust-line"><CheckCircle2 size={13} /> Você revisa tudo antes de o time executar.</div>
            </div>

            {messages.map((msg, i) => (
              <div key={msg.id} className={msg.role === 'agent' ? 'bw-msg bw-msg-agent' : 'bw-msg bw-msg-user'}>
                {msg.role === 'agent' ? (
                  <>
                    <span className="bw-author">{lead.name}</span>
                    <p>{msg.text}</p>
                  </>
                ) : (
                  <>
                    <div className="bw-msg-user-head">
                      <span className="bw-author">Você</span>
                      {msg.fieldKey && (
                        <button
                          type="button"
                          className="bw-msg-edit"
                          onClick={() => handleEditAnswer(msg.fieldKey!, i)}
                          title="Editar resposta"
                        >
                          <Edit3 size={11} /> Editar
                        </button>
                      )}
                    </div>
                    <p>{msg.text}</p>
                  </>
                )}
              </div>
            ))}

            {agentThinking && (
              <div className="bw-msg bw-msg-agent bw-msg-typing">
                <span className="bw-author">{lead.name}</span>
                <div className="bw-typing-dots"><span /><span /><span /></div>
              </div>
            )}

            {/* Summary */}
            {showSummary && (
              <div className="bw-briefing-summary">
                <div className="bw-briefing-summary-head">
                  <CheckCircle2 size={16} />
                  <strong>Resumo do briefing</strong>
                </div>
                {fields.map((field) => {
                  const val = (values[field.key] ?? '').trim();
                  const display = field.type === 'file' && val.includes('|') ? val.split('|')[0] : val;
                  return (
                    <div key={field.key} className="bw-briefing-summary-row">
                      <span className="bw-briefing-summary-label">{field.label}</span>
                      <span className={cn('bw-briefing-summary-value', !display && 'is-empty')}>
                        {display || 'Não informado'}
                      </span>
                    </div>
                  );
                })}
                {need.limitationNotice && <div className="bw-notice">{need.limitationNotice}</div>}
                {need.legalDisclaimer && <div className="bw-notice bw-notice-legal">{need.legalDisclaimer}</div>}
                <div className="bw-briefing-summary-actions">
                  <p><strong>Você receberá:</strong> {need.deliveryPreview}</p>
                  <button type="button" className="bw-send" onClick={confirmBriefing} disabled={missingRequired}>
                    Confirmar briefing <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Fixed bottom floating composer */}
        <div className="bw-composer-area">
          {uploadError && <div className="bw-upload-error"><AlertCircle size={12} /> {uploadError}</div>}
          {!showSummary && currentField && (
            <form className="bw-composer-input" onSubmit={handleSubmit}>
              {isFileField ? (
                <>
                  <label className="bw-attach-btn" title="Anexar arquivo">
                    {uploading ? <LoaderCircle size={15} className="bw-spinner" /> : <Paperclip size={15} />}
                    <input
                      ref={fileInputRef}
                      type="file"
                      hidden
                      accept={ACCEPTED_TYPES.join(',')}
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f); }}
                      disabled={uploading}
                    />
                  </label>
                  <div className="bw-composer-hint">
                    {fileName ? <span className="bw-composer-file-label"><FileText size={13} /> {fileName}</span> : 'Anexe um arquivo para responder'}
                  </div>
                  {!currentField.required && (
                    <button type="button" className="bw-skip-btn" onClick={skipOptional}>Pular</button>
                  )}
                </>
              ) : isSelectField ? (
                <>
                  <div className="bw-select-chips">
                    {currentField.options?.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className={cn('bw-select-chip', inputValue === opt && 'is-selected')}
                        onClick={() => { setInputValue(opt); sendAnswer(opt); }}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {!currentField.required && (
                    <button type="button" className="bw-skip-btn" onClick={skipOptional}>Pular</button>
                  )}
                </>
              ) : (
                <>
                  <textarea
                    ref={textareaRef}
                    className="bw-composer-textarea"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(e); } }}
                    placeholder={currentField.placeholder || 'Digite sua resposta…'}
                    rows={1}
                    autoFocus
                  />
                  <div className="bw-composer-right">
                    {!currentField.required && (
                      <button type="button" className="bw-skip-btn" onClick={skipOptional}>Pular</button>
                    )}
                    <button
                      type="submit"
                      className="bw-send-btn"
                      disabled={!inputValue.trim()}
                      aria-label="Enviar resposta"
                    >
                      <ArrowUp size={16} strokeWidth={2.2} />
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
          {showSummary && (
            <div className="bw-composer-summary-note">
              <Check size={14} /> Briefing pronto. Clique em <strong>Confirmar briefing</strong> acima para iniciar.
            </div>
          )}
        </div>
      </section>

      {/* Right column: Live steps panel */}
      <aside className="bw-active" aria-label="Etapas do briefing">
        <div className="bw-active-header">
          <span className="bw-live-tag">
            <span className="bw-live-tag-dot" /> AO VIVO
          </span>
          <span className="bw-live-progress-pct">{progressPct}%</span>
          <button
            type="button"
            className="bw-live-close-drawer"
            aria-label="Fechar etapas"
            onClick={() => setLiveDrawerOpen(false)}
          >
            <X size={14} />
          </button>
        </div>

        <div className="bw-live-production">
          <p className="bw-live-production-label">Briefing em construção</p>
          <div className="bw-live-progress">
            <div className="bw-live-progress-bar" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        <div className="bw-active-body">
          <div className="bw-live-section-label">Etapas ({answeredCount}/{totalSteps})</div>
          <div className="bw-production-cards">
            {productionCards.map((card, i) => (
              <div
                key={card.id}
                className={cn(
                  'bw-production-card',
                  card.status === 'done' && 'is-done',
                  card.status === 'working' && 'is-active',
                  card.status === 'pending' && 'is-pending'
                )}
              >
                <div className="bw-production-card-head">
                  <span className="bw-production-card-idx">
                    {card.status === 'done' ? <CheckCircle2 size={12} /> : card.status === 'working' ? <LoaderCircle size={12} className="bw-spinner" /> : i + 1}
                  </span>
                  <strong>{card.label}</strong>
                </div>
                <p className="bw-production-card-detail">{card.detail}</p>
                {card.status === 'working' && (
                  <div className="bw-production-card-working">
                    <div className="bw-active-dots"><span /><span /><span /></div>
                    <span>Aguardando resposta…</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bw-live-footer">
          <div className="bw-live-footer-stat">
            <span className="bw-live-footer-stat-label">Respondidas</span>
            <span className="bw-live-footer-stat-value">{answeredCount}/{totalSteps}</span>
          </div>
          <div className="bw-live-footer-stat">
            <span className="bw-live-footer-stat-label">Status</span>
            <span className="bw-live-footer-stat-value">{showSummary ? 'Pronto' : 'Em curso'}</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
