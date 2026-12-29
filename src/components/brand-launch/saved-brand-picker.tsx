import { useState } from 'react';
import { ArrowRight, FolderOpen } from 'lucide-react';

export type SavedBrandOption = { runId: string; name: string; segment?: string };

/** Never choose the most recent brand silently; the customer confirms which business to use. */
export function SavedBrandPicker({ brands, onSelect }: { brands: SavedBrandOption[]; onSelect: (runId: string) => void }) {
  const [selected, setSelected] = useState('');
  if (!brands.length) return null;
  const current = brands.find(brand => brand.runId === selected);
  return <section aria-label="Usar marca existente" className="w-full max-w-lg space-y-3 rounded-2xl border border-white/15 bg-white/[0.035] p-4 text-left">
    <div className="flex items-center gap-2">
      <FolderOpen size={18} className="shrink-0 text-red-300" aria-hidden="true" />
      <h2 className="text-sm font-semibold text-white">Já tem uma marca no Clauthor?</h2>
    </div>
    <p className="text-xs leading-relaxed text-white/70">Reutilize a identidade, as fotos e as informações que você já cadastrou.</p>
    <label className="block space-y-1.5 text-xs font-medium text-white/85">
      <span>Escolha a marca</span>
      <select aria-label="Escolha a marca" value={current?.runId ?? ''} onChange={event => setSelected(event.target.value)}
        className="min-h-12 w-full rounded-xl border border-white/20 bg-[#151519] px-3 text-sm text-white [color-scheme:dark] focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-400">
        <option value="">Selecione uma empresa</option>
        {brands.map(brand => <option key={brand.runId} value={brand.runId}>{brand.name}{brand.segment ? ` · ${brand.segment}` : ''}</option>)}
      </select>
    </label>
    <button type="button" disabled={!current} onClick={() => { if (current) onSelect(current.runId); }}
      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/25 px-3 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40">
      Usar esta marca <ArrowRight size={15} aria-hidden="true" />
    </button>
  </section>;
}
