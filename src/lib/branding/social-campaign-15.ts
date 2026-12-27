/**
 * Editable 15-Art Social Campaign Matrix, Full Copywriting & Editorial Calendar (Seções 9 e 10).
 *
 * Standard 15-post distribution (editable before image generation):
 *  - 3 Institucionais
 *  - 3 Educativos
 *  - 3 Produto ou Serviço
 *  - 2 Provas Sociais ou Depoimentos (never fabricates testimonials!)
 *  - 2 Chamadas para Ação (CTA)
 *  - 2 Promocionais ou Sazonais (never fabricates prices or discounts!)
 */
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import {
  MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE,
  MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE,
} from '@/lib/studio/biometric-fidelity-rule';
import {
  evaluateBrandConsistency,
  type BrandConsistencyReport,
} from './brand-consistency-checker';
import type { GenerationCacheState } from './generation-cache';
import type { AssetApprovalStatus } from './reference-library';
import { premiumPostDirection, isDistinctPremiumSpecialty, PREMIUM_SOCIAL_PREFIX } from './premium-social-directions';

export const SOCIAL_CAMPAIGN_PILLARS = [
  'Institucional',
  'Educativo',
  'Produto ou Serviço',
  'Prova Social',
  'Chamada para Ação',
  'Promocional ou Sazonal',
] as const;
export type SocialCampaignPillar = (typeof SOCIAL_CAMPAIGN_PILLARS)[number];

export const SOCIAL_CAMPAIGN_FORMATS = [
  'feed-1-1',
  'feed-4-5',
  'story-9-16',
  'reel-cover-9-16',
] as const;
export type SocialCampaignFormat = (typeof SOCIAL_CAMPAIGN_FORMATS)[number];

export const SOCIAL_FORMAT_LABELS: Record<SocialCampaignFormat, string> = {
  'feed-1-1': 'Feed 1:1',
  'feed-4-5': 'Feed 4:5',
  'story-9-16': 'Story 9:16',
  'reel-cover-9-16': 'Capa de Reel 9:16',
};

export const SOCIAL_TONES_OF_VOICE = [
  'premium',
  'proximo',
  'educativo',
  'vendedor',
  'sofisticado',
  'divertido',
  'institucional',
] as const;
export type SocialToneOfVoice = (typeof SOCIAL_TONES_OF_VOICE)[number];

export const SOCIAL_TONE_LABELS: Record<SocialToneOfVoice, string> = {
  premium: 'Premium',
  proximo: 'Próximo',
  educativo: 'Educativo',
  vendedor: 'Vendedor',
  sofisticado: 'Sofisticado',
  divertido: 'Divertido',
  institucional: 'Institucional',
};

export type SocialCampaignPostItem = {
  index: number; // 1..15
  id: string;
  pillar: SocialCampaignPillar;
  objective: string;
  format: SocialCampaignFormat;
  title: string;
  subtitle: string;
  artText: string;
  cta: string;
  hook: string;
  caption: string;
  shortVariation: string;
  storyVariation: string;
  hashtags: string[];
  includeHashtags: boolean;
  calendarDay: string;
  calendarStage: string;
  toneOfVoice: SocialToneOfVoice;
  imageSuggestion: string;
  visualPrompt: string;
  referenceAssetId?: string;
  referencePreviewUrl?: string;
  generationStatus: 'idle' | GenerationCacheState;
  approvalStatus: AssetApprovalStatus;
  feedback?: string;
  imageUrl?: string | null;
  generatedAssetId?: string | null;
  provider?: string | null;
  model?: string | null;
  estimatedCostUsd: number;
  savedCostUsd: number;
  brandAdherenceScore: number;
  consistencyReport: BrandConsistencyReport;
};

export type EditorialCalendarEntry = {
  postIndex: number;
  postId: string;
  dayLabel: string;
  week: number;
  stage: string;
  pillar: SocialCampaignPillar;
  format: SocialCampaignFormat;
  title: string;
  objective: string;
  approvalStatus: AssetApprovalStatus;
};

const TONE_MODIFIERS: Record<SocialToneOfVoice, { hookPrefix: string; ctaVerb: string; styleNote: string }> = {
  premium: {
    hookPrefix: 'Excelência em cada detalhe:',
    ctaVerb: 'Agende sua experiência exclusiva',
    styleNote: 'Linguagem serena, editorial e de alto valor percebido.',
  },
  proximo: {
    hookPrefix: 'A gente acredita que você merece clareza:',
    ctaVerb: 'Chame a gente no WhatsApp',
    styleNote: 'Conversa acolhedora, humana e direta.',
  },
  educativo: {
    hookPrefix: 'Vale salvar antes de decidir:',
    ctaVerb: 'Salve este guia e envie suas dúvidas',
    styleNote: 'Didático, objetivo e baseado em critério técnico.',
  },
  vendedor: {
    hookPrefix: 'Pronto para dar o próximo passo?',
    ctaVerb: 'Fale com nossa equipe hoje',
    styleNote: 'Foco em benefício claro e conversão sem exageros.',
  },
  sofisticado: {
    hookPrefix: 'Quando estética e método caminham juntos:',
    ctaVerb: 'Conheça nosso atendimento sob medida',
    styleNote: 'Vocabulário refinado, contido e elegante.',
  },
  divertido: {
    hookPrefix: 'Chega de complicar o que pode ser leve:',
    ctaVerb: 'Vem conversar com a gente',
    styleNote: 'Energia leve, criativa e envolvente sem perder credibilidade.',
  },
  institucional: {
    hookPrefix: 'Nosso compromisso diário:',
    ctaVerb: 'Conheça nossa estrutura e serviços',
    styleNote: 'Sólido, confiável e orientado à reputação da marca.',
  },
};

type MatrixSlotBlueprint = {
  pillar: SocialCampaignPillar;
  format: SocialCampaignFormat;
  objective: string;
  calendarDay: string;
  calendarStage: string;
  title: (brand: string, seg: string) => string;
  subtitle: (brand: string, seg: string) => string;
  artText: (brand: string, seg: string) => string;
  imageSuggestion: (brand: string, seg: string) => string;
  bodyBuilder: (brand: string, seg: string, positioning: string, slogan: string) => string;
};

/** Exact standard 15-post matrix: 3 Institucional + 3 Educativo + 3 Produto/Serviço + 2 Prova Social + 2 CTA + 2 Promocional/Sazonal */
const STANDARD_15_BLUEPRINTS: readonly MatrixSlotBlueprint[] = [
  // 3 Institucionais
  {
    pillar: 'Institucional',
    format: 'feed-4-5',
    objective: 'Apresentar propósito e posicionamento da marca',
    calendarDay: 'Dia 01 · Segunda',
    calendarStage: 'Semana 1 · Descoberta',
    title: (b) => `A essência da ${b}`,
    subtitle: (_b, s) => `Um novo padrão em ${s}`,
    artText: (b) => `${b}. Identidade, método e cuidado em cada detalhe.`,
    imageSuggestion: (b, s) => `Fotografia editorial autoral apresentando o universo ${b} em ${s}, luz suave e espaço negativo amplo`,
    bodyBuilder: (b, s, pos, sl) =>
      `${b} nasce com um propósito claro em ${s}: ${pos || 'entregar consistência, cuidado e excelência real'}. ${sl ? `${sl} ` : ''}Conheça nossa forma de trabalhar e o que guia cada entrega.`,
  },
  {
    pillar: 'Institucional',
    format: 'feed-1-1',
    objective: 'Comunicar valores e bastidores de qualidade',
    calendarDay: 'Dia 03 · Quarta',
    calendarStage: 'Semana 1 · Identidade',
    title: (b) => `O método por trás da ${b}`,
    subtitle: () => 'Critério em cada etapa',
    artText: () => 'Cada detalhe importa do início ao resultado.',
    imageSuggestion: (b, s) => `Bastidores autênticos do processo de trabalho de ${b} em ${s}, estética limpa e iluminação natural`,
    bodyBuilder: (b, s) =>
      `Por trás de cada entrega da ${b} em ${s} existe processo, curadoria e atenção genuína aos detalhes. Transparência é parte do nosso padrão.`,
  },
  {
    pillar: 'Institucional',
    format: 'reel-cover-9-16',
    objective: 'Humanizar a marca e apresentar o ambiente/equipe',
    calendarDay: 'Dia 05 · Sexta',
    calendarStage: 'Semana 1 · Conexão',
    title: (b) => `Bem-vindo ao universo ${b}`,
    subtitle: () => 'Nosso espaço e propósito',
    artText: (b) => `Por dentro da experiência ${b}.`,
    imageSuggestion: (b, s) => `Capa editorial vertical 9:16 limpa apresentando o espaço e o estilo de ${b} (${s})`,
    bodyBuilder: (b, s) =>
      `Cada ponto de contato na ${b} foi pensado para acolher quem busca seriedade e qualidade em ${s}. Assista e conheça como cuidamos de cada atendimento.`,
  },

  // 3 Educativos
  {
    pillar: 'Educativo',
    format: 'feed-4-5',
    objective: 'Educar o cliente sobre critérios de escolha no segmento',
    calendarDay: 'Dia 08 · Segunda',
    calendarStage: 'Semana 2 · Autoridade',
    title: (_b, s) => `3 critérios para acertar em ${s}`,
    subtitle: () => 'Guia prático para decidir com segurança',
    artText: (_b, s) => `Como escolher bem em ${s}: 3 pontos essenciais.`,
    imageSuggestion: (_b, s) => `Composição editorial limpa estilo revista com elementos visuais de ${s} e espaço reservado para leitura`,
    bodyBuilder: (b, s) =>
      `Antes de decidir em ${s}, observe: 1) clareza no processo, 2) consistência na execução e 3) atendimento transparente. Na ${b}, orientamos você em cada etapa.`,
  },
  {
    pillar: 'Educativo',
    format: 'feed-1-1',
    objective: 'Esclarecer dúvidas frequentes e mitos do mercado',
    calendarDay: 'Dia 10 · Quarta',
    calendarStage: 'Semana 2 · Autoridade',
    title: (_b, s) => `Mitos comuns sobre ${s}`,
    subtitle: () => 'O que realmente faz diferença',
    artText: () => 'Menos improviso, mais critério e constância.',
    imageSuggestion: (b, s) => `Visual conceitual minimalista de alto contraste representando clareza técnica da ${b} em ${s}`,
    bodyBuilder: (b, s) =>
      `Muita informação solta gera dúvidas na hora de escolher em ${s}. Aqui na ${b}, explicamos tudo sem promessas exageradas para que você decida com tranquilidade.`,
  },
  {
    pillar: 'Educativo',
    format: 'story-9-16',
    objective: 'Checklist rápido salvável para engajamento',
    calendarDay: 'Dia 12 · Sexta',
    calendarStage: 'Semana 2 · Engajamento',
    title: () => 'Checklist antes do próximo passo',
    subtitle: (b) => `Curadoria ${b}`,
    artText: () => 'Salve este checklist prático para consultar depois.',
    imageSuggestion: (b, s) => `Story vertical 9:16 organizado em cards limpos com a identidade da ${b} (${s})`,
    bodyBuilder: (b, s) =>
      `Organizamos um checklist simples para ajudar você a planejar melhor sua experiência em ${s}. Salve e fale com a ${b} se quiser orientação personalizada.`,
  },

  // 3 Produto ou Serviço
  {
    pillar: 'Produto ou Serviço',
    format: 'feed-4-5',
    objective: 'Destacar o principal produto ou serviço da marca',
    calendarDay: 'Dia 15 · Segunda',
    calendarStage: 'Semana 3 · Desejo',
    title: (b) => `Destaque ${b}`,
    subtitle: (_b, s) => `Nosso carro-chefe em ${s}`,
    artText: (b) => `Conheça a assinatura principal da ${b}.`,
    imageSuggestion: (b, s) => `Fotografia hero macro do serviço/produto principal de ${b} em ${s}, iluminação editorial refinada`,
    bodyBuilder: (b, s) =>
      `Desenhado para entregar qualidade consistente em ${s}, nosso principal serviço/produto reflete o padrão ${b}. Solicite os detalhes atualizados diretamente com nossa equipe.`,
  },
  {
    pillar: 'Produto ou Serviço',
    format: 'feed-4-5',
    objective: 'Mostrar detalhes técnicos e diferenciais da entrega',
    calendarDay: 'Dia 17 · Quarta',
    calendarStage: 'Semana 3 · Valor',
    title: () => 'Acabamento que você sente',
    subtitle: (b) => `Padrão de entrega ${b}`,
    artText: () => 'Qualidade visível nos mínimos detalhes.',
    imageSuggestion: (b, s) => `Close-up editorial destacando textura, cuidado e acabamento em ${s} para ${b}`,
    bodyBuilder: (b, s) =>
      `É nos detalhes que uma experiência comum se transforma em referência em ${s}. Na ${b}, cada etapa segue um padrão rigoroso de qualidade.`,
  },
  {
    pillar: 'Produto ou Serviço',
    format: 'reel-cover-9-16',
    objective: 'Apresentar jornada completa do atendimento ou uso',
    calendarDay: 'Dia 19 · Sexta',
    calendarStage: 'Semana 3 · Experiência',
    title: (b) => `Como funciona na ${b}`,
    subtitle: () => 'Do primeiro contato à entrega final',
    artText: () => 'Experiência fluida do início ao fim.',
    imageSuggestion: (b, s) => `Capa de Reel 9:16 editorial mostrando a experiência completa do cliente na ${b} (${s})`,
    bodyBuilder: (b, s) =>
      `Quer saber como funciona nosso atendimento em ${s}? Mostramos o passo a passo completo para você saber exatamente o que esperar ao escolher a ${b}.`,
  },

  // 2 Provas Sociais ou Depoimentos (SEM inventar falas ou números!)
  {
    pillar: 'Prova Social',
    format: 'feed-1-1',
    objective: 'Construir confiança sem inventar avaliações',
    calendarDay: 'Dia 22 · Segunda',
    calendarStage: 'Semana 4 · Confiança',
    title: () => 'Confiança começa com clareza',
    subtitle: () => 'Conheça antes de decidir',
    artText: () => 'Confiança começa com clareza.',
    imageSuggestion: (b, s) => `Card editorial sofisticado sobre transparência em ${s}, sem avaliação ou depoimento fictício`,
    bodyBuilder: (b) =>
      `Conheça nossa proposta, tire suas dúvidas e decida com tranquilidade.`,
  },
  {
    pillar: 'Prova Social',
    format: 'story-9-16',
    objective: 'Reforçar credibilidade com registro real de entrega',
    calendarDay: 'Dia 24 · Quarta',
    calendarStage: 'Semana 4 · Confiança',
    title: () => 'Entregas que constroem confiança',
    subtitle: (b) => `Registro real ${b}`,
    artText: () => 'Consistência comprovada em cada atendimento.',
    imageSuggestion: (b, s) => `Story 9:16 limpo preparado para receber foto real de entrega/bastidor aprovado da ${b} (${s})`,
    bodyBuilder: (b, s) =>
      `Acompanhe registros reais do nosso dia a dia em ${s}. Na ${b}, valorizamos resultados verdadeiros e relacionamento duradouro.`,
  },

  // 2 Chamadas para Ação (CTA)
  {
    pillar: 'Chamada para Ação',
    format: 'feed-4-5',
    objective: 'Convidar para atendimento consultivo direto',
    calendarDay: 'Dia 26 · Sexta',
    calendarStage: 'Semana 4 · Conversão',
    title: (b) => `Fale com a equipe ${b}`,
    subtitle: () => 'Atendimento direto e sem burocracia',
    artText: () => 'Tire suas dúvidas e solicite orientação.',
    imageSuggestion: (b, s) => `Arte comercial limpa com destaque claro para chamada de atendimento da ${b} em ${s}`,
    bodyBuilder: (b, s) =>
      `Tem alguma dúvida sobre como a ${b} pode ajudar você em ${s}? Envie uma mensagem direta e nossa equipe responde com atenção e clareza.`,
  },
  {
    pillar: 'Chamada para Ação',
    format: 'story-9-16',
    objective: 'Gerar agendamentos ou pedidos pelo canal oficial',
    calendarDay: 'Dia 27 · Sábado',
    calendarStage: 'Semana 5 · Conversão',
    title: () => 'Pronto para começar?',
    subtitle: (b) => `Agenda e atendimento ${b}`,
    artText: () => 'Toque no link e fale com a nossa equipe.',
    imageSuggestion: (b, s) => `Story 9:16 de conversão elegante com zona segura inferior para link/botão da ${b} (${s})`,
    bodyBuilder: (b) =>
      `Estamos prontos para atender você. Clique no link oficial da ${b} ou chame no WhatsApp para receber informações atualizadas.`,
  },

  // 2 Promocionais ou Sazonais (SEM inventar preços ou descontos!)
  {
    pillar: 'Promocional ou Sazonal',
    format: 'feed-4-5',
    objective: 'Comunicar condição especial ou seleção do período informada pelo negócio',
    calendarDay: 'Dia 29 · Segunda',
    calendarStage: 'Semana 5 · Oportunidade',
    title: (b) => `Seleção especial ${b}`,
    subtitle: () => 'Condições vigentes sob consulta',
    artText: () => 'Consulte nossa seleção especial deste período.',
    imageSuggestion: (b, s) => `Campanha sazonal editorial limpa destacando a curadoria especial de ${b} em ${s}`,
    bodyBuilder: (b, s) =>
      `Conheça as opções disponíveis em ${s}. Consulte a equipe da ${b} para informações atualizadas, sem compromisso.`,
  },
  {
    pillar: 'Promocional ou Sazonal',
    format: 'feed-1-1',
    objective: 'Encerramento sazonal / convite de agenda do mês',
    calendarDay: 'Dia 30 · Quarta',
    calendarStage: 'Semana 5 · Fechamento',
    title: (b) => `Agenda aberta · ${b}`,
    subtitle: () => 'Reserve seu momento com antecedência',
    artText: () => 'Garanta seu atendimento na programação atual.',
    imageSuggestion: (b, s) => `Arte editorial de encerramento de ciclo com paleta oficial da ${b} (${s}) e CTA claro`,
    bodyBuilder: (b, s) =>
      `Planeje com tranquilidade: a programação atual da ${b} em ${s} já está disponível para consulta. Fale com nossa equipe para verificar horários e disponibilidade.`,
  },
];

function slugifyHashtag(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toLowerCase();
}

export function buildSocialArtVisualPrompt(input: {
  item: Pick<SocialCampaignPostItem, 'title' | 'subtitle' | 'artText' | 'pillar' | 'format' | 'imageSuggestion'>;
  dna: BrandDNA;
  visualDirectionDoc?: string;
  hasClientReferenceImage?: boolean;
  premiumArtwork?: boolean;
}): string {
  const palette = input.dna.colorPalette.map((c) => `${c.name} (${c.hex})`).join(', ');
  const formatDesc =
    input.item.format === 'feed-1-1'
      ? '1:1 square Instagram feed composition'
      : input.item.format === 'feed-4-5'
        ? '4:5 vertical editorial Instagram feed composition'
        : input.item.format === 'reel-cover-9-16'
          ? '9:16 vertical Reel cover with centered safe zone for title'
          : '9:16 vertical Story composition with clean breathing room at top and bottom';

  const parts = [
    input.premiumArtwork ? `Editorial social artwork for the ${input.dna.segment || input.dna.category} segment.` : `Brand social artwork for "${input.dna.brandName || input.dna.name}" (${input.dna.segment || input.dna.category}).`,
    input.dna.specialty ? `Confirmed specialty: ${input.dna.specialty}. Show only matching visual concepts; never substitute another specialty or invent actual menu items, services or claims.` : '',
    input.dna.differential ? `Customer-confirmed differentiator: ${input.dna.differential}.` : '',
    `Content pillar: ${input.item.pillar}. Concept: ${input.item.title} — ${input.item.subtitle}.`,
    `Visual scene: ${input.item.imageSuggestion}.`,
    `Format: ${formatDesc}.`,
    `Approved brand palette ONLY: ${palette}.`,
    `Typography mood: heading ${input.dna.typography.headings}, body ${input.dna.typography.body}.`,
    `Brand visual direction: ${input.dna.visualDirection || input.dna.visualStyle?.aesthetic || 'Clean editorial contemporary'}.`,
    input.visualDirectionDoc
      ? `Platform reference visual direction (NEVER copy literal text, logos or identical layouts): ${input.visualDirectionDoc}`
      : '',
    input.premiumArtwork
      ? `DESIGN A FINISHED PREMIUM SOCIAL POST, not just a photo. Set the exact Portuguese headline “${input.item.artText}” in crisp legible designed typography; and the exact supplied subtitle “${input.item.subtitle}”. Use editorial type hierarchy, realistic 3D hero elements, polished depth, lighting and clean margins. No company names in the headline, caption or visual copy, no invented text, brands, prices, testimonials or watermarks; only a supplied customer logo may appear as visual signature. Never copy words from inspiration images. Proofread both lines for Brazilian Portuguese accents and spelling, leaving clear space around the text.`
      : `DESIGN A FINISHED PREMIUM SOCIAL POST, not just a photo. Typeset the exact Portuguese headline “${input.item.artText}” and subtitle “${input.item.subtitle}” with crisp hierarchy, strong contrast and safe margins. Build an original commercial composition with a product or service hero, authentic photography, depth and deliberate typography. Never invent claims, testimonials, prices, products or watermarks. No placeholder text. Proofread the supplied text.`,
    input.hasClientReferenceImage
      ? `CLIENT ASSET FIDELITY: Preserve the exact product/logo/person from the client's attached asset. ${MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE}`
      : MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE,
    MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE,
  ];

  return parts.filter(Boolean).join(' ');
}

/**
 * Deterministically builds the editable 15-post matrix from Brand DNA + optional Visual Direction
 * + chosen tone of voice, scoring each item with the Brand Consistency Checker.
 */
export function buildEditable15SocialMatrix(input: {
  dna: BrandDNA;
  toneOfVoice?: SocialToneOfVoice;
  visualDirectionDoc?: string;
  includeHashtags?: boolean;
  knownBusinessFacts?: string[];
  referenceTextsToAvoidCopying?: string[];
  preferredFormat?: SocialCampaignFormat;
  premiumCollectionId?: string;
}): SocialCampaignPostItem[] {
  const brand = input.dna.brandName || input.dna.name || 'Sua Marca';
  const seg = input.dna.segment || input.dna.category || 'Negócios';
  const specialty = input.dna.specialty?.trim();
  const subject = specialty || seg;
  const tone = input.toneOfVoice ?? 'premium';
  const mod = TONE_MODIFIERS[tone];
  const includeHashtags = input.includeHashtags !== false;
  const brandTag = slugifyHashtag(brand) || 'suamarca';
  const segTag = slugifyHashtag(seg) || 'marca';
  const defaultHashtags = [`#${brandTag}`, `#${segTag}`, '#identidadevisual', '#branding'];

  const usedColors = input.dna.colorPalette.map((c) => c.hex);
  const usedFonts = [input.dna.typography.headings, input.dna.typography.body];

  return STANDARD_15_BLUEPRINTS.map((bp, idx) => {
    const format = input.preferredFormat ?? bp.format;
    // A pre-written editorial board must not substitute a confirmed specialty's subject.
    // The chosen visual direction remains usable as inspiration via visualDirectionDoc.
    const curated = isDistinctPremiumSpecialty(seg, specialty) ? null : premiumPostDirection(seg, idx + 1, input.premiumCollectionId?.startsWith(PREMIUM_SOCIAL_PREFIX) ? input.premiumCollectionId : undefined);
    const title = curated?.concept.title ?? bp.title(brand, subject);
    const subtitle = curated?.concept.support ?? bp.subtitle(brand, subject);
    const artText = curated?.concept.title ?? bp.artText(brand, subject);
    const cta = curated ? (curated.board.segment === 'advocacia' ? 'Saiba mais' : ['Confira as opções','Conheça mais','Envie sua dúvida','Explore os detalhes'][idx % 4]) : mod.ctaVerb;
    const hook = curated ? title : `${mod.hookPrefix} ${title}`;
    const body = curated ? subtitle : bp.bodyBuilder(brand, subject, input.dna.positioning, input.dna.slogan);
    const caption = `${hook}\n\n${body}\n\n${cta}.`;
    const shortVariation = curated ? `${title}. ${cta}.` : `${title}. ${cta} com ${brand}.`;
    const storyVariation = `${title} · ${subtitle} → ${cta}`;
    const imageSuggestion = [curated ? `${curated.concept.scene}. ${curated.composition}. ${curated.board.direction}` : bp.imageSuggestion(brand, subject),
      specialty ? `Direção específica: ${specialty}. Evite ingredientes, produtos ou serviços de outros nichos; confirme os itens reais com o cliente.` : ''].filter(Boolean).join(' ');

    const visualPrompt = buildSocialArtVisualPrompt({
      item: { title, subtitle, artText, pillar: bp.pillar, format, imageSuggestion },
      dna: input.dna,
      visualDirectionDoc: input.visualDirectionDoc,
      premiumArtwork: Boolean(curated),
    });

    const consistencyReport = evaluateBrandConsistency({
      dna: input.dna,
      usedColors,
      backgroundColor: input.dna.colors?.background || input.dna.colorPalette[1]?.hex,
      textColor: input.dna.colors?.text || input.dna.colorPalette[0]?.hex,
      usedFonts,
      hasLogo: true,
      format,
      artText,
      captionText: caption,
      visualDirectionUsed: input.visualDirectionDoc || input.dna.visualDirection,
      referenceTextsToAvoidCopying: input.referenceTextsToAvoidCopying,
      knownBusinessFacts: input.knownBusinessFacts,
    });

    return {
      index: idx + 1,
      id: `social-15-${String(idx + 1).padStart(2, '0')}`,
      pillar: bp.pillar,
      objective: bp.objective,
      format,
      title,
      subtitle,
      artText,
      cta,
      hook,
      caption,
      shortVariation,
      storyVariation,
      hashtags: includeHashtags ? (curated ? [`#${segTag}`, "#conteudo", "#dicas"] : defaultHashtags) : [],
      includeHashtags,
      calendarDay: bp.calendarDay,
      calendarStage: bp.calendarStage,
      toneOfVoice: tone,
      imageSuggestion,
      visualPrompt,
      referenceAssetId: curated?.referenceId,
      referencePreviewUrl: curated?.previewUrl,
      generationStatus: 'idle',
      approvalStatus: 'pending',
      imageUrl: null,
      provider: null,
      model: null,
      estimatedCostUsd: 0,
      savedCostUsd: 0,
      brandAdherenceScore: consistencyReport.score,
      consistencyReport,
    };
  });
}

/** Builds a structured 30-day Editorial Calendar from the 15 posts. */
export function buildEditorialCalendar15(
  items: readonly SocialCampaignPostItem[],
): EditorialCalendarEntry[] {
  return items.map((item, idx) => ({
    postIndex: item.index,
    postId: item.id,
    dayLabel: item.calendarDay,
    week: Math.floor(idx / 3) + 1,
    stage: item.calendarStage,
    pillar: item.pillar,
    format: item.format,
    title: item.title,
    objective: item.objective,
    approvalStatus: item.approvalStatus,
  }));
}

/** Exports the 15-post editorial calendar & captions as RFC-4180 CSV. */
export function exportCampaignCalendarCsv(items: readonly SocialCampaignPostItem[]): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const header = [
    'Post',
    'Dia',
    'Etapa',
    'Pilar',
    'Formato',
    'Tom',
    'Objetivo',
    'Titulo',
    'Subtitulo',
    'Texto da Arte',
    'CTA',
    'Gancho',
    'Legenda',
    'Variacao Curta',
    'Variacao Story',
    'Hashtags',
    'Status Aprovacao',
    'Score Marca',
  ].join(',');

  const rows = items.map((item) =>
    [
      String(item.index),
      item.calendarDay,
      item.calendarStage,
      item.pillar,
      SOCIAL_FORMAT_LABELS[item.format],
      SOCIAL_TONE_LABELS[item.toneOfVoice],
      item.objective,
      item.title,
      item.subtitle,
      item.artText,
      item.cta,
      item.hook,
      item.caption.replace(/\n+/g, ' '),
      item.shortVariation,
      item.storyVariation,
      item.includeHashtags ? item.hashtags.join(' ') : '',
      item.approvalStatus,
      `${item.brandAdherenceScore}/100`,
    ]
      .map(esc)
      .join(','),
  );

  return [header, ...rows].join('\n');
}

export function exportCampaignJson(input: {
  brandName: string;
  brandDnaVersion: number;
  toneOfVoice: SocialToneOfVoice;
  visualDirectionDoc?: string;
  items: readonly SocialCampaignPostItem[];
}): string {
  return JSON.stringify(
    {
      brandName: input.brandName,
      brandDnaVersion: input.brandDnaVersion,
      toneOfVoice: input.toneOfVoice,
      visualDirectionDoc: input.visualDirectionDoc ?? '',
      calendar: buildEditorialCalendar15(input.items),
      items: input.items,
      exportedAt: new Date().toISOString(),
    },
    null,
    2,
  );
}

