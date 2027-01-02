import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { z } from 'zod';
import { MCP_USAGE_EVENT, MCP_USAGE_APPS, MCP_USAGE_OPERATIONS, MCP_USAGE_PROVIDERS, aggregateMcpUsage, type McpMeter, type McpUsageApp, type McpUsageProvider, type McpUsageEntry, type McpUsageReport, type McpAdapterStatus } from './mcp-usage';

const EVENT=MCP_USAGE_EVENT;
const MAX_ROWS=20_000;
const PAGE=500;
const payloadSchema=z.object({id:z.string().uuid(),accountId:z.string().min(1).max(128),provider:z.enum(MCP_USAGE_PROVIDERS),app:z.enum(MCP_USAGE_APPS),operation:z.enum(MCP_USAGE_OPERATIONS),at:z.string().datetime(),outcome:z.enum(['pending','success','error']),durationMs:z.number().int().nonnegative().max(86_400_000).nullable()}).strict();
const signedSchema=z.object({entry:payloadSchema,signature:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
function sign(entry:McpUsageEntry) {
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!key) throw new Error('Registro seguro de MCP indisponível.');
  return createHmac('sha256',key).update('clauthor:mcp-usage:v1:').update(JSON.stringify(payloadSchema.parse(entry))).digest('hex');
}
function signed(entry:McpUsageEntry){return {entry,signature:sign(entry)};}
export function verifiedMcpUsageRow(row:{id:string;user_id:string;metadata:unknown}):McpUsageEntry|null {
  const parsed=signedSchema.safeParse(row.metadata);if(!parsed.success)return null;
  const {entry,signature}=parsed.data;
  if(entry.id!==row.id||entry.accountId!==row.user_id)return null;
  try {return timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(sign(entry),'hex'))?entry:null;} catch{return null;}
}
/** Reserve a durable audit row before the external operation. No query contents, tokens or provider response are saved. */
export function mcpMeter(accountId:string,provider:McpUsageProvider,app:McpUsageApp,allowRevocationCheck=false):McpMeter {
  return async (operation,run)=>{
    const initial:McpUsageEntry={id:randomUUID(),accountId,provider,app,operation,at:new Date().toISOString(),outcome:'pending',durationMs:null};
    const revocation=operation==='oauth_revoke'||operation==='disconnect'||(allowRevocationCheck&&operation==='account_check');
    let recorded=false;
    try {
      const {error}=await supabaseAdmin.from('audit_logs').insert({id:initial.id,user_id:accountId,event_type:EVENT,metadata:signed(initial)});
      if(error)throw new Error('audit unavailable');recorded=true;
    } catch {if(!revocation)throw new Error('Monitoramento MCP indisponível. Nenhuma chamada externa foi realizada.');console.warn('[MCP usage] revocation permitted without audit');}
    const start=Date.now();let outcome:McpUsageEntry['outcome']='error';
    try {const value=await run();outcome='success';return value;}
    finally {
      if(recorded){
        try {
          const done:McpUsageEntry={...initial,outcome,durationMs:Math.min(86_400_000,Math.max(0,Date.now()-start))};
          const {data,error}=await supabaseAdmin.from('audit_logs').update({metadata:signed(done)}).eq('id',initial.id).eq('user_id',accountId).eq('event_type',EVENT).select('id').maybeSingle();
          // Keep the initial pending row if completion was lost: don't retry an already executed provider call.
          if(error||!data)console.warn('[MCP usage] result not confirmed');
        }catch{console.warn('[MCP usage] result not confirmed');}
      }
    }
  };
}
export async function getAdminMcpUsage(userId:string,days:1|7|30,accountFilter?:string):Promise<McpUsageReport>{
  const {data:role,error:roleError}=await supabaseAdmin.from('user_roles').select('role').eq('user_id',userId).eq('role','admin').maybeSingle();
  if(roleError||!role)throw new Error('Acesso restrito ao administrador.');
  const through=new Date().toISOString();const start=new Date();start.setUTCHours(0,0,0,0);start.setUTCDate(start.getUTCDate()-days+1);const from=start.toISOString();
  const entries:McpUsageEntry[]=[];let rejectedRows=0,scannedRows=0,truncated=false;
  for(let offset=0;offset<=MAX_ROWS;offset+=PAGE){
    let query=supabaseAdmin.from('audit_logs').select('id,user_id,metadata,created_at').eq('event_type',EVENT).gte('created_at',from).lte('created_at',through);
    if(accountFilter)query=query.eq('user_id',accountFilter);
    const {data,error}=await query.order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,Math.min(offset+PAGE-1,MAX_ROWS));
    if(error||!data)throw new Error('Não foi possível consultar o consumo MCP.');
    if(!data.length)break;
    for(const row of data){if(scannedRows>=MAX_ROWS){truncated=true;break;}scannedRows++;const entry=verifiedMcpUsageRow(row);if(entry&&entry.at>=from&&entry.at<=through&&(!accountFilter||entry.accountId===accountFilter))entries.push(entry);else rejectedRows++;}
    if(truncated||data.length<PAGE)break;
  }
  const summary=aggregateMcpUsage(entries);const accountLabels:Record<string,string>={};
  if(summary.accounts.length){
    try{const {data}=await supabaseAdmin.from('company_profiles').select('id,company_name,full_name').in('id',summary.accounts.map(account=>account.accountId));for(const row of data??[]){const label=row.company_name||row.full_name;if(label)accountLabels[row.id]=label.slice(0,160);}}catch{/* identifiers remain available even if profiles are unavailable */}
  }
  const env=process.env;
  const googleReady=Boolean(env.GOOGLE_MCP_CLIENT_ID?.trim()&&env.GOOGLE_MCP_CLIENT_SECRET?.trim()&&env.GOOGLE_MCP_REDIRECT_URI?.trim()&&/^[a-f0-9]{64}$/i.test(env.GOOGLE_MCP_ENCRYPTION_KEY?.trim()??'')&&env.SUPABASE_URL&&env.SUPABASE_SERVICE_ROLE_KEY);
  const directReady=Boolean(env.GITHUB_MCP_CLIENT_ID?.trim()&&env.GITHUB_MCP_CLIENT_SECRET?.trim()&&/^[a-f0-9]{64}$/i.test(env.MCP_DIRECT_ENCRYPTION_KEY?.trim()||env.GOOGLE_MCP_ENCRYPTION_KEY?.trim()||'')&&env.SUPABASE_URL&&env.SUPABASE_SERVICE_ROLE_KEY);
  const adapters:McpAdapterStatus[]=[...(['gmail','drive','calendar'] as const).map(app=>({app,provider:'google' as const,status:googleReady?'configured' as const:'setup_required' as const})),{app:'github',provider:'direct',status:!directReady?'setup_required':env.DIRECT_GITHUB_MCP_ENABLED==='true'?'configured':'disabled'},{app:'slack',provider:'direct',status:'not_implemented'},{app:'notion',provider:'direct',status:'not_implemented'}];
  for(const app of ['github','slack','notion'] as const){if(env.COMPOSIO_PILOT_ENABLED==='true'||summary.apps.some(row=>row.provider==='composio'&&row.app===app)){adapters.push({app,provider:'composio',status:env.COMPOSIO_PILOT_ENABLED!=='true'?'disabled':env.COMPOSIO_API_KEY?.trim()&&/^ac_[A-Za-z0-9_-]{1,128}$/.test(env[`COMPOSIO_${app.toUpperCase()}_AUTH_CONFIG_ID`]?.trim()??'')?'configured':'setup_required'});}}
  return {...summary,adapters,from,through,truncated,rejectedRows,costStatus:'not_reported_by_provider',scannedRows,accountLabels};
}
