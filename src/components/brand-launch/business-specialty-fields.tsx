import { useId, useState } from 'react';
import { getBusinessSpecialtyOptions, resolveBusinessSpecialtySegment } from '@/lib/branding/business-specialty';
import { BRANDING_SEGMENT_PROFILES, type BrandingSegmentId } from '@/lib/branding/segment-intelligence';

export function BusinessSpecialtyFields({ segmentId, value, onChange, differential, onDifferentialChange, compact = false }: {
  segmentId: BrandingSegmentId | null;
  value: string;
  onChange: (value: string) => void;
  differential: string;
  onDifferentialChange: (value: string) => void;
  compact?: boolean;
}) {
  const id = useId();
  const [showAll, setShowAll] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const choices = segmentId ? getBusinessSpecialtyOptions(segmentId) : [];
  const resolvedId = resolveBusinessSpecialtySegment(segmentId, value);
  const isSuggested = choices.some(choice => choice.label === value);
  const hasCustom = Boolean(value.trim()) && !isSuggested;
  const visibleChoices = !compact || showAll ? choices : choices.filter((choice, index) => index < 6 || choice.label === value);
  const customInputVisible = !compact || choices.length === 0 || showCustom || hasCustom;
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <label htmlFor={customInputVisible ? `${id}-specialty` : undefined} className={compact ? 'block text-xs font-medium text-white/75' : 'block text-sm font-medium text-white'}>{compact ? (segmentId ? 'Especialidade (opcional)' : 'Qual é o seu negócio?') : 'Qual é a sua especialidade?'}</label>
        {choices.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Especialidades sugeridas">
            {visibleChoices.map(choice => (
              <button key={choice.label} type="button" aria-pressed={value === choice.label}
                onClick={() => { setShowCustom(false); onChange(value === choice.label ? '' : choice.label); }}
                className={`${compact ? 'min-h-11 rounded-lg' : 'rounded-xl'} border px-3 py-2 text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${value === choice.label ? 'border-white bg-white text-[#0A0A0C]' : 'border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/10 hover:text-white'}`}>
                {choice.label}
              </button>
            ))}
            {compact && choices.length > 6 && <button type="button" aria-expanded={showAll} onClick={() => setShowAll(v => !v)} className="min-h-11 rounded-lg px-2.5 py-2 text-xs font-medium text-white/65 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">{showAll ? 'Menos opções' : 'Mais opções'}</button>}
            {compact && <button type="button" aria-expanded={customInputVisible} onClick={() => setShowCustom(true)} className="min-h-11 rounded-lg border border-dashed border-white/20 px-3 py-2 text-xs font-medium text-white/75 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">Outra especialidade</button>}
          </div>
        )}
        {customInputVisible && <input id={`${id}-specialty`} aria-label="Qual é a sua especialidade?" value={compact && isSuggested ? '' : value} onChange={event => onChange(event.target.value)} maxLength={120}
          placeholder={compact ? 'Ex.: culinária peruana, restaurante de frutos do mar…' : 'Escolha uma opção ou escreva a sua especialidade'}
          className="min-h-11 w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-white/40 focus:outline-none" />}
        {!compact && resolvedId && resolvedId !== segmentId && (
          <p className="text-xs text-emerald-200/90" role="status">Direção de marca: {BRANDING_SEGMENT_PROFILES[resolvedId].label}</p>
        )}
      </div>
      {!compact && <div>
        <label htmlFor={`${id}-differential`} className="mb-1.5 block text-sm font-medium text-white">O que torna seu negócio diferente? <span className="text-xs font-normal text-white/45">(opcional)</span></label>
        <textarea id={`${id}-differential`} value={differential} onChange={event => onDifferentialChange(event.target.value)} rows={2} maxLength={400}
          placeholder="Ex.: receitas de família, atendimento personalizado, ingredientes selecionados..."
          className="w-full resize-y rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none" />
      </div>}
    </div>
  );
}
