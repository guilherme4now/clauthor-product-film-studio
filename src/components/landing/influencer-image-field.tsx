
import { useEffect, useId, useState } from 'react';
import { ImageIcon, LoaderCircle, RefreshCw, Trash2, Upload } from 'lucide-react';
import {
  getInfluencerImageUrl,
  removeInfluencerImage,
  uploadInfluencerImage,
} from '@/lib/influencer-draft';

interface Props {
  kind: 'product' | 'reference';
  label: string;
  hint: string;
  path: string | null;
  onChange: (path: string | null) => void;
  required?: boolean;
}

export function InfluencerImageField({ kind, label, hint, path, onChange, required = false }: Props) {
  const inputId = useId();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!path) {
      setPreviewUrl(null);
      return;
    }
    getInfluencerImageUrl(path).then((url) => {
      if (active) setPreviewUrl(url);
    });
    return () => {
      active = false;
    };
  }, [path]);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const processFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    const objectUrl = URL.createObjectURL(file);
    setLocalPreview(objectUrl);
    setUploading(true);
    try {
      const uploadedPath = await uploadInfluencerImage(file, kind);
      onChange(uploadedPath);
    } catch (err) {
      setLocalPreview(null);
      setError(err instanceof Error ? err.message : 'Não foi possível enviar a imagem.');
    } finally {
      setUploading(false);
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await processFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    await processFile(file);
  };

  const handleRemove = async () => {
    if (!path) return;
    setError('');
    try {
      await removeInfluencerImage(path);
      setLocalPreview(null);
      onChange(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível apagar a imagem.');
    }
  };

  const activeImage = previewUrl || localPreview;

  return (
    <div className="time-exec-label infl-image-field">
      <span>{label} <em>{required ? 'obrigatória' : 'opcional'}</em></span>
      {path || uploading ? (
        <div className="infl-image-preview infl-dropzone-preview">
          {activeImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={activeImage} alt={label} />
          ) : (
            <span className="infl-image-placeholder"><ImageIcon size={18} /></span>
          )}
          <div className="infl-image-preview-actions">
            {uploading ? (
              <span className="infl-uploading-pill"><LoaderCircle size={13} className="ms-spinner" /> Enviando foto…</span>
            ) : (
              <>
                <label className="infl-preview-btn" htmlFor={inputId}>
                  <RefreshCw size={12} /> Trocar
                </label>
                <button type="button" className="infl-preview-btn is-danger" onClick={handleRemove} aria-label="Remover imagem">
                  <Trash2 size={12} /> Remover
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <label
          className={`infl-dropzone${dragOver ? ' is-dragover' : ''}`}
          htmlFor={inputId}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <span className="infl-dropzone-icon"><Upload size={16} /></span>
          <div className="infl-dropzone-copy">
            <strong>Arraste a foto aqui ou clique para enviar</strong>
            <span>{hint}</span>
          </div>
        </label>
      )}
      <input
        id={inputId}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFile}
        disabled={uploading}
        style={{ display: 'none' }}
      />
      {error && <small className="infl-field-error" role="alert">{error}</small>}
    </div>
  );
}
