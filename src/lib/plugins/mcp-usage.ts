/** Units are outbound requests, not model tokens, credits or provider invoice units. */
export const MCP_USAGE_EVENT = 'mcp_usage_v1';
export const MCP_USAGE_PROVIDERS = ['google', 'direct', 'composio'] as const;
export type McpUsageProvider = typeof MCP_USAGE_PROVIDERS[number];
export const MCP_USAGE_APPS = ['gmail', 'drive', 'calendar', 'github', 'slack', 'notion'] as const;
export type McpUsageApp = typeof MCP_USAGE_APPS[number];
export const MCP_USAGE_OPERATIONS = ['oauth_token','oauth_revoke','tools_list','tools_call','connect_link','complete_auth','account_check','disconnect'] as const;
export type McpUsageOperation = typeof MCP_USAGE_OPERATIONS[number];
export type McpUsageOutcome = 'pending' | 'success' | 'error';
export type McpUsageEntry = { id: string; accountId: string; provider: McpUsageProvider; app: McpUsageApp; operation: McpUsageOperation; at: string; outcome: McpUsageOutcome; durationMs: number | null };
export type McpMeter = <T>(operation: McpUsageOperation, run: () => Promise<T>) => Promise<T>;
export const MCP_APP_LABELS: Record<McpUsageApp,string> = {gmail:'Gmail',drive:'Google Drive',calendar:'Google Agenda',github:'GitHub',slack:'Slack',notion:'Notion'};
export const MCP_PROVIDER_LABELS: Record<McpUsageProvider,string> = {google:'Google MCP',direct:'MCP direto',composio:'Composio'};
export const MCP_OPERATION_LABELS: Record<McpUsageOperation,string> = {oauth_token:'Token OAuth',oauth_revoke:'Revogação OAuth',tools_list:'Descoberta de ferramentas',tools_call:'Execução de ferramenta',connect_link:'Link de conexão',complete_auth:'Conclusão OAuth',account_check:'Verificação de conta',disconnect:'Desconexão'};
export type McpUsageCounts = { calls:number; success:number; error:number; pending:number; toolCalls:number };
const empty = (): McpUsageCounts => ({calls:0,success:0,error:0,pending:0,toolCalls:0});
function increment(counts:McpUsageCounts,entry:McpUsageEntry) { counts.calls++; counts[entry.outcome]++; if(entry.operation==='tools_call') counts.toolCalls++; }
export function aggregateMcpUsage(entries: McpUsageEntry[]) {
  const totals=empty(), apps=new Map<string,McpUsageCounts & {app:McpUsageApp;provider:McpUsageProvider}>(),accounts=new Map<string,McpUsageCounts & {accountId:string}>(),days=new Map<string,McpUsageCounts & {day:string}>();
  for(const entry of entries){
    increment(totals,entry);
    const key=`${entry.provider}:${entry.app}`;const app=apps.get(key)??{...empty(),app:entry.app,provider:entry.provider};increment(app,entry);apps.set(key,app);
    const account=accounts.get(entry.accountId)??{...empty(),accountId:entry.accountId};increment(account,entry);accounts.set(entry.accountId,account);
    const day=entry.at.slice(0,10);const daily=days.get(day)??{...empty(),day};increment(daily,entry);days.set(day,daily);
  }
  return {totals,apps:[...apps.values()].sort((a,b)=>b.calls-a.calls),accounts:[...accounts.values()].sort((a,b)=>b.calls-a.calls).slice(0,30),accountCount:accounts.size,days:[...days.values()].sort((a,b)=>a.day.localeCompare(b.day)),recent:[...entries].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,50)};
}
export type McpAdapterStatus = {app:McpUsageApp;provider:McpUsageProvider;status:'configured'|'setup_required'|'not_implemented'|'disabled'};
export type McpUsageReport = ReturnType<typeof aggregateMcpUsage> & { from:string; through:string; truncated:boolean; rejectedRows:number; costStatus:'not_reported_by_provider'; scannedRows:number; accountLabels:Record<string,string>; adapters:McpAdapterStatus[] };
