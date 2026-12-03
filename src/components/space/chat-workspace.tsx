
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  Paperclip,
  X,
  FileText,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
  PanelLeftClose,
  PanelLeftOpen,
  ListChecks,
} from 'lucide-react';
import { AgentGlyph } from '@/components/landing/agent-glyph';
import { agents, workflowFlow } from '@/lib/orchestration-data';
import { supabase } from '@/lib/supabase';
import type { TeamTemplate } from '@/lib/product-squads-data';

type Attachment = {
  name: string;
  path: string;
  size: number;
};

type RosterAgent = {
  name: string;
  role: string;
  color: string;
};

type LiveTask = {
  agent_name: string;
  status: string;
  description: string;
  output_data: string | null;
};

type Props = {
  title: string;
  description: string;
  onBack: () => void;
  footer: ReactNode;
  children: ReactNode;
  team?: TeamTemplate;
  liveTasks?: LiveTask[];
  isExecuting?: boolean;
  rightPanel?: ReactNode | ((closeDrawer: () => void) => ReactNode);
  showAttachmentBar?: boolean;
  scrollToTopKey?: string | number | boolean;
};

const ACCEPTED_DOC_TYPES = [
  'image/png', 'image/jpeg', 'image/webp',
  'application/pdf', 'text/plain', 'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];
const MAX_FILE_SIZE = 10 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusLabel(status: string): string {
  if (status === 'running' || status === 'working') return 'Ativo';
  if (status === 'completed') return 'Feito';
  if (status === 'failed') return 'Erro';
  if (status === 'pending' || status === 'queued') return 'Na fila';
  return 'Pronto';
}

function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function matchLiveTask(
  tasks: LiveTask[] | undefined,
  agent: RosterAgent,
  index: number,
  totalAgents: number,
): LiveTask | undefined {
  if (!tasks || tasks.length === 0) return undefined;
  const exact = tasks.find((t) => t.agent_name === agent.name);
  if (exact) return exact;
  const normName = normalizeName(agent.name);
  const normRole = normalizeName(agent.role);
  const fuzzy = tasks.find((t) => {
    const tName = normalizeName(t.agent_name || '');
    return (
      tName === normName ||
      (normName.length >= 4 && (tName.includes(normName) || normName.includes(tName))) ||
      (normRole.length >= 4 && tName.includes(normRole))
    );
  });
  if (fuzzy) return fuzzy;
  if (tasks.length === totalAgents && tasks[index]) return tasks[index];
  return undefined;
}

function cleanSnippet(raw: string | null | undefined, maxLen = 72): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || /^execute sua fun[cç][aã]o como\b/i.test(trimmed)) return '';
  const plain = trimmed
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > maxLen ? `${plain.slice(0, maxLen).trimEnd()}…` : plain;
}

export function ChatWorkspace({
  title,
  description,
  onBack,
  footer,
  children,
  team,
  liveTasks,
  isExecuting,
  rightPanel,
  showAttachmentBar = false,
  scrollToTopKey,
}: Props) {
  const roster = workflowFlow.map((id) => agents[id]);
  const threadRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [rosterCollapsed, setRosterCollapsed] = useState(false);
  const [mobileRosterOpen, setMobileRosterOpen] = useState(false);
  const [liveDrawerOpen, setLiveDrawerOpen] = useState(false);

  useEffect(() => {
    if (!scrollToTopKey) return;
    const el = threadRef.current;
    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
  }, [scrollToTopKey]);

  const rosterAgents: RosterAgent[] = team?.agents?.length
    ? team.agents.map((a) => ({ name: a.name, role: a.role, color: team.accent }))
    : roster.map((a) => ({ name: a.name, role: a.role, color: a.color }));

  const handleFileUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!ACCEPTED_DOC_TYPES.includes(file.type)) {
      setUploadError('Tipo de arquivo não suportado. Use PDF, Word, Excel, imagem ou texto.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setUploadError('O arquivo deve ter no máximo 10MB.');
      return;
    }
    setUploading(true);
    setUploadError('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) throw new Error('Faça login para anexar arquivos.');
      const userId = sessionData.session.user.id;
      const ext = (file.name.split('.').pop() || 'file').toLowerCase().replace(/[^a-z0-9]/g, '') || 'file';
      const path = `${userId}/chat/${Date.now()}-${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from('squad-attachments').upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error('Não foi possível enviar o arquivo. Tente novamente.');
      setAttachments((prev) => [...prev, { name: file.name, path, size: file.size }]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro ao enviar arquivo.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, []);

  const removeAttachment = useCallback(async (attachment: Attachment) => {
    await supabase.storage.from('squad-attachments').remove([attachment.path]);
    setAttachments((prev) => prev.filter((a) => a.path !== attachment.path));
  }, []);

  const completedTasksCount = liveTasks?.filter((t) => t.status === 'completed').length ?? 0;

  return (
    <div
      className={`bw bw-3col ${rosterCollapsed ? 'is-roster-collapsed' : ''} ${mobileRosterOpen ? 'is-mobile-roster-open' : ''} ${liveDrawerOpen ? 'is-live-drawer-open' : ''}`}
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
          <div className="bw-roster-header-actions">
            <span className="bw-roster-count">{rosterAgents.length}</span>
            <button
              type="button"
              className="bw-roster-close-mobile"
              aria-label="Fechar barra lateral"
              onClick={() => setMobileRosterOpen(false)}
            >
              <X size={14} />
            </button>
          </div>
        </div>
        <div className="bw-roster-list">
          {rosterAgents.map((agent, index) => {
            const task = matchLiveTask(liveTasks, agent, index, rosterAgents.length);
            const taskStatus = task?.status ?? (isExecuting ? 'pending' : 'idle');
            const taskSnippet = cleanSnippet(task?.description, 60);
            return (
              <div key={agent.name} className={`bw-agent bw-agent-${taskStatus}`}>
                <div className="bw-agent-glyph">
                  {(taskStatus === 'working' || taskStatus === 'running') ? (
                    <LoaderCircle size={16} className="bw-spinner" />
                  ) : taskStatus === 'completed' ? (
                    <CheckCircle2 size={16} />
                  ) : taskStatus === 'failed' ? (
                    <AlertCircle size={16} />
                  ) : (
                    <AgentGlyph color={agent.color} size="sm" />
                  )}
                </div>
                <div className="bw-agent-info">
                  <strong>{agent.name}</strong>
                  <small>{agent.role}</small>
                  {taskSnippet && <p className="bw-agent-task">{taskSnippet}</p>}
                </div>
                <span className={`bw-agent-status bw-agent-status-${taskStatus}`}>
                  {statusLabel(taskStatus)}
                </span>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Center column: Chat / Result */}
      <section className="bw-chat">
        <header className="bw-head">
          <div className="bw-head-actions">
            <button
              type="button"
              className="bw-roster-toggle is-desktop"
              aria-label={rosterCollapsed ? 'Expandir barra de agentes' : 'Recolher barra de agentes'}
              onClick={() => setRosterCollapsed((v) => !v)}
              title={rosterCollapsed ? 'Mostrar agentes' : 'Recolher agentes'}
            >
              {rosterCollapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
            </button>
            <button
              type="button"
              className="bw-roster-toggle is-mobile"
              aria-label="Abrir agentes"
              onClick={() => setMobileRosterOpen((v) => !v)}
            >
              <PanelLeftOpen size={14} />
            </button>
            <button type="button" className="bw-back" onClick={onBack}>
              <ArrowLeft size={14} /> <span>Voltar</span>
            </button>
          </div>
          <div className="bw-head-info">
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
          <div className="bw-head-right">
            {isExecuting && (
              <div className="bw-live-badge">
                <span className="bw-live-dot" /> Ao vivo
              </div>
            )}
            <button
              type="button"
              className="bw-live-drawer-btn"
              onClick={() => setLiveDrawerOpen((v) => !v)}
              aria-label="Abrir painel de execução"
              title="Ver agentes e atividade em tempo real"
            >
              <ListChecks size={14} />
              <span>Execução</span>
              {liveTasks && liveTasks.length > 0 && (
                <em>{completedTasksCount}/{liveTasks.length}</em>
              )}
            </button>
          </div>
        </header>

        <div className="bw-thread" ref={threadRef}>
          <div className="bw-thread-inner is-execution">
            {children}
          </div>
        </div>

        {/* Footer: clean action bar or optional attachment composer */}
        <div className="bw-composer-area">
          {showAttachmentBar ? (
            <>
              {attachments.length > 0 && (
                <div className="bw-attachments">
                  {attachments.map((att) => (
                    <div key={att.path} className="bw-attachment-chip">
                      <FileText size={13} />
                      <span className="bw-attachment-name">{att.name}</span>
                      <span className="bw-attachment-size">{formatBytes(att.size)}</span>
                      <button type="button" className="bw-attachment-remove" onClick={() => removeAttachment(att)}>
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {uploadError && <div className="bw-upload-error"><AlertCircle size={12} /> {uploadError}</div>}
              <div className="bw-composer-input">
                <label className="bw-attach-btn" title="Anexar arquivo">
                  {uploading ? <LoaderCircle size={15} className="bw-spinner" /> : <Paperclip size={15} />}
                  <input
                    ref={fileInputRef}
                    type="file"
                    hidden
                    accept={ACCEPTED_DOC_TYPES.join(',')}
                    onChange={(e) => handleFileUpload(e.target.files)}
                    disabled={uploading}
                  />
                </label>
                <div className="bw-composer-footer-content">{footer}</div>
              </div>
            </>
          ) : (
            <div className="bw-footer-bar">{footer}</div>
          )}
        </div>
      </section>

      {/* Right column: Embedded AgentLivePanel OR default Active Agents */}
      <aside className="bw-active" aria-label="Execução e agentes ativos">
        {rightPanel ? (
          typeof rightPanel === 'function' ? rightPanel(() => setLiveDrawerOpen(false)) : rightPanel
        ) : (
          <>
            <div className="bw-active-header">
              <p className="bw-roster-label">Ativos agora</p>
              <div className="bw-roster-header-actions">
                <span className={`bw-active-pulse ${isExecuting ? 'is-on' : ''}`} />
                <button
                  type="button"
                  className="bw-live-close-drawer"
                  aria-label="Fechar painel lateral"
                  onClick={() => setLiveDrawerOpen(false)}
                >
                  <X size={14} />
                </button>
              </div>
            </div>
            <div className="bw-active-body">
              {rosterAgents.map((agent, i) => {
                const task = matchLiveTask(liveTasks, agent, i, rosterAgents.length);
                const taskStatus = task?.status ?? (isExecuting ? 'pending' : 'idle');
                const isActive = taskStatus === 'working' || taskStatus === 'running';
                const isDone = taskStatus === 'completed';
                const isFailed = taskStatus === 'failed';
                const preview = cleanSnippet(task?.output_data, 120);
                return (
                  <div
                    key={agent.name}
                    className={`bw-active-card ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''} ${isFailed ? 'is-failed' : ''}`}
                    style={{ ['--agent-accent' as string]: agent.color }}
                  >
                    <div className="bw-active-card-head">
                      <span className="bw-active-card-idx">
                        {isDone ? <CheckCircle2 size={12} /> : isActive ? <LoaderCircle size={12} className="bw-spinner" /> : isFailed ? <AlertCircle size={12} /> : i + 1}
                      </span>
                      <div className="bw-active-card-meta">
                        <strong>{agent.name}</strong>
                        <span>{agent.role}</span>
                      </div>
                    </div>
                    {isActive && (
                      <div className="bw-active-working">
                        <div className="bw-active-dots"><span /><span /><span /></div>
                        <span>Processando…</span>
                      </div>
                    )}
                    {isDone && preview && <p className="bw-active-output">{preview}</p>}
                    {isFailed && task?.description && <p className="bw-active-error">{task.description}</p>}
                    {!isActive && !isDone && !isFailed && <p className="bw-active-idle">Aguardando</p>}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

