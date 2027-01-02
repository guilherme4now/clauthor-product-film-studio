import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { beginComposio, cancelComposio, disconnectComposio, finishComposio, listComposioStatus, parseComposioPreview, previewComposio } from '@/lib/plugins/composio.server';
import { COMPOSIO_CATALOG } from '@/lib/plugins/composio';
import { detectChatApp } from '@/lib/chat/universal-intent';
vi.mock('@/lib/plugins/mcp-usage.server', () => ({mcpMeter: () => (_operation: string, run: () => Promise<unknown>) => run()}));
const mock = vi.hoisted(() => ({ records: new Map<string, unknown>(), slots: new Set<string>(), failStorage: false, fullGlobal: false, calls: [] as string[] }));
vi.mock('@/lib/ai/providers.server', () => ({ storageProvider: {
  readJsonStrict: async (path: string, fallback: unknown) => mock.records.has(path) ? mock.records.get(path) : fallback,
  writeJson: async (path: string, value: unknown) => { mock.records.set(path, structuredClone(value)); },
  withExclusiveWrite: async (_path: string, execute: () => Promise<unknown>) => execute(),
} }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { storage: { from: () => ({
  list: async (prefix: string, { limit }: { limit: number }) => mock.failStorage ? { error: { message: 'offline' } } : ({ data: mock.fullGlobal && prefix.endsWith('/global') ? Array.from({length:limit}, (_,i) => ({name:`slot-${i}.json`})) : [...mock.slots].filter(path => path.startsWith(`${prefix}/`)).map(path => ({ name: path.split('/').at(-1) })).slice(0, limit), error: null }),
  upload: async (path: string, _data: unknown, options: {upsert: boolean}) => { expect(options.upsert).toBe(false); if (mock.slots.has(path)) return { error: {statusCode: '409', message:'duplicate'} }; mock.slots.add(path); return { error: null }; },
}) } } }));
const userId = (user: string) => `clauthor-v1-${createHash('sha256').update(user).digest('hex')}`;
const json = (value: unknown, status = 200) => Response.json(value, { status });
function provider(overrides: { wrongOwner?: boolean; wrongCallback?: boolean; broadScope?: boolean; badLink?: boolean; failedRead?: boolean; deniedCallback?: boolean; shared?: boolean; inactive?: boolean } = {}) {
  const request = vi.fn(async (input: string, init: RequestInit) => {
    const path = input.replace('https://backend.composio.dev/api/v3.1', ''); mock.calls.push(path);
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    expect((init.headers as Record<string,string>)['x-api-key']).toBe('server-secret');
    expect(init.redirect).toBe('error');
    if (path === '/connected_accounts/link') {
      expect(body).toEqual({auth_config_id:'ac_github', user_id:userId('alice'), callback_url:'https://clauthor.com/space?mcp_composio=1'});
      return json({ connected_account_id:'ca_alice', redirect_url:overrides.badLink ? 'https://evil.test/link/x' : 'https://connect.composio.dev/link/ln_test' }, 201);
    }
    if (path === '/connected_accounts/complete_auth') {
      expect(body.user_id).toBe(userId('alice'));
      return overrides.deniedCallback ? json({},400) : json({connected_account_id:overrides.wrongCallback ? 'ca_other' : 'ca_alice', toolkit_slug:'github'});
    }
    if (path === '/connected_accounts/ca_alice') return json({ id:'ca_alice', user_id:userId(overrides.wrongOwner ? 'bob' : 'alice'), toolkit:{slug:'github'}, auth_config:{id:'ac_github',auth_scheme:'OAUTH2',is_disabled:false}, status:overrides.inactive?'EXPIRED':'ACTIVE', experimental:{account_type:overrides.shared?'SHARED':'PRIVATE'}, requested_scopes:overrides.broadScope?['read:user','repo']:['read:user'], state:{token:'private-value'} });
    if (path === `/tools/execute/${COMPOSIO_CATALOG.github.tool}`) {
      expect(body).toEqual({user_id:userId('alice'),connected_account_id:'ca_alice',version:COMPOSIO_CATALOG.github.version,arguments:COMPOSIO_CATALOG.github.args});
      return json({successful:!overrides.failedRead, data:{repositories:[{full_name:'alice/public',private:false,secret:'never-return'},{full_name:'alice/private',private:true}]}});
    }
    if (path === '/connected_accounts/ca_alice?revoke_on_delete=true' && init.method === 'DELETE') return json({});
    throw new Error(`unexpected ${path}`);
  });
  vi.stubGlobal('fetch', request);
  return request;
}
async function authorized() { provider(); await beginComposio('alice','github'); await finishComposio('alice','opaque-session'); }
beforeEach(() => { mock.records.clear(); mock.slots.clear(); mock.calls.length=0; mock.failStorage=false;mock.fullGlobal=false; for(const [k,v] of Object.entries({COMPOSIO_PILOT_ENABLED:'true',COMPOSIO_API_KEY:'server-secret',COMPOSIO_GITHUB_AUTH_CONFIG_ID:'ac_github',COMPOSIO_NOTION_AUTH_CONFIG_ID:'',COMPOSIO_SLACK_AUTH_CONFIG_ID:'',SUPABASE_URL:'https://supabase.example',SUPABASE_SERVICE_ROLE_KEY:'service-key'})) vi.stubEnv(k,v); });
afterEach(() => {vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe('Composio curated pilot', () => {
  it('disabled by default; never calls provider when not configured', async () => {
    const fetch=provider();vi.stubEnv('COMPOSIO_PILOT_ENABLED','false');
    expect((await listComposioStatus('alice')).every(item=>item.status==='setup_required')).toBe(true);
    await expect(beginComposio('alice','github')).rejects.toThrow('configuração');expect(fetch).not.toHaveBeenCalled();
  });
  it('uses an owner-bound link and requires the callback before any read', async () => {
    const fetch=provider();expect(await beginComposio('alice','github')).toEqual({url:'https://connect.composio.dev/link/ln_test'});
    await expect(previewComposio('alice','github')).rejects.toThrow('autorize');
    await expect(finishComposio('bob','opaque-session')).rejects.toThrow('inválida');
    expect(fetch).toHaveBeenCalledTimes(1);
    await expect(finishComposio('alice','opaque-session')).resolves.toEqual({app:'github'});
    expect((await listComposioStatus('alice'))[0].status).toBe('authorized');
    expect((await listComposioStatus('bob'))[0].status).toBe('disconnected');
    await expect(previewComposio('bob','github')).rejects.toThrow('autorize');
    expect(await previewComposio('alice','github')).toMatchObject({items:[{title:'alice/public'}]});
    expect((await listComposioStatus('alice'))[0].status).toBe('verified');
    expect(JSON.stringify([...mock.records.values()])).not.toContain('private-value');
    expect(JSON.stringify([...mock.records.values()])).not.toContain('alice/public');
    await expect(finishComposio('alice','opaque-session')).rejects.toThrow('inválida');
    await disconnectComposio('alice','github');expect((await listComposioStatus('alice'))[0].status).toBe('disconnected');
  });
  it.each([{wrongCallback:true},{wrongOwner:true},{broadScope:true},{deniedCallback:true},{shared:true},{inactive:true}])('rejects wrong/unsafe callbacks: %j', async flags => {
    provider(flags);await beginComposio('alice','github');await expect(finishComposio('alice','opaque')).rejects.toThrow();
    expect((await listComposioStatus('alice'))[0].status).toBe('disconnected');await expect(previewComposio('alice','github')).rejects.toThrow();
    expect(mock.calls.some(path=>path.includes('/tools/execute/'))).toBe(false);
  });
  it('rejects wrong link host and unsafe receipt changes', async () => {
    provider({badLink:true});await expect(beginComposio('alice','github')).rejects.toThrow('Link');
    await authorized();const key=[...mock.records.keys()].find(key=>key.endsWith('/github.json'))!;
    mock.records.set(key,{payload:'{"id":"ca_bob"}',mac:'00'.repeat(32)});
    await expect(previewComposio('alice','github')).rejects.toThrow('validar');
  });
  it('can cancel a pending attempt and rejects its callback afterward', async () => {
    provider();await beginComposio('alice','github');await cancelComposio('alice');
    expect(mock.calls).toContain('/connected_accounts/ca_alice?revoke_on_delete=true');
    await expect(finishComposio('alice','opaque')).rejects.toThrow('inválida');
  });
  it('keeps daily account and global caps persistent; disconnect remains available', async () => {
    await authorized();for(let i=0;i<8;i++) await previewComposio('alice','github');
    const previous=mock.calls.length;await expect(previewComposio('alice','github')).rejects.toThrow('Limite diário');expect(mock.calls.length).toBe(previous);
    await disconnectComposio('alice','github');
    mock.records.clear();mock.slots.clear();mock.fullGlobal=true;
    const count=mock.calls.length;await expect(beginComposio('alice','github')).rejects.toThrow('Limite diário');expect(mock.calls.length).toBe(count);
  });
  it('fails closed on quota storage failure and invalidates stale verification on read errors', async () => {
    const fetch=provider();mock.failStorage=true;await expect(beginComposio('alice','github')).rejects.toThrow('Controle');expect(fetch).not.toHaveBeenCalled();
    mock.failStorage=false;await authorized();await previewComposio('alice','github');provider({failedRead:true});
    await expect(previewComposio('alice','github')).rejects.toThrow('não confirmou');expect((await listComposioStatus('alice'))[0].status).toBe('authorized');
  });
  it('normalizes only allowed metadata and routes chat requests without running a tool', () => {
    expect(parseComposioPreview('slack',{successful:true,data:{channels:[{name:'general',is_private:false,topic:'hidden'},{name:'private',is_private:true}]}})).toEqual([{title:'general'}]);
    expect(parseComposioPreview('notion',{successful:true,data:{results:[{properties:{Custom:{type:'title',title:[{plain_text:'Manual'}]}},other:'hidden'}]}})).toEqual([{title:'Manual'}]);
    expect(()=>parseComposioPreview('notion',{successful:true,data:{error:'denied'}})).toThrow();
    expect(detectChatApp('Conecte meu GitHub')).toBe('github');expect(detectChatApp('Ver meus canais do Slack')).toBe('slack');expect(detectChatApp('Conecte o Notion')).toBe('notion');expect(detectChatApp('Quero criar um site com GitHub')).toBeUndefined();
  });
});
