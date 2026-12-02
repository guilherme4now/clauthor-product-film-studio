
import { useCallback, useEffect, useState } from 'react';
import {
  Mail, Plus, Send, Power, Edit3, Trash2, X, Check, LoaderCircle,
  Users, Clock, AlertCircle, BarChart3, FileText, Copy,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { computeCampaignSegmentCounts } from '@/lib/admin/admin-metrics';

type MessageTemplate = {
  id: string;
  name: string;
  type: string;
  subject: string;
  body: string;
  variables: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type Campaign = {
  id: string;
  name: string;
  template_id: string | null;
  custom_subject: string | null;
  custom_body: string | null;
  type: string;
  segment_filter: Record<string, string> | null;
  trigger_type: string | null;
  trigger_value: string | null;
  status: string;
  scheduled_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  total_sent: number;
  total_delivered: number;
  total_failed: number;
  total_opened: number;
  total_responded: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type Automation = {
  id: string;
  name: string;
  description: string | null;
  trigger_type: string;
  trigger_config: Record<string, unknown> | null;
  conditions: Record<string, unknown> | null;
  action_type: string;
  action_config: Record<string, unknown> | null;
  is_active: boolean;
  requires_approval: boolean;
  max_frequency_hours: number;
  total_executions: number;
  total_successes: number;
  total_failures: number;
  last_executed_at: string | null;
  created_at: string;
  updated_at: string;
};

type AdminRow = {
  id: string;
  full_name: string;
  company_name: string;
  plan: string;
  subscription_status: string;
  created_at: string;
  tokens_used: number;
};

const TYPE_LABELS: Record<string, string> = {
  welcome: 'Boas-vindas',
  renewal_reminder: 'Lembrete de vencimento',
  reactivation: 'Reativação',
  upgrade: 'Oferta de upgrade',
  payment_recovery: 'Recuperação de pagamento',
  satisfaction_survey: 'Pesquisa de satisfação',
  custom: 'Personalizado',
};

const TRIGGER_LABELS: Record<string, string> = {
  manual: 'Manual',
  subscription_near_expiry: 'Assinatura próxima do vencimento',
  subscription_expired: 'Assinatura vencida',
  payment_failed: 'Pagamento recusado',
  user_inactive: 'Usuário inativo',
  user_canceled: 'Usuário cancelou',
  low_engagement: 'Baixo engajamento',
};

const SEGMENT_LABELS: Record<string, string> = {
  all: 'Todos os usuários',
  active: 'Assinaturas ativas',
  past_due: 'Pagamento atrasado',
  canceled: 'Cancelados',
  trial: 'Em trial',
  essential: 'Plano Essencial',
  scale: 'Plano Escala',
  enterprise: 'Plano Enterprise',
};

const AVAILABLE_VARIABLES = [
  '{{nome_usuario}}', '{{nome_plano}}', '{{data_vencimento}}',
  '{{valor_plano}}', '{{link_renovacao}}', '{{desconto_disponivel}}',
  '{{dias_restantes}}', '{{email_usuario}}',
];

export function CommunicationCenter({ adminRows }: { adminRows: AdminRow[] }) {
  const [subTab, setSubTab] = useState<'templates' | 'campaigns' | 'automations' | 'history'>('templates');
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingTemplate, setEditingTemplate] = useState<MessageTemplate | null>(null);
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [showCampaignForm, setShowCampaignForm] = useState(false);
  const [showAutomationForm, setShowAutomationForm] = useState(false);
  const [actingId, setActingId] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    const [
      { data: tplData, error: tplErr },
      { data: campData, error: campErr },
      { data: autoData, error: autoErr },
    ] = await Promise.all([
      supabase.from('message_templates').select('*').order('created_at', { ascending: true }),
      supabase.from('campaigns').select('*').order('created_at', { ascending: false }),
      supabase.from('automations').select('*').order('created_at', { ascending: false }),
    ]);
    if (tplErr || campErr || autoErr) {
      setError('Não foi possível carregar todos os dados de comunicação.');
    }
    if (tplData) setTemplates(tplData as MessageTemplate[]);
    if (campData) setCampaigns(campData as Campaign[]);
    if (autoData) setAutomations(autoData as Automation[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const saveTemplate = async (tpl: Partial<MessageTemplate>) => {
    setActingId('tpl-save');
    setError('');
    const payload = {
      name: tpl.name,
      type: tpl.type ?? 'custom',
      subject: tpl.subject,
      body: tpl.body,
      variables: tpl.variables ?? [],
      is_active: tpl.is_active ?? true,
    };
    let result;
    if (tpl.id) {
      result = await supabase.from('message_templates').update(payload).eq('id', tpl.id);
    } else {
      result = await supabase.from('message_templates').insert({ ...payload, name: payload.name ?? '' });
    }
    setActingId('');
    if (result.error) { setError('Não foi possível salvar o modelo.'); return; }
    setShowTemplateForm(false);
    setEditingTemplate(null);
    void load(true);
  };

  const toggleTemplate = async (id: string, active: boolean) => {
    setError('');
    const { error: updErr } = await supabase.from('message_templates').update({ is_active: active }).eq('id', id);
    if (updErr) { setError('Não foi possível alterar o modelo.'); return; }
    void load(true);
  };

  const deleteTemplate = async (id: string) => {
    setError('');
    const { error: delErr } = await supabase.from('message_templates').delete().eq('id', id);
    if (delErr) { setError('Não foi possível excluir o modelo.'); return; }
    void load(true);
  };

  const createCampaign = async (camp: {
    name: string; template_id: string | null; type: string;
    segment_filter: string; trigger_type: string; trigger_value: string;
    custom_subject?: string; custom_body?: string;
  }) => {
    setActingId('camp-save');
    setError('');
    const segmentFilter: Record<string, string> = { segment: camp.segment_filter };
    const payload = {
      name: camp.name,
      template_id: camp.template_id || null,
      custom_subject: camp.custom_subject?.trim() || null,
      custom_body: camp.custom_body?.trim() || null,
      type: camp.type,
      segment_filter: segmentFilter,
      trigger_type: camp.trigger_type || 'manual',
      trigger_value: camp.trigger_value || null,
      status: 'draft',
    };
    const { error: insErr } = await supabase.from('campaigns').insert(payload);
    setActingId('');
    if (insErr) { setError('Não foi possível criar a campanha.'); return; }
    setShowCampaignForm(false);
    void load(true);
  };

  const deleteCampaign = async (id: string) => {
    setActingId(`camp-del:${id}`);
    setError('');
    const { error: delErr } = await supabase.from('campaigns').delete().eq('id', id);
    setActingId('');
    if (delErr) { setError('Não foi possível excluir a campanha.'); return; }
    void load(true);
  };

  const toggleAutomation = async (id: string, active: boolean) => {
    setError('');
    const { error: updErr } = await supabase.from('automations').update({ is_active: active }).eq('id', id);
    if (updErr) { setError('Não foi possível alterar a automação.'); return; }
    void load(true);
  };

  const deleteAutomation = async (id: string) => {
    setError('');
    const { error: delErr } = await supabase.from('automations').delete().eq('id', id);
    if (delErr) { setError('Não foi possível excluir a automação.'); return; }
    void load(true);
  };

  const createAutomation = async (auto: {
    name: string; description: string; trigger_type: string;
    action_type: string; requires_approval: boolean; max_frequency_hours: number;
  }) => {
    setActingId('auto-save');
    setError('');
    const payload = {
      name: auto.name,
      description: auto.description,
      trigger_type: auto.trigger_type,
      trigger_config: {},
      conditions: {},
      action_type: auto.action_type,
      action_config: {},
      is_active: true,
      requires_approval: auto.requires_approval,
      max_frequency_hours: Math.max(1, auto.max_frequency_hours),
    };
    const { error: insErr } = await supabase.from('automations').insert(payload);
    setActingId('');
    if (insErr) { setError('Não foi possível criar a automação.'); return; }
    setShowAutomationForm(false);
    void load(true);
  };

  const subTabs = [
    { key: 'templates' as const, label: 'Modelos', icon: FileText },
    { key: 'campaigns' as const, label: 'Campanhas', icon: Send },
    { key: 'automations' as const, label: 'Automações', icon: Clock },
    { key: 'history' as const, label: 'Histórico', icon: BarChart3 },
  ];

  if (loading) return (
    <div className="ds-empty" style={{ minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <LoaderCircle size={20} className="ds-spinner" />
      <p>Carregando comunicação</p>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '10px 14px', borderRadius: 8,
          background: 'hsl(var(--scheme-destructive) / 0.08)',
          border: '1px solid hsl(var(--scheme-destructive) / 0.2)',
          color: 'hsl(var(--scheme-destructive))', fontSize: 13,
        }}>
          <span>{error}</span>
          <button onClick={() => setError('')}><X size={14} /></button>
        </div>
      )}

      {/* Email config warning */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '12px 16px', borderRadius: 10,
        background: 'hsl(43 96% 56% / 0.06)',
        border: '1px solid hsl(43 96% 56% / 0.2)',
        fontSize: 13, color: 'hsl(43 96% 56%)',
      }}>
        <AlertCircle size={16} />
        <span>O envio de e-mails exige configuração do provedor. Configure na aba APIs &gt; E-mail/SMTP. Campanhas ficam como rascunho até a integração estar ativa.</span>
      </div>

      {/* Sub-tabs */}
      <div className="ds-tabs" style={{ marginBottom: 4 }}>
        {subTabs.map((st) => {
          const Icon = st.icon;
          return (
            <button key={st.key} className={`ds-tab ${subTab === st.key ? 'is-active' : ''}`} onClick={() => setSubTab(st.key)}>
              <Icon size={14} /> {st.label}
            </button>
          );
        })}
      </div>

      {/* ── Templates ── */}
      {subTab === 'templates' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))' }}>
              Modelos de mensagem com variáveis dinâmicas. {templates.length} modelos.
            </p>
            <button className="ds-btn ds-btn-primary ds-btn-sm" onClick={() => { setEditingTemplate(null); setShowTemplateForm(true); }}>
              <Plus size={14} /> Novo modelo
            </button>
          </div>
          <div className="ds-grid-2" style={{ gap: 14 }}>
            {templates.map((tpl) => (
              <div key={tpl.id} className="ds-card ds-card-pad-lg" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <strong style={{ fontSize: 14 }}>{tpl.name}</strong>
                    <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))', marginTop: 2 }}>{TYPE_LABELS[tpl.type] ?? tpl.type}</div>
                  </div>
                  <span className={`ds-badge ${tpl.is_active ? 'ds-badge-success' : ''}`}>{tpl.is_active ? 'Ativo' : 'Inativo'}</span>
                </div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{tpl.subject}</div>
                <p style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))', lineHeight: 1.5, display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden' }}>
                  {tpl.body}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {tpl.variables.map((v) => (
                    <code key={v} style={{ fontSize: 10, background: 'hsl(var(--scheme-muted))', padding: '2px 6px', borderRadius: 4 }}>{v}</code>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                  <button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => { setEditingTemplate(tpl); setShowTemplateForm(true); }}>
                    <Edit3 size={12} /> Editar
                  </button>
                  <button className={`ds-btn ds-btn-sm ${tpl.is_active ? 'ds-btn-ghost' : 'ds-btn-secondary'}`} onClick={() => toggleTemplate(tpl.id, !tpl.is_active)}>
                    <Power size={12} /> {tpl.is_active ? 'Desativar' : 'Ativar'}
                  </button>
                  <button className="ds-btn ds-btn-ghost ds-btn-sm" style={{ color: 'hsl(var(--scheme-destructive))' }} onClick={() => deleteTemplate(tpl.id)}>
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
            {templates.length === 0 && (
              <div className="ds-card ds-empty" style={{ gridColumn: '1 / -1' }}>
                <Mail size={32} />
                <p>Nenhum modelo criado ainda.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Campaigns ── */}
      {subTab === 'campaigns' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))' }}>
              Campanhas de e-mail com segmentação. {campaigns.length} campanhas.
            </p>
            <button className="ds-btn ds-btn-primary ds-btn-sm" onClick={() => setShowCampaignForm(true)}>
              <Plus size={14} /> Nova campanha
            </button>
          </div>
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead><tr><th>Campanha</th><th>Tipo</th><th>Segmento</th><th>Status</th><th>Resultados</th><th>Ação</th></tr></thead>
              <tbody>
                {campaigns.map((camp) => {
                  const segment = camp.segment_filter?.segment ?? 'all';
                  return (
                    <tr key={camp.id}>
                      <td><strong>{camp.name}</strong><small>{new Date(camp.created_at).toLocaleDateString('pt-BR')}</small></td>
                      <td><span className="ds-badge">{TYPE_LABELS[camp.type] ?? camp.type}</span></td>
                      <td>{SEGMENT_LABELS[segment] ?? segment}</td>
                      <td><span className={`ds-badge ${camp.status === 'completed' ? 'ds-badge-success' : camp.status === 'sending' ? 'ds-badge-info' : camp.status === 'failed' ? 'ds-badge-danger' : ''}`}>{camp.status === 'draft' ? 'Rascunho' : camp.status === 'sending' ? 'Enviando' : camp.status === 'completed' ? 'Concluída' : camp.status === 'failed' ? 'Falhou' : camp.status}</span></td>
                      <td>
                        {camp.total_sent > 0 ? (
                          <small>{camp.total_sent} enviados · {camp.total_delivered} entregues · {camp.total_opened} abertos</small>
                        ) : <small style={{ color: 'hsl(var(--scheme-muted-foreground))' }}>—</small>}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          {camp.status === 'draft' && (
                            <span className="ds-badge" title="Configure um provedor de disparo de e-mail no backend para enviar automaticamente">
                              Aguardando SMTP
                            </span>
                          )}
                          <button
                            type="button"
                            className="ds-btn ds-btn-ghost ds-btn-sm"
                            style={{ color: 'hsl(var(--scheme-destructive))' }}
                            disabled={actingId === `camp-del:${camp.id}`}
                            onClick={() => void deleteCampaign(camp.id)}
                            aria-label="Excluir campanha"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {campaigns.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhuma campanha criada.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Automations ── */}
      {subTab === 'automations' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))' }}>
              Regras de automação com gatilhos e condições. {automations.length} automações.
            </p>
            <button className="ds-btn ds-btn-primary ds-btn-sm" onClick={() => setShowAutomationForm(true)}>
              <Plus size={14} /> Nova automação
            </button>
          </div>
          <div className="ds-grid-2" style={{ gap: 14 }}>
            {automations.map((auto) => (
              <div key={auto.id} className="ds-card ds-card-pad-lg" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <strong style={{ fontSize: 14 }}>{auto.name}</strong>
                    {auto.description && <p style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))', marginTop: 4, lineHeight: 1.5 }}>{auto.description}</p>}
                  </div>
                  <span className={`ds-badge ${auto.is_active ? 'ds-badge-success' : ''}`}>{auto.is_active ? 'Ativa' : 'Inativa'}</span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 11 }}>
                  <span className="ds-badge">Gatilho: {TRIGGER_LABELS[auto.trigger_type] ?? auto.trigger_type}</span>
                  <span className="ds-badge">Ação: {auto.action_type}</span>
                  {auto.requires_approval && <span className="ds-badge ds-badge-warning">Requer aprovação</span>}
                  <span className="ds-badge">A cada {auto.max_frequency_hours}h</span>
                </div>
                {auto.total_executions > 0 && (
                  <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>
                    {auto.total_executions} execuções · {auto.total_successes} sucessos · {auto.total_failures} falhas
                    {auto.last_executed_at && ` · última: ${new Date(auto.last_executed_at).toLocaleString('pt-BR')}`}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                  <button className={`ds-btn ds-btn-sm ${auto.is_active ? 'ds-btn-ghost' : 'ds-btn-secondary'}`} onClick={() => void toggleAutomation(auto.id, !auto.is_active)}>
                    <Power size={12} /> {auto.is_active ? 'Desativar' : 'Ativar'}
                  </button>
                  <button
                    type="button"
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    style={{ color: 'hsl(var(--scheme-destructive))' }}
                    onClick={() => void deleteAutomation(auto.id)}
                    aria-label="Excluir automação"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
            {automations.length === 0 && (
              <div className="ds-card ds-empty" style={{ gridColumn: '1 / -1' }}>
                <Clock size={32} />
                <p>Nenhuma automação configurada.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── History ── */}
      {subTab === 'history' && (() => {
        const executedCampaigns = campaigns.filter((c) => c.status !== 'draft' || c.total_sent > 0);
        const executedAutomations = automations.filter((a) => a.total_executions > 0);
        const hasHistory = executedCampaigns.length > 0 || executedAutomations.length > 0;
        if (!hasHistory) {
          return (
            <div className="ds-card ds-card-pad-lg">
              <BarChart3 size={28} style={{ color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 8 }} />
              <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Histórico de envios</p>
              <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))' }}>
                Nenhum envio ou automação foi executado ainda. Quando o disparador de e-mails estiver ativo e campanhas rodarem, os resultados aparecerão aqui.
              </p>
            </div>
          );
        }
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {executedCampaigns.length > 0 && (
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead>
                    <tr><th>Campanha</th><th>Status</th><th>Enviados</th><th>Entregues</th><th>Abertos</th><th>Falhas</th><th>Iniciada em</th></tr>
                  </thead>
                  <tbody>
                    {executedCampaigns.map((c) => (
                      <tr key={c.id}>
                        <td><strong>{c.name}</strong></td>
                        <td><span className="ds-badge">{c.status}</span></td>
                        <td>{c.total_sent}</td>
                        <td>{c.total_delivered}</td>
                        <td>{c.total_opened}</td>
                        <td>{c.total_failed}</td>
                        <td><small>{c.started_at ? new Date(c.started_at).toLocaleString('pt-BR') : '—'}</small></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {executedAutomations.length > 0 && (
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead>
                    <tr><th>Automação</th><th>Execuções</th><th>Sucessos</th><th>Falhas</th><th>Última execução</th></tr>
                  </thead>
                  <tbody>
                    {executedAutomations.map((a) => (
                      <tr key={a.id}>
                        <td><strong>{a.name}</strong></td>
                        <td>{a.total_executions}</td>
                        <td>{a.total_successes}</td>
                        <td>{a.total_failures}</td>
                        <td><small>{a.last_executed_at ? new Date(a.last_executed_at).toLocaleString('pt-BR') : '—'}</small></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* ── Template Form Modal ── */}
      {showTemplateForm && (
        <TemplateFormModal
          template={editingTemplate}
          onSave={saveTemplate}
          onCancel={() => { setShowTemplateForm(false); setEditingTemplate(null); }}
          saving={actingId === 'tpl-save'}
        />
      )}

      {/* ── Campaign Form Modal ── */}
      {showCampaignForm && (
        <CampaignFormModal
          templates={templates}
          adminRows={adminRows}
          onSave={createCampaign}
          onCancel={() => setShowCampaignForm(false)}
          saving={actingId === 'camp-save'}
        />
      )}

      {/* ── Automation Form Modal ── */}
      {showAutomationForm && (
        <AutomationFormModal
          onSave={createAutomation}
          onCancel={() => setShowAutomationForm(false)}
          saving={actingId === 'auto-save'}
        />
      )}
    </div>
  );
}

function TemplateFormModal({
  template, onSave, onCancel, saving,
}: {
  template: MessageTemplate | null;
  onSave: (tpl: Partial<MessageTemplate>) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [name, setName] = useState(template?.name ?? '');
  const [type, setType] = useState(template?.type ?? 'custom');
  const [subject, setSubject] = useState(template?.subject ?? '');
  const [body, setBody] = useState(template?.body ?? '');

  const insertVariable = (v: string) => {
    setBody((b) => `${b}${v}`);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'hsl(0 0% 0% / 0.6)', backdropFilter: 'blur(8px)' }} onClick={onCancel}>
      <div style={{ width: '100%', maxWidth: 580, maxHeight: '90vh', overflowY: 'auto', background: 'hsl(var(--scheme-card))', border: '1px solid hsl(var(--scheme-border))', borderRadius: 16, padding: 28 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h2 style={{ fontSize: 18, fontWeight: 700 }}>{template ? 'Editar modelo' : 'Novo modelo'}</h2>
          <button className="app-header-icon-btn" onClick={onCancel}><X size={18} /></button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Nome do modelo</label>
            <input className="ds-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Lembrete de vencimento" />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Tipo</label>
            <select className="ds-select" value={type} onChange={(e) => setType(e.target.value)}>
              {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Assunto</label>
            <input className="ds-input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ex.: Sua assinatura vence em {{dias_restantes}} dias" />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Corpo da mensagem</label>
            <textarea className="ds-textarea" value={body} onChange={(e) => setBody(e.target.value)} rows={6} placeholder="Escreva a mensagem. Use variáveis como {{nome_usuario}}..." />
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 6, display: 'block' }}>Variáveis disponíveis (clique para inserir)</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {AVAILABLE_VARIABLES.map((v) => (
                <button key={v} type="button" className="ds-btn ds-btn-ghost ds-btn-sm" style={{ fontSize: 10, padding: '4px 8px' }} onClick={() => insertVariable(v)}>
                  <Copy size={10} /> {v}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button className="ds-btn ds-btn-primary" disabled={saving || !name.trim() || !subject.trim()} onClick={() => onSave({ id: template?.id, name, type, subject, body, variables: AVAILABLE_VARIABLES.filter((v) => body.includes(v) || subject.includes(v)) })}>
              {saving ? <LoaderCircle size={14} className="ds-spinner" /> : <Check size={14} />} Salvar
            </button>
            <button className="ds-btn ds-btn-ghost" onClick={onCancel}>Cancelar</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CampaignFormModal({
  templates, adminRows, onSave, onCancel, saving,
}: {
  templates: MessageTemplate[];
  adminRows: AdminRow[];
  onSave: (camp: {
    name: string; template_id: string | null; type: string;
    segment_filter: string; trigger_type: string; trigger_value: string;
    custom_subject?: string; custom_body?: string;
  }) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [name, setName] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [customSubject, setCustomSubject] = useState('');
  const [customBody, setCustomBody] = useState('');
  const [type, setType] = useState('custom');
  const [segment, setSegment] = useState('all');
  const [triggerType, setTriggerType] = useState('manual');
  const [triggerValue, setTriggerValue] = useState('');

  const segmentCounts = computeCampaignSegmentCounts(adminRows);
  const needsCustomContent = !templateId;
  const canSubmit = !saving && Boolean(name.trim()) && (!needsCustomContent || (Boolean(customSubject.trim()) && Boolean(customBody.trim())));

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'hsl(0 0% 0% / 0.6)', backdropFilter: 'blur(8px)' }} onClick={onCancel}>
      <div style={{ width: '100%', maxWidth: 520, maxHeight: '90vh', overflowY: 'auto', background: 'hsl(var(--scheme-card))', border: '1px solid hsl(var(--scheme-border))', borderRadius: 16, padding: 28 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h2 style={{ fontSize: 18, fontWeight: 700 }}>Nova campanha</h2>
          <button className="app-header-icon-btn" onClick={onCancel}><X size={18} /></button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Nome da campanha</label>
            <input className="ds-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Reativação de clientes inativos" />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Modelo de mensagem</label>
            <select className="ds-select" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
              <option value="">Sem modelo (personalizado)</option>
              {templates.filter((t) => t.is_active).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          {needsCustomContent && (
            <>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Assunto personalizado</label>
                <input className="ds-input" value={customSubject} onChange={(e) => setCustomSubject(e.target.value)} placeholder="Ex.: Novidade na sua conta Clauthor" />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Mensagem personalizada</label>
                <textarea className="ds-textarea" value={customBody} onChange={(e) => setCustomBody(e.target.value)} rows={4} placeholder="Escreva o conteúdo do e-mail..." />
              </div>
            </>
          )}
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Tipo</label>
            <select className="ds-select" value={type} onChange={(e) => setType(e.target.value)}>
              {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Segmento de usuários</label>
            <select className="ds-select" value={segment} onChange={(e) => setSegment(e.target.value)}>
              {Object.entries(SEGMENT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v} ({segmentCounts[k] ?? 0})</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Gatilho</label>
            <select className="ds-select" value={triggerType} onChange={(e) => setTriggerType(e.target.value)}>
              {Object.entries(TRIGGER_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {triggerType !== 'manual' && (
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Valor do gatilho (ex.: dias para vencimento)</label>
              <input className="ds-input" value={triggerValue} onChange={(e) => setTriggerValue(e.target.value)} placeholder="Ex.: 7" />
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 8, background: 'hsl(var(--scheme-muted) / 0.4)' }}>
            <Users size={14} style={{ color: 'hsl(var(--scheme-muted-foreground))' }} />
            <span style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>
              Esta campanha atingirá aproximadamente <strong>{segmentCounts[segment] ?? 0}</strong> usuários.
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button
              className="ds-btn ds-btn-primary"
              disabled={!canSubmit}
              onClick={() => onSave({
                name,
                template_id: templateId || null,
                type,
                segment_filter: segment,
                trigger_type: triggerType,
                trigger_value: triggerValue,
                ...(needsCustomContent ? { custom_subject: customSubject, custom_body: customBody } : {}),
              })}
            >
              {saving ? <LoaderCircle size={14} className="ds-spinner" /> : <Check size={14} />} Criar campanha
            </button>
            <button className="ds-btn ds-btn-ghost" onClick={onCancel}>Cancelar</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AutomationFormModal({
  onSave, onCancel, saving,
}: {
  onSave: (auto: { name: string; description: string; trigger_type: string; action_type: string; requires_approval: boolean; max_frequency_hours: number }) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggerType, setTriggerType] = useState('subscription_near_expiry');
  const [actionType, setActionType] = useState('send_email');
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [maxFreq, setMaxFreq] = useState(24);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'hsl(0 0% 0% / 0.6)', backdropFilter: 'blur(8px)' }} onClick={onCancel}>
      <div style={{ width: '100%', maxWidth: 520, maxHeight: '90vh', overflowY: 'auto', background: 'hsl(var(--scheme-card))', border: '1px solid hsl(var(--scheme-border))', borderRadius: 16, padding: 28 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h2 style={{ fontSize: 18, fontWeight: 700 }}>Nova automação</h2>
          <button className="app-header-icon-btn" onClick={onCancel}><X size={18} /></button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Nome</label>
            <input className="ds-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Lembrete de vencimento 7 dias antes" />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Descrição</label>
            <textarea className="ds-textarea" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Descreva o que esta automação faz..." />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Gatilho</label>
            <select className="ds-select" value={triggerType} onChange={(e) => setTriggerType(e.target.value)}>
              {Object.entries(TRIGGER_LABELS).filter(([k]) => k !== 'manual').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Ação</label>
            <select className="ds-select" value={actionType} onChange={(e) => setActionType(e.target.value)}>
              <option value="send_email">Enviar e-mail</option>
              <option value="create_campaign">Criar campanha</option>
              <option value="notify_admin">Notificar administrador</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Frequência máxima (horas entre execuções por usuário)</label>
            <input className="ds-input" type="number" value={maxFreq} onChange={(e) => setMaxFreq(Number(e.target.value))} min={1} />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input type="checkbox" checked={requiresApproval} onChange={(e) => setRequiresApproval(e.target.checked)} />
            Requer aprovação humana antes de executar
          </label>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button className="ds-btn ds-btn-primary" disabled={saving || !name.trim()} onClick={() => onSave({ name, description, trigger_type: triggerType, action_type: actionType, requires_approval: requiresApproval, max_frequency_hours: maxFreq })}>
              {saving ? <LoaderCircle size={14} className="ds-spinner" /> : <Check size={14} />} Criar automação
            </button>
            <button className="ds-btn ds-btn-ghost" onClick={onCancel}>Cancelar</button>
          </div>
        </div>
      </div>
    </div>
  );
}
