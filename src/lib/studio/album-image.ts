import { z } from 'zod';
import { UNIVERSAL_PHOTOREALISM_DIRECTIVE } from '@/lib/influencer-photorealism-prompt';
import {
  GLOBAL_REFERENCE_HUMAN_AND_LIGHT_RULE,
} from '@/lib/studio/biometric-fidelity-rule';
import {
  PRODUCT_COMMERCIAL_PHOTOREALISM_RULE,
  buildAlbumVisualContext,
  formatAlbumVisualContextForPrompt,
  type AlbumVisualContext,
} from '@/lib/studio/album-visual-context';

/** Max product photo size accepted for album image generation (data URL chars). */
export const MAX_PRODUCT_DATA_URL = 7_000_000;

export const albumImageRequestSchema = z.object({
  sessionId: z.string().max(120).optional(),
  sceneId: z.string().max(180).optional(),
  productImage: z.string().startsWith('data:image/').max(MAX_PRODUCT_DATA_URL),
  sceneIndex: z.number().int().min(0).max(14),
  sceneCount: z.number().int().min(1).max(15),
  theme: z.string().max(120).optional(),
  style: z.string().max(60).optional(),
  instruction: z.string().max(600).optional(),
  sceneHint: z.string().max(400).optional(),
  editedPrompt: z.string().max(1200).optional(),
  feedback: z.string().max(600).optional(),
  outputFormat: z.enum(['reels', 'stories', 'feed-4-5', 'feed-1-1']).optional(),
  idempotencyKey: z.string().max(120).optional(),
  visualContext: z
    .object({
      albumId: z.string().max(160),
      albumTitle: z.string().max(200),
      theme: z.string().max(160),
      category: z.enum(['produto', 'mulher', 'homem', 'familia', 'bebe', 'pet']),
      productName: z.string().max(160),
      outputFormat: z.enum(['reels', 'stories', 'feed-4-5', 'feed-1-1']),
      aspectRatio: z.enum(['9:16', '4:5', '1:1']),
      scenario: z.string().max(500),
      colorPalette: z.string().max(500),
      lighting: z.object({
        temperature: z.string().max(300),
        direction: z.string().max(300),
        intensity: z.string().max(300),
        shadows: z.string().max(300),
      }),
      exposureAndContrast: z.string().max(400),
      reflections: z.string().max(400),
      perspectiveAndScale: z.string().max(400),
      framing: z.string().max(500),
      photographicStyle: z.string().max(400),
      productIdentityRules: z.string().max(600),
      consistencyRules: z.array(z.string().max(400)).max(12),
      avoidanceRules: z.array(z.string().max(400)).max(16),
    })
    .optional(),
});
export type AlbumImageRequest = z.infer<typeof albumImageRequestSchema>;
export type AlbumImageResult = { ok: true; image: string; appliedPrompt?: string } | { ok: false; error: string };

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

/**
 * Prompt for one album scene.
 * Inherits the reusable global AlbumVisualContext so every image in the album
 * shares lighting, color palette, shadows, perspective, product scale, and style,
 * while strictly preserving the uploaded product/subject without repetition.
 */
export function buildAlbumScenePrompt(req: AlbumImageRequest): string {
  const visualContext: AlbumVisualContext =
    req.visualContext ??
    buildAlbumVisualContext({
      albumTitle: req.theme ? `Álbum ${req.theme}` : 'Álbum de Produto',
      theme: req.theme || 'Editorial Estúdio',
      category: 'produto',
      outputFormat: req.outputFormat ?? 'feed-4-5',
      style: req.style,
      customNote: req.instruction,
    });

  const isProduct = visualContext.category === 'produto';
  const isPet = visualContext.category === 'pet';
  const subjectScenes = isPet
    ? ['Retrato do pet em luz natural', 'Retrato de perfil com fundo editorial', 'Close-up da pelagem e expressão', 'Cena ampla do pet no ambiente temático']
    : ['Retrato editorial com luz suave de estúdio', 'Retrato lifestyle em ambiente real', 'Enquadramento médio com fundo temático', 'Retrato de corpo inteiro ou grupo com perspectiva natural'];
  const scenes = isProduct ? SCENES : subjectScenes;
  const defaultScene = scenes[req.sceneIndex % scenes.length];
  const scene = req.editedPrompt?.trim() || req.sceneHint?.trim() || defaultScene;

  return [
    formatAlbumVisualContextForPrompt(visualContext),
    `SCENE (${req.sceneIndex + 1} de ${req.sceneCount}): ${scene}.`,
    req.feedback?.trim()
      ? `CORRECTION FOR THIS IMAGE ONLY (preserve product identity and album visual context): ${req.feedback.trim()}.`
      : '',
    req.instruction?.trim() && !req.visualContext ? `Pedido do cliente: ${req.instruction.trim()}.` : '',
    isProduct ? PRODUCT_COMMERCIAL_PHOTOREALISM_RULE : isPet
      ? 'PET PHOTOGRAPHIC FIDELITY: Real professional animal photography, natural fur and markings, authentic anatomy, physically consistent lighting. Do not introduce people or unrelated animals unless explicitly requested by the scene.'
      : UNIVERSAL_PHOTOREALISM_DIRECTIVE,
    !isProduct && !isPet ? GLOBAL_REFERENCE_HUMAN_AND_LIGHT_RULE : '',
    isProduct ? 'Keep the real product as the main subject. Do not invent a person or face unless explicitly required by the scene; when hands are requested, render natural anatomically correct hands without changing the product.' : '',
    'Sem texto sobreposto, sem marca d’água. Fotografia comercial real capturada por fotógrafo profissional.',
  ]
    .filter(Boolean)
    .join('\n\n');
}
