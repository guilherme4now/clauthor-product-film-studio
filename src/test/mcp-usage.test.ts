import {beforeEach,afterEach,describe,expect,it,vi} from 'vitest';
import {mcpMeter,getAdminMcpUsage,verifiedMcpUsageRow} from '@/lib/plugins/mcp-usage.server';
import {aggregateMcpUsage} from '@/lib/plugins/mcp-usage';
const mock=vi.hoisted(()=>({rows:[] as any[],admin:true,failInsert:false,failUpdate:false,queries:0}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{from:(table:string)=>{
 if(table==='user_roles'){const query={select:()=>query,eq:()=>query,maybeSingle:async()=>({data:mock.admin?{role:'admin'}:null,error:null})};return query;}
 if(table==='company_profiles')return {select:()=>({in:async()=>({data:[{id:'alice',company_name:'Empresa Alice'}]})})};
 if(table!=='audit_logs')throw Error('unexpected table');
 let filters:Record<string,string>={},newMetadata:unknown;const query={insert:async(row:any)=>{if(mock.failInsert)return {error:{message:'storage error'}};mock.rows.push({...structuredClone(row),created_at:new Date().toISOString()});return {error:null};},update:(values:any)=>{newMetadata=values.metadata;return query;},eq:(key:string,value:string)=>{filters[key]=value;return query;},select:()=>query,maybeSingle:async()=>{const row=mock.rows.find(row=>row.id===filters.id);if(mock.failUpdate||!row)return {data:null,error:{message:'unavailable'}};row.metadata=structuredClone(newMetadata);return {data:{id:row.id},error:null};},gte:()=>query,lte:()=>query,order:()=>query,range:async(start:number,end:number)=>{mock.queries++;return {data:mock.rows.filter(row=>!filters.user_id||row.user_id===filters.user_id).slice(start,end+1),error:null};}};return query;
}}}));
beforeEach(()=>{vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','fake-service-key');mock.rows=[];mock.admin=true;mock.failInsert=false;mock.failUpdate=false;mock.queries=0;});
afterEach(()=>vi.unstubAllEnvs());
describe('MCP server usage telemetry',()=>{
 it('records before a provider call and persists only signed metadata, then reports by account and app',async()=>{
   const run=vi.fn(async()=>{expect(mock.rows).toHaveLength(1);expect(mock.rows[0].metadata.entry.outcome).toBe('pending');return {email:'secret@example.test',token:'never-record'};});
   await expect(mcpMeter('alice','google','gmail')('tools_call',run)).resolves.toEqual({email:'secret@example.test',token:'never-record'});
   await mcpMeter('bob','direct','github')('tools_list',async()=>true);
   await expect(mcpMeter('alice','composio','slack')('tools_call',async()=>{throw new Error('confidential provider data');})).rejects.toThrow('confidential');
   expect(JSON.stringify(mock.rows)).not.toMatch(/secret@example|never-record|confidential provider data/);
   const all=await getAdminMcpUsage('admin',1);expect(all.totals).toEqual({calls:3,success:2,error:1,pending:0,toolCalls:2});expect(all.accountCount).toBe(2);expect(all.accountLabels.alice).toBe('Empresa Alice');expect(all.costStatus).toBe('not_reported_by_provider');
   expect((await getAdminMcpUsage('admin',1,'alice')).totals.calls).toBe(2);
 });
 it('denies non-admins before querying the usage audit',async()=>{mock.admin=false;await expect(getAdminMcpUsage('ordinary-user',7)).rejects.toThrow('administrador');expect(mock.queries).toBe(0);});
 it('does not invoke a paid/read operation if the audit reservation fails, but permits revocation',async()=>{mock.failInsert=true;const run=vi.fn(async()=>true);await expect(mcpMeter('alice','google','drive')('tools_call',run)).rejects.toThrow('Nenhuma chamada');expect(run).not.toHaveBeenCalled();await expect(mcpMeter('alice','google','drive')('oauth_revoke',run)).resolves.toBe(true);expect(run).toHaveBeenCalledOnce();});
 it('does not retry a completed provider request when its audit update fails',async()=>{mock.failUpdate=true;const run=vi.fn(async()=>true);await expect(mcpMeter('alice','direct','github')('tools_call',run)).resolves.toBe(true);expect(run).toHaveBeenCalledOnce();expect((await getAdminMcpUsage('admin',1)).totals).toMatchObject({calls:1,pending:1,success:0});});
 it('rejects tampering, row copying, or a forged cost',async()=>{await mcpMeter('alice','direct','github')('tools_call',async()=>true);const original=structuredClone(mock.rows[0]);expect(verifiedMcpUsageRow(original)).not.toBeNull();expect(verifiedMcpUsageRow({...original,user_id:'bob'})).toBeNull();mock.rows[0].metadata.entry.outcome='error';const report=await getAdminMcpUsage('admin',1);expect(report.rejectedRows).toBe(1);expect(report.totals.calls).toBe(0);expect(verifiedMcpUsageRow({...original,metadata:{...original.metadata,entry:{...original.metadata.entry,cost:0}}})).toBeNull();});
 it('groups requests by provider, account and UTC date instead of billing tokens',()=>{const entries=[{id:'1',accountId:'a',provider:'google' as const,app:'gmail' as const,operation:'tools_call' as const,at:'2027-01-02T12:00:00.000Z',outcome:'success' as const,durationMs:15},{id:'2',accountId:'a',provider:'direct' as const,app:'github' as const,operation:'tools_list' as const,at:'2027-01-02T13:00:00.000Z',outcome:'error' as const,durationMs:15}];expect(aggregateMcpUsage(entries)).toMatchObject({totals:{calls:2,success:1,error:1,pending:0,toolCalls:1},accountCount:1});});
});
