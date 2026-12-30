import '@/styles/influencer-studio.css';
import { useEffect, useId, useRef, useState } from 'react';
import { ImageIcon, LoaderCircle, RefreshCw, Trash2, Upload } from 'lucide-react';
import { getInfluencerImageUrl, removeInfluencerImage, uploadInfluencerImage } from '@/lib/influencer-draft';

export type ImagePreviewStatus = 'empty' | 'loading' | 'uploading' | 'ready' | 'unavailable';
type Preview = { path: string; url: string | null; loaded: boolean; failed: boolean };
type LocalPreview = { path: string | null; url: string; loaded: boolean };

interface Props {
  kind: 'product' | 'reference';
  label: string;
  hint: string;
  path: string | null;
  onChange: (path: string | null) => void;
  required?: boolean;
  allowRemove?: boolean;
  onStatusChange?: (status: ImagePreviewStatus) => void;
}

export function InfluencerImageField({ kind, label, hint, path, onChange, required = false, allowRemove = true, onStatusChange }: Props) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const operation = useRef(false);
  const [remote, setRemote] = useState<Preview | null>(null);
  const [local, setLocal] = useState<LocalPreview | null>(null);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [retry, setRetry] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!path) { setRemote(null); return; }
    setRemote({ path, url: null, loaded: false, failed: false });
    getInfluencerImageUrl(path).then((url) => {
      if (active) setRemote({ path, url, loaded: false, failed: !url });
    }).catch(() => {
      if (active) setRemote({ path, url: null, loaded: false, failed: true });
    });
    return () => { active = false; };
  }, [path, retry]);

  const localUrl = local?.url;
  useEffect(() => () => { if (localUrl) URL.revokeObjectURL(localUrl); }, [localUrl]);
  // Any externally replaced path must never display the previous upload.
  useEffect(() => {
    if (!busy && local && local.path !== path) setLocal(null);
  }, [path, busy, local]);

  const localCurrent = local && (busy === 'upload' || local.path === path) ? local : null;
  const remoteCurrent = remote?.path === path ? remote : null;
  const activeImage = localCurrent?.url || remoteCurrent?.url || null;
  const status: ImagePreviewStatus = busy === 'upload' ? 'uploading'
    : busy === 'remove' ? 'loading'
    : !path ? 'empty'
    : localCurrent ? (localCurrent.loaded ? 'ready' : 'loading')
    : remoteCurrent?.failed ? 'unavailable'
    : remoteCurrent?.loaded ? 'ready' : 'loading';

  useEffect(() => { onStatusChange?.(status); }, [status, onStatusChange]);

  const processFile = async (file: File | undefined) => {
    if (!file || operation.current) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Use uma imagem PNG, JPG ou WebP.'); return;
    }
    if (file.size > 10 * 1024 * 1024) { setError('A imagem deve ter no máximo 10 MB.'); return; }
    operation.current = true;
    setError('');
    setBusy('upload');
    const objectUrl = URL.createObjectURL(file);
    setLocal({ url: objectUrl, path: null, loaded: false });
    try {
      const uploadedPath = await uploadInfluencerImage(file, kind);
      setLocal((previous) => previous?.url === objectUrl ? { ...previous, path: uploadedPath } : null);
      onChange(uploadedPath);
    } catch (err) {
      setLocal(null);
      setError(err instanceof Error ? err.message : 'Não foi possível enviar a imagem.');
    } finally {
      operation.current = false;
      setBusy(null);
    }
  };

  const handleRemove = async () => {
    if (!path || operation.current) return;
    operation.current = true;
    setBusy('remove');
    setError('');
    try {
      await removeInfluencerImage(path);
      setLocal(null);
      onChange(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível apagar a imagem.');
    } finally {
      operation.current = false;
      setBusy(null);
    }
  };

  return (
    <div className="time-exec-label infl-image-field infl-image-field-v2">
      <span>{label} <em>{required ? 'obrigatória' : 'opcional'}</em></span>
      {path || busy === 'upload' ? (
        <div className="infl-image-preview infl-dropzone-preview" data-state={status} aria-busy={!!busy || status === 'loading'}>
          <div className="infl-photo-stage">
            {activeImage ? (
              <img key={activeImage} src={activeImage} alt={label}
                onLoad={() => {
                  if (localCurrent) setLocal((previous) => previous?.url === activeImage ? { ...previous, loaded: true } : previous);
                  else setRemote((previous) => previous?.url === activeImage ? { ...previous, loaded: true } : previous);
                }}
                onError={() => {
                  if (localCurrent) setLocal(null);
                  else setRemote((previous) => previous?.url === activeImage ? { ...previous, url: null, failed: true } : previous);
                }}
              />
            ) : (
              <div className="infl-photo-message">
                {status === 'unavailable' ? <ImageIcon size={22} /> : <LoaderCircle size={22} className="ms-spinner" />}
                {status === 'unavailable' ? 'Não foi possível abrir a foto' : busy === 'upload' ? 'Enviando foto…' : 'Carregando foto…'}
              </div>
            )}
          </div>
          <div className="infl-image-preview-actions">
            {busy ? <span role="status" className="infl-uploading-pill"><LoaderCircle size={13} className="ms-spinner" /> {busy === 'upload' ? 'Salvando foto…' : 'Removendo…'}</span> : (
              <>
                {status === 'unavailable' && <button type="button" className="infl-preview-btn" onClick={() => setRetry((n) => n + 1)}><RefreshCw size={14} /> Tentar novamente</button>}
                <button type="button" className="infl-preview-btn" onClick={() => input.current?.click()}><RefreshCw size={14} /> Trocar</button>
                {allowRemove && <button type="button" className="infl-preview-btn is-danger" onClick={handleRemove} aria-label="Remover imagem"><Trash2 size={14} /> Remover</button>}
              </>
            )}
          </div>
        </div>
      ) : (
        <button type="button" className={`infl-dropzone${dragOver ? ' is-dragover' : ''}`}
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); void processFile(e.dataTransfer.files?.[0]); }}
        >
          <span className="infl-dropzone-icon"><Upload size={20} /></span>
          <span className="infl-dropzone-copy"><strong>Enviar foto</strong><span>{hint}</span></span>
        </button>
      )}
      <input ref={input} id={inputId} aria-label={label} type="file" accept="image/png,image/jpeg,image/webp"
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; void processFile(file); }}
        disabled={!!busy} hidden />
      {error && <small className="infl-field-error" role="alert">{error}</small>}
    </div>
  );
}
