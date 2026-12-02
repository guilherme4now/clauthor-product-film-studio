import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { LoaderCircle } from 'lucide-react';
import { getAdminDailyTokenUsage } from '@/lib/admin/admin-dashboard.functions';
import type { DailyTokenPoint } from '@/lib/admin/admin-metrics';

const formatNumber = (value: number) => value.toLocaleString('pt-BR');

const formatDay = (isoDay: string) => {
  const [, month, day] = isoDay.split('-');
  return day && month ? `${day}/${month}` : isoDay;
};

export function TokenUsageChart({ initialData }: { initialData?: DailyTokenPoint[] }) {
  const [data, setData] = useState<DailyTokenPoint[] | null>(initialData ?? null);
  const [error, setError] = useState('');
  const dispatchUsage = useServerFn(getAdminDailyTokenUsage);

  useEffect(() => {
    if (initialData) {
      setData(initialData);
      setError('');
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await dispatchUsage({ data: { days: 30 } });
        if (!active) return;
        if (!res.ok) {
          setError(res.error || 'Não foi possível carregar o uso diário.');
          return;
        }
        setData(res.days);
      } catch {
        if (!active) return;
        setError('Não foi possível carregar o uso diário.');
      }
    })();
    return () => {
      active = false;
    };
  }, [dispatchUsage, initialData]);

  const totalTokens30d = (data ?? []).reduce((sum, item) => sum + item.tokens, 0);
  const totalRuns30d = (data ?? []).reduce((sum, item) => sum + item.runs, 0);

  return (
    <div className="ds-card ds-card-pad-lg" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="ds-section-title" style={{ fontSize: 15 }}>Uso diário de tokens</div>
          <div style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>Últimos 30 dias · agentes, times, influencer e WhatsApp</div>
        </div>
        {data && (
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{formatNumber(totalTokens30d)} tokens</div>
            <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>{formatNumber(totalRuns30d)} execuções registradas</div>
          </div>
        )}
      </div>

      {error && <div style={{ fontSize: 13, color: 'hsl(var(--scheme-destructive))' }}>{error}</div>}

      {!error && !data && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'hsl(var(--scheme-muted-foreground))', fontSize: 13 }}>
          <LoaderCircle size={14} className="ds-spinner" /> Carregando gráfico...
        </div>
      )}

      {data && (
        <div style={{ width: '100%', height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--scheme-muted-foreground) / 0.2)" />
              <XAxis dataKey="day" tickFormatter={formatDay} tick={{ fontSize: 11, fill: 'hsl(var(--scheme-muted-foreground))' }} tickLine={false} axisLine={false} minTickGap={16} />
              <YAxis tickFormatter={(v: number) => formatNumber(v)} tick={{ fontSize: 11, fill: 'hsl(var(--scheme-muted-foreground))' }} tickLine={false} axisLine={false} width={72} />
              <Tooltip
                cursor={{ fill: 'hsl(var(--scheme-muted-foreground) / 0.08)' }}
                contentStyle={{
                  background: 'hsl(var(--scheme-popover))',
                  border: '1px solid hsl(var(--scheme-border))',
                  borderRadius: 8,
                  fontSize: 12,
                }}
                labelFormatter={(label) => formatDay(String(label))}
                formatter={(value) => [formatNumber(Number(value)), 'Tokens']}
              />
              <Bar dataKey="tokens" fill="hsl(var(--scheme-chart-1))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
