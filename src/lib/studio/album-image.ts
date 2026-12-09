import { z } from 'zod';
import { UNIVERSAL_PHOTOREALISM_DIRECTIVE } from '@/lib/influencer-photorealism-prompt';
import { GLOBAL_REFERENCE_HUMAN_AND_LIGHT_RULE } from '@/lib/studio/biometric-fidelity-rule';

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
  outputFormat: z.enum(['reels', 'stories', 'feed-4-5', 'feed-1-1']).optional(),
});
export type AlbumImageRequest = z.infer<typeof albumImageRequestSchema>;
export type AlbumImageResult = { ok: true; image: string } | { ok: false; error: string };

const FORMAT_PROMPT_LABEL: Record<'reels' | 'stories' | 'feed-4-5' | 'feed-1-1', string> = {
  reels: 'vertical 9:16 (Reels 1080x1920, enquadramento cinematográfico com área segura)',
  stories: 'vertical 9:16 (Stories 1080x1920, espaço limpo no topo e base para stickers)',
  'feed-4-5': 'vertical 4:5 (Feed 1080x1350)',
  'feed-1-1': 'quadrada 1:1 (Feed/Catálogo 1080x1080)',
};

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

/** Prompt for one album scene; always keeps the uploaded product/subject identical with ultra-photorealism. */
export function buildAlbumScenePrompt(req: AlbumImageRequest): string {
  const scene = req.sceneHint?.trim() || SCENES[req.sceneIndex % SCENES.length];
  const formatLine = FORMAT_PROMPT_LABEL[req.outputFormat ?? 'feed-4-5'];
  return [
    `Crie uma fotografia editorial/publicitária excepcionalmente fotorrealista, ${formatLine}, usando EXATAMENTE o produto ou pessoa da imagem de referência enviada.`,
    'REFERENCE IMAGE — STRICT PRESERVATION: Preserve fielmente identidade, forma, cores, rótulo, logotipo, textura e proporções exatas da imagem enviada. Nunca invente outro produto e não altere textos da embalagem.',
    GLOBAL_REFERENCE_HUMAN_AND_LIGHT_RULE,
    'CROSS-CATEGORY CLEANUP: Mantenha apenas o cenário, iluminação, pedestal e atmosfera do tema; remova ou evite quaisquer elementos secundários de nicho que não combinem com o produto real enviado (ex.: grãos de café, respingos de líquido, pós ou acessórios de outro produto).',
    `SCENE (${req.sceneIndex + 1} de ${req.sceneCount}): ${scene}.`,
    req.theme ? `Tema visual: ${req.theme}.` : '',
    req.style ? `Estilo: ${req.style}.` : '',
    req.instruction ? `Pedido do cliente: ${req.instruction}.` : '',
    UNIVERSAL_PHOTOREALISM_DIRECTIVE,
    'Sem texto sobreposto, sem marca d’água. Qualidade de fotografia real capturada por fotógrafo profissional.',
  ].filter(Boolean).join('\n\n');
}
