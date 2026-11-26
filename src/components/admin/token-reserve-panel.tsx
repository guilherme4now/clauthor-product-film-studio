
import { useCallback, useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { LoaderCircle, Plus, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { TokenUsageChart } from '@/components/admin/token-usage-chart';
import { grantUserTokens } from '@/lib/billing/stripe-tokens.functions';

type OverviewUser = {
  id: string;
  full_name: string | null;
  company_name: string | null;
  plan: string;
  tokens_used: number;
  tokens_limit: number;
  tokens_reserved: number;
};

type Overview = {
  reserve_total: number;
  reserve_updated_at: string | null;
  consumed_total: number;
  allocated_total: number;
  reserved_in_flight: number;
  available: number;
  user_count: number;
  users: OverviewUser[];
};

const PLAN_LABEL: Record<string, string> = { essential: 'Essencial', scale: 'Escala', enterprise: 'Enterprise' };

const formatNumber = (value: number) => value.toLocaleString('pt-BR');

export function TokenReservePanel() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [grantingId, setGrantingId] = useState<string | null>(null);
  const [grantMsg, setGrantMsg] = useState('');
  const dispatchGrant = useServerFn(grantUserTokens);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: rpcError } = await supabase.rpc('admin_get_token_overview');
    if (rpcError || !data || typeof (data as Overview).reserve_total !== 'number') {
      setError('Não foi possível carregar a reserva de tokens.');
      setLoading(false);
      return;
    }
    const result = data as Overview;
    setOverview(result);
    setDraft(String(result.reserve_total));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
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
    const { error: rpcError } = await supabase.rpc('admin_set_token_reserve', { p_total: value });
    setSaving(false);
    if (rpcError) {
      setError('Não foi possível salvar a reserva.');
      return;
    }
    setSaved(true);
    load();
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
        load();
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
        <LoaderCircle size={16} className="ds-spinner" /> Carregando reserva...
      </div>
    );
  }

  if (!overview) {
    return <div style={{ color: 'hsl(var(--scheme-destructive))', fontSize: 13 }}>{error}</div>;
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
            <div style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>tokens disponíveis de {formatNumber(overview.reserve_total)}</div>
          </div>
          {isDepleted && <span className="ds-badge ds-badge-danger">Reserva esgotada</span>}
        </div>

        <div className="ds-progress-bar" style={{ width: `${usedPct}%` }} />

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
          <button className="ds-btn ds-btn-primary" onClick={handleSave} disabled={saving || draft === String(overview.reserve_total)}>
            {saving ? <LoaderCircle size={14} className="ds-spinner" /> : <Save size={14} />} Salvar reserva
          </button>
          {saved && <span style={{ fontSize: 12, color: 'hsl(var(--scheme-chart-2))' }}>Reserva atualizada.</span>}
        </div>
      </div>

      <div className="ds-grid-2" style={{ gap: 14 }}>
        <div className="ds-card ds-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="ds-stat-label">Consumido por todos</div>
          <div style={{ fontSize: 20, fontWeight: 600 }}>{formatNumber(overview.consumed_total)}</div>
        </div>
        <div className="ds-card ds-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="ds-stat-label">Em execução agora</div>
          <div style={{ fontSize: 20, fontWeight: 600 }}>{formatNumber(overview.reserved_in_flight)}</div>
        </div>
        <div className="ds-card ds-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="ds-stat-label">Limites somados das contas</div>
          <div style={{ fontSize: 20, fontWeight: 600 }}>{formatNumber(overview.allocated_total)}</div>
        </div>
        <div className="ds-card ds-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="ds-stat-label">Contas</div>
          <div style={{ fontSize: 20, fontWeight: 600 }}>{formatNumber(overview.user_count)}</div>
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
              <tr><th>Conta</th><th>Empresa</th><th>Plano</th><th>Consumo</th><th>Em execução</th><th>Distribuir tokens</th></tr>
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
                      <div>{formatNumber(u.tokens_used)} <small>de {formatNumber(u.tokens_limit)}</small></div>
                      <div className={`ds-progress-bar ${pct > 80 ? 'warning' : ''}`} style={{ width: `${pct}%`, marginTop: 4 }} />
                    </td>
                    <td>{formatNumber(u.tokens_reserved)}</td>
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
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhuma conta.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
