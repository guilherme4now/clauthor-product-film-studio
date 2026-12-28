/**
 * Clauthor Connector Hub Server Service (Seção 14).
 *
 * - Legacy registry manages preferences only; no service is connected or executed without a real transport.
 * - Never exposes raw API keys/secrets to the frontend or logs.
 * - Supports preference changes, enable/disable, and blocking unimplemented connection tests,
 *   with audit logs; Google OAuth/MCP is handled separately by the real adapter.
 */
import { storageProvider } from '@/lib/ai/providers.server';
import {
  PRIORITY_PLUGINS_CATALOG,
  evaluatePluginActionGuard,
  type ClauthorPlugin,
  type PluginLogEntry,
  type PluginStatus,
} from './connector-hub';

const CONNECTOR_STORE_PATH = 'system/connector-hub/store.json';

type StoredPluginUserState = {
  userId: string;
  pluginId: string;
  disabled: boolean;
  /** Stored only on server (masked/hashed metadata — never sent back to browser). */
  hasCredential: boolean;
  credentialMasked: string | null;
  grantedPermissions: string[];
  dailyLimitOverride?: number;
  usageToday: number;
  usageDay: string;
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
  lastTestMessage: string | null;
  updatedAt: string;
};

export type ConnectorHubStoreData = {
  states: StoredPluginUserState[];
  logs: PluginLogEntry[];
  updatedAt: string;
};

let testStoreOverride: ConnectorHubStoreData | null = null;
let fallbackStore: ConnectorHubStoreData = {
  states: [],
  logs: [],
  updatedAt: new Date().toISOString(),
};

export function setConnectorHubStoreForTests(store: ConnectorHubStoreData | null): void {
  testStoreOverride = store;
}

function hasStorage(): boolean {
  if (testStoreOverride !== null || process.env.VITEST) return false;
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

async function readStore(): Promise<ConnectorHubStoreData> {
  if (testStoreOverride !== null) return testStoreOverride;
  if (!hasStorage()) return fallbackStore;
  try {
    const data = await storageProvider.readJson<ConnectorHubStoreData>(CONNECTOR_STORE_PATH, {
      states: [],
      logs: [],
      updatedAt: new Date(0).toISOString(),
    });
    return {
      states: Array.isArray(data?.states) ? data.states : [],
      logs: Array.isArray(data?.logs) ? data.logs : [],
      updatedAt: data?.updatedAt || new Date().toISOString(),
    };
  } catch {
    return fallbackStore;
  }
}

async function writeStore(next: ConnectorHubStoreData): Promise<void> {
  next.updatedAt = new Date().toISOString();
  if (testStoreOverride !== null) {
    testStoreOverride = next;
    return;
  }
  fallbackStore = next;
  if (!hasStorage()) return;
  await storageProvider.writeJson(CONNECTOR_STORE_PATH, next);
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function resolvePluginState(
  def: (typeof PRIORITY_PLUGINS_CATALOG)[number],
  stored?: StoredPluginUserState,
): ClauthorPlugin {
  // The legacy registry has no provider transport. A key or metadata is not a connection.
  // Real Google MCP authorization is handled by google-mcp.server.ts.
  let status: PluginStatus = stored?.disabled ? 'disabled' : 'available';
  if (!stored?.disabled && stored?.lastTestOk === false) status = 'error';
  const hasStored = false;

  const sameDay = stored?.usageDay === todayKey();
  return {
    ...def,
    permissions: stored ? stored.grantedPermissions : [...def.permissions],
    dailyLimit: stored?.dailyLimitOverride ?? def.dailyLimit,
    usageToday: sameDay ? (stored?.usageToday ?? 0) : 0,
    status,
    hasStoredCredentials: hasStored,
    lastTestedAt: stored?.lastTestedAt ?? null,
    lastTestMessage: stored?.lastTestOk === true ? 'Verificação antiga sem chamada externa. Conexão ainda não validada.' : stored?.lastTestMessage ?? null,
  };
}

export async function listPluginsForUserServer(userId: string): Promise<{
  plugins: ClauthorPlugin[];
  logs: PluginLogEntry[];
}> {
  const store = await readStore();
  const plugins = PRIORITY_PLUGINS_CATALOG.map((def) => {
    const stored = store.states.find((s) => s.userId === userId && s.pluginId === def.id);
    return resolvePluginState(def, stored);
  });
  const logs = store.logs.filter((l) => l.userId === userId).slice(0, 40);
  return { plugins, logs };
}

export async function configurePluginServer(
  userId: string,
  input: {
    pluginId: string;
    credential?: string;
    grantedPermissions?: string[];
    dailyLimit?: number;
  },
): Promise<ClauthorPlugin> {
  const def = PRIORITY_PLUGINS_CATALOG.find((p) => p.id === input.pluginId);
  if (!def) throw new Error(`Plugin "${input.pluginId}" não encontrado no registry.`);

  const store = await readStore();
  const idx = store.states.findIndex((s) => s.userId === userId && s.pluginId === def.id);
  const prev = idx >= 0 ? store.states[idx] : undefined;
  const now = new Date().toISOString();

  if (input.credential?.trim()) throw new Error('Este catálogo ainda não possui um cofre de credenciais integrado. Não envie tokens. Use a conexão OAuth quando disponível.');
  const nextState: StoredPluginUserState = {
    userId,
    pluginId: def.id,
    disabled: false,
    hasCredential: false,
    credentialMasked: null,
    grantedPermissions:
      input.grantedPermissions !== undefined
        ? input.grantedPermissions.filter((p) => def.permissions.includes(p))
        : (prev?.grantedPermissions ?? [...def.permissions]),
    dailyLimitOverride:
      typeof input.dailyLimit === 'number' && input.dailyLimit > 0
        ? Math.min(10000, Math.round(input.dailyLimit))
        : prev?.dailyLimitOverride,
    usageToday: prev?.usageDay === todayKey() ? (prev?.usageToday ?? 0) : 0,
    usageDay: todayKey(),
    lastTestedAt: prev?.lastTestedAt ?? null,
    lastTestOk: null,
    lastTestMessage: 'Preferências salvas. Conexão externa ainda não validada.',
    updatedAt: now,
  };

  const nextStates = [...store.states.filter((s) => !(s.userId === userId && s.pluginId === def.id)), nextState];
  const logEntry: PluginLogEntry = {
    id: crypto.randomUUID(),
    userId,
    pluginId: def.id,
    actionId: 'configure',
    status: 'ok',
    requiresHumanApproval: false,
    approvedBy: userId,
    detail: 'Permissões/limites atualizados. Nenhuma conexão externa realizada.',
    createdAt: now,
  };

  await writeStore({
    ...store,
    states: nextStates,
    logs: [logEntry, ...store.logs].slice(0, 500),
  });
  return resolvePluginState(def, nextState);
}

export async function togglePluginEnabledServer(
  userId: string,
  pluginId: string,
  enabled: boolean,
): Promise<ClauthorPlugin> {
  const def = PRIORITY_PLUGINS_CATALOG.find((p) => p.id === pluginId);
  if (!def) throw new Error(`Plugin "${pluginId}" não encontrado.`);

  const store = await readStore();
  const prev = store.states.find((s) => s.userId === userId && s.pluginId === def.id);
  const now = new Date().toISOString();
  const nextState: StoredPluginUserState = {
    userId,
    pluginId: def.id,
    disabled: !enabled,
    hasCredential: false,
    credentialMasked: null,
    grantedPermissions: prev?.grantedPermissions ?? [...def.permissions],
    dailyLimitOverride: prev?.dailyLimitOverride,
    usageToday: prev?.usageDay === todayKey() ? (prev?.usageToday ?? 0) : 0,
    usageDay: todayKey(),
    lastTestedAt: prev?.lastTestedAt ?? null,
    lastTestOk: prev?.lastTestOk ?? null,
    lastTestMessage: enabled ? 'Conector reativado.' : 'Conector desativado pelo usuário.',
    updatedAt: now,
  };

  const nextStates = [...store.states.filter((s) => !(s.userId === userId && s.pluginId === def.id)), nextState];
  const logEntry: PluginLogEntry = {
    id: crypto.randomUUID(),
    userId,
    pluginId: def.id,
    actionId: enabled ? 'enable' : 'disable',
    status: 'ok',
    requiresHumanApproval: false,
    approvedBy: userId,
    detail: enabled ? 'Plugin ativado.' : 'Plugin desativado.',
    createdAt: now,
  };

  await writeStore({
    ...store,
    states: nextStates,
    logs: [logEntry, ...store.logs].slice(0, 500),
  });
  return resolvePluginState(def, nextState);
}

/** Disconnects the plugin and permanently purges any stored credentials. */
export async function disconnectAndPurgePluginServer(
  userId: string,
  pluginId: string,
): Promise<ClauthorPlugin> {
  const def = PRIORITY_PLUGINS_CATALOG.find((p) => p.id === pluginId);
  if (!def) throw new Error(`Plugin "${pluginId}" não encontrado.`);

  const store = await readStore();
  const now = new Date().toISOString();
  const nextStates = store.states.filter((s) => !(s.userId === userId && s.pluginId === def.id));
  const logEntry: PluginLogEntry = {
    id: crypto.randomUUID(),
    userId,
    pluginId: def.id,
    actionId: 'disconnect_purge',
    status: 'ok',
    requiresHumanApproval: false,
    approvedBy: userId,
    detail: 'Conector desconectado e credenciais armazenadas excluídas com segurança.',
    createdAt: now,
  };

  await writeStore({
    ...store,
    states: nextStates,
    logs: [logEntry, ...store.logs].slice(0, 500),
  });
  return resolvePluginState(def, undefined);
}

/** Honest connection health test (never fakes success when unconfigured). */
export async function testPluginConnectionServer(
  userId: string,
  pluginId: string,
): Promise<{ ok: boolean; plugin: ClauthorPlugin; message: string }> {
  const def = PRIORITY_PLUGINS_CATALOG.find((p) => p.id === pluginId);
  if (!def) throw new Error(`Plugin "${pluginId}" não encontrado.`);

  const store = await readStore();
  const prev = store.states.find((s) => s.userId === userId && s.pluginId === def.id);
  const current = resolvePluginState(def, prev);
  const now = new Date().toISOString();

  const ok = false;
  const message = current.status === 'disabled'
    ? 'Conector desativado. Reative antes de testar.'
    : 'Não configurado: este conector ainda não possui verificação externa implementada. Nenhuma conexão foi confirmada.';

  const nextState: StoredPluginUserState = {
    userId,
    pluginId: def.id,
    disabled: prev?.disabled ?? false,
    hasCredential: false,
    credentialMasked: null,
    grantedPermissions: prev?.grantedPermissions ?? [...def.permissions],
    dailyLimitOverride: prev?.dailyLimitOverride,
    usageToday: prev?.usageDay === todayKey() ? (prev?.usageToday ?? 0) : 0,
    usageDay: todayKey(),
    lastTestedAt: now,
    lastTestOk: ok,
    lastTestMessage: message,
    updatedAt: now,
  };

  const nextStates = [...store.states.filter((s) => !(s.userId === userId && s.pluginId === def.id)), nextState];
  const logEntry: PluginLogEntry = {
    id: crypto.randomUUID(),
    userId,
    pluginId: def.id,
    actionId: 'test_connection',
    status: ok ? 'ok' : 'error',
    requiresHumanApproval: false,
    approvedBy: userId,
    detail: message,
    createdAt: now,
  };

  await writeStore({
    ...store,
    states: nextStates,
    logs: [logEntry, ...store.logs].slice(0, 500),
  });

  return { ok, plugin: resolvePluginState(def, nextState), message };
}

/** Executes a plugin action after enforcing permissions, daily limits, and human approval for sensitive actions. */
export async function executePluginActionServer(
  userId: string,
  input: {
    pluginId: string;
    actionId: string;
    humanApproved?: boolean;
    summary?: string;
  },
): Promise<{
  ok: boolean;
  status: PluginLogEntry['status'];
  message: string;
  log: PluginLogEntry;
}> {
  const def = PRIORITY_PLUGINS_CATALOG.find((p) => p.id === input.pluginId);
  if (!def) throw new Error(`Plugin "${input.pluginId}" não encontrado.`);

  const store = await readStore();
  const prev = store.states.find((s) => s.userId === userId && s.pluginId === def.id);
  const plugin = resolvePluginState(def, prev);
  const now = new Date().toISOString();

  const guard = evaluatePluginActionGuard({ plugin, actionId: input.actionId, grantedPermissions: plugin.permissions, humanApproved: false });
  const message = guard.allowed ? 'Este conector ainda não possui executor externo validado. Nenhuma ação foi realizada.' : guard.reason;
  const status = 'denied' as const;
  const log: PluginLogEntry = { id: crypto.randomUUID(), userId, pluginId: def.id, actionId: input.actionId, status, requiresHumanApproval: def.actions.find(action => action.id === input.actionId)?.requiresHumanApproval ?? false, approvedBy: null, detail: message, createdAt: now };
  await writeStore({ ...store, logs: [log, ...store.logs].slice(0, 500) });
  return { ok: false, status, message, log };
}
