import { useCallback, useEffect, useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Play,
  Plug,
  Power,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  PLUGIN_CATEGORIES,
  PLUGIN_CATEGORY_LABELS,
  PRIORITY_PLUGINS_CATALOG,
  type ClauthorPlugin,
  type PluginAction,
  type PluginCategory,
  type PluginLogEntry,
  type PluginStatus,
} from '@/lib/plugins/connector-hub';
import {
  configureConnectorPluginFn,
  disconnectConnectorPluginFn,
  executeConnectorPluginActionFn,
  listConnectorPluginsFn,
  testConnectorPluginFn,
  toggleConnectorPluginFn,
} from '@/lib/plugins/connector-hub.functions';

const STATUS_META: Record<PluginStatus, { label: string; badgeClass: string }> = {
  configured: {
    label: 'Configurado',
    badgeClass: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  },
  available: {
    label: 'Não configurado',
    badgeClass: 'border-white/15 bg-white/5 text-white/70',
  },
  disabled: {
    label: 'Desativado',
    badgeClass: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
  },
  error: {
    label: 'Erro no teste',
    badgeClass: 'border-red-400/30 bg-red-500/15 text-red-200',
  },
};

const AUTH_LABEL: Record<ClauthorPlugin['authType'], string> = {
  oauth: 'OAuth',
  api_key: 'Chave API',
  none: 'Nativo / Aberto',
};

export function ConnectorHubPanel({ compact = false }: { compact?: boolean }) {
  const listFn = useServerFn(listConnectorPluginsFn);
  const configureFn = useServerFn(configureConnectorPluginFn);
  const toggleFn = useServerFn(toggleConnectorPluginFn);
  const disconnectFn = useServerFn(disconnectConnectorPluginFn);
  const testFn = useServerFn(testConnectorPluginFn);
  const executeFn = useServerFn(executeConnectorPluginActionFn);

  const [plugins, setPlugins] = useState<ClauthorPlugin[]>([]);
  const [logs, setLogs] = useState<PluginLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'all' | PluginCategory>('all');
  const [editingPluginId, setEditingPluginId] = useState<string | null>(null);
  const [credentialInput, setCredentialInput] = useState('');
  const [limitInput, setLimitInput] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [pendingApproval, setPendingApproval] = useState<{
    plugin: ClauthorPlugin;
    action: PluginAction;
    reason: string;
  } | null>(null);
  const [busyPluginId, setBusyPluginId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setError('');
      const res = await listFn();
      setPlugins(res.plugins as ClauthorPlugin[]);
      setLogs(res.logs as PluginLogEntry[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar os conectores.');
    } finally {
      setLoading(false);
    }
  }, [listFn]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const filteredPlugins = useMemo(
    () => (category === 'all' ? plugins : plugins.filter((p) => p.category === category)),
    [plugins, category],
  );

  const configuredCount = useMemo(
    () => plugins.filter((p) => p.status === 'configured').length,
    [plugins],
  );

  const openEditor = (plugin: ClauthorPlugin) => {
    setEditingPluginId(plugin.id);
    setCredentialInput('');
    setLimitInput(String(plugin.dailyLimit));
    setSelectedPermissions([...plugin.permissions]);
    setNotice('');
    setError('');
  };

  const saveConfiguration = async (plugin: ClauthorPlugin) => {
    setBusyPluginId(plugin.id);
    setError('');
    setNotice('');
    try {
      const parsedLimit = Number(limitInput);
      await configureFn({
        data: {
          pluginId: plugin.id,
          credential: credentialInput.trim() || undefined,
          grantedPermissions: selectedPermissions,
          dailyLimit: Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.round(parsedLimit) : undefined,
        },
      });
      setEditingPluginId(null);
      setCredentialInput('');
      setNotice(`Configuração de "${plugin.name}" salva com segurança no servidor.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar configuração.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleToggle = async (plugin: ClauthorPlugin) => {
    setBusyPluginId(plugin.id);
    setError('');
    setNotice('');
    try {
      const nextEnabled = plugin.status === 'disabled';
      await toggleFn({ data: { pluginId: plugin.id, enabled: nextEnabled } });
      setNotice(`Conector "${plugin.name}" ${nextEnabled ? 'ativado' : 'desativado'}.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao alterar estado do conector.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleDisconnect = async (plugin: ClauthorPlugin) => {
    if (!window.confirm(`Desconectar "${plugin.name}" e excluir permanentemente as credenciais salvas?`)) return;
    setBusyPluginId(plugin.id);
    setError('');
    setNotice('');
    try {
      await disconnectFn({ data: { pluginId: plugin.id } });
      setNotice(`Credenciais de "${plugin.name}" excluídas e conector desconectado.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao desconectar.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleTest = async (plugin: ClauthorPlugin) => {
    setBusyPluginId(plugin.id);
    setError('');
    setNotice('');
    try {
      const res = await testFn({ data: { pluginId: plugin.id } });
      if (res.ok) {
        setNotice(`${plugin.name}: ${res.message}`);
      } else {
        setError(`${plugin.name}: ${res.message}`);
      }
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao testar conexão.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleRunAction = async (plugin: ClauthorPlugin, action: PluginAction, humanApproved = false) => {
    setBusyPluginId(plugin.id);
    setError('');
    setNotice('');
    try {
      const res = await executeFn({
        data: {
          pluginId: plugin.id,
          actionId: action.id,
          humanApproved,
          summary: 'Disparo pelo Connector Hub',
        },
      });
      if (res.ok) {
        setPendingApproval(null);
        setNotice(res.message);
      } else if (res.status === 'pending_approval') {
        setPendingApproval({ plugin, action, reason: res.message });
      } else {
        setError(res.message);
      }
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao executar ação.');
    } finally {
      setBusyPluginId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Plug size={16} className="text-[#E5484D]" aria-hidden="true" />
              Connector Hub (Plugins & Integrações)
            </h2>
            <p className="mt-1 text-xs text-white/65">
              Credenciais ficam protegidas no servidor. Ações sensíveis (publicar, enviar mensagem ou compartilhar com cliente) exigem aprovação humana explícita.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-white/75">
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-emerald-200">
              {configuredCount}/{plugins.length || PRIORITY_PLUGINS_CATALOG.length} configurados
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Categorias de conectores">
          <button
            type="button"
            role="tab"
            aria-selected={category === 'all'}
            onClick={() => setCategory('all')}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              category === 'all' ? 'bg-white/15 text-white' : 'bg-white/[0.04] text-white/65 hover:bg-white/10'
            }`}
          >
            Todos ({plugins.length})
          </button>
          {PLUGIN_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={category === cat}
              onClick={() => setCategory(cat)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                category === cat ? 'bg-white/15 text-white' : 'bg-white/[0.04] text-white/65 hover:bg-white/10'
              }`}
            >
              {PLUGIN_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {pendingApproval && (
        <div
          role="dialog"
          aria-label="Aprovação humana obrigatória"
          className="rounded-2xl border border-amber-400/40 bg-amber-500/15 p-4 text-xs text-amber-100"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
            <div className="flex-1 space-y-2">
              <p className="font-semibold text-amber-50">
                Aprovação humana obrigatória — {pendingApproval.plugin.name}
              </p>
              <p>{pendingApproval.reason}</p>
              <p className="text-amber-200/80">
                Ação: <strong>{pendingApproval.action.name}</strong> ({pendingApproval.action.description})
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyPluginId === pendingApproval.plugin.id}
                  onClick={() => void handleRunAction(pendingApproval.plugin, pendingApproval.action, true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-black transition hover:bg-amber-300 disabled:opacity-50"
                >
                  <ShieldCheck size={13} aria-hidden="true" /> Aprovar e executar
                </button>
                <button
                  type="button"
                  onClick={() => setPendingApproval(null)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-white/60">
          <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Carregando conectores…
        </div>
      ) : (
        <div className={`grid gap-3 ${compact ? 'md:grid-cols-2' : 'md:grid-cols-2'}`}>
          {filteredPlugins.map((plugin) => {
            const meta = STATUS_META[plugin.status];
            const catalogDef = PRIORITY_PLUGINS_CATALOG.find((p) => p.id === plugin.id);
            const isEditing = editingPluginId === plugin.id;
            const isBusy = busyPluginId === plugin.id;
            const usagePct = plugin.dailyLimit > 0 ? Math.min(100, Math.round((plugin.usageToday / plugin.dailyLimit) * 100)) : 0;

            return (
              <article
                key={plugin.id}
                className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">{plugin.name}</h3>
                      <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-white/70">
                        {AUTH_LABEL[plugin.authType]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-white/55">
                      {plugin.provider} · {PLUGIN_CATEGORY_LABELS[plugin.category]}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-white/75">{plugin.description}</p>

                <div className="space-y-1.5 rounded-xl border border-white/10 bg-black/25 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between text-white/70">
                    <span>Consumo hoje</span>
                    <span className="font-mono text-white/90">
                      {plugin.usageToday} / {plugin.dailyLimit}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#E5484D] transition-all"
                      style={{ width: `${usagePct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {plugin.permissions.length > 0 ? (
                      plugin.permissions.map((perm) => (
                        <span key={perm} className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/75">
                          {perm}
                        </span>
                      ))
                    ) : (
                      <span className="text-[10px] text-amber-300">Nenhuma permissão concedida</span>
                    )}
                  </div>
                </div>

                {plugin.lastTestMessage && (
                  <p className="text-[11px] text-white/60">
                    Última verificação: <span className="text-white/80">{plugin.lastTestMessage}</span>
                  </p>
                )}

                {isEditing && (
                  <div className="space-y-2.5 rounded-xl border border-white/15 bg-black/40 p-3 text-xs">
                    {plugin.authType !== 'none' && (
                      <div>
                        <label className="mb-1 block text-[11px] text-white/70" htmlFor={`cred-${plugin.id}`}>
                          Token / Chave API (salvo somente no servidor; nunca retornado ao navegador)
                        </label>
                        <input
                          id={`cred-${plugin.id}`}
                          type="password"
                          autoComplete="off"
                          placeholder={plugin.hasStoredCredentials ? '•••••••• (deixe em branco para manter)' : 'Cole a credencial aqui'}
                          value={credentialInput}
                          onChange={(e) => setCredentialInput(e.target.value)}
                          className="w-full rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs text-white placeholder:text-white/35"
                        />
                        {plugin.envVars.length > 0 && (
                          <p className="mt-1 text-[10px] text-white/50">
                            Ou via secrets do servidor: <code className="text-white/75">{plugin.envVars.join(', ')}</code>
                          </p>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-[11px] text-white/70" htmlFor={`limit-${plugin.id}`}>
                        Limite diário de chamadas
                      </label>
                      <input
                        id={`limit-${plugin.id}`}
                        type="number"
                        min={1}
                        max={10000}
                        value={limitInput}
                        onChange={(e) => setLimitInput(e.target.value)}
                        className="w-32 rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>

                    {catalogDef && (
                      <div>
                        <p className="mb-1 text-[11px] text-white/70">Permissões concedidas</p>
                        <div className="flex flex-wrap gap-2">
                          {catalogDef.permissions.map((perm) => {
                            const checked = selectedPermissions.includes(perm);
                            return (
                              <label key={perm} className="inline-flex items-center gap-1.5 text-[11px] text-white/80">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedPermissions((prev) =>
                                      prev.includes(perm) ? prev.filter((x) => x !== perm) : [...prev, perm],
                                    )
                                  }
                                />
                                <span className="font-mono">{perm}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void saveConfiguration(plugin)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#E5484D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d13b40] disabled:opacity-50"
                      >
                        {isBusy ? <Loader2 size={12} className="animate-spin" /> : <KeyRound size={12} />}
                        Salvar conexão
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPluginId(null)}
                        className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/70 hover:bg-white/10"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-white/45">Ações registradas</p>
                  <div className="flex flex-wrap gap-1.5">
                    {plugin.actions.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRunAction(plugin, action, false)}
                        title={action.description}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] transition disabled:opacity-50 ${
                          action.requiresHumanApproval
                            ? 'border-amber-400/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                            : 'border-white/10 bg-white/[0.04] text-white/80 hover:bg-white/10'
                        }`}
                      >
                        {action.requiresHumanApproval ? <ShieldAlert size={11} /> : <Play size={11} />}
                        <span>{action.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-auto flex flex-wrap gap-1.5 border-t border-white/10 pt-2.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => (isEditing ? setEditingPluginId(null) : openEditor(plugin))}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-50"
                  >
                    <KeyRound size={12} /> {plugin.status === 'configured' ? 'Configurar' : 'Conectar'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleTest(plugin)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-white/80 hover:bg-white/10 disabled:opacity-50"
                  >
                    {isBusy ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />} Testar
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggle(plugin)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-white/80 hover:bg-white/10 disabled:opacity-50"
                  >
                    <Power size={12} /> {plugin.status === 'disabled' ? 'Ativar' : 'Desativar'}
                  </button>
                  {plugin.hasStoredCredentials && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDisconnect(plugin)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-400/25 bg-red-500/10 px-2.5 py-1 text-xs text-red-200 hover:bg-red-500/20 disabled:opacity-50"
                    >
                      <Trash2 size={12} /> Excluir credenciais
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <Activity size={14} className="text-[#E5484D]" aria-hidden="true" />
          Logs recentes dos conectores ({logs.length})
        </h3>
        {logs.length === 0 ? (
          <p className="mt-2 text-xs text-white/55">Nenhuma execução registrada ainda.</p>
        ) : (
          <ul className="mt-2.5 max-h-56 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {logs.slice(0, 20).map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/25 px-3 py-2"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-white/90">
                      {entry.pluginId}:{entry.actionId}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        entry.status === 'ok'
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : entry.status === 'pending_approval'
                            ? 'bg-amber-500/20 text-amber-200'
                            : 'bg-red-500/20 text-red-200'
                      }`}
                    >
                      {entry.status}
                    </span>
                    {entry.requiresHumanApproval && (
                      <span className="text-[10px] text-amber-300">
                        {entry.approvedBy ? 'Aprovado por humano' : 'Aguardando aprovação humana'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-white/65">{entry.detail}</p>
                </div>
                <span className="text-[10px] text-white/45">
                  {new Date(entry.createdAt).toLocaleString('pt-BR')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
