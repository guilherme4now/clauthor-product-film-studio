import { useState } from 'react';
import { Plus } from 'lucide-react';
import { CUSTOM_BLOCK_PRESETS,createCustomSiteBlock,type CustomBlockPreset,type CustomSiteBlock } from '@/lib/templates/custom-site-block';

export function AddSiteBlock({disabled,onAdd}:{disabled:boolean;onAdd:(block:CustomSiteBlock)=>void}) {
  const [preset,setPreset]=useState<CustomBlockPreset>('text');
  return <div className="flex flex-wrap items-center gap-2">
    <label className="min-w-0 flex-1 text-xs text-white/70">Novo bloco
      <select value={preset} disabled={disabled} onChange={e=>setPreset(e.target.value as CustomBlockPreset)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#17171a] p-2 text-sm text-white">
        {CUSTOM_BLOCK_PRESETS.map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select>
    </label>
    <button type="button" disabled={disabled} onClick={()=>onAdd(createCustomSiteBlock(preset))} className="mt-4 inline-flex min-h-10 items-center gap-1 rounded-lg border border-white/20 px-3 text-xs font-semibold text-white disabled:opacity-40"><Plus size={15}/> Adicionar bloco</button>
  </div>;
}
