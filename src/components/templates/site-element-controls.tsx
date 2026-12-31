import { VISUAL_FONTS, type SiteElementStyle } from '@/lib/templates/site-visual-settings';

const field='w-full min-w-0 rounded-lg border border-white/15 bg-[#17171a] px-2 py-2 text-sm text-white';
const label='block space-y-1 text-xs text-zinc-300';
export function SiteElementControls({kind,value,onChange,onReset}:{kind:'text'|'image'|'section';value:SiteElementStyle;onChange:(patch:Partial<SiteElementStyle>)=>void;onReset:()=>void}){
  const color=(key:'color'|'background',name:string,fallback:string)=><label className="flex items-center justify-between gap-2 text-xs text-zinc-300">{name}<input aria-label={name} type="color" className="h-9 w-14 cursor-pointer rounded bg-transparent" value={value[key]??fallback} onChange={e=>onChange({[key]:e.target.value})}/></label>;
  return <div className="mt-2 space-y-3 rounded-lg bg-white/[0.04] p-3" aria-label="Aparência do elemento">
    <div className="flex items-center justify-between gap-2"><h4 className="text-xs font-semibold">Aparência</h4><button type="button" className="text-xs text-zinc-400 underline" onClick={onReset}>Restaurar aparência</button></div>
    {kind==='text'&&<>
      {color('color','Cor do texto','#171717')}
      <label className={label}>Fonte do texto<select className={field} value={value.font??'Original'} onChange={e=>onChange({font:e.target.value as SiteElementStyle['font']})}>{VISUAL_FONTS.map(f=><option key={f}>{f}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-2">
        <label className={label}>Tamanho do texto<select className={field} value={value.size??''} onChange={e=>onChange({size:e.target.value?Number(e.target.value):undefined})}><option value="">Original</option>{[12,14,16,18,20,24,28,32,36,42,48,56,64,72,84,96].map(n=><option key={n} value={n}>{n} px</option>)}</select></label>
        <label className={label}>Alinhamento<select className={field} value={value.align??''} onChange={e=>onChange({align:(e.target.value||undefined) as SiteElementStyle['align']})}><option value="">Original</option><option value="left">Esquerda</option><option value="center">Centro</option><option value="right">Direita</option></select></label>
      </div>
      <label className={label}>Peso<select className={field} value={value.weight??''} onChange={e=>onChange({weight:(e.target.value||undefined) as SiteElementStyle['weight']})}><option value="">Original</option><option value="normal">Normal</option><option value="bold">Negrito</option></select></label>
    </>}
    {kind==='image'&&<>
      <div className="grid grid-cols-2 gap-2">
        <label className={label}>Proporção da foto<select className={field} value={value.ratio??''} onChange={e=>onChange({ratio:(e.target.value||undefined) as SiteElementStyle['ratio']})}><option value="">Original</option><option value="1 / 1">Quadrada 1:1</option><option value="4 / 3">Paisagem 4:3</option><option value="3 / 4">Retrato 3:4</option><option value="16 / 9">Banner 16:9</option><option value="9 / 16">Vertical 9:16</option></select></label>
        <label className={label}>Encaixe da foto<select className={field} value={value.fit??''} onChange={e=>onChange({fit:(e.target.value||undefined) as SiteElementStyle['fit']})}><option value="">Original</option><option value="cover">Preencher</option><option value="contain">Mostrar inteira</option></select></label>
      </div>
      <label className={label}>Posição horizontal · {value.focalX??50}%<input type="range" min={0} max={100} step={5} className="w-full accent-white" value={value.focalX??50} onChange={e=>onChange({focalX:Number(e.target.value)})}/></label>
      <label className={label}>Posição vertical · {value.focalY??50}%<input type="range" min={0} max={100} step={5} className="w-full accent-white" value={value.focalY??50} onChange={e=>onChange({focalY:Number(e.target.value)})}/></label>
      <label className={label}>Cantos arredondados<select className={field} value={value.radius??''} onChange={e=>onChange({radius:e.target.value?Number(e.target.value):undefined})}><option value="">Original</option>{[0,4,8,12,16,24,32,48].map(n=><option key={n} value={n}>{n} px</option>)}</select></label>
      <label className={label}>Descrição acessível da imagem<input className={field} maxLength={180} value={value.alt??''} placeholder="Ex.: Fachada da empresa" onChange={e=>onChange({alt:e.target.value})}/></label>
      <p className="text-xs text-zinc-400">O enquadramento não altera o arquivo original. Use Preencher para ajustar o ponto de foco.</p>
    </>}
    {kind==='section'&&<>
      {color('background','Fundo da seção','#ffffff')}{color('color','Cor geral da seção','#171717')}
      <label className={label}>Espaçamento vertical<select className={field} value={value.padding??''} onChange={e=>onChange({padding:e.target.value?Number(e.target.value):undefined})}><option value="">Original</option>{[0,12,24,36,48,64,80,100,120].map(n=><option key={n} value={n}>{n} px</option>)}</select></label>
    </>}
  </div>;
}
