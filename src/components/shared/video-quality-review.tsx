import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, LoaderCircle } from 'lucide-react';
import { inspectVideoDelivery, reviewVideoMetadata, reviewVideoSamples, type VideoInspection } from '@/lib/ad-studio/video-delivery-review';

const creativeCriteria = [
  'Produto, embalagem e logotipo fiéis à referência',
  'Iluminação, movimentos e anatomia naturais',
  'Mensagem clara e produto reconhecível no início e no final',
  'Som, locução e sincronização conferidos após ouvir o vídeo',
];

export function VideoQualityReview({ source, expectedSeconds, expectedRatio, player }: {
  source: string; expectedSeconds: number; expectedRatio?: number;
  player: { readonly current: HTMLVideoElement | null };
}) {
  const [open, setOpen] = useState(false);
  const [inspection, setInspection] = useState<VideoInspection | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => {
    setInspection(null); setConfirmed([]); setError(''); setBusy(false); setOpen(false);
    return () => { pending.current?.abort(); pending.current = null; };
  }, [source]);

  const verify = async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setError(''); setInspection(null); setOpen(true);
    const video = player.current;
    const metadata = video && video.readyState >= 1 ? { width: video.videoWidth, height: video.videoHeight, duration: video.duration } : undefined;
    try {
      const result = await inspectVideoDelivery(source, metadata, controller.signal);
      if (!controller.signal.aborted) setInspection(result);
    } catch {
      if (!controller.signal.aborted) setError('Verificação indisponível neste navegador. Assista ao vídeo e faça a revisão visual.');
    } finally {
      if (pending.current === controller) { pending.current = null; setBusy(false); }
    }
  };

  const checks = inspection ? [...reviewVideoMetadata(inspection.metadata, expectedSeconds, expectedRatio), reviewVideoSamples(inspection.samples)] : [];
  const techPassed = checks.length > 0 && checks.every(check => check.status === 'pass');
  const manualDone = confirmed.length === creativeCriteria.length;

  return <section aria-label="Controle de qualidade do vídeo" className="min-w-0 rounded-xl border border-white/10 bg-[#151517] p-3 text-white sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h4 className="text-sm font-semibold">Revisão do vídeo</h4>
        <p className="mt-1 text-xs text-white/65" role="status">{busy ? 'Inspecionando os quadros…' : techPassed && manualDone ? 'Checagens concluídas · revisão confirmada por você' : inspection ? techPassed ? 'Verificação técnica concluída · revise imagem e som' : 'Confira os resultados da verificação' : 'Renderizado · qualidade ainda não verificada'}</p>
      </div>
      <button type="button" disabled={busy} onClick={verify} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/20 px-3 text-sm font-medium hover:bg-white/10 disabled:opacity-50">
        {busy && <LoaderCircle size={14} className="animate-spin" />}{busy ? 'Verificando' : inspection ? 'Verificar novamente' : 'Verificar vídeo'}
      </button>
    </div>
    <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="mt-2 flex min-h-10 w-full items-center justify-between gap-2 text-left text-xs font-medium text-white/80">
      <span>Revisão visual e sonora · {confirmed.length}/{creativeCriteria.length}</span><ChevronDown size={15} className={open ? 'rotate-180' : ''}/>
    </button>
    {open && <div className="space-y-3 border-t border-white/10 pt-3">
      {error && <p role="alert" className="text-xs text-amber-200">{error}</p>}
      {checks.length > 0 && <ul className="space-y-2">
        {checks.map(check => <li key={check.label} className="flex items-start gap-2 text-xs">
          {check.status === 'pass' ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-400" /> : <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-300" />}
          <div><strong>{check.label} · {check.status === 'pass' ? 'OK' : check.status === 'attention' ? 'Revisar' : 'Não verificado'}</strong><p className="text-white/65">{check.detail}</p></div>
        </li>)}
      </ul>}
      <p className="text-xs leading-relaxed text-white/65">A análise local mede duração, resolução e visibilidade em 5 quadros. Não avalia todo o movimento, fidelidade ou áudio e não consome créditos.</p>
      <fieldset className="space-y-1">
        <legend className="mb-1 text-sm font-medium">Assista e confirme antes de publicar</legend>
        {creativeCriteria.map(criterion => <label key={criterion} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 shrink-0 accent-red-500" checked={confirmed.includes(criterion)} onChange={event => setConfirmed(current => event.target.checked ? [...current, criterion] : current.filter(value => value !== criterion))}/>
          <span>{criterion}</span>
        </label>)}
      </fieldset>
      <p className="text-xs text-white/55">Revisão para esta sessão. O arquivo original continua disponível para baixar.</p>
    </div>}
  </section>;
}
