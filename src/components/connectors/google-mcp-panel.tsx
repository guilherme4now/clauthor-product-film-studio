import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { CalendarDays, Cloud, Mail, Loader2 } from 'lucide-react';
import { GOOGLE_MCP_APPS, GOOGLE_MCP_IDS, GOOGLE_MCP_SCOPE_NOTICE, type GoogleMcpApp, type GoogleMcpStatus, type GoogleMcpPreviewItem } from '@/lib/plugins/google-mcp';
import { beginGoogleMcpFn, disconnectGoogleMcpFn, finishGoogleMcpFn, listGoogleMcpFn, verifyGoogleMcpFn, previewGoogleMcpFn } from '@/lib/plugins/google-mcp.functions';
import type { ChatApp } from '@/lib/chat/universal-intent';
const icons = { gmail: Mail, drive: Cloud, calendar: CalendarDays };
const labels = { setup_required: 'Configuração do administrador pendente', disconnected: 'Não conectado', authorized: 'Autorizado · falta verificar MCP', verified: 'MCP verificado' };
export function GoogleMcpPanel({ requestedApp }: { requestedApp?: ChatApp }) {
  const list = useServerFn(listGoogleMcpFn); const begin = useServerFn(beginGoogleMcpFn); const finish = useServerFn(finishGoogleMcpFn); const verify = useServerFn(verifyGoogleMcpFn); const disconnect = useServerFn(disconnectGoogleMcpFn); const preview = useServerFn(previewGoogleMcpFn);
  const [statuses, setStatuses] = useState<GoogleMcpStatus[]>([]);
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState<GoogleMcpApp | 'callback' | null>(null); const [message, setMessage] = useState('');
  const callbackHandled = useRef(false);
  const [previewItems, setPreviewItems] = useState<{ app: GoogleMcpApp; items: GoogleMcpPreviewItem[] } | null>(null);
  const refresh = async () => { try { setStatuses(await list()); } catch { setMessage('Não foi possível consultar as conexões.'); } finally { setLoading(false); } };
  useEffect(() => {
    if (callbackHandled.current) return;
    callbackHandled.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('mcp_google') !== '1') { void refresh(); return; }
    const code = params.get('code'), state = params.get('state');
    // Authorization codes are single-use; remove them from the visible URL immediately.
    for (const key of ['code', 'state', 'scope', 'error', 'error_description', 'authuser', 'prompt', 'mcp_google']) params.delete(key);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${params.size ? '?' + params.toString() : ''}`);
    if (!code || !state) { setMessage('Conexão não autorizada. Você pode tentar novamente.'); void refresh(); return; }
    setBusy('callback');
    void finish({ data: { code, state } }).then(async result => {
      setMessage('Conta autorizada. Verificando as ferramentas MCP do Google…');
      try { await verify({ data: { app: result.app } }); setMessage('Conexão MCP verificada pelo Google.'); }
      catch (err) { setMessage(err instanceof Error ? err.message : 'Conta autorizada; verificação MCP pendente.'); }
    }).catch(err => setMessage(err instanceof Error ? err.message : 'Não foi possível concluir a autorização.')).finally(() => { setBusy(null); void refresh(); });
  }, []);
  const action = async (app: GoogleMcpApp, kind: 'connect' | 'verify' | 'disconnect' | 'preview') => {
    if (busy) return;
    setBusy(app); setMessage(''); setPreviewItems(null);
    try {
      if (kind === 'connect') { const result = await begin({ data: { app } }); window.location.assign(result.url); return; }
      if (kind === 'verify') { await verify({ data: { app } }); setMessage('Ferramentas MCP verificadas com sucesso.'); }
      if (kind === 'preview') { const result = await preview({ data: { app } }); setPreviewItems({ app, items: result.items ?? [] }); setMessage('Consulta de leitura concluída.'); }
      if (kind === 'disconnect') { await disconnect({ data: { app } }); setMessage('Autorização revogada e credencial removida.'); }
    } catch (err) { setMessage(err instanceof Error ? err.message : 'Não foi possível concluir.'); }
    finally { setBusy(null); void refresh(); }
  };
  return <div className="space-y-3" aria-label="Google Workspace MCP">
    <div><h3 className="font-semibold">Google Workspace</h3><p className="text-xs opacity-70">{GOOGLE_MCP_SCOPE_NOTICE}</p></div>
    {message && <p role="status" className="rounded-lg border p-2 text-xs">{message}</p>}
    {loading && <p role="status" className="flex gap-2 text-xs"><Loader2 size={14} className="animate-spin"/> Carregando conexões…</p>}
    {!loading && <div className="grid gap-2 sm:grid-cols-3">{GOOGLE_MCP_IDS.map(app => {
      const status = statuses.find(s => s.app === app); const Icon = icons[app]; if (!status) return null;
      return <div key={app} className={`min-w-0 rounded-xl border p-3 space-y-2 ${requestedApp === app ? 'ring-2 ring-sky-500/70' : ''}`}>
        <div className="flex items-center gap-2"><Icon size={17}/><strong className="text-sm">{GOOGLE_MCP_APPS[app].label}</strong></div>
        <p className="text-xs opacity-75">{labels[status.status]}</p>
        {status.verifiedAt && <p className="text-xs opacity-70">Última verificação: {new Date(status.verifiedAt).toLocaleString('pt-BR')}</p>}
        {status.toolNames.length > 0 && <p className="text-xs opacity-70">{status.toolNames.length} ferramentas de leitura descobertas</p>}
        {status.status === 'setup_required' ? <p className="text-xs">O administrador precisa ativar o OAuth e os serviços Google MCP.</p> : status.status === 'disconnected' ? <button type="button" className="ds-btn ds-btn-primary w-full" disabled={!!busy} onClick={() => void action(app, 'connect')}>Conectar Google</button> : <div className="flex flex-wrap gap-2"><button type="button" className="ds-btn ds-btn-primary" disabled={!!busy} onClick={() => void action(app, 'verify')}>Verificar MCP</button>{status.status === 'verified' && <button type="button" className="rounded-md border px-2 py-1 text-xs" disabled={!!busy} onClick={() => void action(app, 'preview')}>{app === 'gmail' ? 'Ver e-mails' : app === 'drive' ? 'Ver arquivos' : 'Ver agenda'}</button>}<button type="button" className="rounded-md border px-2 py-1 text-xs" disabled={!!busy} onClick={() => { if (window.confirm('Revogar a autorização deste aplicativo? O Google pode revogar outras permissões concedidas ao mesmo cliente OAuth.')) void action(app, 'disconnect'); }}>Desconectar</button></div>}
      </div>;
    })}</div>}
    {previewItems && <div className="rounded-xl border p-3 space-y-2"><strong className="text-sm">{GOOGLE_MCP_APPS[previewItems.app].label} · até 5 resultados</strong>{previewItems.items.length === 0 ? <p className="text-xs">Nenhum resultado retornado.</p> : <ul className="space-y-2">{previewItems.items.map((item, index) => <li className="border-t pt-2 break-words" key={index}><p className="text-sm">{item.title}</p>{item.detail && <p className="text-xs opacity-70">{item.detail}</p>}</li>)}</ul>}<p className="text-xs opacity-60">Somente os itens autorizados pelo Google. Os resultados não são armazenados na conversa.</p></div>}
  </div>;
}
