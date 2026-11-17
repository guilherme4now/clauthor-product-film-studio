
import { useRouter } from '@/lib/next-compat/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Copy, Key, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuthGuard } from '@/lib/auth-guard';
import { AppShell } from '@/components/app-shell';

type TokenRow = {
  id: string;
  label: string;
  last_used_at: string | null;
  expires_at: string | null;
  created_at: string;
};

async function sha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default function TokensPage() {
  const router = useRouter();
  const auth = useAuthGuard('user');
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [userId, setUserId] = useState('');

  const load = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      router.replace('/login');
      return;
    }
    setUserId(sessionData.session.user.id);
    const { data, error: queryError } = await supabase
      .from('gpt_action_tokens')
      .select('id, label, last_used_at, expires_at, created_at')
      .eq('user_id', sessionData.session.user.id)
      .order('created_at', { ascending: false });
    if (queryError) {
      setError('Não foi possível carregar seus tokens. Tente recarregar a página.');
      setTokens([]);
      setLoading(false);
      return;
    }
    setTokens((data as TokenRow[]) ?? []);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    if (auth.state === 'authenticated') load();
  }, [load, auth.state]);

  const createToken = async () => {
    setCreating(true);
    setError('');
    const plaintext = generateToken();
    const hash = await sha256(plaintext);
    const { error: insertError } = await supabase
      .from('gpt_action_tokens')
      .insert({ user_id: userId, token_hash: hash, label: 'ChatGPT Action' });
    setCreating(false);
    if (insertError) {
      setError('Não foi possível gerar o token agora.');
      return;
    }
    setNewToken(plaintext);
    load();
  };

  const revokeToken = async (tokenId: string) => {
    setError('');
    const { error: deleteError } = await supabase
      .from('gpt_action_tokens')
      .delete()
      .eq('id', tokenId);
    if (deleteError) {
      setError('Não foi possível revogar o token. Tente novamente — ele continua ativo.');
      return;
    }
    load();
  };

  const copyToken = () => {
    if (newToken) {
      navigator.clipboard.writeText(newToken).catch(() => setError('Não foi possível copiar automaticamente. Copie o token manualmente.'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (auth.state === 'loading' || loading) return (
    <AppShell variant="user">
      <div className="ds-empty" style={{ minHeight: '60vh' }}>
        <div className="ds-skeleton" style={{ width: 48, height: 48, borderRadius: 12 }} />
        <p>Carregando</p>
      </div>
    </AppShell>
  );

  return (
    <AppShell variant="user">
      <div className="app-content-wide">
        <div className="ds-section-header">
          <div>
            <div className="ds-section-title">Palavras processadas</div>
            <div className="ds-section-sub">Gerencie palavras processadas e tokens de API para integrações externas.</div>
          </div>
        </div>

        {error && (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '12px 16px', marginBottom: 16, borderRadius: 10,
            background: 'hsl(var(--scheme-destructive) / 0.08)',
            border: '1px solid hsl(var(--scheme-destructive) / 0.2)',
            color: 'hsl(var(--scheme-destructive))', fontSize: 13,
          }}>
            <span>{error}</span>
            <button onClick={() => setError('')}><X size={15} /></button>
          </div>
        )}

        {newToken && (
          <div className="ds-card ds-card-pad-lg" style={{ marginBottom: 20, borderColor: 'hsl(var(--scheme-chart-3) / 0.4)' }}>
            <div className="ds-stat-label" style={{ color: 'hsl(var(--scheme-chart-3))' }}>SEU TOKEN — COPIE AGORA</div>
            <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))', marginTop: 8 }}>
              Este token não será exibido novamente. Cole-o na configuração da sua GPT Action no ChatGPT.
            </p>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, padding: 14,
              border: '1px solid hsl(var(--scheme-border))', borderRadius: 10,
              background: 'hsl(var(--scheme-muted) / 0.3)',
            }}>
              <code style={{ flex: 1, fontSize: 12, fontFamily: 'monospace', wordBreak: 'break-all' }}>{newToken}</code>
              <button className="ds-btn ds-btn-secondary ds-btn-sm" onClick={copyToken}>
                <Copy size={14} /> {copied ? 'Copiado!' : 'Copiar'}
              </button>
            </div>
            <button className="ds-btn ds-btn-ghost ds-btn-sm" style={{ marginTop: 12 }} onClick={() => setNewToken(null)}>Fechar</button>
          </div>
        )}

        <div style={{ marginBottom: 20 }}>
          <button className="ds-btn ds-btn-primary" onClick={createToken} disabled={creating}>
            <Key size={15} /> {creating ? 'Gerando...' : 'Gerar novo token'}
          </button>
        </div>

        <div className="ds-table-wrap">
          <table className="ds-table">
            <thead>
              <tr>
                <th>Label</th>
                <th>Criado em</th>
                <th>Último uso</th>
                <th>Status</th>
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              {tokens.map((token) => (
                <tr key={token.id}>
                  <td><strong>{token.label}</strong></td>
                  <td><small>{new Date(token.created_at).toLocaleDateString('pt-BR')}</small></td>
                  <td><small>{token.last_used_at ? new Date(token.last_used_at).toLocaleString('pt-BR') : 'Nunca'}</small></td>
                  <td>
                    <span className="ds-badge ds-badge-success">
                      Ativo
                    </span>
                  </td>
                  <td>
                    <button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => revokeToken(token.id)}>
                      <Trash2 size={12} /> Revogar
                    </button>
                  </td>
                </tr>
              ))}
              {tokens.length === 0 && (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhum token gerado ainda.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
