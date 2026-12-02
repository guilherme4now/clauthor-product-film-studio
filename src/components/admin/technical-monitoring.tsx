
import { invokeFunction } from '@/lib/backend/invoke';
import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, LoaderCircle, AlertTriangle, Activity, Server, Zap, RefreshCw, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type SystemEvent = {
  id: string;
  event_type: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
  source: string;
  source_detail: string | null;
  message: string;
  detail: string | null;
  user_id: string | null;
  resolved: boolean;
  resolved_by: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
  created_at: string;
};

const SEVERITY_CONFIG: Record<string, { label: string; color: string; bg: string; icon: typeof AlertCircle }> = {
  info: { label: 'Info', color: 'hsl(var(--scheme-chart-2))', bg: 'hsl(var(--scheme-chart-2) / 0.08)', icon: Activity },
  warning: { label: 'Aviso', color: 'hsl(43 96% 56%)', bg: 'hsl(43 96% 56% / 0.08)', icon: AlertTriangle },
  error: { label: 'Erro', color: 'hsl(var(--scheme-destructive))', bg: 'hsl(var(--scheme-destructive) / 0.08)', icon: AlertCircle },
  critical: { label: 'Crítico', color: 'hsl(var(--scheme-destructive))', bg: 'hsl(var(--scheme-destructive) / 0.12)', icon: AlertCircle },
};

const SOURCE_LABELS: Record<string, string> = {
  edge_function: 'Edge Function',
  database: 'Banco de dados',
  auth: 'Autenticação',
  integration: 'Integração',
  api: 'API externa',
  agent: 'Agente de IA',
  system: 'Sistema',
};

export function TechnicalMonitoring() {
  const [events, setEvents] = useState<SystemEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [resolvedFilter, setResolvedFilter] = useState<string>('unresolved');
  const [actingId, setActingId] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<SystemEvent | null>(null);
  const [healthChecks, setHealthChecks] = useState<Record<string, 'ok' | 'down' | 'checking'>>({
    database: 'checking',
    auth: 'checking',
    edge: 'checking',
    storage: 'checking',
  });
  const [healthCheckedAt, setHealthCheckedAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    setError('');
    let query = supabase.from('system_events').select('*').order('created_at', { ascending: false }).limit(100);
    if (severityFilter !== 'all') query = query.eq('severity', severityFilter);
    if (resolvedFilter === 'unresolved') query = query.eq('resolved', false);
    if (resolvedFilter === 'resolved') query = query.eq('resolved', true);
    const { data, error: queryErr } = await query;
    if (queryErr) {
      setError('Não foi possível carregar os eventos.');
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setEvents((data as SystemEvent[]) ?? []);
    setLoading(false);
    setRefreshing(false);
  }, [severityFilter, resolvedFilter]);

  useEffect(() => { load(); }, [load]);

  const checkHealth = useCallback(async () => {
    setHealthChecks({ database: 'checking', auth: 'checking', edge: 'checking', storage: 'checking' });
    try {
      const { data, error: healthError } = await invokeFunction('health-check', { body: {} });
      if (healthError || !data?.checks) throw healthError ?? new Error('Health check indisponível.');
      const checks = data.checks as Record<string, { status?: string }>;
      const toStatus = (key: string): 'ok' | 'down' => checks[key]?.status === 'ok' ? 'ok' : 'down';
      setHealthChecks({
        database: toStatus('database'),
        auth: toStatus('auth'),
        edge: toStatus('edge'),
        storage: toStatus('storage'),
      });
      setHealthCheckedAt(new Date().toLocaleTimeString('pt-BR'));
    } catch {
      setHealthChecks({ database: 'down', auth: 'down', edge: 'down', storage: 'down' });
      setHealthCheckedAt(new Date().toLocaleTimeString('pt-BR'));
    }
  }, []);

  useEffect(() => { void checkHealth(); }, [checkHealth]);

  const refreshAll = useCallback(() => {
    void Promise.all([load(), checkHealth()]);
  }, [load, checkHealth]);

  const resolveEvent = async (id: string, note: string) => {
    setActingId(id);
    setError('');
    const { data: resolved, error: updErr } = await supabase.rpc('resolve_system_event', {
      p_event_id: id,
      p_resolution_note: note,
    });
    setActingId('');
    if (updErr || resolved !== true) { setError('Não foi possível marcar o evento como resolvido.'); return; }
    setSelectedEvent(null);
    load();
  };

  const unresolvedCount = events.filter((e) => !e.resolved).length;
  const errorCount = events.filter((e) => e.severity === 'error' || e.severity === 'critical').length;
  const warningCount = events.filter((e) => e.severity === 'warning').length;

  if (loading) return (
    <div className="ds-empty" style={{ minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <LoaderCircle size={20} className="ds-spinner" />
      <p>Carregando monitoramento</p>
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

      {/* Summary stats */}
      <div className="ds-grid-4">
        <div className="ds-stat">
          <div className="ds-stat-header">
            <div><div className="ds-stat-label">Não resolvidos nesta página</div><div className="ds-stat-value">{unresolvedCount}</div></div>
            <div className="ds-stat-icon" style={{ background: 'hsl(var(--scheme-destructive) / 0.1)', color: 'hsl(var(--scheme-destructive))' }}><AlertCircle size={18} /></div>
          </div>
        </div>
        <div className="ds-stat">
          <div className="ds-stat-header">
            <div><div className="ds-stat-label">Erros visíveis</div><div className="ds-stat-value">{errorCount}</div></div>
            <div className="ds-stat-icon" style={{ background: 'hsl(var(--scheme-destructive) / 0.08)', color: 'hsl(var(--scheme-destructive))' }}><AlertTriangle size={18} /></div>
          </div>
        </div>
        <div className="ds-stat">
          <div className="ds-stat-header">
            <div><div className="ds-stat-label">Avisos visíveis</div><div className="ds-stat-value">{warningCount}</div></div>
            <div className="ds-stat-icon" style={{ background: 'hsl(43 96% 56% / 0.08)', color: 'hsl(43 96% 56%)' }}><AlertTriangle size={18} /></div>
          </div>
        </div>
        <div className="ds-stat">
          <div className="ds-stat-header">
            <div><div className="ds-stat-label">Eventos nesta página</div><div className="ds-stat-value">{events.length}</div></div>
            <div className="ds-stat-icon" style={{ background: 'hsl(var(--scheme-chart-2) / 0.1)', color: 'hsl(var(--scheme-chart-2))' }}><Activity size={18} /></div>
          </div>
        </div>
      </div>

      {/* API health check */}
      <div className="ds-card ds-card-pad-lg">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <Server size={16} style={{ color: 'hsl(var(--scheme-muted-foreground))' }} />
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>Saúde dos serviços</h3>
          {healthCheckedAt && <span style={{ marginLeft: 'auto', fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>Verificado às {healthCheckedAt}</span>}
        </div>
        <div className="ds-grid-2" style={{ gap: 10 }}>
          {[
            { key: 'database', label: 'Banco de dados (Supabase)' },
            { key: 'auth', label: 'Autenticação' },
            { key: 'edge', label: 'Backend / Funções' },
            { key: 'storage', label: 'Armazenamento' },
          ].map((svc) => {
            const status = healthChecks[svc.key];
            return (
              <div key={svc.key} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 8, background: 'hsl(var(--scheme-muted) / 0.3)' }}>
                {status === 'ok' ? (
                  <CheckCircle size={16} style={{ color: 'hsl(142 45% 45%)' }} />
                ) : status === 'checking' ? (
                  <LoaderCircle size={16} className="ds-spinner" style={{ color: 'hsl(var(--scheme-muted-foreground))' }} />
                ) : (
                  <AlertCircle size={16} style={{ color: 'hsl(var(--scheme-destructive))' }} />
                )}
                <span style={{ fontSize: 13, fontWeight: 500 }}>{svc.label}</span>
                <span className={`ds-badge ${status === 'ok' ? 'ds-badge-success' : status === 'down' ? 'ds-badge-danger' : ''}`} style={{ marginLeft: 'auto', fontSize: 10 }}>
                  {status === 'ok' ? 'Operacional' : status === 'checking' ? 'Verificando...' : 'Indisponível'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <select className="ds-select" style={{ width: 'auto' }} value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
          <option value="all">Todas as severidades</option>
          <option value="info">Info</option>
          <option value="warning">Avisos</option>
          <option value="error">Erros</option>
          <option value="critical">Críticos</option>
        </select>
        <select className="ds-select" style={{ width: 'auto' }} value={resolvedFilter} onChange={(e) => setResolvedFilter(e.target.value)}>
          <option value="all">Todos os status</option>
          <option value="unresolved">Não resolvidos</option>
          <option value="resolved">Resolvidos</option>
        </select>
          <button className="ds-btn ds-btn-ghost ds-btn-sm" disabled={refreshing} onClick={refreshAll}>
            <RefreshCw size={12} className={refreshing ? 'ds-spinner' : undefined} /> {refreshing ? 'Atualizando...' : 'Atualizar tudo'}
          </button>
      </div>

      {/* Events list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {events.map((evt) => {
          const cfg = SEVERITY_CONFIG[evt.severity] ?? SEVERITY_CONFIG.info;
          const Icon = cfg.icon;
          return (
            <div key={evt.id} className="ds-card ds-card-pad-lg" style={{ display: 'flex', alignItems: 'flex-start', gap: 12, cursor: 'pointer', opacity: evt.resolved ? 0.6 : 1 }} onClick={() => setSelectedEvent(evt)}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: cfg.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon size={16} style={{ color: cfg.color }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13 }}>{evt.message}</strong>
                  <span className="ds-badge" style={{ fontSize: 10, color: cfg.color, background: cfg.bg }}>{cfg.label}</span>
                  <span className="ds-badge" style={{ fontSize: 10 }}>{SOURCE_LABELS[evt.source] ?? evt.source}</span>
                  {evt.resolved && <span className="ds-badge ds-badge-success" style={{ fontSize: 10 }}>Resolvido</span>}
                </div>
                {evt.source_detail && <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))', marginTop: 4 }}>{evt.source_detail}</div>}
                <small style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))', display: 'block', marginTop: 4 }}>
                  {new Date(evt.created_at).toLocaleString('pt-BR')}
                </small>
              </div>
              {!evt.resolved && (
                <button className="ds-btn ds-btn-ghost ds-btn-sm" disabled={actingId === evt.id} onClick={(e) => { e.stopPropagation(); resolveEvent(evt.id, 'Resolvido pelo administrador'); }}>
                  {actingId === evt.id ? <LoaderCircle size={12} className="ds-spinner" /> : <CheckCircle size={12} />} Resolver
                </button>
              )}
            </div>
          );
        })}
        {events.length === 0 && (
          <div className="ds-card ds-empty">
            <Zap size={32} />
            <p>Nenhum evento técnico registrado.</p>
          </div>
        )}
      </div>

      {/* Event detail modal */}
      {selectedEvent && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'hsl(0 0% 0% / 0.6)', backdropFilter: 'blur(8px)' }} onClick={() => setSelectedEvent(null)}>
          <div style={{ width: '100%', maxWidth: 520, maxHeight: '90vh', overflowY: 'auto', background: 'hsl(var(--scheme-card))', border: '1px solid hsl(var(--scheme-border))', borderRadius: 16, padding: 28 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ fontSize: 18, fontWeight: 700 }}>Detalhes do evento</h2>
              <button className="app-header-icon-btn" onClick={() => setSelectedEvent(null)}><X size={18} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div><div className="ds-stat-label">Mensagem</div><div style={{ fontSize: 14, marginTop: 4 }}>{selectedEvent.message}</div></div>
              <div><div className="ds-stat-label">Severidade</div><div style={{ marginTop: 4 }}><span className="ds-badge" style={{ color: SEVERITY_CONFIG[selectedEvent.severity]?.color, background: SEVERITY_CONFIG[selectedEvent.severity]?.bg }}>{SEVERITY_CONFIG[selectedEvent.severity]?.label}</span></div></div>
              <div><div className="ds-stat-label">Fonte</div><div style={{ fontSize: 13, marginTop: 4 }}>{SOURCE_LABELS[selectedEvent.source] ?? selectedEvent.source} {selectedEvent.source_detail && `· ${selectedEvent.source_detail}`}</div></div>
              {selectedEvent.detail && <div><div className="ds-stat-label">Detalhe técnico</div><pre style={{ fontSize: 12, marginTop: 4, padding: 12, borderRadius: 8, background: 'hsl(var(--scheme-muted) / 0.4)', overflow: 'auto', whiteSpace: 'pre-wrap' }}>{selectedEvent.detail}</pre></div>}
              <div><div className="ds-stat-label">Data</div><div style={{ fontSize: 13, marginTop: 4 }}>{new Date(selectedEvent.created_at).toLocaleString('pt-BR')}</div></div>
              {selectedEvent.resolved && (
                <div style={{ padding: 12, borderRadius: 8, background: 'hsl(142 45% 45% / 0.06)', border: '1px solid hsl(142 45% 45% / 0.2)' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'hsl(142 45% 45%)' }}>RESOLVIDO</div>
                  <div style={{ fontSize: 12, marginTop: 4 }}>{selectedEvent.resolution_note ?? '—'}</div>
                  {selectedEvent.resolved_at && <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))', marginTop: 4 }}>{new Date(selectedEvent.resolved_at).toLocaleString('pt-BR')}</div>}
                </div>
              )}
              {!selectedEvent.resolved && (
                <button className="ds-btn ds-btn-primary" disabled={actingId === selectedEvent.id} onClick={() => resolveEvent(selectedEvent.id, 'Resolvido pelo administrador')}>
                  {actingId === selectedEvent.id ? <LoaderCircle size={14} className="ds-spinner" /> : <CheckCircle size={14} />} Marcar como resolvido
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
