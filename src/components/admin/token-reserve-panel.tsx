import { useCallback, useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { LoaderCircle, Plus, RefreshCw, Save } from 'lucide-react';
import { TokenUsageChart } from '@/components/admin/token-usage-chart';
import { grantUserTokens } from '@/lib/billing/stripe-tokens.functions';
import {
  getAdminTokenOverview,
  setAdminTokenReserve,
} from '@/lib/admin/admin-dashboard.functions';
import type { AdminTokenOverview } from '@/lib/admin/admin-dashboard.server';
import { tokensToWords } from '@/lib/token-display';

const PLAN_LABEL: Record<string, string> = { essential: 'Essencial', scale: 'Escala', enterprise: 'Enterprise' };

const formatNumber = (value: number) => value.toLocaleString('pt-BR');

export function TokenReservePanel() {
  const [overview, setOverview] = useState<AdminTokenOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [grantingId, setGrantingId] = useState<string | null>(null);
  const [grantMsg, setGrantMsg] = useState('');

  const dispatchOverview = useServerFn(getAdminTokenOverview);
  const dispatchSaveReserve = useServerFn(setAdminTokenReserve);
  const dispatchGrant = useServerFn(grantUserTokens);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setRefreshing(true);
    setError('');
    try {
      const res = await dispatchOverview();
      if (!res.ok) {
        setError(res.error || 'Não foi possível carregar a reserva de tokens.');
        setLoading(false);
        setRefreshing(false);
        return;
      }
      setOverview(res.data);
      setDraft(String(res.data.reserve_total));
    } catch {
      setError('Não foi possível carregar a reserva de tokens.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [dispatchOverview]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    const value = Number(draft);
    if (!Number.isInteger(value) || value < 0) {
      setError('Informe um número inteiro de tokens, igual ou maior que zero.');
      return;
    }
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const res = await dispatchSaveReserve({ data: { totalTokens: value } });
      if (!res.ok) {
        setError(res.error || 'Não foi possível salvar a reserva.');
        setSaving(false);
        return;
      }
      setSaved(true);
      await load(true);
    } catch {
      setError('Não foi possível salvar a reserva.');
    } finally {
      setSaving(false);
    }
  };

  const handleGrant = async (userId: string, amount: number) => {
    setGrantingId(userId);
    setError('');
    setGrantMsg('');
    try {
      const res = await dispatchGrant({ data: { targetUserId: userId, tokensAmount: amount } });
      if (!res.ok) {
        setError(res.message);
      } else {
        setGrantMsg(`+${formatNumber(amount)} tokens distribuídos com sucesso.`);
        await load(true);
      }
    } catch {
      setError('Não foi possível distribuir os tokens.');
    } finally {
      setGrantingId(null);
    }
  };

  if (loading && !overview) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 32, color: 'hsl(var(--scheme-muted-foreground))' }}>
        <LoaderCircle size={16} className="ds-spinner" /> Carregando reserva de tokens...
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="ds-card ds-card-pad-lg" style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ color: 'hsl(var(--scheme-destructive))', fontSize: 13 }}>{error || 'Não foi possível carregar a reserva de tokens.'}</div>
        <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => void load()}>
          <RefreshCw size={13} /> Tentar novamente
        </button>
      </div>
    );
  }

  const usedPct = overview.reserve_total > 0 ? Math.min(100, (overview.consumed_total / overview.reserve_total) * 100) : 0;
  const isDepleted = overview.reserve_total > 0 && overview.available === 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {error && (
        <div style={{ fontSize: 13, color: 'hsl(var(--scheme-destructive))', padding: '10px 14px', borderRadius: 10, background: 'hsl(var(--scheme-destructive) / 0.08)' }}>
          {error}
        </div>
      )}

      <div className="ds-card ds-card-pad-lg" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div className="ds-stat-label">Reserva global de tokens</div>
            <div style={{ fontSize: 28, fontWeight: 700, marginTop: 4 }}>{formatNumber(overview.available)}</div>
            <div style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>
              tokens disponíveis de {formatNumber(overview.reserve_total)} ({usedPct.toFixed(1)}% consumidos · ~{tokensToWords(overview.available)} palavras)
            </div>
            {overview.reserve_updated_at && (
              <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))', marginTop: 4 }}>
                Atualizada em {new Date(overview.reserve_updated_at).toLocaleString('pt-BR')}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isDepleted && <span className="ds-badge ds-badge-danger">Reserva esgotada</span>}
            {overview.reserve_total === 0 && <span className="ds-badge ds-badge-warning">Defina um teto global</span>}
            <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" disabled={refreshing} onClick={() => void load(true)}>
              <RefreshCw size={12} className={refreshing ? 'ds-spinner' : undefined} /> Atualizar
            </button>
          </div>
        </div>

        <div className="ds-progress">
          <div className={`ds-progress-bar ${usedPct > 80 ? 'warning' : ''}`} style={{ width: `${usedPct}%` }} />
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>
            Tamanho da reserva (tokens)
            <input
              className="ds-input"
              inputMode="numeric"
              value={draft}
              onChange={(e) => { setDraft(e.target.value.replace(/[^0-9]/g, '')); setSaved(false); }}
              style={{ minWidth: 220 }}
            />
          </label>
          <button type="button" className="ds-btn ds-btn-primary" onClick={() => void handleSave()} disabled={saving || draft === '' || draft === String(overview.reserve_total)}>
            {saving ? <LoaderCircle size={14} className="ds-spinner" /> : <Save size={14} />} Salvar reserva
          </button>
          {saved && <span style={{ fontSize: 12, color: 'hsl(var(--scheme-chart-2))' }}>Reserva atualizada.</span>}
        </div>
      </div>

      <div className="ds-grid-4" style={{ gap: 14 }}>
        <div className="ds-card ds-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="ds-stat-label">Consumido por todos</div>
          <div style={{ fontSize: 20, fontWeight: 600 }}>{formatNumber(overview.consumed_total)}</div>
          <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>~{tokensToWords(overview.consumed_total)} palavras</div>
        </div>
        <div className="ds-card ds-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="ds-stat-label">Em execução agora</div>
          <div style={{ fontSize: 20, fontWeight: 600 }}>{formatNumber(overview.reserved_in_flight)}</div>
          <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>tokens reservados</div>
        </div>
        <div className="ds-card ds-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="ds-stat-label">Limites somados das contas</div>
          <div style={{ fontSize: 20, fontWeight: 600 }}>{formatNumber(overview.allocated_total)}</div>
          <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>{formatNumber(overview.user_count)} contas cadastradas</div>
        </div>
        <div className="ds-card ds-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="ds-stat-label">Créditos de vídeo ativos</div>
          <div style={{ fontSize: 20, fontWeight: 600 }}>{formatNumber(overview.total_video_credits)}</div>
          <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>saldo em circulação</div>
        </div>
      </div>

      <TokenUsageChart />

      <div>
        <div className="ds-section-title" style={{ fontSize: 15, marginBottom: 12 }}>Consumo e distribuição por conta</div>
        {grantMsg && (
          <div style={{ fontSize: 12, color: 'hsl(var(--scheme-chart-2))', marginBottom: 10 }}>
            {grantMsg}
          </div>
        )}
        <div className="ds-table-wrap">
          <table className="ds-table">
            <thead>
              <tr><th>Conta</th><th>Empresa</th><th>Plano</th><th>Consumo</th><th>Em execução</th><th>Vídeos</th><th>Distribuir tokens</th></tr>
            </thead>
            <tbody>
              {overview.users.map((u) => {
                const pct = u.tokens_limit > 0 ? Math.min(100, (u.tokens_used / u.tokens_limit) * 100) : 0;
                const busy = grantingId === u.id;
                return (
                  <tr key={u.id}>
                    <td><strong>{u.full_name || 'Sem nome'}</strong></td>
                    <td>{u.company_name || '-'}</td>
                    <td><span className="ds-badge">{PLAN_LABEL[u.plan] ?? u.plan}</span></td>
                    <td>
                      <div>{formatNumber(u.tokens_used)} <small>de {formatNumber(u.tokens_limit)} ({pct.toFixed(0)}%)</small></div>
                      <div className="ds-progress" style={{ marginTop: 4 }}>
                        <div className={`ds-progress-bar ${pct > 80 ? 'warning' : ''}`} style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                    <td>{formatNumber(u.tokens_reserved)}</td>
                    <td>{formatNumber(u.credits)} créd.</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {[
                          { label: '+1M', amount: 1_000_000 },
                          { label: '+5M', amount: 5_000_000 },
                          { label: '+10M', amount: 10_000_000 },
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            className="ds-btn ds-btn-secondary ds-btn-sm"
                            disabled={busy}
                            onClick={() => void handleGrant(u.id, opt.amount)}
                          >
                            {busy ? <LoaderCircle size={12} className="ds-spinner" /> : <Plus size={12} />} {opt.label}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {overview.users.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhuma conta.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
