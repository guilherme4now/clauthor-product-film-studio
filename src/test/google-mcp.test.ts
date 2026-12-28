import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { discoverGoogleMcpTools, parseGooglePreview } from '@/lib/plugins/google-mcp-transport.server';
import { beginGoogleMcpOAuth, finishGoogleMcpOAuth, sealGoogleMcpData, unsealGoogleMcpData } from '@/lib/plugins/google-mcp.server';
import { GOOGLE_MCP_APPS } from '@/lib/plugins/google-mcp';
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
function setup() {
  vi.stubEnv('GOOGLE_MCP_CLIENT_ID', 'client-a'); vi.stubEnv('GOOGLE_MCP_CLIENT_SECRET', 'test-secret');
  vi.stubEnv('GOOGLE_MCP_REDIRECT_URI', 'https://clauthor.com/space?mcp_google=1');
  vi.stubEnv('GOOGLE_MCP_ENCRYPTION_KEY', '01'.repeat(32));
  vi.stubEnv('SUPABASE_URL', 'https://example.invalid'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'fake-service');
}
describe('Google MCP connection security', () => {
  it('uses explicit read scope, PKCE, fixed official origin, and encrypted state', () => {
    setup(); const url = new URL(beginGoogleMcpOAuth('alice', 'gmail').url);
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('scope')).toBe(GOOGLE_MCP_APPS.gmail.scope);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('redirect_uri')).toBe('https://clauthor.com/space?mcp_google=1');
    expect(url.toString()).not.toContain('test-secret'); expect(url.toString()).not.toContain('alice');
  });
  it('fails closed on unsafe redirect configuration and wrong account before any token request', async () => {
    setup(); const state = new URL(beginGoogleMcpOAuth('alice', 'drive').url).searchParams.get('state')!;
    const request = vi.fn(); vi.stubGlobal('fetch', request);
    await expect(finishGoogleMcpOAuth('bob', 'test-code', state)).rejects.toThrow('outra conta');
    await expect(finishGoogleMcpOAuth('alice', 'test-code', state + 'modified')).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
    vi.stubEnv('GOOGLE_MCP_REDIRECT_URI', 'https://clauthor.com/unsafe');
    expect(() => beginGoogleMcpOAuth('alice','gmail')).toThrow('administrador');
  });
  it('encrypts credentials and prevents cross-user or cross-app decryption', () => {
    const key = randomBytes(32), encrypted = sealGoogleMcpData({ token: 'secret' }, key, 'credential:alice:gmail');
    expect(JSON.stringify(encrypted)).not.toContain('secret');
    expect(unsealGoogleMcpData(encrypted, key, 'credential:alice:gmail')).toEqual({ token: 'secret' });
    expect(() => unsealGoogleMcpData(encrypted, key, 'credential:bob:gmail')).toThrow();
    expect(() => unsealGoogleMcpData(encrypted, key, 'credential:alice:drive')).toThrow();
  });
  it('uses stateless MCP discovery and real read while excluding every write tool', async () => {
    const methods: string[] = [];
    const request = vi.fn(async (endpoint: string, options: RequestInit) => {
      expect(endpoint).toBe(GOOGLE_MCP_APPS.gmail.endpoint);
      expect((options.headers as Record<string,string>).Authorization).toBe('Bearer token');
      if (options.method === 'DELETE') return new Response(null, { status: 204 });
      const rpc = JSON.parse(options.body as string); methods.push(rpc.method);
      if (rpc.method === 'notifications/initialized') return new Response(null, { status: 202 });
      const result = rpc.method === 'tools/call' ? { structuredContent: { threads: [] } } : rpc.method === 'initialize' ? { protocolVersion: '2025-03-26', capabilities: { tools: {} } } : { tools: [{name:'send_message',annotations:{readOnlyHint:true}},{name:'search_threads',annotations:{readOnlyHint:true}},{name:'get_thread',annotations:{readOnlyHint:false}}] };
      return Response.json({jsonrpc:'2.0',id:rpc.id,result}, {headers:{'Mcp-Session-Id':'session'}});
    });
    expect(await discoverGoogleMcpTools('gmail', 'token', request as typeof fetch)).toEqual(['search_threads']);
    expect(methods).toEqual(['tools/list','tools/call']);
    expect(request.mock.calls.every(([,options])=>(options.headers as Record<string,string>)['MCP-Protocol-Version']==='2026-07-28')).toBe(true);
  });
  it('limits external data to safe display fields and does not accept unstructured output', () => {
    expect(parseGooglePreview('gmail', { structuredContent: { threads: [{ messages: [{ subject: 'Hello', date: '2026-12-27', body: 'private content', sender: 'private@example.com' }] }] } })).toEqual([{title:'Hello',detail:'2026-12-27'}]);
    expect(parseGooglePreview('calendar', { structuredContent: { summary: 'My calendar', timeZone: 'America/Sao_Paulo' } })).toEqual([]);
    expect(() => parseGooglePreview('gmail', { content: [{ type:'text',text:'permission denied' }] })).toThrow();
  });
  it('does not accept public discovery when the actual authenticated read is denied', async () => {
    const request = vi.fn(async (_endpoint: string, options: RequestInit) => {
      const rpc = JSON.parse(options.body as string);
      if (rpc.method === 'notifications/initialized') return new Response(null, { status: 202 });
      const result = rpc.method === 'initialize' ? { protocolVersion: '2025-03-26' } : rpc.method === 'tools/list' ? { tools: [{name:'search_threads',annotations:{readOnlyHint:true}}] } : { isError:true,content:[{type:'text',text:'Permission denied'}] };
      return Response.json({jsonrpc:'2.0',id:rpc.id,result});
    });
    await expect(discoverGoogleMcpTools('gmail','invalid',request as typeof fetch)).rejects.toThrow('não autorizou');
  });
  it('never marks an invalid token, empty list or JSON-RPC error as connected', async () => {
    const denied = vi.fn(async () => new Response(null, {status:401}));
    await expect(discoverGoogleMcpTools('drive','invalid',denied as typeof fetch)).rejects.toThrow('HTTP 401');
    const invalid = vi.fn(async (_endpoint:string, options: RequestInit) => {
      const rpc = JSON.parse(options.body as string);
      return Response.json({jsonrpc:'2.0',id:rpc.id,error:{code:-32601,message:'Unavailable'}});
    });
    await expect(discoverGoogleMcpTools('drive','invalid',invalid as typeof fetch)).rejects.toThrow('resposta válida');
  });
});
