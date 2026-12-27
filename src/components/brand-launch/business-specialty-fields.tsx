import { useId } from 'react';
import { getBusinessSpecialtyOptions, resolveBusinessSpecialtySegment } from '@/lib/branding/business-specialty';
import { BRANDING_SEGMENT_PROFILES, type BrandingSegmentId } from '@/lib/branding/segment-intelligence';

export function BusinessSpecialtyFields({ segmentId, value, onChange, differential, onDifferentialChange }: {
  segmentId: BrandingSegmentId | null;
  value: string;
  onChange: (value: string) => void;
  differential: string;
  onDifferentialChange: (value: string) => void;
}) {
  const id = useId();
  const choices = segmentId ? getBusinessSpecialtyOptions(segmentId) : [];
  const resolvedId = resolveBusinessSpecialtySegment(segmentId, value);
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <label htmlFor={`${id}-specialty`} className="block text-sm font-medium text-white">Qual é a sua especialidade?</label>
        {choices.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Especialidades sugeridas">
            {choices.map(choice => (
              <button key={choice.label} type="button" aria-pressed={value === choice.label}
                onClick={() => onChange(value === choice.label ? '' : choice.label)}
                className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${value === choice.label ? 'border-white bg-white text-[#0A0A0C]' : 'border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/10 hover:text-white'}`}>
                {choice.label}
              </button>
            ))}
          </div>
        )}
        <input id={`${id}-specialty`} value={value} onChange={event => onChange(event.target.value)} maxLength={120}
          placeholder="Escolha uma opção ou escreva a sua especialidade"
          className="w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none" />
        {resolvedId && resolvedId !== segmentId && (
          <p className="text-xs text-emerald-200/90" role="status">Direção de marca: {BRANDING_SEGMENT_PROFILES[resolvedId].label}</p>
        )}
      </div>
      <div>
        <label htmlFor={`${id}-differential`} className="mb-1.5 block text-sm font-medium text-white">O que torna seu negócio diferente? <span className="text-xs font-normal text-white/45">(opcional)</span></label>
        <textarea id={`${id}-differential`} value={differential} onChange={event => onDifferentialChange(event.target.value)} rows={2} maxLength={400}
          placeholder="Ex.: receitas de família, atendimento personalizado, ingredientes selecionados..."
          className="w-full resize-y rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none" />
      </div>
    </div>
  );
}
