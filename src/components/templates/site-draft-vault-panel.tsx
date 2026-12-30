import { useEffect,useRef,useState } from 'react';
import { Cloud,Loader2 } from 'lucide-react';
import type { SiteDraftVaultRecord,SiteDraftVersion } from '@/lib/templates/site-draft-vault';
import { IMPORTED_SITE_TEMPLATES } from '@/lib/templates/imported-site-templates';

export function SiteDraftVaultPanel({owner,scope,onRestore}:{owner:string;scope:string;onRestore:(record:SiteDraftVaultRecord)=>void}){
  const [versions,setVersions]=useState<SiteDraftVersion[]|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const lock=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const run=async(action:()=>Promise<void>)=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    try{await action();}catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Não foi possível acessar os rascunhos na nuvem.');}
    finally{lock.current=false;if(mounted.current)setBusy(false);}
  };
  return <section className="space-y-2 rounded-xl border border-white/10 p-3" aria-label="Sites salvos na nuvem">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="flex items-center gap-2 text-sm font-semibold text-white"><Cloud size={16}/> Meus sites na nuvem</h3><p className="text-xs text-zinc-400">Retome versões salvas em qualquer dispositivo.</p></div>
      <button type="button" disabled={busy} className="min-h-10 rounded-lg border border-white/15 px-3 text-xs text-white disabled:opacity-50" onClick={()=>void run(async()=>{const {listSiteDraftVersions}=await import('@/lib/templates/site-draft-vault.functions');const result=await listSiteDraftVersions({data:{owner,scope}});if(mounted.current)setVersions(result.versions);})}>{busy?<Loader2 size={15} className="animate-spin"/>:versions?'Atualizar lista':'Ver versões'}</button>
    </div>
    {versions&&<div className="max-h-64 space-y-1 overflow-y-auto">{versions.length===0?<p className="text-xs text-zinc-400">Nenhuma versão salva na nuvem. Abra um site e use Salvar na nuvem.</p>:versions.map(v=><button type="button" key={v.id} disabled={busy} className="flex min-h-11 w-full flex-wrap items-center justify-between gap-1 rounded-lg bg-white/5 px-3 py-2 text-left text-xs text-white hover:bg-white/10 disabled:opacity-50" onClick={()=>void run(async()=>{const {loadSiteDraftVersion}=await import('@/lib/templates/site-draft-vault.functions');const result=await loadSiteDraftVersion({data:{owner,scope,id:v.id}});if(mounted.current)onRestore(result.record);})}><span className="min-w-0 break-words"><strong className="capitalize">{v.label}</strong><span className="block text-zinc-400">{IMPORTED_SITE_TEMPLATES.find(t=>t.id===v.templateId)?.name||v.templateId} · {new Date(v.savedAt).toLocaleString('pt-BR')}</span></span><span>Retomar →</span></button>)}</div>}
    {error&&<p role="alert" className="text-xs text-red-300">{error}</p>}
  </section>;
}
