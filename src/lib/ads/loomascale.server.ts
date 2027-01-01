// Server-only foundation. Never expose credentials or raw MCP tools to the browser.
const ENDPOINT = "https://api.loomascale.com/mcp";
type Rpc = { jsonrpc?: string; id?: number; result?: unknown; error?: unknown };
export type AdsTool = { name: string; description?: string; inputSchema?: unknown };

export function createLoomaScaleDiscovery(accessToken: string) {
  if (process.env.CLAUTHOR_ADS_ENABLED !== "true") throw new Error("Clauthor Ads desativado");
  if (!accessToken.trim() || /[\r\n]/.test(accessToken)) throw new Error("Conexão necessária");
  let session: string | null = null;
  let protocol = "2025-03-26";
  let id = 0;
  async function rpc(method: string, params: Record<string, unknown>, notification = false): Promise<unknown> {
    const requestId = ++id;
    const headers: Record<string,string> = {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": protocol,
    };
    if (session) headers["Mcp-Session-Id"] = session;
    const response = await fetch(ENDPOINT, {
      method: "POST", headers, redirect: "error", signal: AbortSignal.timeout(20000),
      body: JSON.stringify({jsonrpc:"2.0", ...(notification ? {} : {id:requestId}), method, params}),
    });
    if (!response.ok) throw new Error("LoomaScale indisponível: HTTP " + response.status);
    session = response.headers.get("Mcp-Session-Id") ?? session;
    if (notification) return;
    let message: Rpc | undefined;
    if (response.headers.get("content-type")?.includes("text/event-stream")) {
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Resposta MCP vazia");
      const decoder = new TextDecoder();
      let buffer = "";
      try {
        while (!message) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buffer += decoder.decode(chunk.value, {stream:true});
          if (buffer.length > 2_000_000) throw new Error("Resposta MCP excede limite");
          buffer = buffer.replace(/\r\n/g,"\n");
          let boundary: number;
          while ((boundary = buffer.indexOf("\n\n")) >= 0) {
            const event = buffer.slice(0,boundary);
            buffer = buffer.slice(boundary+2);
            const data = event.split("\n").filter(line=>line.startsWith("data:")).map(line=>line.slice(5).trimStart()).join("\n");
            if (!data) continue;
            const parsed = JSON.parse(data) as Rpc;
            if (parsed.id === requestId) { message = parsed; break; }
          }
        }
      } finally { await reader.cancel().catch(()=>{}); }
    } else { message = await response.json() as Rpc; }
    if (!message || message.id !== requestId || message.error || message.jsonrpc !== "2.0") throw new Error("Falha no protocolo MCP");
    return message.result;
  }
  return {
    // Discovery only. Tool execution deliberately unavailable until tenant authorization,
    // durable approval, account binding and spend limits are implemented.
    async listTools(): Promise<AdsTool[]> {
      const init = await rpc("initialize",{protocolVersion:protocol,capabilities:{},clientInfo:{name:"clauthor-ads",version:"0.1.0"}}) as {protocolVersion?:string};
      if (!init?.protocolVersion || !["2025-03-26","2025-06-18","2025-11-25"].includes(init.protocolVersion)) throw new Error("Versão MCP incompatível");
      protocol = init.protocolVersion;
      await rpc("notifications/initialized",{},true);
      const tools: AdsTool[] = [];
      let cursor: string | undefined;
      for(let page=0;page<20;page++){
        const result = await rpc("tools/list",cursor?{cursor}:{}) as {tools?:AdsTool[];nextCursor?:string};
        if(!Array.isArray(result?.tools)) throw new Error("Catálogo MCP inválido");
        tools.push(...result.tools);
        cursor=result.nextCursor;
        if(!cursor) return tools;
      }
      throw new Error("Catálogo MCP excede limite");
    }
  };
}
