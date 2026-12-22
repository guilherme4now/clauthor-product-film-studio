import { GALLERY_ITEMS, type GalleryItem } from '@/lib/studio-content';

export type StudioOutputFormat = 'reels' | 'stories' | 'feed-4-5' | 'feed-1-1';

export type StudioWorkspaceActivity = {
  state: 'idle' | 'working' | 'done';
  activeStep: number;
  request: string;
};

export const SEASONAL_STUDIO_AGENTS = [
  { id: 'studio-director', name: 'Diretor de Cenário', role: 'Composição e enquadramento', activity: 'Ajustando formato e composição', color: '#e11d48' },
  { id: 'studio-preserver', name: 'Preservador de Produto', role: 'Fidelidade do rótulo e forma', activity: 'Preservando detalhes exatos', color: '#e11d48' },
  { id: 'studio-seasonal', name: 'Designer de Natal', role: 'Pacote sazonal e campanhas', activity: 'Aplicando direção natalina', color: '#e11d48' },
  { id: 'studio-lighting', name: 'Iluminador de Estúdio', role: 'Luz, sombra e reflexo real', activity: 'Integrando luz e reflexos', color: '#e11d48' },
  { id: 'studio-qa', name: 'Revisor Visual', role: 'Acabamento Reels, Feed e Stories', activity: 'Finalizando entrega em alta', color: '#e11d48' },
];

export type StudioFormatSpec = {
  id: StudioOutputFormat;
  label: string;
  shortLabel: string;
  ratioLabel: string;
  width: number;
  height: number;
  aspectCss: string;
  description: string;
  promptDirective: string;
};

export const STUDIO_OUTPUT_FORMATS: StudioFormatSpec[] = [
  {
    id: 'reels',
    label: 'Reels (9:16)',
    shortLabel: 'Reels',
    ratioLabel: '9:16',
    width: 1080,
    height: 1920,
    aspectCss: '9 / 16',
    description: 'Vertical em tela cheia · capa e cenas de Reels/TikTok',
    promptDirective:
      'Vertical 9:16 portrait composition (1080x1920) optimized for Instagram Reels & TikTok, centering the product cleanly in the middle safe zone with balanced headroom and breathing room at top and bottom.',
  },
  {
    id: 'stories',
    label: 'Stories (9:16)',
    shortLabel: 'Stories',
    ratioLabel: '9:16',
    width: 1080,
    height: 1920,
    aspectCss: '9 / 16',
    description: 'Vertical 9:16 · área segura para stickers e link',
    promptDirective:
      'Vertical 9:16 Instagram Stories composition (1080x1920), keeping clean visual space in the top 15% and bottom 20% safe areas for stickers/CTAs while keeping the product crisp and hero-centered.',
  },
  {
    id: 'feed-4-5',
    label: 'Feed (4:5)',
    shortLabel: 'Feed 4:5',
    ratioLabel: '4:5',
    width: 1080,
    height: 1350,
    aspectCss: '4 / 5',
    description: 'Retrato editorial · máxima área no feed do Instagram',
    promptDirective:
      'Vertical 4:5 editorial portrait composition (1080x1350) optimized for Instagram Feed, with balanced margins and heroic product framing.',
  },
  {
    id: 'feed-1-1',
    label: 'Feed (1:1)',
    shortLabel: 'Feed 1:1',
    ratioLabel: '1:1',
    width: 1080,
    height: 1080,
    aspectCss: '1 / 1',
    description: 'Quadrado clássico · catálogo, carrossel e vitrine',
    promptDirective:
      'Square 1:1 studio composition (1080x1080) optimized for catalog, grid feed and carousels, framing the exact product centered with balanced props.',
  },
];

export function getStudioFormatSpec(format: StudioOutputFormat): StudioFormatSpec {
  return STUDIO_OUTPUT_FORMATS.find((f) => f.id === format) ?? STUDIO_OUTPUT_FORMATS[0];
}

/** Returns all product-focused seasonal/Christmas campaign scenes ready for batch generation. */
export function getProductPackScenes(items: GalleryItem[] = GALLERY_ITEMS): GalleryItem[] {
  const productScenes = items.filter((item) => item.categories.includes('Produtos'));
  return productScenes.length > 0 ? productScenes : items.slice(0, 7);
}

/** Renders any generated artwork into exact pixel dimensions for Reels, Stories, or Feed (cover crop). */
export async function renderArtworkInFormat(
  sourceUrl: string,
  format: StudioOutputFormat,
): Promise<string> {
  const spec = getStudioFormatSpec(format);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = spec.width;
        canvas.height = spec.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(sourceUrl);
          return;
        }
        const sw = img.naturalWidth || spec.width;
        const sh = img.naturalHeight || spec.height;
        const scale = Math.max(spec.width / sw, spec.height / sh);
        const cropW = spec.width / scale;
        const cropH = spec.height / scale;
        const sx = Math.max(0, (sw - cropW) / 2);
        const sy = Math.max(0, (sh - cropH) / 2);

        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, spec.width, spec.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, spec.width, spec.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(sourceUrl);
      }
    };
    img.onerror = () => reject(new Error('Não foi possível preparar a imagem neste formato.'));
    img.src = sourceUrl;
  });
}

/** Download a local Blob, never navigate the current app to a remote image URL. */
export async function triggerFileDownload(dataUrl: string, filename: string): Promise<void> {
  const response = await fetch(dataUrl);
  if (!response.ok) throw new Error('download_unavailable');
  const blob = await response.blob();
  if (!blob.size) throw new Error('download_empty');
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  try { anchor.click(); }
  finally { anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000); }
}
