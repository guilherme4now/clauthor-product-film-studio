import { useEffect,useRef,useState,useCallback } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Github,Hash,BookOpen,Loader2 } from 'lucide-react';
import {beginDirectGithubFn,directGithubStatusFn,disconnectDirectGithubFn,finishDirectGithubFn,previewDirectGithubFn} from '@/lib/plugins/direct-github.functions';
import type {DirectGithubStatus,DirectGithubPreview} from '@/lib/plugins/direct-mcp';
import type {ChatApp} from '@/lib/chat/universal-intent';
const labels={setup_required:'Configuração do administrador pendente',disconnected:'Não conectado',authorized:'Autorizado · teste o acesso',verified:'Última leitura confirmada',paused:'Pausado pelo administrador'};
export function DirectMcpPanel({requestedApp}:{requestedApp?:ChatApp}){
 const list=useServerFn(directGithubStatusFn),begin=useServerFn(beginDirectGithubFn),finish=useServerFn(finishDirectGithubFn),preview=useServerFn(previewDirectGithubFn),disconnect=useServerFn(disconnectDirectGithubFn);
 const [status,setStatus]=useState<DirectGithubStatus|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[result,setResult]=useState<DirectGithubPreview|null>(null);
 const handled=useRef(false);
 const refresh=useCallback(async()=>{try{setStatus(await list());}catch{setStatus(null);setNotice('Não foi possível verificar o estado do GitHub.');}finally{setLoading(false);}},[list]);
 useEffect(()=>{if(handled.current)return;handled.current=true;const params=new URLSearchParams(window.location.search);if(params.get('mcp_direct')!=='github'){void refresh();return;}
 const code=params.get('code'),state=params.get('state');for(const key of ['mcp_direct','code','state','error','error_description','error_uri'])params.delete(key);window.history.replaceState(window.history.state,'',`${window.location.pathname}${params.size?'?'+params.toString():''}${window.location.hash}`);
 if(!code||!state){setNotice('Autorização não concluída. Você pode tentar novamente.');void refresh();return;}
 setBusy(true);void finish({data:{code,state}}).then(()=>setNotice('GitHub autorizado. Consulte seus repositórios para verificar o MCP.')).catch(error=>setNotice(error instanceof Error?error.message:'Não foi possível confirmar a autorização.')).finally(()=>{setBusy(false);void refresh();});},[finish,refresh]);
 async function action(kind:'connect'|'read'|'disconnect'){if(busy)return;setBusy(true);setResult(null);setNotice('');try{if(kind==='connect'){const {url}=await begin();window.location.assign(url);return;}if(kind==='read'){setResult(await preview());setNotice('Consulta GitHub MCP concluída.');}if(kind==='disconnect'){await disconnect();setNotice('Conexão removida.');}}catch(error){setNotice(error instanceof Error?error.message:'Não foi possível concluir.');}finally{setBusy(false);void refresh();}}
 return <section className="space-y-3 border-t pt-4 mt-4" aria-label="MCPs diretos">
  <div><h3 className="font-semibold">MCPs diretos</h3><p className="text-xs opacity-70">Conexões oficiais, sem intermediários. Consultas de leitura por conta.</p></div>
  {notice&&<p role="status" className="rounded-lg border p-2 text-xs break-words">{notice}</p>}
  {loading&&<p role="status" className="flex items-center gap-2 text-xs"><Loader2 size={14} className="animate-spin"/> Consultando conexão…</p>}
  <div className="grid gap-2 sm:grid-cols-3">
   <div className={`min-w-0 rounded-xl border p-3 space-y-2 ${requestedApp==='github'?'ring-2 ring-sky-500/70':''}`}><div className="flex items-center gap-2"><Github size={17}/><strong className="text-sm">GitHub</strong></div><p className="text-xs opacity-70">Veja seus repositórios públicos pelo MCP oficial.</p>{status&&<p className="text-xs font-medium">{labels[status.status]}</p>}{status?.verifiedAt&&<p className="text-xs opacity-70">Última consulta: {new Date(status.verifiedAt).toLocaleString('pt-BR')}</p>}
    {status?.status==='disconnected'&&<button type="button" className="ds-btn ds-btn-primary w-full" disabled={busy} onClick={()=>void action('connect')}>Conectar GitHub</button>}
    {status&&(status.status==='authorized'||status.status==='verified'||status.status==='paused')&&<div className="flex flex-wrap gap-2">{status.status!=='paused'&&<button type="button" className="ds-btn ds-btn-primary" disabled={busy} onClick={()=>void action('read')}>{busy?'Aguarde…':'Ver repositórios'}</button>}<button type="button" className="rounded-md border px-2 py-1 text-xs" disabled={busy} onClick={()=>{if(window.confirm('Revogar sua autorização GitHub?'))void action('disconnect');}}>Desconectar</button></div>}
   </div>
   <div className={`min-w-0 rounded-xl border p-3 space-y-2 ${requestedApp==='slack'?'ring-2 ring-sky-500/70':''}`}><div className="flex items-center gap-2"><Hash size={17}/><strong className="text-sm">Slack</strong></div><p className="text-xs opacity-70">MCP oficial identificado. Adaptador OAuth próprio em preparação.</p><p className="text-xs font-medium">Ainda não disponível</p></div>
   <div className={`min-w-0 rounded-xl border p-3 space-y-2 ${requestedApp==='notion'?'ring-2 ring-sky-500/70':''}`}><div className="flex items-center gap-2"><BookOpen size={17}/><strong className="text-sm">Notion</strong></div><p className="text-xs opacity-70">MCP oficial identificado. Autorização e permissões em preparação.</p><p className="text-xs font-medium">Ainda não disponível</p></div>
  </div>
  {result&&<div className="rounded-xl border p-3 space-y-2"><strong className="text-sm break-all">GitHub · {result.login}</strong>{result.items.length?<ul className="space-y-1">{result.items.map((item,i)=><li className="border-t pt-1 text-sm break-words" key={i}>{item.title}</li>)}</ul>:<p className="text-xs">Nenhum repositório público retornado.</p>}<p className="text-xs opacity-70">Até 5 resultados. Sem salvar nomes na memória ou no histórico.</p></div>}
 </section>;
}
