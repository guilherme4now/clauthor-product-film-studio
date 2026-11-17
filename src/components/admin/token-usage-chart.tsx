
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { LoaderCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type DailyUsage = { day: string; tokens: number };

const formatNumber = (value: number) => value.toLocaleString('pt-BR');

const formatDay = (isoDay: string) => {
  const [year, month, day] = isoDay.split('-');
  return `${day}/${month}`;
};

export function TokenUsageChart() {
  const [data, setData] = useState<DailyUsage[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: rows, error: rpcError } = await supabase.rpc('admin_get_daily_token_usage', { p_days: 30 });
      if (!active) return;
      if (rpcError || !Array.isArray(rows)) {
        setError('Não foi possível carregar o uso diário.');
        return;
      }
      setData(rows as DailyUsage[]);
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="ds-card ds-card-pad-lg" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <div className="ds-section-title" style={{ fontSize: 15 }}>Uso diário de tokens</div>
        <div style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>Últimos 30 dias, de todas as contas</div>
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
