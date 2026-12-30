import { useState } from 'react';
import { AlertTriangle, ArrowRight, ImagePlus, LoaderCircle } from 'lucide-react';
import type { ReferenceProblem } from '@/lib/influencer-campaign';
import { InfluencerImageField, type ImagePreviewStatus } from './influencer-image-field';

export function InfluencerReferenceRepair({ problem, onSave, onBack }: {
  problem: ReferenceProblem; onSave?: (kind: 'product' | 'reference', path: string) => Promise<boolean>; onBack: () => void;
}) {
  const kind = problem.code === 'PRODUCT_IMAGE' ? 'product' : 'reference';
  const [path, setPath] = useState<string | null>(null);
  const [status, setStatus] = useState<ImagePreviewStatus>('empty');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    if (!onSave || !path || status !== 'ready' || busy) return;
    setBusy(true); setError('');
    try { if (!await onSave(kind, path)) setError('Não foi possível salvar a foto. Tente novamente.'); }
    catch { setError('Não foi possível salvar a foto. Tente novamente.'); }
    finally { setBusy(false); }
  };
  return <section className="infl-repair-card" aria-label="Corrigir foto">
    <div className="infl-repair-intro">
      <div className="infl-repair-icon"><AlertTriangle size={22}/></div>
      <div><h3>{kind === 'product' ? 'Vamos corrigir a foto do produto' : 'Vamos corrigir a foto do rosto'}</h3>
        <p>{problem.message}</p><p className="infl-repair-note">Nenhum vídeo foi iniciado nesta verificação.</p></div>
    </div>
    {onSave ? <>
      <InfluencerImageField key={kind} kind={kind} label={kind === 'product' ? 'Nova foto do mesmo produto' : 'Nova foto da mesma pessoa'} hint="JPG, PNG ou WebP · até 10 MB" path={path} onChange={setPath} onStatusChange={setStatus} required />
      <div className="infl-repair-footer">
        <p>O roteiro permanece salvo. Use uma foto do mesmo {kind === 'product' ? 'produto' : 'rosto autorizado'}.</p>
        <button type="button" className="infl-primary-action" disabled={!path || status !== 'ready' || busy} onClick={() => void save()}>{busy ? <LoaderCircle size={16} className="ms-spinner"/> : <ArrowRight size={16}/>} Salvar e verificar foto</button>
      </div>
      {error && <p role="alert" className="infl-repair-note">{error}</p>}
    </> : <div className="infl-repair-footer"><p>Esta campanha mantém as referências oficiais da marca. Volte à configuração para preparar um novo roteiro com a foto correta.</p><button className="infl-primary-action" onClick={onBack}><ImagePlus size={16}/> Corrigir na configuração</button></div>}
  </section>;
}
