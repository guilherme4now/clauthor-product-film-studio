import { useCallback, useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import type { ChatApp } from '@/lib/chat/universal-intent';
import { BookOpen, Github, Hash, Loader2 } from 'lucide-react';
import { COMPOSIO_APPS, COMPOSIO_CATALOG, COMPOSIO_PILOT_LIMIT, type ComposioApp, type ComposioPreview, type ComposioStatus } from '@/lib/plugins/composio';
import { beginComposioFn, cancelComposioFn, disconnectComposioFn, finishComposioFn, listComposioFn, previewComposioFn } from '@/lib/plugins/composio.functions';

const icons = { github: Github, slack: Hash, notion: BookOpen };
const labels = { setup_required: 'Ativação pendente', disconnected: 'Não conectado', authorized: 'Autorizado · consulte para testar', verified: 'Consulta realizada' };

export function ComposioPanel({ requestedApp, hideInactive = false }: { requestedApp?: ChatApp; hideInactive?: boolean }) {
  const list = useServerFn(listComposioFn), begin = useServerFn(beginComposioFn), finish = useServerFn(finishComposioFn), cancel = useServerFn(cancelComposioFn), preview = useServerFn(previewComposioFn), disconnect = useServerFn(disconnectComposioFn);
  const [statuses, setStatuses] = useState<ComposioStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<ComposioApp | 'callback' | 'cancel' | null>(null);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<(ComposioPreview & { app: ComposioApp }) | null>(null);
  const handled = useRef(false);
  const refresh = useCallback(async () => {
    try { setStatuses(await list()); } catch { setStatuses([]); setMessage('Não foi possível consultar os aplicativos.'); } finally { setLoading(false); }
  }, [list]);
  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('mcp_composio') !== '1') { void refresh(); return; }
    const sessionUri = params.get('session_uri');
    for (const key of ['mcp_composio', 'session_uri', 'connected_account_id', 'status', 'error']) params.delete(key);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${params.size ? '?' + params.toString() : ''}${window.location.hash}`);
    if (!sessionUri) { setMessage('Autorização não confirmada. Verifique a tentativa ou conecte novamente.'); void refresh(); return; }
    // The callback must be redeemed by the currently signed-in account, never
    // trust an account id supplied by the browser or a provider query parameter.
    setBusy('callback');
    void finish({ data: { sessionUri } }).then(({ app }) => setMessage(`${COMPOSIO_CATALOG[app].label} autorizado. Faça uma consulta para confirmar o acesso.`)).catch(error => setMessage(error instanceof Error ? error.message : 'Não foi possível confirmar a autorização.')).finally(() => { setBusy(null); void refresh(); });
  }, [finish, refresh]);

  async function action(app: ComposioApp, kind: 'connect' | 'read' | 'disconnect') {
    if (busy) return;
    setBusy(app); setMessage(''); setResult(null);
    try {
      if (kind === 'connect') { const { url } = await begin({ data: { app } }); window.location.assign(url); return; }
      if (kind === 'read') { const value = await preview({ data: { app } }); setResult({ app, ...value }); setMessage('Consulta de leitura concluída.'); }
      if (kind === 'disconnect') { await disconnect({ data: { app } }); setMessage('Conexão removida do Clauthor. Revise as autorizações também no aplicativo de origem.'); }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível concluir.'); }
    finally { setBusy(null); void refresh(); }
  }
  async function cancelAttempt() {
    if (busy) return;
    setBusy('cancel'); setMessage('');
    try { await cancel(); setMessage('Tentativa cancelada. Você pode iniciar outra autorização.'); } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível cancelar.'); }
    finally { setBusy(null); void refresh(); }
  }
  const enabled = statuses.some(item => item.status !== 'setup_required');
  if (hideInactive && !loading && !enabled && !message) return null;
  return <section className="space-y-3 border-t pt-4 mt-4" aria-label="Aplicativos adicionais">
    <div><h3 className="font-semibold">Mais aplicativos</h3><p className="text-xs opacity-70">Conecte sua própria conta para fazer consultas de leitura. Nenhuma ação automática.</p></div>
    {message && <p role="status" className="rounded-lg border p-2 text-xs break-words">{message}</p>}
    {loading && <p role="status" className="flex items-center gap-2 text-xs"><Loader2 size={14} className="animate-spin"/> Carregando aplicativos…</p>}
    {!loading && <div className="grid gap-2 sm:grid-cols-3">{COMPOSIO_APPS.map(app => {
      const info = COMPOSIO_CATALOG[app], status = statuses.find(item => item.app === app), Icon = icons[app];
      if (!status) return null;
      return <div key={app} className={`min-w-0 rounded-xl border p-3 space-y-2 ${requestedApp === app ? 'ring-2 ring-sky-500/70' : ''}`}><div className="flex items-center gap-2"><Icon size={17}/><strong className="text-sm">{info.label}</strong></div><p className="text-xs opacity-70">{info.description}</p><p className="text-xs font-medium">{labels[status.status]}</p>
        {status.verifiedAt && <p className="text-xs opacity-70">Última consulta: {new Date(status.verifiedAt).toLocaleString('pt-BR')}</p>}
        {status.status === 'setup_required' ? <p className="text-xs opacity-70">Disponível após configuração e homologação do administrador.</p> : status.status === 'disconnected' ? <button type="button" className="ds-btn ds-btn-primary w-full" disabled={!!busy} onClick={() => void action(app, 'connect')}>{busy === app ? 'Aguarde…' : 'Conectar'}</button> : <div className="flex flex-wrap gap-2"><button type="button" className="ds-btn ds-btn-primary" disabled={!!busy} onClick={() => void action(app, 'read')}>{busy === app ? 'Aguarde…' : info.button}</button><button type="button" className="rounded-md border px-2 py-1 text-xs" disabled={!!busy} onClick={() => { if (window.confirm(`Remover sua conexão com ${info.label}?`)) void action(app, 'disconnect'); }}>Desconectar</button></div>}
      </div>;
    })}</div>}
    {enabled && <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs opacity-70">Piloto: até {COMPOSIO_PILOT_LIMIT.perAccount} operações por conta/dia, sujeito ao limite global.</p><button type="button" className="text-xs underline" disabled={!!busy} onClick={() => void cancelAttempt()}>Cancelar autorização pendente</button></div>}
    {result && <div className="rounded-xl border p-3 space-y-2"><strong className="text-sm">{COMPOSIO_CATALOG[result.app].label} · até 5 resultados</strong>{result.items.length ? <ul className="space-y-1">{result.items.map((item, index) => <li key={index} className="text-sm break-words border-t pt-1">{item.title}</li>)}</ul> : <p className="text-xs">Nenhum item retornado dentro do filtro.</p>}<p className="text-xs opacity-70">Resultados não salvos na conversa ou na memória de marcas.</p></div>}
  </section>;
}
