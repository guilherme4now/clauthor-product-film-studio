import { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Download, Loader2, Monitor, Smartphone, X } from 'lucide-react';
import {
  nativeSitePresetPhotoUrl, NATIVE_SITE_PRESETS, type NativeSitePreset, type NativeSitePresetId,
} from '@/lib/brand-launch/website-presets';
import { buildNativeSitePreviewHtml } from '@/lib/templates/native-site-preview';
import { resolveBrandingSegmentProfile } from '@/lib/branding/segment-intelligence';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

type Props = {
  brandName?: string;
  segmentContext?: string;
  appliedId?: NativeSitePresetId;
  onApply?: (preset: NativeSitePreset) => Promise<void>;
};

async function downloadSite(preset: NativeSitePreset, brandName?: string) {
  const response = await fetch(nativeSitePresetPhotoUrl(preset));
  if (!response.ok) throw new Error('Não foi possível carregar as fotografias do modelo.');
  const blob = await response.blob();
  const dataUrl = await new Promise<string>((resolve,reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível preparar o arquivo.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
  const html = buildNativeSitePreviewHtml(preset.id,brandName,dataUrl);
  const url = URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  const a = document.createElement('a');
  a.href=url; a.download=`clauthor-${preset.id}.html`;
  document.body.appendChild(a);a.click();a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function NativeSiteTemplateGallery({ brandName, segmentContext, appliedId, onApply }: Props) {
  const [segmentFilter,setSegmentFilter] = useState('');
  const [selected,setSelected] = useState<NativeSitePreset | null>(null);
  const [mobile,setMobile] = useState(false);
  const [busy,setBusy] = useState<'apply'|'download'|null>(null);
  const [error,setError] = useState('');
  const ordered = useMemo(()=>{
    const seg=segmentContext ? resolveBrandingSegmentProfile(segmentContext).id : null;
    return [...NATIVE_SITE_PRESETS].sort((a,b)=>Number(b.segment===seg)-Number(a.segment===seg))
      .filter(preset=>!segmentFilter || preset.segment===segmentFilter);
  },[segmentContext, segmentFilter]);
  const previews = useMemo(()=>new Map(ordered.map(preset=>[preset.id,buildNativeSitePreviewHtml(preset.id)])),[ordered]);
  const fullPreview = useMemo(()=>selected?buildNativeSitePreviewHtml(selected.id,brandName):'',[selected,brandName]);
  const open = (preset:NativeSitePreset)=>{setError('');setMobile(false);setSelected(preset);};
  const apply = async()=>{
    if (!selected || !onApply || busy) return;
    setBusy('apply');setError('');
    try{await onApply(selected);setSelected(null);}catch(e){setError(e instanceof Error?e.message:'Não foi possível aplicar o template.');}
    finally{setBusy(null);}
  };
  const download = async()=>{
    if(!selected||busy)return;
    setBusy('download');setError('');
    try{await downloadSite(selected,brandName);}
    catch(e){setError(e instanceof Error?e.message:'Não foi possível baixar o HTML.');}
    finally{setBusy(null);}
  };
  return (
    <section className="space-y-5" aria-label="Templates profissionais CLauthor">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">Sites profissionais</h2>
          <p className="mt-1 text-sm text-zinc-400">Modelos gratuitos para visualizar, personalizar e baixar em HTML.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-zinc-400">{ordered.length} modelos editáveis</span>
          <label className="sr-only" htmlFor="native-site-segment">Filtrar modelos editáveis</label>
          <select id="native-site-segment" value={segmentFilter} onChange={e=>setSegmentFilter(e.target.value)}
            className="max-w-full rounded-xl border border-white/15 bg-[#131315] px-3 py-2 text-xs text-white">
            <option value="">Todos os segmentos</option>
            {NATIVE_SITE_PRESETS.map(preset=><option key={preset.id} value={preset.segment}>{preset.label}</option>)}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {ordered.map(preset=>(
          <article key={preset.id} data-testid={`native-site-${preset.id}`} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] transition hover:border-white/30">
            <button type="button" aria-label={`Ver site completo de ${preset.name}`} onClick={()=>open(preset)} className="group block w-full overflow-hidden bg-[#161616] text-left">
              <div className="flex h-7 items-center gap-1.5 border-b border-white/10 bg-[#242424] px-3">
                <span className="h-1.5 w-1.5 rounded-full bg-white/30"/><span className="h-1.5 w-1.5 rounded-full bg-white/20"/><span className="h-1.5 w-1.5 rounded-full bg-white/15"/>
                <span className="ml-2 truncate text-[10px] text-white/45">{preset.name}</span>
              </div>
              <div className="relative aspect-[16/11] overflow-hidden bg-white">
                <iframe title={`Miniatura real: ${preset.name}`} srcDoc={previews.get(preset.id)} sandbox="" loading="lazy" tabIndex={-1} aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-0 block origin-top-left border-0" style={{ width:'312.5%',height:'312.5%',transform:'scale(.32)' }} />
              </div>
            </button>
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0"><p className="truncate text-[15px] font-semibold text-white">{preset.name}</p><p className="mt-0.5 text-xs text-zinc-400">{preset.label}</p></div>
              <button type="button" onClick={()=>open(preset)} className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3 py-2 text-[11px] font-medium text-white hover:bg-white/10">
                {appliedId===preset.id?<><Check size={13}/> Aplicado</>:<>Ver site <ArrowUpRight size={13}/></>}
              </button>
            </div>
          </article>
        ))}
      </div>
      <Dialog open={!!selected} onOpenChange={open=>{if(!open&&!busy)setSelected(null);}}>
        {selected&&<DialogContent className="z-[150] flex h-[94dvh] w-[96vw] max-w-[1450px] flex-col gap-0 overflow-hidden rounded-2xl border-white/15 bg-[#101012] p-0 text-white [&>button:last-child]:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
            <div><DialogTitle className="text-sm font-semibold">{selected.name} · {selected.label}</DialogTitle><DialogDescription className="mt-0.5 text-[11px] text-zinc-400">Demonstração navegável · formulário sem envio real</DialogDescription></div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-full bg-white/[0.07] p-0.5">
                <button type="button" aria-label="Desktop" aria-pressed={!mobile} onClick={()=>setMobile(false)} className={`rounded-full px-3 py-2 ${!mobile?'bg-white text-black':'text-white/70'}`}><Monitor size={15}/></button>
                <button type="button" aria-label="Celular" aria-pressed={mobile} onClick={()=>setMobile(true)} className={`rounded-full px-3 py-2 ${mobile?'bg-white text-black':'text-white/70'}`}><Smartphone size={15}/></button>
              </div>
              <button type="button" onClick={()=>void download()} disabled={!!busy} className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-2 text-xs disabled:opacity-50">
                {busy==='download'?<Loader2 className="animate-spin" size={14}/>:<Download size={14}/>} Baixar HTML
              </button>
              {onApply&&<button type="button" onClick={()=>void apply()} disabled={!!busy||appliedId===selected.id} className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black disabled:opacity-50">
                {busy==='apply'?<Loader2 className="animate-spin" size={14}/>:<Check size={14}/>} {appliedId===selected.id?'Aplicado':'Usar este site'}
              </button>}
              <button type="button" disabled={!!busy} onClick={()=>setSelected(null)} aria-label="Fechar prévia" className="rounded-full bg-white/10 p-2 hover:bg-white/20"><X size={15}/></button>
            </div>
          </div>
          {error&&<p role="alert" className="px-4 py-2 text-xs text-red-300">{error}</p>}
          <div className="flex min-h-0 flex-1 justify-center overflow-hidden bg-[#060608] p-2 sm:p-3">
            <iframe title={`Site completo ${selected.name}`} srcDoc={fullPreview} sandbox="allow-scripts allow-forms" className="h-full max-w-full rounded-xl border-0 bg-white" style={{width:mobile?'390px':'100%'}}/>
          </div>
        </DialogContent>}
      </Dialog>
    </section>
  );
}
