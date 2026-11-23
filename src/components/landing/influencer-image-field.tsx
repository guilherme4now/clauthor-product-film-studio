
import { useEffect, useId, useState } from 'react';
import { ImageIcon, LoaderCircle, Paperclip, Trash2 } from 'lucide-react';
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
  const [uploading, setUploading] = useState(false);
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

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      onChange(await uploadInfluencerImage(file, kind));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar a imagem.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    if (!path) return;
    setError('');
    try {
      await removeInfluencerImage(path);
      onChange(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível apagar a imagem.');
    }
  };

  return (
    <div className="time-exec-label infl-image-field">
      <span>{label} <em>{required ? 'obrigatória' : 'opcional'}</em></span>
      {path ? (
        <div className="infl-image-preview">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt={label} />
          ) : (
            <span className="infl-image-placeholder"><ImageIcon size={18} /></span>
          )}
          <button type="button" className="time-exec-file-remove" onClick={handleRemove} aria-label="Remover imagem">
            <Trash2 size={14} /> Remover
          </button>
        </div>
      ) : (
        <label className="time-exec-attach" htmlFor={inputId}>
          <Paperclip size={15} />
          <span>{uploading ? 'Enviando imagem...' : hint}</span>
          {uploading && <LoaderCircle size={14} className="auth-spinner" />}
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
