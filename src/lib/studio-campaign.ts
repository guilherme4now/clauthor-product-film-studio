import type { LucideIcon } from 'lucide-react';
import { EMPTY_BRIEF, type AlbumBrief, type AlbumConcept } from '@/lib/studio/album-concept';
import {
  Album,
  Baby,
  Gift,
  ImageIcon,
  Instagram,
  PawPrint,
  Package,
  Store,
  User,
  Users,
} from 'lucide-react';

export const DEMO_MODE = true;

export const DEMO_CONFIG = {
  processingDurationMs: 26000,
  maxExtraReferences: 5,
  maxUploadMb: 10,
  finalWidth: 1080,
  finalHeight: 1350,
};

export type CampaignTypeId =
  | 'empresa'
  | 'produto'
  | 'pessoa'
  | 'filho'
  | 'pet'
  | 'presente'
  | 'familia'
  | 'instagram'
  | 'album';

export type CampaignActionId = 'imagem' | 'album';

export type CampaignAction = {
  id: CampaignActionId;
  icon: LucideIcon;
  title: string;
  description: string;
};

export const CAMPAIGN_ACTIONS: CampaignAction[] = [
  {
    id: 'imagem',
    icon: ImageIcon,
    title: 'Selecionar uma imagem',
    description: 'Crie uma única imagem profissional com base na sua referência.',
  },
  {
    id: 'album',
    icon: Album,
    title: 'Criar um álbum',
    description: 'Um álbum completo com várias cenas e estilos diferentes.',
  },
];

export type CampaignType = {
  id: CampaignTypeId;
  icon: LucideIcon;
  title: string;
  description: string;
  showProductSelector: boolean;
  showPersonFields: boolean;
  showChildConsent: boolean;
  showPetFields: boolean;
};

export const CAMPAIGN_TYPES: CampaignType[] = [
  {
    id: 'empresa',
    icon: Store,
    title: 'Campanha para minha empresa',
    description: 'Crie imagens profissionais para divulgar sua marca ou produto.',
    showProductSelector: true,
    showPersonFields: false,
    showChildConsent: false,
    showPetFields: false,
  },
  {
    id: 'produto',
    icon: Package,
    title: 'Produto',
    description: 'Destaque seu produto em cenas publicitárias de alto impacto.',
    showProductSelector: true,
    showPersonFields: false,
    showChildConsent: false,
    showPetFields: false,
  },
  {
    id: 'pessoa',
    icon: User,
    title: 'Pessoa',
    description: 'Transforme uma foto sua em retratos profissionais e editoriais.',
    showProductSelector: false,
    showPersonFields: true,
    showChildConsent: false,
    showPetFields: false,
  },
  {
    id: 'filho',
    icon: Baby,
    title: 'Meu filho',
    description: 'Transforme a foto do seu filho em cenas especiais e familiares.',
    showProductSelector: false,
    showPersonFields: false,
    showChildConsent: true,
    showPetFields: false,
  },
  {
    id: 'pet',
    icon: PawPrint,
    title: 'Meu animal de estimação',
    description: 'Crie um álbum divertido e realista do seu animal.',
    showProductSelector: false,
    showPersonFields: false,
    showChildConsent: false,
    showPetFields: true,
  },
  {
    id: 'presente',
    icon: Gift,
    title: 'Presente',
    description: 'Crie presentes personalizados e memoráveis com ajuda dos agentes.',
    showProductSelector: false,
    showPersonFields: true,
    showChildConsent: false,
    showPetFields: false,
  },
  {
    id: 'familia',
    icon: Users,
    title: 'Foto de família',
    description: 'Álbuns de família em cenários encantadores e cheios de clima.',
    showProductSelector: false,
    showPersonFields: true,
    showChildConsent: false,
    showPetFields: false,
  },
  {
    id: 'instagram',
    icon: Instagram,
    title: 'Conteúdo para Instagram',
    description: 'Conteúdo pronto para alimentar seu feed com imagens de qualidade.',
    showProductSelector: false,
    showPersonFields: true,
    showChildConsent: false,
    showPetFields: false,
  },
  {
    id: 'album',
    icon: Album,
    title: 'Álbum temático',
    description: 'Um álbum completo com vários estilos criado pelos agentes.',
    showProductSelector: false,
    showPersonFields: true,
    showChildConsent: false,
    showPetFields: false,
  },
];

export type CampaignTheme = {
  id: string;
  name: string;
  description: string;
  style: string;
  suggestedCount: number;
  demoImages: string[];
};

export const CAMPAIGN_THEMES: CampaignTheme[] = [
  {
    id: 'natal-magico',
    name: 'Natal mágico',
    description: 'Clima de encantamento com luzes, neve e aconchego natalino.',
    style: 'Cinematográfico',
    suggestedCount: 8,
    demoImages: ['/__l5e/assets-v1/94fb229e-42f3-4e13-a5bd-eb66c883da5c/papai_noel_painel_relogio.webp', '/images/christmas/Papai_Noel_Espiando_o_Saco_de_Presentes.webp', '/__l5e/assets-v1/175ae3d7-39d1-4394-aa22-b18e90a0a5d7/creme_rooftop_neve.webp'],
  },
  {
    id: 'natal-engracado',
    name: 'Natal engraçado',
    description: 'Cenas divertidas e espontâneas com espírito natalino.',
    style: 'Divertido',
    suggestedCount: 6,
    demoImages: ['/images/gallery/Embalagem_Funko_Casal_Natalino.webp', '/__l5e/assets-v1/a7985a01-2bd0-463f-bd12-4cd182523e75/lata_bandeja_prateada.webp'],
  },
  {
    id: 'ano-novo',
    name: 'Ano Novo',
    description: 'Brilho, brindes e celebração para virada do ano.',
    style: 'Elegante',
    suggestedCount: 6,
    demoImages: ['/images/christmas/Confronto_Natalino_na_Floresta_Nevada.webp', '/__l5e/assets-v1/175ae3d7-39d1-4394-aa22-b18e90a0a5d7/creme_rooftop_neve.webp'],
  },
  {
    id: 'natal-ano-novo',
    name: 'Natal misturado com Ano Novo',
    description: 'O melhor das duas festas em uma campanha só.',
    style: 'Cinematográfico',
    suggestedCount: 8,
    demoImages: ['/__l5e/assets-v1/94fb229e-42f3-4e13-a5bd-eb66c883da5c/papai_noel_painel_relogio.webp', '/images/christmas/Confronto_Natalino_na_Floresta_Nevada.webp'],
  },
  {
    id: 'verao-praia',
    name: 'Verão e praia',
    description: 'Sol, areia e cores vivas para a estação mais quente.',
    style: 'Realista',
    suggestedCount: 6,
    demoImages: ['/__l5e/assets-v1/175ae3d7-39d1-4394-aa22-b18e90a0a5d7/creme_rooftop_neve.webp', '/__l5e/assets-v1/3603bea3-36aa-4707-bb14-f962227a299a/serum_bengala_natal.webp'],
  },
  {
    id: 'produto-na-mao',
    name: 'Produto segurado na mão',
    description: 'Close publicitário com o produto como protagonista.',
    style: 'Realista',
    suggestedCount: 8,
    demoImages: ['/__l5e/assets-v1/a7985a01-2bd0-463f-bd12-4cd182523e75/lata_bandeja_prateada.webp', '/__l5e/assets-v1/b3dae61c-f6ce-403b-9918-c35affb0480f/hidratante_gorro_cachecol.webp'],
  },
  {
    id: 'campanha-premium',
    name: 'Campanha premium',
    description: 'Acabamento publicitário de alto padrão para sua marca.',
    style: 'Premium',
    suggestedCount: 8,
    demoImages: ['/__l5e/assets-v1/3603bea3-36aa-4707-bb14-f962227a299a/serum_bengala_natal.webp', '/__l5e/assets-v1/175ae3d7-39d1-4394-aa22-b18e90a0a5d7/creme_rooftop_neve.webp'],
  },
  {
    id: 'editorial-luxo',
    name: 'Editorial de luxo',
    description: 'Composição sofisticada com iluminação de estúdio.',
    style: 'Elegante',
    suggestedCount: 6,
    demoImages: ['/images/gallery/a775fcb4-7a77-4015-9d31-31bc5e0532d6.webp', '/__l5e/assets-v1/3603bea3-36aa-4707-bb14-f962227a299a/serum_bengala_natal.webp'],
  },
  {
    id: 'foto-catalogo',
    name: 'Foto de catálogo',
    description: 'Imagens limpas e diretas para vitrine e e-commerce.',
    style: 'Realista',
    suggestedCount: 6,
    demoImages: ['/__l5e/assets-v1/a7985a01-2bd0-463f-bd12-4cd182523e75/lata_bandeja_prateada.webp', '/__l5e/assets-v1/b3dae61c-f6ce-403b-9918-c35affb0480f/hidratante_gorro_cachecol.webp'],
  },
  {
    id: 'pet-divertido',
    name: 'Pet divertido',
    description: 'Seu animal em cenas fofas e cheias de personalidade.',
    style: 'Divertido',
    suggestedCount: 6,
    demoImages: ['/images/gallery/Embalagem_Funko_Casal_Natalino.webp', '/__l5e/assets-v1/a7985a01-2bd0-463f-bd12-4cd182523e75/lata_bandeja_prateada.webp'],
  },
  {
    id: 'cao-bravo',
    name: 'Cão bravo engraçado',
    description: 'Expressões dramáticas (e engraçadas) do seu cão.',
    style: 'Divertido',
    suggestedCount: 6,
    demoImages: ['/images/christmas/Confronto_Natalino_na_Floresta_Nevada.webp', '/images/gallery/Embalagem_Funko_Casal_Natalino.webp'],
  },
  {
    id: 'familia',
    name: 'Família',
    description: 'Cenas calorosas com a família reunida.',
    style: 'Realista',
    suggestedCount: 8,
    demoImages: ['/__l5e/assets-v1/b3dae61c-f6ce-403b-9918-c35affb0480f/hidratante_gorro_cachecol.webp', '/images/christmas/Papai_Noel_Espiando_o_Saco_de_Presentes.webp'],
  },
  {
    id: 'aniversario',
    name: 'Aniversário',
    description: 'Festa, bolo e comemoração em cada imagem.',
    style: 'Divertido',
    suggestedCount: 6,
    demoImages: ['/images/gallery/Embalagem_Funko_Casal_Natalino.webp', '/__l5e/assets-v1/94fb229e-42f3-4e13-a5bd-eb66c883da5c/papai_noel_painel_relogio.webp'],
  },
  {
    id: 'presente-tematico',
    name: 'Presente',
    description: 'Embala sua imagem como um presente inesquecível.',
    style: 'Elegante',
    suggestedCount: 6,
    demoImages: ['/images/christmas/Papai_Noel_Espiando_o_Saco_de_Presentes.webp', '/images/gallery/Embalagem_Funko_Casal_Natalino.webp'],
  },
  {
    id: 'instagram-feed',
    name: 'Instagram',
    description: 'Série de imagens prontas para o seu feed.',
    style: 'Premium',
    suggestedCount: 10,
    demoImages: ['/__l5e/assets-v1/3603bea3-36aa-4707-bb14-f962227a299a/serum_bengala_natal.webp', '/__l5e/assets-v1/a7985a01-2bd0-463f-bd12-4cd182523e75/lata_bandeja_prateada.webp', '/__l5e/assets-v1/175ae3d7-39d1-4394-aa22-b18e90a0a5d7/creme_rooftop_neve.webp'],
  },
];

export const CHILD_SAFE_THEMES = CAMPAIGN_THEMES.filter((t) =>
  ['natal-magico', 'natal-engracado', 'aniversario', 'verao-praia', 'familia', 'presente-tematico'].includes(t.id),
);

export type DemoProduct = {
  id: string;
  name: string;
  brand: string;
  category: string;
  image: string;
  features: string[];
  colors: string[];
};

export const PRODUCT_CATEGORIES = [
  'Cosméticos',
  'Tecnologia',
  'Bebidas',
  'Alimentos',
  'Roupas',
  'Eletrônicos',
  'Acessórios',
  'Brinquedos',
  'Produtos para pets',
];

export const DEMO_PRODUCTS: DemoProduct[] = [
  {
    id: 'serum-vitamina-c',
    name: 'Sérum Vitamina C',
    brand: 'Glow Labs',
    category: 'Cosméticos',
    image: '/__l5e/assets-v1/3603bea3-36aa-4707-bb14-f962227a299a/serum_bengala_natal.webp',
    features: ['Frasco de vidro âmbar', 'Rótulo minimalista', 'Conta-gotas dourado'],
    colors: ['Âmbar', 'Branco', 'Dourado'],
  },
  {
    id: 'refrigerante-lata',
    name: 'Refrigerante Lata 350ml',
    brand: 'Refresca',
    category: 'Bebidas',
    image: '/__l5e/assets-v1/a7985a01-2bd0-463f-bd12-4cd182523e75/lata_bandeja_prateada.webp',
    features: ['Lata metálica', 'Rótulo clássico', 'Serve gelada'],
    colors: ['Vermelho', 'Prata'],
  },
  {
    id: 'creme-facial',
    name: 'Creme Facial Reparador',
    brand: 'Glow Labs',
    category: 'Cosméticos',
    image: '/__l5e/assets-v1/175ae3d7-39d1-4394-aa22-b18e90a0a5d7/creme_rooftop_neve.webp',
    features: ['Pote de vidro fosco', 'Tampa dourada', 'Textura premium'],
    colors: ['Branco', 'Dourado'],
  },
  {
    id: 'hidratante-corpo',
    name: 'Hidratante Corporal',
    brand: 'Glow Labs',
    category: 'Cosméticos',
    image: '/__l5e/assets-v1/b3dae61c-f6ce-403b-9918-c35affb0480f/hidratante_gorro_cachecol.webp',
    features: ['Frasco pump', 'Rótulo clean', 'Fragrância suave'],
    colors: ['Branco', 'Bege'],
  },
];

export const CAMPAIGN_STYLES = ['Realista', 'Elegante', 'Divertido', 'Premium', 'Cinematográfico'] as const;
export type CampaignStyle = (typeof CAMPAIGN_STYLES)[number];

export const IMAGE_COUNT_OPTIONS = [4, 6, 8, 10] as const;

export type UploadedImage = {
  id: string;
  file: File;
  url: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
};

export type GeneratedImage = {
  id: string;
  src: string;
  title: string;
};

export type CampaignDraft = {
  typeId: CampaignTypeId | null;
  actionId: CampaignActionId | null;
  themeId: string | null;
  mainRef: UploadedImage | null;
  extraRefs: UploadedImage[];
  productId: string | null;
  productNotRegistered: boolean;
  subjectName: string;
  petType: string;
  petPersonality: string;
  consentGiven: boolean;
  instruction: string;
  imageCount: number;
  style: CampaignStyle;
  /** Objective, audience and product the customer gives the agents. */
  brief: AlbumBrief;
  /** AI proposal of concept and texts, when the customer generated one. */
  concept: AlbumConcept | null;
};

export const EMPTY_DRAFT: CampaignDraft = {
  typeId: null,
  actionId: null,
  themeId: null,
  mainRef: null,
  extraRefs: [],
  productId: null,
  productNotRegistered: false,
  subjectName: '',
  petType: '',
  petPersonality: '',
  consentGiven: false,
  instruction: '',
  imageCount: 6,
  style: 'Realista',
  brief: EMPTY_BRIEF,
  concept: null,
};

export const PANEL_HREF = '/space';

export function normalizeWhatsApp(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 0) return '';
  const withCountry = digits.length === 11 || digits.length === 13 ? `+55${digits}` : digits.startsWith('55') ? `+${digits}` : `+55${digits}`;
  return withCountry;
}

export function whatsappToPseudoEmail(phone: string): string {
  return `${phone.replace(/\+/g, '')}@clauthor.app`;
}

export function getTheme(themeId: string | null): CampaignTheme | null {
  return CAMPAIGN_THEMES.find((t) => t.id === themeId) ?? null;
}

export function getType(typeId: CampaignTypeId | null): CampaignType | null {
  return CAMPAIGN_TYPES.find((t) => t.id === typeId) ?? null;
}

const DEFAULT_RESULT_POOL = [
  '/__l5e/assets-v1/3603bea3-36aa-4707-bb14-f962227a299a/serum_bengala_natal.webp',
  '/__l5e/assets-v1/175ae3d7-39d1-4394-aa22-b18e90a0a5d7/creme_rooftop_neve.webp',
  '/__l5e/assets-v1/b3dae61c-f6ce-403b-9918-c35affb0480f/hidratante_gorro_cachecol.webp',
  '/__l5e/assets-v1/06182ccb-db5f-42bb-b74c-06bad44f2d7e/skincare_luva_papai_noel.webp',
  '/__l5e/assets-v1/5ceeda20-1058-46ee-987a-2d8753a56200/lata_enfeite_natal.webp',
  '/__l5e/assets-v1/a7985a01-2bd0-463f-bd12-4cd182523e75/lata_bandeja_prateada.webp',
];

/** Number of simulated images shown after "Criar": one for a single image, the chosen count for an album. */
export function resultImageCount(draft: CampaignDraft): number {
  return draft.actionId === 'imagem' ? 1 : draft.imageCount;
}

export function buildGeneratedImages(draft: CampaignDraft): GeneratedImage[] {
  const theme = getTheme(draft.themeId);
  const pool = Array.from(new Set([...(theme?.demoImages ?? []), ...DEFAULT_RESULT_POOL]));
  const subject = draft.subjectName.trim() || getType(draft.typeId)?.title || 'Campanha';
  return Array.from({ length: resultImageCount(draft) }, (_, i) => ({
    id: `gen-${i}`,
    src: pool[i % pool.length],
    title: `${subject} — Cena ${i + 1}`,
  }));
}

export type VideoDurationOption = { seconds: 10 | 14 | 20; priceCents: number };

/** Estúdio video upgrade price: the same for every length. */
export const STUDIO_VIDEO_PRICE_CENTS = 4200;

/** Estúdio video upgrade lengths chosen by the owner. */
export const STUDIO_VIDEO_DURATIONS: VideoDurationOption[] = [
  { seconds: 10, priceCents: STUDIO_VIDEO_PRICE_CENTS },
  { seconds: 14, priceCents: STUDIO_VIDEO_PRICE_CENTS },
  { seconds: 20, priceCents: STUDIO_VIDEO_PRICE_CENTS },
];

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export type VideoMotionId = 'zoom' | 'pan' | 'reveal';

export const VIDEO_MOTIONS: { id: VideoMotionId; label: string; description: string }[] = [
  { id: 'zoom', label: 'Zoom suave', description: 'A câmera se aproxima devagar do produto.' },
  { id: 'pan', label: 'Panorâmica', description: 'A câmera desliza pela cena de um lado ao outro.' },
  { id: 'reveal', label: 'Revelação', description: 'A cena começa aberta e revela o produto.' },
];

export type VideoSelection = {
  image: GeneratedImage;
  duration: VideoDurationOption;
  motion: VideoMotionId;
};

export function buildCampaignPrompt(draft: CampaignDraft): string {
  const theme = getTheme(draft.themeId);
  return [
    'Create a hyper-realistic professional campaign album using the uploaded image as the exact visual reference.',
    'Preserve the identity of the main subject with maximum accuracy. Depending on the reference, preserve the original product packaging, brand, logo, colors, proportions, materials, labels, shape, animal appearance, fur, markings, facial features, eyes, muzzle, ears, human appearance, hair, clothing, expression and distinctive characteristics.',
    'The main subject must remain the same product, animal or person from the uploaded reference. Do not replace, redesign or reinterpret the identity.',
    `Create a coherent series of campaign images based on the "${theme?.name ?? 'custom'}" theme and the user's instruction. Each scene should be visually different but belong to the same campaign.`,
    'Use professional commercial photography, realistic lighting, natural shadows, detailed textures, cinematic depth of field, accurate perspective and premium composition.',
    'The subject must remain visible and be the primary focal point.',
    `Vertical composition, 4:5 aspect ratio, ${DEMO_CONFIG.finalWidth}x${DEMO_CONFIG.finalHeight} pixels.`,
    draft.instruction.trim() ? `User instruction: ${draft.instruction.trim()}` : '',
    draft.style ? `Visual style: ${draft.style}.` : '',
    'Negative prompt: different product, different animal, different person, changed identity, altered packaging, changed colors, distorted logo, invented text, unreadable label, different fur pattern, different face, distorted eyes, distorted face, extra fingers, deformed hands, extra limbs, extra paws, duplicate objects, incorrect anatomy, floating object, cropped subject, hidden product, low resolution, cartoon, CGI, illustration, plastic appearance, artificial texture, blurry details, amateur photography.',
  ]
    .filter(Boolean)
    .join('\n');
}
