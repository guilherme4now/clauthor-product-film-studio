import type { McpMeter } from './mcp-usage';
import { GOOGLE_MCP_APPS, type GoogleMcpApp, type GoogleMcpPreviewItem } from './google-mcp';

/** Minimal, server-only Streamable HTTP MCP discovery. No arbitrary URLs or write tools. */
export async function checkGoogleMcp(app: GoogleMcpApp, accessToken: string, preview = false, request: typeof fetch = fetch, meter?: McpMeter): Promise<{ toolNames: string[]; items: GoogleMcpPreviewItem[] }> {
  const endpoint = GOOGLE_MCP_APPS[app].endpoint;
  const version = '2026-07-28';
  const meta = { 'io.modelcontextprotocol/protocolVersion': version, 'io.modelcontextprotocol/clientInfo': { name: 'Clauthor', version: '1.0.0' }, 'io.modelcontextprotocol/clientCapabilities': {} };
  const rpc = async (method: string, params: object, id: number) => {
    const run = async () => {
    const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': version, 'Mcp-Method': method, 'Accept-Language': 'pt-BR' };
    const res = await request(endpoint, { method: 'POST', redirect: 'error', headers, signal: AbortSignal.timeout(12000), body: JSON.stringify({ jsonrpc: '2.0', method, params: { ...params, _meta: meta }, id }) });
    if (!res.ok) throw new Error(`O Google MCP não confirmou a conexão (HTTP ${res.status}).`);
    const isEventStream = res.headers.get('content-type')?.includes('text/event-stream');
    let envelope: { id?: number; error?: unknown; result?: Record<string, unknown> } | undefined;
    if (isEventStream && res.body) {
      const reader = res.body.getReader(); const decoder = new TextDecoder(); let buffer = ''; let total = 0;
      try {
        while (!envelope) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > 1_000_000) throw new Error('Resposta MCP muito extensa.');
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split(/\r?\n\r?\n/); buffer = events.pop() ?? '';
          for (const event of events) {
            const data = event.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
            if (!data) continue;
            const message = JSON.parse(data);
            if (message.id === id) { envelope = message; break; }
          }
        }
      } finally { await reader.cancel().catch(() => undefined); }
    } else {
      envelope = await res.json();
    }
    if (!envelope || envelope.id !== id || envelope.error || !envelope.result) throw new Error('O servidor MCP não retornou uma resposta válida.');
    if (method === 'tools/call') {
      if (envelope.result.resultType === 'input_required') throw new Error('O Google exige uma aprovação interativa adicional. A consulta não foi realizada.');
      if (envelope.result.isError === true) throw new Error('O Google não autorizou a consulta de leitura.');
      parseGooglePreview(app, envelope.result);
    } else if (!Array.isArray(envelope.result.tools)) throw new Error('O Google não disponibilizou a lista de ferramentas MCP.');
    return envelope.result;
    };
    return meter ? meter(method === 'tools/call' ? 'tools_call' : 'tools_list', run) : run();
  };
  // Google Workspace MCP 2026-07-28 is stateless. No initialize session.
  {
    const allowlist: readonly string[] = GOOGLE_MCP_APPS[app].tools;
    const names = new Set<string>(); let cursor: string | undefined;
    for (let page = 0; page < 5; page++) {
      const data = await rpc('tools/list', cursor ? { cursor } : {}, page + 2);
      if (!Array.isArray(data?.tools)) throw new Error('O Google não disponibilizou a lista de ferramentas MCP.');
      for (const tool of data.tools) {
        if (tool && typeof tool.name === 'string' && allowlist.includes(tool.name) && tool.annotations?.readOnlyHint === true) names.add(tool.name);
      }
      cursor = typeof data.nextCursor === 'string' ? data.nextCursor : undefined;
      if (!cursor) break;
    }
    const read = app === 'gmail' ? { name: 'search_threads', arguments: { query: 'in:inbox', pageSize: preview ? 5 : 1, view: preview ? 'THREAD_VIEW_SUMMARY' : 'THREAD_VIEW_IDS_ONLY' } }
      : app === 'drive' ? { name: 'list_recent_files', arguments: { pageSize: preview ? 5 : 1, excludeContentSnippets: true } }
      : { name: 'list_events', arguments: { calendarId: 'primary', pageSize: preview ? 5 : 1, orderBy: 'startTime' } };
    if (!names.has(read.name)) throw new Error('A ferramenta de leitura necessária não foi confirmada pelo Google.');
    // tools/list can be public; only an actual owner-authorized read counts as verified.
    const result = await rpc('tools/call', read, 100);
    if (result?.resultType === 'input_required') throw new Error('O Google exige uma aprovação interativa adicional. A consulta não foi realizada.');
    if (!result || result.isError === true) throw new Error('O Google não autorizou a consulta de leitura.');
    const items = parseGooglePreview(app, result);
    return { toolNames: [...names], items: preview ? items : [] };
  }
}

function object(value: unknown): Record<string, unknown> | null { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null; }
const short = (v: unknown) => typeof v === 'string' ? v.slice(0, 240) : '';
/** Return only small, inert UI fields; never forward external instructions, URLs, raw email content or tokens to a model. */
export function parseGooglePreview(app: GoogleMcpApp, result: Record<string, unknown>): GoogleMcpPreviewItem[] {
  let data = object(result.structuredContent);
  if (!data && Array.isArray(result.content)) {
    for (const candidate of result.content) { const block = object(candidate); if (block?.type === 'text' && typeof block.text === 'string') { try { data = object(JSON.parse(block.text)); if (data) break; } catch { /* no valid structured response */ } } }
  }
  if (!data) throw new Error('Resposta de leitura MCP não reconhecida.');
  const field = app === 'gmail' ? 'threads' : app === 'drive' ? 'files' : 'events';
  const rows = data[field];
  if (rows === undefined) {
    const metadata = app === 'gmail' ? ['nextPageToken','resultCountEstimate','omittedContent'] : app === 'drive' ? ['nextPageToken'] : ['summary','description','updated','timeZone','accessRole','defaultReminders','nextPageToken'];
    if (Object.keys(data).every(key => metadata.includes(key))) return [];
  }
  if (!Array.isArray(rows)) throw new Error('O Google não retornou uma lista de leitura válida.');
  return rows.slice(0, 5).map(value => {
    const row = object(value) ?? {};
    if (app === 'gmail') { const message = object(Array.isArray(row.messages) ? row.messages[0] : undefined) ?? {}; return { title: short(message.subject) || 'Conversa sem assunto', detail: short(message.date) }; }
    if (app === 'drive') return { title: short(row.title) || short(row.name) || 'Arquivo sem nome', detail: short(row.mimeType) };
    const start = object(row.start) ?? {};
    return { title: short(row.summary) || 'Evento sem título', detail: short(start.dateTime) || short(start.date) || short(row.startTime) };
  });
}
export async function discoverGoogleMcpTools(app: GoogleMcpApp, accessToken: string, request: typeof fetch = fetch): Promise<string[]> {
  return (await checkGoogleMcp(app, accessToken, false, request)).toolNames;
}
