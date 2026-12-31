// Keep browser-local and published drafts within the existing 3 MB JSON budget.
// Resize first, then compress; never change the user's aspect ratio.
export const SITE_IMAGE_LIMIT = 20 * 1024 * 1024;
export const SITE_IMAGE_DATA_LIMIT = 1_500_000;
export async function prepareSiteImage(file: File, maxDataLength = 450_000, preserveAlpha = false): Promise<string> {
  if (!file.size || file.size > SITE_IMAGE_LIMIT || (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif|avif)$/i.test(file.name)) || file.type === 'image/svg+xml') {
    throw new Error('Escolha uma foto de até 20 MB (JPG, PNG, WebP ou outro formato compatível com seu navegador).');
  }
  if(maxDataLength < 30_000) throw new Error('O rascunho atingiu o limite de armazenamento. Remova uma imagem antes de adicionar outra.');
  const limit = Math.min(maxDataLength, SITE_IMAGE_DATA_LIMIT);
  let bitmap: ImageBitmap | HTMLImageElement | null = typeof createImageBitmap === 'function' ? await createImageBitmap(file).catch(() => null) : null;
  let url: string | undefined;
  try {
    if(!bitmap) {
      url = URL.createObjectURL(file);
      bitmap = await new Promise<HTMLImageElement|null>(resolve => {
        const img = new Image();
        const timer = setTimeout(()=>resolve(null), 12000);
        img.onload=()=>{clearTimeout(timer);resolve(img);};
        img.onerror=()=>{clearTimeout(timer);resolve(null);};
        img.src=url!;
      });
    }
    if(!bitmap?.width || !bitmap.height) throw new Error('Seu navegador não conseguiu abrir esta foto. Converta para JPG ou PNG e tente novamente.');
    const canvas=document.createElement('canvas');
    let scale=Math.min(1, 2200/Math.max(bitmap.width,bitmap.height));
    for(let attempt=0;attempt<9;attempt++,scale*=.78) {
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext('2d'); if(!ctx) break;
      if(!preserveAlpha){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);}
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      // WebP preserves transparency when supported; PNG fallback for logos.
      const mime=preserveAlpha?'image/webp':'image/jpeg';
      const data=canvas.toDataURL(mime,Math.max(.6,.9-attempt*.04));
      if(/^data:image\/(jpeg|png|webp);base64,/.test(data)&&data.length<=limit)return data;
    }
    throw new Error('Não foi possível compactar a foto. Escolha uma imagem menor.');
  } finally {
    if(bitmap && 'close' in bitmap) bitmap.close();
    if(url) URL.revokeObjectURL(url);
  }
}
