import { BRAND_PROJECT_MEDIA_MAX_BYTES, type BrandProjectMediaSlot } from './brand-project-media';

export const BRAND_PROJECT_MEDIA_INPUT_MAX_BYTES = 10 * 1024 * 1024;

/** Keep the server's 2 MB storage contract. Larger phone photos and WebP are
 * converted locally, without cropping or flattening a transparent logo. */
export async function prepareBrandProjectImage(file: File, slot: BrandProjectMediaSlot): Promise<File> {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || !file.size || file.size > BRAND_PROJECT_MEDIA_INPUT_MAX_BYTES) {
    throw new Error('Escolha uma imagem JPG, PNG ou WebP de até 10 MB.');
  }
  if (file.type !== 'image/webp' && file.size <= BRAND_PROJECT_MEDIA_MAX_BYTES) return file;
  let bitmap: ImageBitmap | HTMLImageElement | null = typeof createImageBitmap === 'function' ? await createImageBitmap(file).catch(() => null) : null;
  let url: string | undefined;
  try {
    if (!bitmap) {
      url = URL.createObjectURL(file);
      const image = new Image();
      bitmap = await new Promise<HTMLImageElement | null>(resolve => {
        const timer = setTimeout(() => resolve(null), 10000);
        image.onload = () => { clearTimeout(timer); resolve(image); };
        image.onerror = () => { clearTimeout(timer); resolve(null); };
        image.src = url!;
      });
    }
    if (!bitmap || !bitmap.width || !bitmap.height) throw new Error('Não foi possível abrir a imagem. Escolha outra foto.');
    const mime = slot === 'logo' && file.type !== 'image/jpeg' ? 'image/png' : 'image/jpeg';
    const canvas = document.createElement('canvas');
    let scale = Math.min(1, 3000 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 7; attempt++, scale *= 0.76) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) break;
      if (mime === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height); }
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve,mime,0.9));
      if (blob && blob.type === mime && blob.size <= BRAND_PROJECT_MEDIA_MAX_BYTES) {
        return new File([blob],`${file.name.replace(/\.[^.]+$/,'') || 'imagem'}.${mime === 'image/png' ? 'png' : 'jpg'}`,{type:mime});
      }
    }
    throw new Error('Não foi possível preparar a imagem. Escolha uma foto menor.');
  } finally {
    if (bitmap && 'close' in bitmap) bitmap.close();
    if (url) URL.revokeObjectURL(url);
  }
}
