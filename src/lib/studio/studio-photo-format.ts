// Inspect bytes rather than trusting filename or browser-provided MIME.
export type StudioPhotoMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic' | 'image/heif';
const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));

export function detectStudioPhotoMime(bytes: Uint8Array): StudioPhotoMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((value,index) => bytes[index] === value)) return 'image/png';
  if (bytes.length >= 12 && ascii(bytes,0,4) === 'RIFF' && ascii(bytes,8,12) === 'WEBP') return 'image/webp';
  if (bytes.length >= 16 && ascii(bytes,4,8) === 'ftyp') {
    const major = ascii(bytes,8,12);
    if (['heic','heix','hevc','hevx','heim','heis'].includes(major)) return 'image/heic';
    if (['mif1','msf1','heif'].includes(major)) return 'image/heif';
  }
  return null;
}
export const STUDIO_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';
export async function normalizeStudioPhoto(file: File): Promise<File | null> {
  const head = file.slice(0,64);
  const buffer = typeof head.arrayBuffer === 'function' ? await head.arrayBuffer() : await new Promise<ArrayBuffer>((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => reader.result instanceof ArrayBuffer ? resolve(reader.result) : reject(new Error('invalid_image'));
    reader.onerror = () => reject(new Error('invalid_image'));
    reader.readAsArrayBuffer(head);
  });
  const mime = detectStudioPhotoMime(new Uint8Array(buffer));
  if (!mime) return null;
  const ext = mime === 'image/jpeg' ? 'jpg' : mime.slice(6);
  const basename = file.name.replace(/\.[^.]+$/, '') || 'foto';
  return new File([file], basename + '.' + ext, { type: mime, lastModified: file.lastModified });
}
export function studioPhotoDecodeError(mime: string): string {
  return /image\/hei[cf]/.test(mime)
    ? 'Seu navegador não consegue abrir esta foto HEIC/HEIF. Exporte como JPG no celular ou use um navegador compatível e tente novamente.'
    : 'Não foi possível ler essa imagem. Tente outra foto da galeria.';
}
