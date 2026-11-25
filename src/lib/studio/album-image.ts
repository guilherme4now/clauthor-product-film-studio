import { z } from 'zod';

/** Max product photo size accepted for album image generation (data URL chars). */
export const MAX_PRODUCT_DATA_URL = 7_000_000;

export const albumImageRequestSchema = z.object({
  productImage: z.string().startsWith('data:image/').max(MAX_PRODUCT_DATA_URL),
  sceneIndex: z.number().int().min(0).max(11),
  sceneCount: z.number().int().min(1).max(12),
  theme: z.string().max(120).optional(),
  style: z.string().max(60).optional(),
  instruction: z.string().max(600).optional(),
  sceneHint: z.string().max(400).optional(),
});
export type AlbumImageRequest = z.infer<typeof albumImageRequestSchema>;
export type AlbumImageResult = { ok: true; image: string } | { ok: false; error: string };

const SCENES = [
  'hero shot do produto sobre uma superfície elegante, luz de estúdio suave',
  'produto em um ambiente de uso real, lifestyle, luz natural',
  'close-up detalhado mostrando textura e acabamento do produto',
  'composição flat lay vista de cima com elementos do tema',
  'produto em cenário temático com profundidade de campo e bokeh',
  'produto nas mãos de uma pessoa, enquadramento editorial',
  'produto em destaque com fundo minimalista de cor sólida do tema',
  'cena noturna sofisticada com reflexos e brilho',
];

/** Prompt for one album scene; always keeps the uploaded product identical. */
export function buildAlbumScenePrompt(req: AlbumImageRequest): string {
  const scene = req.sceneHint?.trim() || SCENES[req.sceneIndex % SCENES.length];
  return [
    'Crie uma foto publicitária profissional, vertical 4:5, usando EXATAMENTE o produto da imagem enviada.',
    'Preserve fielmente forma, cores, rótulo, logotipo e proporções do produto. Não invente outro produto nem altere textos da embalagem.',
    `Cena ${req.sceneIndex + 1} de ${req.sceneCount}: ${scene}.`,
    req.theme ? `Tema visual: ${req.theme}.` : '',
    req.style ? `Estilo: ${req.style}.` : '',
    req.instruction ? `Pedido do cliente: ${req.instruction}.` : '',
    'Sem texto sobreposto, sem marca d’água. Qualidade de campanha de marca premium.',
  ].filter(Boolean).join('\n');
}
