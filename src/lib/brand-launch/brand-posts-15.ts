import {
  MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE,
  MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE,
} from '@/lib/studio/biometric-fidelity-rule';
import type { StudioOutputFormat } from '@/lib/studio/format-export';
import { premiumPostDirection } from '@/lib/branding/premium-social-directions';

export type BrandPostPillar =
  | 'Lançamento'
  | 'Desejo'
  | 'Autoridade'
  | 'Benefício'
  | 'Bastidores'
  | 'Prova Social'
  | 'Educativo'
  | 'Oferta';

export interface BrandPostBriefItem {
  index: number;
  id: string;
  title: string;
  pillar: BrandPostPillar;
  headline: string;
  editorialSubtitle?: string;
  visualDirection: string;
  caption: string;
  hashtags: string;
}

export interface BrandPostsPlanInput {
  brandName: string;
  category: string;
  slogan?: string;
  positioning?: string;
  primaryColor?: string;
  accentColor?: string;
  customNote?: string;
}

const POST_BLUEPRINTS: Array<{
  slug: string;
  title: string;
  pillar: BrandPostPillar;
  headlineTemplate: (brand: string, cat: string) => string;
  directionTemplate: (brand: string, cat: string) => string;
  captionTemplate: (brand: string, cat: string, slogan: string) => string;
}> = [
  {
    slug: 'lancamento-oficial',
    title: 'Manifesto de Lançamento',
    pillar: 'Lançamento',
    headlineTemplate: (b) => `Bem-vindo à nova era ${b}`,
    directionTemplate: (b, c) =>
      `Editorial hero campaign key visual announcing ${b} in the ${c} market, monumental studio lighting, dramatic architectural backdrop, luxury commercial photography`,
    captionTemplate: (b, c, s) =>
      `Chegou ${b}. ${s || `Um novo padrão em ${c}.`} Pensado nos mínimos detalhes para entregar uma experiência inesquecível. Salve este post e conheça tudo no link da bio.`,
  },
  {
    slug: 'produto-destaque',
    title: 'Hero do Produto / Serviço',
    pillar: 'Desejo',
    headlineTemplate: (b) => `O favorito de quem escolhe ${b}`,
    directionTemplate: (b, c) =>
      `Ultra-sharp macro hero showcase for ${b} (${c}), floating soft rim light, refined pedestal, rich material textures, high-fashion advertising shot`,
    captionTemplate: (b, c) =>
      `Quando qualidade e estética se encontram, o resultado salta aos olhos. Descubra por que ${b} está redefinindo ${c}. Chame no WhatsApp para saber mais.`,
  },
  {
    slug: 'diferencial-numero-1',
    title: 'Por que escolher a marca',
    pillar: 'Autoridade',
    headlineTemplate: (b) => `O padrão ${b} de excelência`,
    directionTemplate: (b, c) =>
      `Minimalist Swiss-editorial brand authority visual for ${b} in ${c}, clean geometric composition, subtle shadows, confident premium studio atmosphere`,
    captionTemplate: (b, c) =>
      `Não fazemos mais do mesmo em ${c}. Cada entrega de ${b} passa por curadoria rigorosa para garantir acabamento superior e resultado real.`,
  },
  {
    slug: 'beneficio-imediato',
    title: 'Transformação na Prática',
    pillar: 'Benefício',
    headlineTemplate: () => `Mais resultado, zero complicação`,
    directionTemplate: (b, c) =>
      `Warm lifestyle storytelling photograph showing the real-life benefit of ${b} (${c}), natural golden-hour light, authentic modern setting, crisp depth of field`,
    captionTemplate: (b) =>
      `Imagine simplificar sua rotina com quem entende exatamente o que você precisa. Com ${b}, você ganha tempo, tranquilidade e um padrão superior todos os dias.`,
  },
  {
    slug: 'bastidores-criacao',
    title: 'Bastidores & Processo',
    pillar: 'Bastidores',
    headlineTemplate: (b) => `Por trás de cada detalhe em ${b}`,
    directionTemplate: (b, c) =>
      `Cinematic behind-the-scenes craft scene for ${b} (${c}), artisan precision, warm moody studio light, shallow depth of field, authentic editorial documentary feel`,
    captionTemplate: (b) =>
      `O segredo que poucos veem: cuidado obsessivo em cada etapa do processo. É assim que construímos a assinatura de qualidade de ${b}.`,
  },
  {
    slug: 'prova-social-clientes',
    title: 'Aprovação & Confiança',
    pillar: 'Prova Social',
    headlineTemplate: (b) => `Quem experimenta ${b}, recomenda`,
    directionTemplate: (b, c) =>
      `Bright aspirational editorial showcase symbolizing client satisfaction for ${b} (${c}), clean modern surfaces, subtle warm highlights, trustworthy upscale aesthetic`,
    captionTemplate: (b) =>
      `Nada fala mais alto do que a experiência de quem já confia em ${b}. Obrigado por fazer parte da nossa história! Quer viver essa experiência? Fale com a gente.`,
  },
  {
    slug: 'dica-especialista-1',
    title: 'Guia Rápido do Especialista',
    pillar: 'Educativo',
    headlineTemplate: (_b, c) => `3 critérios para acertar em ${c}`,
    directionTemplate: (b, c) =>
      `Clean magazine-style flat-lay visual representing expert tips in ${c} for ${b}, organized objects, soft diffused daylight, crisp editorial styling`,
    captionTemplate: (b, c) =>
      `Antes de decidir em ${c}, observe: 1) qualidade dos materiais/processos, 2) clareza no atendimento, 3) consistência na entrega. Salve este post da ${b} para consultar depois!`,
  },
  {
    slug: 'detalhe-close-up',
    title: 'Textura & Acabamento 8K',
    pillar: 'Desejo',
    headlineTemplate: () => `Beleza está nos detalhes`,
    directionTemplate: (b, c) =>
      `Extreme close-up sensory commercial shot highlighting craftsmanship, finish, and tactile quality of ${b} (${c}), cinematic studio macro lens`,
    captionTemplate: (b) =>
      `Dê zoom nos detalhes. É no acabamento que você percebe a diferença entre o comum e o memorável. ${b} — feito para durar e encantar.`,
  },
  {
    slug: 'oferta-direta-whatsapp',
    title: 'Convite & Atendimento VIP',
    pillar: 'Oferta',
    headlineTemplate: (b) => `Atendimento exclusivo ${b}`,
    directionTemplate: (b, c) =>
      `High-conversion premium ad campaign visual for ${b} (${c}), bold focal composition, clean negative space, energetic directional rim light`,
    captionTemplate: (b) =>
      `Quer receber uma proposta personalizada ou tirar dúvidas em minutos? Nossa equipe está online agora. Clique no link da bio e fale direto com ${b} no WhatsApp.`,
  },
  {
    slug: 'mito-vs-verdade',
    title: 'Mito vs. Verdade do Setor',
    pillar: 'Educativo',
    headlineTemplate: (_b, c) => `O que quase ninguém conta sobre ${c}`,
    directionTemplate: (b, c) =>
      `Split-lighting conceptual studio visual illustrating clarity and expertise in ${c} for ${b}, refined modern contrast, sharp art direction`,
    captionTemplate: (b, c) =>
      `Muita gente ainda acredita em soluções improvisadas em ${c}. Na ${b}, trabalhamos com método, transparência e foco total no seu resultado.`,
  },
  {
    slug: 'experiencia-unboxing',
    title: 'Experiência Completa',
    pillar: 'Desejo',
    headlineTemplate: (b) => `A sensação de receber ${b}`,
    directionTemplate: (b, c) =>
      `Luxury unboxing and brand presentation scene for ${b} (${c}), curated packaging, soft architectural sunlight, inviting tactile surfaces`,
    captionTemplate: (b) =>
      `Do primeiro contato à entrega final, cada ponto de contato foi desenhado para surpreender. Experimente o universo ${b}.`,
  },
  {
    slug: 'checklist-pratico',
    title: 'Checklist para o Cliente',
    pillar: 'Educativo',
    headlineTemplate: () => `Tudo pronto para o próximo passo?`,
    directionTemplate: (b, c) =>
      `Clean organized workspace and brand lifestyle composition for ${b} (${c}), balanced negative space, serene natural daylight, editorial minimalism`,
    captionTemplate: (b) =>
      `Salve este checklist antes de contratar ou comprar. E se quiser pular etapas com segurança, conte com a equipe especialista da ${b}.`,
  },
  {
    slug: 'comparativo-valor',
    title: 'Valor que se Paga',
    pillar: 'Autoridade',
    headlineTemplate: (b) => `Investimento inteligente com ${b}`,
    directionTemplate: (b, c) =>
      `Sophisticated dark-studio luxury visual emphasizing durability and timeless value for ${b} (${c}), sculpted volumetric lighting, museum-grade finish`,
    captionTemplate: (b) =>
      `Escolher bem na primeira vez economiza tempo, dinheiro e dor de cabeça. ${b} entrega qualidade consistente que valoriza cada real investido.`,
  },
  {
    slug: 'edicao-especial',
    title: 'Destaque da Semana',
    pillar: 'Oferta',
    headlineTemplate: (b) => `Seleção especial ${b}`,
    directionTemplate: (b, c) =>
      `Vibrant seasonal spotlight campaign photograph for ${b} (${c}), elevated podium, crisp specular highlights, irresistible commercial appeal`,
    captionTemplate: (b) =>
      `Condição especial disponível por tempo limitado! Garanta sua vaga ou pedido com atendimento prioritário pelo WhatsApp da ${b}.`,
  },
  {
    slug: 'cta-fechamento',
    title: 'Chamada para Ação Final',
    pillar: 'Lançamento',
    headlineTemplate: (b) => `Comece hoje com ${b}`,
    directionTemplate: (b, c) =>
      `Iconic closing campaign hero visual for ${b} (${c}), uplifting sunlit horizon atmosphere, bold brand presence, clean studio polish`,
    captionTemplate: (b, _c, s) =>
      `Pronto para dar o próximo passo? ${s || `${b} está pronto para atender você.`} Clique no link da bio ou envie uma mensagem agora mesmo!`,
  },
];

function slugifyTag(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toLowerCase();
}

/**
 * Deterministically builds a complete 15-post campaign plan for any brand.
 */
export function build15BrandPostsPlan(input: BrandPostsPlanInput): BrandPostBriefItem[] {
  const brand = input.brandName.trim() || 'Sua Marca';
  const category = input.category.trim() || 'Negócios';
  const slogan = input.slogan?.trim() || '';
  const brandTag = slugifyTag(brand) || 'suamarca';
  const catTag = slugifyTag(category) || 'marca';
  const baseHashtags = `#${brandTag} #${catTag} #marketingdigital #conteudo #clauthor`;

  return POST_BLUEPRINTS.map((bp, idx) => {
    const curated = premiumPostDirection(category, idx+1);
    return ({
    index: idx + 1,
    id: `post-${String(idx + 1).padStart(2, '0')}-${bp.slug}`,
    title: curated?.concept.title ?? bp.title,
    pillar: bp.pillar,
    headline: curated?.concept.title ?? bp.headlineTemplate(brand, category),
    ...(curated ? { editorialSubtitle: curated.concept.support } : {}),
    visualDirection: curated ? `${curated.concept.scene}. ${curated.composition}. ${curated.board.direction}` : bp.directionTemplate(brand, category),
    caption: curated ? `${curated.concept.title}. ${curated.concept.support}` : bp.captionTemplate(brand, category, slogan),
    hashtags: curated ? `#${catTag} #conteudo #dicas` : baseHashtags,
  }); });
}

export function buildBrandPostNanoBananaPrompt(
  post: BrandPostBriefItem,
  brand: BrandPostsPlanInput,
  format: StudioOutputFormat,
  hasReferenceImage: boolean,
): string {
  const paletteDesc = [
    brand.primaryColor ? `primary brand color ${brand.primaryColor}` : '',
    brand.accentColor ? `accent color ${brand.accentColor}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const formatCue =
    format === 'stories' || format === 'reels'
      ? 'Vertical 9:16 mobile social media composition with clean breathing room at top and bottom.'
      : format === 'feed-1-1'
        ? 'Balanced 1:1 square Instagram feed composition.'
        : 'Editorial 4:5 vertical Instagram feed composition.';

  const referenceRule = hasReferenceImage
    ? `REFERENCE IMAGE FIDELITY: Integrate the exact product/logo/person from the attached reference image naturally into the scene without altering its shape, label, or identity. ${MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE}`
    : '';

  return [
    post.editorialSubtitle ? `AWARD-WINNING COMMERCIAL ADVERTISING PHOTOGRAPHY for the ${brand.category} segment. Original 3D artwork; do not copy reference lettering, brand marks or claims.` : `AWARD-WINNING COMMERCIAL ADVERTISING PHOTOGRAPHY FOR "${brand.brandName}" (${brand.category}).`,
    `Campaign Post #${post.index}/15 — Pillar: ${post.pillar} — Concept: ${post.title}.`,
    `Art Direction: ${post.visualDirection}.`,
    'CINEMATOGRAPHY & CRAFT: Shot on Hasselblad X2D 100C / 85mm f/1.8 prime lens, ultra-clean commercial studio or architectural daylight, tactile authentic materials, sculpted rim lighting, rich contrast, zero generic stock-photo look, zero plastic CGI skin or surfaces.',
    'COMPOSITION & NEGATIVE SPACE: Keep the lower third (or upper third) clean, uncluttered, and softly shaded with rich negative space so an agency graphic designer can place crisp brand typography over the photograph.',
    paletteDesc ? `Subtle wardrobe, props, and ambient color grading harmonized with ${paletteDesc}.` : '',
    brand.positioning ? `Brand positioning & mood: ${brand.positioning}.` : '',
    brand.customNote ? `Extra client instruction: ${brand.customNote}.` : '',
    formatCue,
    'STRICT TEXT RULE: ZERO text, ZERO letters, ZERO watermarks, ZERO logos drawn by AI inside the image — typography is applied cleanly in post-production.',
    referenceRule,
    MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE,
  ]
    .filter(Boolean)
    .join('\n');
}
