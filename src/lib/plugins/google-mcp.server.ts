import { mcpMeter } from './mcp-usage.server';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { storageProvider } from '@/lib/ai/providers.server';
import { GOOGLE_MCP_APPS, GOOGLE_MCP_IDS, type GoogleMcpApp, type GoogleMcpStatus } from './google-mcp';
import { checkGoogleMcp } from './google-mcp-transport.server';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const AAD = 'clauthor-google-mcp-v1';
type OAuthState = { userId: string; app: GoogleMcpApp; verifier: string; expires: number };
type Credentials = { accessToken: string; refreshToken?: string; expires: number; scope: string; verifiedAt?: string; toolNames: string[] };
type Sealed = { iv: string; tag: string; ciphertext: string };
type Config = { clientId: string; clientSecret: string; redirectUri: string; key: Buffer };
function config(): Config | null {
  const clientId = process.env.GOOGLE_MCP_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_MCP_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_MCP_REDIRECT_URI?.trim();
  const keyHex = process.env.GOOGLE_MCP_ENCRYPTION_KEY?.trim();
  if (!clientId || !clientSecret || !redirectUri || !keyHex || !/^[a-f0-9]{64}$/i.test(keyHex) || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.SUPABASE_URL) return null;
  try { const redirect = new URL(redirectUri); if (redirect.protocol !== 'https:' || redirect.pathname !== '/space' || redirect.search !== '?mcp_google=1' || redirect.hash || redirect.username || redirect.password) return null; } catch { return null; }
  return { clientId, clientSecret, redirectUri, key: Buffer.from(keyHex, 'hex') };
}
function requireConfig(): Config { const cfg = config(); if (!cfg) throw new Error('A integração Google MCP aguarda configuração segura pelo administrador.'); return cfg; }
export function sealGoogleMcpData(value: unknown, key: Buffer, context: string): Sealed {
  const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`${AAD}:${context}`));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64url'), tag: cipher.getAuthTag().toString('base64url'), ciphertext: ciphertext.toString('base64url') };
}
export function unsealGoogleMcpData<T>(value: Sealed, key: Buffer, context: string): T {
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(value.iv, 'base64url'));
  decipher.setAAD(Buffer.from(`${AAD}:${context}`)); decipher.setAuthTag(Buffer.from(value.tag, 'base64url'));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(value.ciphertext, 'base64url')), decipher.final()]).toString('utf8')) as T;
}
function credentialPath(userId: string, app: GoogleMcpApp): string { return `system/google-mcp/${createHash('sha256').update(userId).digest('hex')}/${app}.json`; }
function context(userId: string, app: GoogleMcpApp) { return `credential:${userId}:${app}`; }
async function load(userId: string, app: GoogleMcpApp, cfg: Config): Promise<Credentials | null> {
  const record = await storageProvider.readJson<Sealed | null>(credentialPath(userId, app), null);
  if (!record) return null;
  try { const value = unsealGoogleMcpData<Credentials>(record, cfg.key, context(userId, app)); return value.scope === GOOGLE_MCP_APPS[app].scope ? value : null; } catch { return null; }
}
async function save(userId: string, app: GoogleMcpApp, cfg: Config, value: Credentials) { await storageProvider.writeJson(credentialPath(userId, app), sealGoogleMcpData(value, cfg.key, context(userId, app))); }
function scopesMatch(scope: string, app: GoogleMcpApp) { return scope.trim().split(/\s+/).includes(GOOGLE_MCP_APPS[app].scope); }
export async function listGoogleMcpStatus(userId: string): Promise<GoogleMcpStatus[]> {
  const cfg = config();
  return Promise.all(GOOGLE_MCP_IDS.map(async app => {
    if (!cfg) return { app, status: 'setup_required', toolNames: [] };
    const value = await load(userId, app, cfg);
    if (!value || (value.expires < Date.now() && !value.refreshToken)) return { app, status: 'disconnected', toolNames: [] };
    return { app, status: value.verifiedAt ? 'verified' : 'authorized', verifiedAt: value.verifiedAt, toolNames: value.toolNames };
  }));
}
export function beginGoogleMcpOAuth(userId: string, app: GoogleMcpApp) {
  const cfg = requireConfig(); const verifier = randomBytes(32).toString('base64url');
  const state = Buffer.from(JSON.stringify(sealGoogleMcpData({ userId, app, verifier, expires: Date.now() + 10 * 60 * 1000 } satisfies OAuthState, cfg.key, 'oauth-state'))).toString('base64url');
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({ client_id: cfg.clientId, redirect_uri: cfg.redirectUri, response_type: 'code', scope: GOOGLE_MCP_APPS[app].scope, access_type: 'offline', prompt: 'consent', state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' }).toString();
  return { url: url.toString() };
}
async function tokenRequest(cfg: Config, parameters: Record<string, string>) {
  const response = await fetch(TOKEN_URL, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, ...parameters }) });
  if (!response.ok) throw new Error('O Google não autorizou a conexão. Conecte novamente.');
  const result = await response.json() as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string };
  if (!result.access_token || !Number.isFinite(result.expires_in) || result.expires_in! <= 0) throw new Error('Resposta de autorização Google inválida.');
  return result;
}
export async function finishGoogleMcpOAuth(userId: string, code: string, encodedState: string): Promise<GoogleMcpStatus> {
  const cfg = requireConfig(); let state: OAuthState;
  try { state = unsealGoogleMcpData<OAuthState>(JSON.parse(Buffer.from(encodedState, 'base64url').toString('utf8')), cfg.key, 'oauth-state'); } catch { throw new Error('Autorização expirada ou inválida. Inicie novamente.'); }
  if (state.userId !== userId || !GOOGLE_MCP_IDS.includes(state.app) || state.expires < Date.now()) throw new Error('Autorização expirada ou de outra conta.');
  const result = await mcpMeter(userId, 'google', state.app)('oauth_token', () => tokenRequest(cfg, { grant_type: 'authorization_code', code, code_verifier: state.verifier, redirect_uri: cfg.redirectUri }));
  if (!result.scope || !scopesMatch(result.scope, state.app)) throw new Error('Permissão de leitura não concedida.');
  // Never use a broader or different token. OAuth consent is scoped to this app.
  const expectedScope = GOOGLE_MCP_APPS[state.app].scope;
  if (result.scope.trim().split(/\s+/).some(scope => scope !== expectedScope)) throw new Error('A autorização retornou permissões além do solicitado. Revise as permissões Google.');
  const value: Credentials = { accessToken: result.access_token!, refreshToken: result.refresh_token, scope: expectedScope, expires: Date.now() + result.expires_in! * 1000, toolNames: [] };
  await save(userId, state.app, cfg, value);
  return { app: state.app, status: 'authorized', toolNames: [] };
}
export async function verifyGoogleMcp(userId: string, app: GoogleMcpApp, preview = false): Promise<GoogleMcpStatus & { items?: import('./google-mcp').GoogleMcpPreviewItem[] }> {
  const cfg = requireConfig(); let value = await load(userId, app, cfg);
  if (!value) throw new Error('Conecte sua conta Google antes de verificar.');
  try {
    if (value.expires <= Date.now() + 60_000) {
      if (!value.refreshToken) throw new Error('Autorização expirada. Conecte novamente.');
      const refreshToken = value.refreshToken;
      const result = await mcpMeter(userId, 'google', app)('oauth_token', () => tokenRequest(cfg, { grant_type: 'refresh_token', refresh_token: refreshToken }));
      if (result.scope && result.scope.trim() !== value.scope) throw new Error('Permissões Google modificadas. Conecte novamente.');
      value = { ...value, accessToken: result.access_token!, refreshToken: result.refresh_token ?? value.refreshToken, expires: Date.now() + result.expires_in! * 1000 };
    }
    const { toolNames, items } = await checkGoogleMcp(app, value.accessToken, preview, fetch, mcpMeter(userId, 'google', app));
    const verifiedAt = new Date().toISOString();
    await save(userId, app, cfg, { ...value, verifiedAt, toolNames });
    return { app, status: 'verified', toolNames, verifiedAt, ...(preview ? { items } : {}) };
  } catch (error) {
    await save(userId, app, cfg, { ...value, verifiedAt: undefined, toolNames: [] });
    throw error;
  }
}
export async function disconnectGoogleMcp(userId: string, app: GoogleMcpApp) {
  const cfg = requireConfig(); const value = await load(userId, app, cfg);
  if (value) {
    await mcpMeter(userId, 'google', app)('oauth_revoke', async () => {
    const response = await fetch(REVOKE_URL, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: value.refreshToken ?? value.accessToken }) });
    if (!response.ok && response.status !== 400) throw new Error('Não foi possível revogar a autorização no Google. Tente novamente.');
    });
  }
  // Overwrite first so a failed storage removal cannot leave an active credential on disk.
  await storageProvider.writeJson(credentialPath(userId, app), null);
  await storageProvider.removeFiles([credentialPath(userId, app)]);
  return { app, status: 'disconnected' as const, toolNames: [] };
}
