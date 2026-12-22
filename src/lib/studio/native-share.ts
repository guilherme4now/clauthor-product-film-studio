export type NativeShareImageResult =
  | { ok: true; mode: 'native'; message: string }
  | { ok: true; mode: 'fallback'; message: string }
  | { ok: false; cancelled?: boolean; message: string };

async function imageUrlToBlob(imageUrl: string): Promise<Blob> {
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error('Não foi possível preparar a imagem para compartilhar.');
  return await res.blob();
}

export async function copyCaptionSilently(caption?: string): Promise<boolean> {
  if (!caption?.trim()) return false;
  try {
    await navigator.clipboard.writeText(caption.trim());
    return true;
  } catch {
    return false;
  }
}

export function openWhatsAppWithCaption(caption: string): void {
  const encoded = encodeURIComponent(caption.trim());
  window.open(`https://wa.me/?text=${encoded}`, '_blank', 'noopener,noreferrer');
}

/**
 * Shares an image directly to Instagram (Stories / Feed / Direct), WhatsApp, TikTok, or Gallery
 * using the browser's native Web Share API with files — zero Meta OAuth required.
 * Falls back cleanly on desktop by downloading the HD image and copying the caption.
 */
export async function shareImageNatively(options: {
  imageUrl?: string;
  blob?: Blob;
  filename: string;
  title: string;
  caption?: string;
}): Promise<NativeShareImageResult> {
  try {
    const blob = options.blob ?? (options.imageUrl ? await imageUrlToBlob(options.imageUrl) : null);
    if (!blob) {
      return { ok: false, message: 'Imagem indisponível para compartilhar.' };
    }

    const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/png';
    const ext = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : 'png';
    const safeName = options.filename.endsWith(`.${ext}`) ? options.filename : `${options.filename}.${ext}`;
    const file = new File([blob], safeName, { type: mime });

    const nav = navigator as Navigator & {
      canShare?: (data?: ShareData) => boolean;
    };

    if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
      await nav.share({
        title: options.title,
        text: options.caption?.trim() || undefined,
        files: [file],
      });
      return {
        ok: true,
        mode: 'native',
        message: 'Compartilhamento concluído pelo sistema.',
      };
    }

    const captionCopied = await copyCaptionSilently(options.caption);
    // Desktop fallback: download HD image + copy caption
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = safeName;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    try { a.click(); } finally { a.remove(); setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000); }

    return {
      ok: true,
      mode: 'fallback',
      message: captionCopied
        ? 'Imagem salva em HD e legenda copiada! Agora é só colar no Instagram ou WhatsApp.'
        : 'Imagem salva em HD! Agora é só enviar no Instagram ou WhatsApp.',
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, cancelled: true, message: 'Compartilhamento cancelado.' };
    }
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Não foi possível compartilhar agora.',
    };
  }
}

export type NativeShareAlbumResult =
  | { ok: true; count: number; message: string }
  | { ok: false; unsupported?: boolean; cancelled?: boolean; message: string };

/** Prepare before the final tap, so native sharing retains browser user activation. */
export async function prepareAlbumShareFiles(items: Array<{ imageUrl: string; filename: string }>): Promise<File[]> {
  const files: File[] = [];
  for (const item of items) {
    const blob = await imageUrlToBlob(item.imageUrl);
    const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/png';
    const ext = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : 'png';
    const safeName = item.filename.endsWith(`.${ext}`) ? item.filename : `${item.filename}.${ext}`;
    files.push(new File([blob], safeName, { type: mime }));
  }
  return files;
}

export async function sharePreparedAlbumFiles(options: {
  files: File[];
  title: string;
  text?: string;
}): Promise<NativeShareAlbumResult> {
  try {
    const { files } = options;
    if (!files.length) return { ok: false, message: 'Nenhuma foto disponível para compartilhar.' };
    const nav = navigator;
    if (typeof nav.share !== 'function' || (nav.canShare && !nav.canShare({ files }))) {
      return { ok: false, unsupported: true, message: 'Compartilhamento de fotos indisponível neste navegador.' };
    }
    // No asynchronous preparation before share — call directly from the user's tap.
    await nav.share({ title: options.title, text: options.text?.trim() || undefined, files });
    return { ok: true, count: files.length, message: 'Compartilhamento concluído pelo sistema.' };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, cancelled: true, message: 'Compartilhamento cancelado.' };
    }
    return { ok: false, message: err instanceof Error ? err.message : 'Não foi possível compartilhar o álbum agora.' };
  }
}

export async function shareAlbumNatively(options: {
  items: Array<{ imageUrl: string; filename: string }>;
  title: string;
  text?: string;
}): Promise<NativeShareAlbumResult> {
  if (!options.items.length) return { ok: false, message: 'Nenhuma foto disponível para compartilhar.' };
  if (typeof navigator.share !== 'function') return { ok: false, unsupported: true, message: 'Compartilhamento nativo indisponível neste dispositivo.' };
  try {
    return await sharePreparedAlbumFiles({ ...options, files: await prepareAlbumShareFiles(options.items) });
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Não foi possível preparar as fotos.' };
  }
}
