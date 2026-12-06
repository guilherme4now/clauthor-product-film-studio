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

    const captionCopied = await copyCaptionSilently(options.caption);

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
        message: captionCopied
          ? 'Compartilhado! A legenda também foi copiada para colar no Instagram.'
          : 'Pronto para postar no Instagram ou WhatsApp!',
      };
    }

    // Desktop fallback: download HD image + copy caption
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = safeName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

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
