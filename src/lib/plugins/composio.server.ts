import { mcpMeter } from './mcp-usage.server';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { storageProvider } from '@/lib/ai/providers.server';
import { COMPOSIO_APPS, COMPOSIO_CATALOG, COMPOSIO_PILOT_LIMIT, type ComposioApp, type ComposioStatus, type ComposioPreview } from './composio';

const API = 'https://backend.composio.dev/api/v3.1';
const ROOT = 'system/composio-v1';
const BUCKET = 'squad-attachments';
const CALLBACK = 'https://clauthor.com/space?mcp_composio=1';
const ID = /^ca_[A-Za-z0-9_-]{1,128}$/;
const AUTH_ID = /^ac_[A-Za-z0-9_-]{1,128}$/;
const unavailable = 'Integração em configuração pelo administrador.';
const failed = 'Não foi possível confirmar a operação no provedor. Tente novamente.';
const owner = (userId: string) => `clauthor-v1-${createHash('sha256').update(userId).digest('hex')}`;
const base = (userId: string) => `${ROOT}/accounts/${owner(userId)}`;
const recordPath = (userId: string, app: ComposioApp) => `${base(userId)}/${app}.json`;
const pendingPath = (userId: string) => `${base(userId)}/pending.json`;
type Receipt = { id: string; config: string; verifiedAt?: string };
type Pending = Receipt & { app: ComposioApp; expires: number };
type Signed = { payload: string; mac: string };
type Config = { key: string; apps: Partial<Record<ComposioApp, string>> };
const asObject = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
function configuration(): Config | null {
  const key = process.env.COMPOSIO_API_KEY?.trim();
  // Enable only after the administrator sets callback identity verification,
  // reviews the auth config permissions, and confirms the private storage policy.
  if (process.env.COMPOSIO_PILOT_ENABLED !== 'true' || !key || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const apps: Config['apps'] = {};
  for (const app of COMPOSIO_APPS) {
    const id = process.env[COMPOSIO_CATALOG[app].configEnv]?.trim();
    if (id && AUTH_ID.test(id)) apps[app] = id;
  }
  return { key, apps };
}
function requireConfig(app?: ComposioApp): Config {
  const cfg = configuration();
  if (!cfg || (app && !cfg.apps[app])) throw new Error(unavailable);
  return cfg;
}
function signature(key: string, path: string, payload: string) {
  return createHmac('sha256', key).update(`${path}\n${payload}`).digest('hex');
}
async function read<T>(path: string, cfg: Config): Promise<T | null> {
  if (!storageProvider.readJsonStrict) throw new Error('Armazenamento seguro indisponível.');
  const record = await storageProvider.readJsonStrict<Signed | null>(path, null);
  if (!record) return null;
  if (typeof record.payload !== 'string' || typeof record.mac !== 'string' || !/^[a-f0-9]{64}$/.test(record.mac) || !timingSafeEqual(Buffer.from(record.mac, 'hex'), Buffer.from(signature(cfg.key, path, record.payload), 'hex'))) throw new Error('Não foi possível validar a conexão salva. Contate o suporte.');
  return JSON.parse(record.payload) as T;
}
async function save(path: string, cfg: Config, value: unknown) {
  const payload = JSON.stringify(value);
  await storageProvider.writeJson(path, { payload, mac: signature(cfg.key, path, payload) });
}
async function request(cfg: Config, path: string, method = 'GET', body?: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, { method, redirect: 'error', signal: AbortSignal.timeout(15_000), headers: { 'x-api-key': cfg.key, 'Content-Type': 'application/json', Accept: 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  } catch { throw new Error(failed); }
  if (!response.ok) throw new Error(response.status === 429 || response.status === 402 ? 'Limite do provedor atingido. Tente mais tarde.' : failed);
  if (response.status === 204) return null;
  try { return await response.json(); } catch { throw new Error(failed); }
}

/** Create-only reservations across workers. Uncertain/failed requests are never refunded. */
async function reserve(prefix: string, limit: number, action: string) {
  const bucket = supabaseAdmin.storage.from(BUCKET);
  const { data, error } = await bucket.list(prefix, { limit, search: 'slot-' });
  if (error || !data) throw new Error('Controle de uso indisponível. Nenhuma chamada externa foi feita.');
  const occupied = new Set(data.map(item => item.name));
  for (let slot = 0; slot < limit; slot++) {
    const name = `slot-${slot}.json`;
    if (occupied.has(name)) continue;
    const { error: uploadError } = await bucket.upload(`${prefix}/${name}`, new TextEncoder().encode(JSON.stringify({ action, at: new Date().toISOString() })), { contentType: 'application/json', upsert: false });
    if (!uploadError) return;
    const code = String((uploadError as { statusCode?: string | number }).statusCode ?? '');
    if (code !== '409' && !/already exists|duplicate/i.test(uploadError.message)) throw new Error('Controle de uso indisponível. Nenhuma chamada externa foi feita.');
  }
  throw new Error('Limite diário do piloto atingido. Tente amanhã.');
}
async function reserveOperation(userId: string, action: string) {
  const day = new Date().toISOString().slice(0, 10);
  await reserve(`${ROOT}/usage/${day}/owners/${owner(userId)}`, COMPOSIO_PILOT_LIMIT.perAccount, action);
  await reserve(`${ROOT}/usage/${day}/global`, COMPOSIO_PILOT_LIMIT.total, action);
}
function validateLink(value: unknown): string {
  try {
    const url = new URL(String(value));
    if (url.origin === 'https://connect.composio.dev' && /^\/link\/[A-Za-z0-9_-]+\/?$/.test(url.pathname) && !url.username && !url.password && !url.hash) return url.href;
  } catch { /* fail closed */ }
  throw new Error('Link de autorização inválido.');
}
function matchingAccount(account: Record<string, unknown>, userId: string, app: ComposioApp, receipt: Receipt) {
  return account.id === receipt.id && account.user_id === owner(userId) && asObject(account.toolkit).slug === app && asObject(account.auth_config).id === receipt.config && asObject(account.experimental).account_type !== 'SHARED';
}
function checkScopes(account: Record<string, unknown>, app: ComposioApp) {
  // Notion uses capabilities rather than OAuth scopes: its read-only auth config
  // must be reviewed in the dedicated project before enabling it.
  if (app === 'notion') return;
  const fields = [account.requested_scopes, account.requested_user_scopes];
  const scopes = fields.flatMap(value => Array.isArray(value) ? value : []).flatMap(value => typeof value === 'string' ? value.split(/[ ,]+/).filter(Boolean) : ['invalid']);
  const allowed = app === 'github' ? ['read:user', 'user:email'] : ['channels:read'];
  const required = app === 'github' ? 'read:user' : 'channels:read';
  if (!scopes.includes(required) || scopes.some(scope => !allowed.includes(scope))) throw new Error('As permissões do provedor não correspondem ao piloto de leitura. Revise a configuração OAuth.');
}
async function accountDetails(cfg: Config, userId: string, app: ComposioApp, receipt: Receipt, requireActive = true) {
  if (!ID.test(receipt.id) || (requireActive && receipt.config !== cfg.apps[app])) throw new Error(unavailable);
  const result = asObject(await mcpMeter(userId, 'composio', app, !requireActive)('account_check', () => request(cfg, `/connected_accounts/${receipt.id}`)));
  if (!matchingAccount(result, userId, app, receipt)) throw new Error('A conexão não pertence a esta conta Clauthor.');
  if (requireActive) {
    if (result.status !== 'ACTIVE' || result.is_disabled === true || asObject(result.auth_config).is_disabled === true || asObject(result.auth_config).auth_scheme !== 'OAUTH2') throw new Error('Autorização não está ativa. Desconecte e conecte novamente.');
    checkScopes(result, app);
  }
  return result;
}
function locked<T>(userId: string, operation: () => Promise<T>) {
  if (!storageProvider.withExclusiveWrite) throw new Error('Armazenamento seguro indisponível.');
  return storageProvider.withExclusiveWrite(`${base(userId)}/connection`, operation);
}

export async function listComposioStatus(userId: string): Promise<ComposioStatus[]> {
  const cfg = configuration();
  return Promise.all(COMPOSIO_APPS.map(async app => {
    if (!cfg || !cfg.apps[app]) return { app, status: 'setup_required' as const };
    const receipt = await read<Receipt>(recordPath(userId, app), cfg);
    if (!receipt || receipt.config !== cfg.apps[app] || !ID.test(receipt.id)) return { app, status: 'disconnected' as const };
    return { app, status: receipt.verifiedAt ? 'verified' as const : 'authorized' as const, verifiedAt: receipt.verifiedAt };
  }));
}
export async function beginComposio(userId: string, app: ComposioApp) {
  const cfg = requireConfig(app);
  return locked(userId, async () => {
    if (await read<Receipt>(recordPath(userId, app), cfg)) throw new Error('Desconecte a conta atual antes de conectar outra.');
    const pending = await read<Pending>(pendingPath(userId), cfg);
    if (pending) throw new Error('Existe uma autorização pendente. Conclua ou cancele a tentativa anterior.');
    await reserveOperation(userId, `connect:${app}`);
    const result = asObject(await mcpMeter(userId, 'composio', app)('connect_link', () => request(cfg, '/connected_accounts/link', 'POST', { auth_config_id: cfg.apps[app], user_id: owner(userId), callback_url: CALLBACK })));
    if (typeof result.connected_account_id !== 'string' || !ID.test(result.connected_account_id) || asObject(result.experimental).account_type === 'SHARED') throw new Error(failed);
    const url = validateLink(result.redirect_url);
    await save(pendingPath(userId), cfg, { app, id: result.connected_account_id, config: cfg.apps[app], expires: Date.now() + 15 * 60_000 });
    return { url };
  });
}
export async function finishComposio(userId: string, sessionUri: string) {
  const cfg = requireConfig();
  return locked(userId, async () => {
    const pending = await read<Pending>(pendingPath(userId), cfg);
    if (!pending || !COMPOSIO_APPS.includes(pending.app) || pending.expires < Date.now() || cfg.apps[pending.app] !== pending.config || !ID.test(pending.id)) throw new Error('Autorização inválida ou expirada. Inicie novamente na sua conta.');
    await reserveOperation(userId, `authorize:${pending.app}`);
    // session_uri is opaque data, never fetched as a URL. Composio must verify
    // the signed-in owner and issue the matching account receipt before use.
    const result = asObject(await mcpMeter(userId, 'composio', pending.app)('complete_auth', () => request(cfg, '/connected_accounts/complete_auth', 'POST', { session_uri: sessionUri, user_id: owner(userId) })));
    if (result.connected_account_id !== pending.id || result.toolkit_slug !== pending.app) throw new Error('A autorização não corresponde à conexão iniciada.');
    await accountDetails(cfg, userId, pending.app, pending);
    await save(recordPath(userId, pending.app), cfg, { id: pending.id, config: pending.config });
    await save(pendingPath(userId), cfg, null);
    return { app: pending.app };
  });
}
export async function cancelComposio(userId: string) {
  const cfg = requireConfig();
  return locked(userId, async () => {
    const path = pendingPath(userId);
    const pending = await read<Pending>(path, cfg);
    if (!pending) return;
    if (!COMPOSIO_APPS.includes(pending.app) || !ID.test(pending.id)) throw new Error(failed);
    // Do not delete a receipt that was already finalized if a later storage
    // operation failed. In that case just clear the stale pending marker.
    const receipt = await read<Receipt>(recordPath(userId, pending.app), cfg);
    if (receipt?.id !== pending.id) {
      await accountDetails(cfg, userId, pending.app, pending, false);
      await mcpMeter(userId, 'composio', pending.app)('disconnect', () => request(cfg, `/connected_accounts/${pending.id}?revoke_on_delete=true`, 'DELETE'));
    }
    await save(path, cfg, null);
  });
}
export function parseComposioPreview(app: ComposioApp, result: unknown): { title: string }[] {
  const response = asObject(result);
  if (response.successful !== true || response.error) throw new Error('O aplicativo não confirmou a consulta.');
  const data = response.data;
  const wrapped = asObject(data);
  const payload = wrapped.response_data ?? wrapped.data ?? data;
  const body = asObject(payload);
  if (body.ok === false || body.error) throw new Error('O aplicativo recusou a consulta.');
  const rows = app === 'github' ? (Array.isArray(payload) ? payload : body.repositories ?? body.items) : app === 'slack' ? body.channels : body.results;
  if (!Array.isArray(rows)) throw new Error('Formato de resposta do aplicativo não reconhecido.');
  return rows.slice(0, 5).flatMap(row => {
    const item = asObject(row);
    // Do not expose private repositories/channels even if the provider ignores a filter.
    if ((app === 'github' && item.private !== false) || (app === 'slack' && item.is_private !== false)) return [];
    const titleProperty = Object.values(asObject(item.properties)).map(asObject).find(prop => prop.type === 'title');
    const notionTitle = titleProperty?.title ?? item.title;
    const title = app === 'github' ? item.full_name : app === 'slack' ? item.name : Array.isArray(notionTitle) ? notionTitle.map(part => asObject(part).plain_text).filter(part => typeof part === 'string').join('') : undefined;
    return typeof title === 'string' && title.trim() ? [{ title: title.trim().slice(0, 180) }] : [];
  });
}
export async function previewComposio(userId: string, app: ComposioApp): Promise<ComposioPreview> {
  const cfg = requireConfig(app);
  return locked(userId, async () => {
    const path = recordPath(userId, app);
    const receipt = await read<Receipt>(path, cfg);
    if (!receipt) throw new Error('Conecte e autorize o aplicativo primeiro.');
    await reserveOperation(userId, `read:${app}`);
    // Stale verification is removed first. No false success on provider failure.
    await save(path, cfg, { id: receipt.id, config: receipt.config });
    await accountDetails(cfg, userId, app, receipt);
    const tool = COMPOSIO_CATALOG[app];
    const items = await mcpMeter(userId, 'composio', app)('tools_call', async () => parseComposioPreview(app, await request(cfg, `/tools/execute/${tool.tool}`, 'POST', { user_id: owner(userId), connected_account_id: receipt.id, version: tool.version, arguments: tool.args })));
    const verifiedAt = new Date().toISOString();
    await save(path, cfg, { ...receipt, verifiedAt });
    return { items, verifiedAt };
  });
}
export async function disconnectComposio(userId: string, app: ComposioApp) {
  const cfg = requireConfig();
  return locked(userId, async () => {
    const path = recordPath(userId, app);
    const receipt = await read<Receipt>(path, cfg);
    if (!receipt) return;
    await accountDetails(cfg, userId, app, receipt, false);
    // Deletion must not be blocked by an exhausted read quota.
    await mcpMeter(userId, 'composio', app)('disconnect', () => request(cfg, `/connected_accounts/${receipt.id}?revoke_on_delete=true`, 'DELETE'));
    await save(path, cfg, null);
  });
}
