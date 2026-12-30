import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ImagePlus, LoaderCircle, RefreshCw } from 'lucide-react';
import type { ReferenceProblem } from '@/lib/influencer-campaign';
import { InfluencerImageField, type ImagePreviewStatus } from './influencer-image-field';

export function InfluencerReferenceRepair({ problem, onSave, onBack, onRetry }: {
  problem: ReferenceProblem; onSave?: (kind: 'product' | 'reference', path: string) => Promise<boolean>; onBack: () => void; onRetry?: () => void;
}) {
  const kind = problem.code === 'PRODUCT_IMAGE' ? 'product' : 'reference';
  const [path, setPath] = useState<string | null>(null);
  const [status, setStatus] = useState<ImagePreviewStatus>('empty');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const attempted = useRef<string | null>(null);
  const lock = useRef(false);
  const save = async () => {
    if (!onSave || !path || status !== 'ready' || lock.current) return;
    lock.current = true;
    attempted.current = path;
    setBusy(true); setError('');
    try { if (!await onSave(kind, path)) setError('A foto ainda não foi confirmada. Tente verificar novamente.'); }
    catch { setError('Não conseguimos confirmar a foto. Tente novamente.'); }
    finally { lock.current = false; setBusy(false); }
  };
  // Selecting a replacement is consent to save and verify it, never to generate a video.
  useEffect(() => {
    if (path && status === 'ready' && attempted.current !== path) void save();
  }, [path, status]);
  return <section className="infl-repair-card infl-repair-compact" aria-label="Corrigir foto">
    <div className="infl-repair-intro">
      <div className="infl-repair-icon"><ImagePlus size={22}/></div>
      <div className="min-w-0"><h3>{kind === 'product' ? 'Foto do produto' : 'Foto do rosto'}</h3>
        <p>{problem.reason === 'format' ? 'A imagem salva não é compatível com o vídeo.' : 'A foto salva não carregou.'}</p>
        <p className="infl-repair-note"><CheckCircle2 size={14}/> Roteiro salvo. Nenhum crédito de vídeo utilizado nesta verificação.</p></div>
    </div>
    {onSave ? <>
      {onRetry && problem.reason !== 'format' && problem.reason !== 'missing' && !path && <button type="button" className="infl-secondary-action infl-retry-photo" onClick={onRetry}><RefreshCw size={15}/> Recuperar foto salva</button>}
      <InfluencerImageField key={kind} kind={kind} label={kind === 'product' ? 'Nova foto do mesmo produto' : 'Nova foto da mesma pessoa'} hint="JPG, PNG ou WebP · até 10 MB" path={path} onChange={(value) => {setPath(value);setError('');}} onStatusChange={setStatus} required />
      {busy && <div role="status" className="infl-repair-progress"><LoaderCircle size={16} className="ms-spinner"/> Salvando e verificando sua foto…</div>}
      {error && <div className="infl-repair-footer"><p role="alert">{error}</p><button type="button" className="infl-primary-action" disabled={busy || status !== 'ready'} onClick={() => void save()}><RefreshCw size={15}/> Verificar novamente</button></div>}
      <button type="button" className="infl-repair-back" onClick={onBack} disabled={busy}>Voltar à configuração</button>
    </> : <div className="infl-repair-footer"><p>Esta campanha mantém a identidade oficial da marca.</p><button className="infl-primary-action" onClick={onBack}><ImagePlus size={16}/> Corrigir na configuração</button></div>}
  </section>;
}
