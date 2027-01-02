import { DIRECT_GITHUB_ENDPOINT } from './direct-mcp';
import type { McpMeter } from './mcp-usage';
const VERSION='2026-07-28';
const TOOLS=['get_me','search_repositories'] as const;
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
async function readEnvelope(response:Response,id:number){
  if(!response.ok)throw new Error(`O GitHub MCP não confirmou a consulta (HTTP ${response.status}).`);
  if(!response.body)throw new Error('Resposta MCP vazia.');
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',total=0;const sse=response.headers.get('content-type')?.includes('text/event-stream');
  try{
    while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>1_000_000)throw new Error('Resposta MCP excedeu o limite.');buffer+=decoder.decode(value,{stream:true});if(sse){const events=buffer.split(/\r?\n\r?\n/);buffer=events.pop()??'';for(const event of events){const data=event.split(/\r?\n/).filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n');if(!data)continue;const parsed=object(JSON.parse(data));if(parsed.id===id)return parsed;}}}
    if(sse)throw new Error('Resposta MCP não confirmada.');return object(JSON.parse(buffer+decoder.decode()));
  }finally{await reader.cancel().catch(()=>undefined);}
}
function structured(result:Record<string,unknown>):Record<string,unknown>{
  if(result.structuredContent&&typeof result.structuredContent==='object')return object(result.structuredContent);
  if(Array.isArray(result.content))for(const value of result.content){const block=object(value);if(block.type==='text'&&typeof block.text==='string'){try{const parsed=JSON.parse(block.text);if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))return object(parsed);}catch{/* skip unstructured content */}}}
  throw new Error('Resposta GitHub MCP não reconhecida.');
}
/** Fixed provider, tool names and arguments; no arbitrary network destination or executable tool input. */
export async function queryDirectGithub(accessToken:string,meter:McpMeter,request:typeof fetch=fetch){
  const meta={'io.modelcontextprotocol/protocolVersion':VERSION,'io.modelcontextprotocol/clientInfo':{name:'Clauthor',version:'1.0.0'},'io.modelcontextprotocol/clientCapabilities':{}};
  async function rpc(method:'tools/list'|'tools/call',params:object,id:number){
    return meter(method==='tools/list'?'tools_list':'tools_call',async()=>{
      const response=await request(DIRECT_GITHUB_ENDPOINT,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15_000),headers:{Authorization:`Bearer ${accessToken}`,'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':VERSION,'Mcp-Method':method,'X-MCP-Readonly':'true','X-MCP-Tools':TOOLS.join(',')},body:JSON.stringify({jsonrpc:'2.0',id,method,params:{...params,_meta:meta}})});
      const envelope=await readEnvelope(response,id),result=object(envelope.result);
      if(envelope.id!==id||envelope.error||!envelope.result||result.isError===true||result.resultType==='input_required')throw new Error('O GitHub MCP não confirmou a leitura.');
      if(method==='tools/list'&&!Array.isArray(result.tools))throw new Error('Catálogo GitHub MCP inválido.');
      return method==='tools/call'?structured(result):result;
    });
  }
  const discovered=new Set<string>();let cursor:string|undefined;
  for(let i=0;i<5;i++){const listed=await rpc('tools/list',cursor?{cursor}:{},i+1);for(const tool of listed.tools as unknown[]){const item=object(tool);if(TOOLS.includes(item.name as typeof TOOLS[number])&&object(item.annotations).readOnlyHint===true)discovered.add(String(item.name));}cursor=typeof listed.nextCursor==='string'?listed.nextCursor:undefined;if(!cursor)break;}
  if(!TOOLS.every(tool=>discovered.has(tool)))throw new Error('As ferramentas de leitura GitHub não foram confirmadas.');
  const profile=await rpc('tools/call',{name:'get_me',arguments:{}},20);
  const login=profile.login;
  if(typeof login!=='string'||!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(login))throw new Error('O GitHub MCP não confirmou a conta autenticada.');
  const result=await rpc('tools/call',{name:'search_repositories',arguments:{query:`user:${login} is:public`,perPage:5,minimal_output:false}},21);
  if(!Array.isArray(result.items))throw new Error('O GitHub MCP não retornou a lista de repositórios.');
  const items=result.items.slice(0,5).flatMap(value=>{const repo=object(value);return repo.private===false&&typeof repo.full_name==='string'&&repo.full_name.toLowerCase().startsWith(`${login.toLowerCase()}/`)?[{title:repo.full_name.slice(0,180)}]:[];});
  return {login,items};
}
