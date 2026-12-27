/**
 * Segment Intelligence Engine, 10-Reference Visual Summarizer & Curated Licensed Reference Repository (Pure).
 *
 * The selected business segment is the primary rule controlling:
 *  - visual references & mixed-segment guardrails (up to 10 images)
 *  - palette, typography, icons, imagery, components, copy, services, FAQs & CTAs
 *  - website structure and social media art direction (up to 15 consistent arts)
 *  - anti-generic / anti-literal-copy prompt rules
 */
import type { WebsiteFaqItem, WebsiteItem, WebsiteTheme } from '@/lib/brand-launch/website';

export const MAX_VISUAL_REFERENCES = 10 as const;

import { BRANDING_CATALOG_ENTRIES, type CatalogSegmentId } from './segment-catalog';

const LEGACY_SEGMENT_IDS = [
  'cafeteria',
  'barbearia',
  'restaurante',
  'academia',
  'clinica',
  'imobiliaria',
  'padaria',
  'sushi',
  'salao',
  'maquiagem',
  'spa',
  'pet',
  'hamburgueria',
  'moda',
  'tech',
] as const;

type LegacySegmentId = (typeof LEGACY_SEGMENT_IDS)[number];
export type BrandingSegmentId = LegacySegmentId | CatalogSegmentId;
export const BRANDING_SEGMENT_IDS = [...new Set<BrandingSegmentId>([...LEGACY_SEGMENT_IDS, ...BRANDING_CATALOG_ENTRIES.map(({ entry }) => entry[0] as CatalogSegmentId)])] as [BrandingSegmentId, ...BrandingSegmentId[]];

export type BrandingSegmentProfile = {
  id: BrandingSegmentId;
  label: string;
  keywords: string[];
  recommendedTheme: WebsiteTheme;
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    surfaceTint: string;
  };
  typography: {
    headings: string;
    body: string;
  };
  heroEyebrow: string;
  heroCta: string;
  secondaryCta: string;
  trustChips: [string, string, string];
  iconSvg: string;
  visualMotifs: string[];
  forbiddenElements: string[];
  defaultServicesTitle: string;
  defaultServices: WebsiteItem[];
  defaultBenefits: WebsiteItem[];
  defaultDifferentials: WebsiteItem[];
  defaultFaqs: WebsiteFaqItem[];
  siteStructure: string[];
  socialCampaignThemes: string[];
  socialToneDefault: 'acolhedor' | 'premium' | 'direto' | 'editorial' | 'energetico' | 'tecnico';
  curatedPhotoUrl?: string;
  curatedPhotoAlt: string;
  curatedPhotoLicense: string;
};

const SVG_COFFEE =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';
const SVG_SCISSORS =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88"/><path d="M14.47 14.48 20 20"/><path d="M8.12 8.12 12 12"/></svg>';
const SVG_UTENSILS =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>';
const SVG_DUMBBELL =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6.5 6.5 11 11"/><path d="m21 21-1-1"/><path d="m3 3 1 1"/><path d="m18 22 4-4"/><path d="m2 6 4-4"/><path d="m3 10 7-7"/><path d="m14 21 7-7"/></svg>';
const SVG_HEART_PULSE =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/></svg>';
const SVG_BUILDING =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/></svg>';
const SVG_SPARK =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>';
const SVG_PAW =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/></svg>';

const LEGACY_SEGMENT_PROFILES: Record<LegacySegmentId, BrandingSegmentProfile> = {
  cafeteria: {
    id: 'cafeteria',
    label: 'Cafeteria & Café Especial',
    keywords: ['cafeteria', 'cafe', 'café', 'coffee', 'espresso', 'torra', 'torrefacao', 'barista', 'latte', 'cappuccino'],
    recommendedTheme: 'artisan_warm',
    palette: { primary: '#3B2314', secondary: '#F7EFE6', accent: '#C47A3C', surfaceTint: '#FFF9F2' },
    typography: { headings: 'Playfair Display', body: 'Inter' },
    heroEyebrow: 'Cafeteria Especial & Torra Fresca',
    heroCta: 'Ver cardápio e pedir',
    secondaryCta: 'Conhecer nossa torra',
    trustChips: ['Grãos especiais selecionados', 'Extração artesanal na hora', 'Ambiente acolhedor e cardápio autoral'],
    iconSvg: SVG_COFFEE,
    visualMotifs: ['grãos de café torrados', 'xícara de espresso com crema', 'latte art', 'máquina de espresso', 'madeira quente e cerâmica'],
    forbiddenElements: ['equipamentos de academia', 'prédios corporativos genéricos', 'ícones médicos', 'carros ou tecnologia abstrata'],
    defaultServicesTitle: 'Cardápio & Experiências da Casa',
    defaultServices: [
      { title: 'Espressos & Métodos Filtrados', description: 'Grãos de origem única extraídos na hora em espresso, V60, Chemex e prensa francesa.' },
      { title: 'Bebidas Cremosas & Sazonais', description: 'Cappuccinos aveludados, lattes especiais e receitas geladas preparadas por baristas.' },
      { title: 'Confeitaria & Acompanhamentos', description: 'Croissants folhados, bolos caseiros e pães artesanais servidos quentinhos todos os dias.' },
    ],
    defaultBenefits: [
      { title: 'Grãos de origem rastreada', description: 'Seleção cuidadosa de microlotes com torra fresca semanal para preservar aroma e doçura natural.' },
      { title: 'Extração de precisão', description: 'Cada xícara ajustada em temperatura, moagem e crema para entregar sabor consistente.' },
      { title: 'Espaço feito para ficar', description: 'Clima acolhedor com tons quentes, Wi-Fi estável e atendimento próximo para pausas ou trabalho.' },
    ],
    defaultDifferentials: [
      { title: 'Torra fresca e aroma marcante', description: 'Trabalhamos em pequenos lotes para que o café chegue à xícara no auge sensorial.' },
      { title: 'Cardápio harmonizado', description: 'Doces e salgados desenvolvidos especialmente para realçar as notas dos nossos cafés.' },
      { title: 'Encomendas e café em grãos', description: 'Leve nossos pacotes de café moído na hora ou em grãos para preparar em casa.' },
    ],
    defaultFaqs: [
      { question: 'Vocês servem opções com leite vegetal ou descafeinado?', answer: 'Sim! Temos leite de aveia, amêndoas e opção de espresso descafeinado em todas as bebidas.' },
      { question: 'Posso comprar os grãos para levar para casa?', answer: 'Sim, vendemos pacotes de 250g e 500g em grãos ou moídos na hora para o seu método favorito.' },
      { question: 'Vocês aceitam reservas ou encomendas de café da manhã?', answer: 'Aceitamos encomendas para reuniões e eventos diretamente pelo formulário ou WhatsApp.' },
    ],
    siteStructure: ['Hero com café e cardápio', 'Nossa torra e história', 'Cardápio de cafés e confeitaria', 'Diferenciais dos grãos', 'Galeria da cafeteria', 'Avaliações de clientes', 'FAQ', 'Localização, horários e contato'],
    socialCampaignThemes: ['Lançamento de microlote especial', 'Combo café da manhã artesanal', 'Bastidores da extração e latte art', 'Cafés gelados para dias quentes'],
    socialToneDefault: 'acolhedor',
    curatedPhotoUrl: '/brand-references/segments/01-cafe.png',
    curatedPhotoAlt: 'Referência visual de cafeteria com grãos, xícara de café especial e tons quentes',
    curatedPhotoLicense: 'Acervo próprio CLauthor / referência enviada pelo usuário',
  },
  barbearia: {
    id: 'barbearia',
    label: 'Barbearia & Grooming',
    keywords: ['barbearia', 'barber', 'barbeiro', 'barba', 'navalha', 'grooming', 'corte masculino', 'bigode'],
    recommendedTheme: 'barber_club',
    palette: { primary: '#12100E', secondary: '#221C16', accent: '#C88A3B', surfaceTint: '#191613' },
    typography: { headings: 'Oswald', body: 'Inter' },
    heroEyebrow: 'Barbearia Clássica & Grooming',
    heroCta: 'Agendar horário agora',
    secondaryCta: 'Ver serviços de corte e barba',
    trustChips: ['Corte e degradê de precisão', 'Barba com toalha quente e navalha', 'Hora marcada sem espera'],
    iconSvg: SVG_SCISSORS,
    visualMotifs: ['cadeira de barbeiro clássica', 'máquina e tesoura de precisão', 'navalha e toalha quente', 'acabamento de barba', 'madeira escura, couro e metal cobre'],
    forbiddenElements: ['elementos femininos de spa floral', 'comida ou bebidas aleatórias', 'ícones hospitalares'],
    defaultServicesTitle: 'Serviços de Corte, Barba & Clube',
    defaultServices: [
      { title: 'Corte Masculino & Visagismo', description: 'Degradê, social ou tesoura pensados para o formato do seu rosto e caimento natural.' },
      { title: 'Barba Terapia na Navalha', description: 'Toalha quente, espuma aromática, desenho preciso na navalha e hidratação pós-barba.' },
      { title: 'Combo Corte + Barba + Clube', description: 'Pacote completo e planos mensais para manter seu visual impecável toda semana.' },
    ],
    defaultBenefits: [
      { title: 'Pontualidade com hora marcada', description: 'Agende online ou no WhatsApp e seja atendido sem filas nem atrasos.' },
      { title: 'Barbeiros especialistas', description: 'Domínio de máquina, tesoura e navalha com acabamento limpo e duradouro.' },
      { title: 'Experiência de barbearia raiz', description: 'Ambiente confortável, bebida gelada de cortesia e produtos profissionais de grooming.' },
    ],
    defaultDifferentials: [
      { title: 'Higiene rigorosa e navalha individual', description: 'Lâminas descartáveis e esterilização completa entre cada atendimento.' },
      { title: 'Produtos profissionais para barba e cabelo', description: 'Balms, óleos e pomadas selecionados para manter o resultado em casa.' },
      { title: 'Planos recorrentes de assinatura', description: 'Economize mantendo corte e barba sempre alinhados durante o mês inteiro.' },
    ],
    defaultFaqs: [
      { question: 'Preciso agendar horário antes de ir?', answer: 'Recomendamos agendar pelo WhatsApp ou formulário para garantir atendimento sem espera.' },
      { question: 'Quanto tempo dura o combo corte + barba?', answer: 'Em média 50 a 60 minutos, incluindo lavagem, toalha quente e finalização.' },
      { question: 'Vocês trabalham com plano mensal de cortes?', answer: 'Sim! Consulte nossos planos de clube diretamente no atendimento.' },
    ],
    siteStructure: ['Hero masculino de impacto com agendamento', 'Sobre a barbearia', 'Serviços de corte, barba e combos', 'Diferenciais de grooming', 'Galeria de cortes e ambiente', 'Depoimentos', 'FAQ', 'Localização e agenda WhatsApp'],
    socialCampaignThemes: ['Agenda aberta da semana', 'Combo Corte + Barba Terapia', 'Clube de assinatura mensal', 'Antes e depois de visagismo'],
    socialToneDefault: 'direto',
    curatedPhotoUrl: '/brand-references/segments/09-barbearia.png',
    curatedPhotoAlt: 'Referência visual de barbearia com máquina, navalha, cadeira e acabamento de barba',
    curatedPhotoLicense: 'Acervo próprio CLauthor / referência enviada pelo usuário',
  },
  restaurante: {
    id: 'restaurante',
    label: 'Restaurante & Gastronomia',
    keywords: ['restaurante', 'gastronomia', 'bistro', 'bistrô', 'jantar', 'almoco', 'almoço', 'culinaria', 'pratos', 'chef', 'cantina', 'pizzaria'],
    recommendedTheme: 'artisan_warm',
    palette: { primary: '#261C15', secondary: '#FAF5EE', accent: '#B84A27', surfaceTint: '#FFFBF5' },
    typography: { headings: 'Playfair Display', body: 'Inter' },
    heroEyebrow: 'Cozinha Autoral & Experiência à Mesa',
    heroCta: 'Reservar mesa agora',
    secondaryCta: 'Explorar cardápio',
    trustChips: ['Ingredientes frescos do dia', 'Cardápio autoral do chef', 'Reserva rápida de mesa'],
    iconSvg: SVG_UTENSILS,
    visualMotifs: ['pratos empratados com iluminação gastronômica', 'ambiente acolhedor de salão', 'mesa posta', 'ingredientes frescos e vinho'],
    forbiddenElements: ['escritórios corporativos', 'academia', 'elementos médicos ou industriais'],
    defaultServicesTitle: 'Destaques do Cardápio & Reservas',
    defaultServices: [
      { title: 'Entradas & Pratos Principais', description: 'Receitas autorais preparadas na hora com ingredientes sazonais e apresentação impecável.' },
      { title: 'Menu Degustação & Harmonização', description: 'Experiência completa em tempos com carta selecionada de vinhos e drinks autorais.' },
      { title: 'Reservas para Eventos & Delivery', description: 'Mesas para comemorações especiais e embalagem térmica que preserva sabor e textura.' },
    ],
    defaultBenefits: [
      { title: 'Cozinha fresca todos os dias', description: 'Produção diária com insumos selecionados de produtores parceiros.' },
      { title: 'Ambiente memorável', description: 'Iluminação aconchegante, acústica agradável e serviço de salão atencioso.' },
      { title: 'Reserva descomplicada', description: 'Garanta sua mesa em poucos segundos pelo site ou WhatsApp.' },
    ],
    defaultDifferentials: [
      { title: 'Cardápio sazonal equilibrado', description: 'Opções clássicas, autorais e alternativas vegetarianas com a mesma atenção.' },
      { title: 'Carta de bebidas harmonizada', description: 'Drinks autorais, cervejas especiais e rótulos escolhidos para acompanhar cada prato.' },
      { title: 'Atendimento para grupos', description: 'Menus fechados para aniversários, jantares corporativos e celebrações.' },
    ],
    defaultFaqs: [
      { question: 'Como faço reserva de mesa?', answer: 'Envie data, horário e número de pessoas pelo formulário abaixo ou direto no WhatsApp.' },
      { question: 'Vocês têm opções vegetarianas ou sem glúten?', answer: 'Sim, sinalize restrições alimentares na reserva ou ao garçom para adaptarmos seu prato.' },
      { question: 'O restaurante funciona para almoço e jantar?', answer: 'Consulte nossos horários atualizados e disponibilidade para fins de semana no contato.' },
    ],
    siteStructure: ['Hero gastronômico com reserva', 'Nossa cozinha e chef', 'Cardápio em destaque', 'Ambiente e diferenciais', 'Galeria de pratos', 'Avaliações', 'FAQ', 'Reserva de mesa e endereço'],
    socialCampaignThemes: ['Prato assinatura do chef', 'Jantar especial de fim de semana', 'Almoço executivo', 'Bastidores da cozinha'],
    socialToneDefault: 'acolhedor',
    curatedPhotoUrl: '/brand-references/segments/04-sushi.png',
    curatedPhotoAlt: 'Referência gastronômica de pratos artesanais em ambiente sofisticado',
    curatedPhotoLicense: 'Acervo próprio CLauthor / referência enviada pelo usuário',
  },
  academia: {
    id: 'academia',
    label: 'Academia & Treinamento',
    keywords: ['academia', 'treino', 'musculacao', 'musculação', 'crossfit', 'personal', 'fitness', 'gym', 'funcional', 'pilates'],
    recommendedTheme: 'modern_bold',
    palette: { primary: '#111116', secondary: '#F4F4F7', accent: '#E5484D', surfaceTint: '#FFFFFF' },
    typography: { headings: 'Plus Jakarta Sans', body: 'Inter' },
    heroEyebrow: 'Treino, Energia & Performance',
    heroCta: 'Agendar aula experimental',
    secondaryCta: 'Conhecer planos e estrutura',
    trustChips: ['Equipamentos de última geração', 'Professores presentes no salão', 'Aula experimental gratuita'],
    iconSvg: SVG_DUMBBELL,
    visualMotifs: ['equipamentos de musculação modernos', 'atletas em treino dinâmico', 'iluminação energética de alto contraste', 'halteres e espaço amplo'],
    forbiddenElements: ['comida de cafeteria', 'cadeira de salão', 'mobiliário residencial'],
    defaultServicesTitle: 'Modalidades, Treinos & Planos',
    defaultServices: [
      { title: 'Musculação & Força', description: 'Salão completo com máquinas biomecânicas, pesos livres e acompanhamento técnico constante.' },
      { title: 'Aulas Coletivas & Funcional', description: 'Treinos dinâmicos de alta energia para condicionamento, mobilidade e queima calórica.' },
      { title: 'Avaliação Física & Treino Personalizado', description: 'Ficha montada sob medida para seu objetivo com acompanhamento de evolução.' },
    ],
    defaultBenefits: [
      { title: 'Estrutura moderna e climatizada', description: 'Equipamentos revisados, vestiários completos e espaço organizado em todos os horários.' },
      { title: 'Acompanhamento de verdade', description: 'Educadores físicos ativos para corrigir postura, carga e evolução do seu treino.' },
      { title: 'Planos sem burocracia', description: 'Matrícula rápida com opções mensais, semestrais e anuais sob medida.' },
    ],
    defaultDifferentials: [
      { title: 'Horário estendido', description: 'Treine cedo, no almoço ou à noite com estrutura sempre disponível.' },
      { title: 'App de treino e evolução', description: 'Acompanhe séries, cargas e reavaliações diretamente no celular.' },
      { title: 'Comunidade motivadora', description: 'Ambiente acolhedor tanto para iniciantes quanto para atletas avançados.' },
    ],
    defaultFaqs: [
      { question: 'Posso fazer uma aula experimental antes de me matricular?', answer: 'Sim! Agende sua aula experimental gratuita pelo botão de contato ou WhatsApp.' },
      { question: 'A avaliação física está incluída na matrícula?', answer: 'Orientamos seu primeiro treino desde o dia 1 e oferecemos avaliação completa na academia.' },
      { question: 'Quais horários a academia funciona?', answer: 'Funcionamos em horários estendidos de segunda a sábado; confirme a grade pelo WhatsApp.' },
    ],
    siteStructure: ['Hero de energia com matrícula', 'Nossa metodologia e estrutura', 'Modalidades e planos', 'Diferenciais de treino', 'Galeria da academia', 'Depoimentos de alunos', 'FAQ', 'Aula experimental e localização'],
    socialCampaignThemes: ['Desafio 30 dias de treino', 'Matrícula aberta com aula grátis', 'Dica de execução e hipertrofia', 'Resultados reais de alunos'],
    socialToneDefault: 'energetico',
    curatedPhotoUrl: '/brand-references/bottle-thermal-3d.jpg',
    curatedPhotoAlt: 'Referência visual esportiva de treino e performance',
    curatedPhotoLicense: 'Acervo próprio CLauthor',
  },
  clinica: {
    id: 'clinica',
    label: 'Clínica, Saúde & Estética',
    keywords: ['clinica', 'clínica', 'saude', 'saúde', 'medica', 'médica', 'odonto', 'dentista', 'estetica', 'estética', 'dermato', 'fisio', 'psico', 'nutri'],
    recommendedTheme: 'clinic_clean',
    palette: { primary: '#0F2A3D', secondary: '#F2F7FA', accent: '#0E9AA7', surfaceTint: '#FFFFFF' },
    typography: { headings: 'Plus Jakarta Sans', body: 'Inter' },
    heroEyebrow: 'Saúde, Confiança & Atendimento Humanizado',
    heroCta: 'Agendar consulta ou avaliação',
    secondaryCta: 'Conhecer especialidades',
    trustChips: ['Equipe especializada e certificada', 'Protocolos seguros e modernos', 'Agendamento facilitado no WhatsApp'],
    iconSvg: SVG_HEART_PULSE,
    visualMotifs: ['consultório limpo e iluminado', 'profissionais de saúde acolhedores', 'tecnologia clínica moderna', 'paleta clean de alta confiança'],
    forbiddenElements: ['cores neon agressivas', 'elementos de comida ou balada', 'promessas médicas milagrosas'],
    defaultServicesTitle: 'Especialidades & Procedimentos',
    defaultServices: [
      { title: 'Consulta & Avaliação Personalizada', description: 'Diagnóstico cuidadoso, escuta ativa e plano de tratamento explicado passo a passo.' },
      { title: 'Protocolos Clínicos & Preventivos', description: 'Procedimentos modernos com foco em segurança, conforto e resultados naturais.' },
      { title: 'Acompanhamento Contínuo', description: 'Suporte pós-atendimento próximo para garantir evolução tranquila e segura.' },
    ],
    defaultBenefits: [
      { title: 'Confiança e transparência', description: 'Explicamos cada etapa do atendimento com clareza, ética e sem surpresas.' },
      { title: 'Ambiente acolhedor e higienizado', description: 'Estrutura moderna pensada para oferecer tranquilidade desde a recepção.' },
      { title: 'Agendamento ágil', description: 'Marque, remarque ou tire dúvidas rapidamente pelo WhatsApp.' },
    ],
    defaultDifferentials: [
      { title: 'Profissionais experientes', description: 'Equipe em constante atualização técnica e científica.' },
      { title: 'Tecnologia de precisão', description: 'Equipamentos atualizados para diagnósticos e procedimentos mais confortáveis.' },
      { title: 'Atendimento pontual', description: 'Respeito total ao seu tempo com agenda organizada.' },
    ],
    defaultFaqs: [
      { question: 'Como agendar minha primeira avaliação?', answer: 'Preencha o formulário abaixo ou clique no WhatsApp para escolher o melhor horário.' },
      { question: 'Vocês emitem nota fiscal para reembolso de convênio?', answer: 'Sim, fornecemos documentação completa para solicitação de reembolso quando aplicável.' },
      { question: 'Qual o endereço e estacionamento da clínica?', answer: 'Consulte nossa localização exata e orientações de acesso pelo atendimento.' },
    ],
    siteStructure: ['Hero clean de confiança e agendamento', 'Sobre a clínica e equipe', 'Especialidades e serviços', 'Diferenciais de cuidado', 'Estrutura e galeria', 'Depoimentos de pacientes', 'FAQ', 'Agendamento e endereço'],
    socialCampaignThemes: ['Prevenção e cuidados essenciais', 'Conheça nossa estrutura e equipe', 'Mitos e verdades do segmento', 'Agendamento de avaliação'],
    socialToneDefault: 'tecnico',
    curatedPhotoUrl: '/brand-references/segments/10-spa.png',
    curatedPhotoAlt: 'Referência visual de clínica limpa, iluminada e acolhedora',
    curatedPhotoLicense: 'Acervo próprio CLauthor / referência enviada pelo usuário',
  },
  imobiliaria: {
    id: 'imobiliaria',
    label: 'Imobiliária & Incorporação',
    keywords: ['imobiliaria', 'imobiliária', 'imoveis', 'imóveis', 'imovel', 'imóvel', 'corretor', 'apartamento', 'casa', 'aluguel', 'lancamento', 'construtora', 'arquitetura'],
    recommendedTheme: 'dark_luxury',
    palette: { primary: '#131A24', secondary: '#F4F2ED', accent: '#C69C53', surfaceTint: '#FFFFFF' },
    typography: { headings: 'Playfair Display', body: 'Inter' },
    heroEyebrow: 'Curadoria Imobiliária & Localizações Privilegiadas',
    heroCta: 'Falar com um consultor',
    secondaryCta: 'Ver imóveis em destaque',
    trustChips: ['Curadoria de imóveis selecionados', 'Assessoria jurídica e financiamento', 'Visita guiada personalizada'],
    iconSvg: SVG_BUILDING,
    visualMotifs: ['fachadas arquitetônicas contemporâneas', 'interiores iluminados de alto padrão', 'vista urbana ou área verde', 'chaves e atendimento consultivo'],
    forbiddenElements: ['comida ou utensílios de cozinha genéricos', 'equipamentos de academia', 'barbearia'],
    defaultServicesTitle: 'Imóveis, Curadoria & Assessoria',
    defaultServices: [
      { title: 'Compra de Imóveis Selecionados', description: 'Casas, apartamentos e lançamentos filtrados por localização, planta e potencial de valorização.' },
      { title: 'Locação & Gestão Patrimonial', description: 'Aluguel descomplicado com contratos seguros, vistoria detalhada e suporte contínuo.' },
      { title: 'Consultoria de Financiamento & Documentação', description: 'Acompanhamento completo da aprovação bancária até a entrega das chaves.' },
    ],
    defaultBenefits: [
      { title: 'Curadoria inteligente por bairro', description: 'Mostramos apenas imóveis alinhados ao seu perfil, orçamento e rotina.' },
      { title: 'Segurança jurídica completa', description: 'Análise documental rigorosa para compra, venda ou locação sem riscos.' },
      { title: 'Atendimento consultivo direto', description: 'Especialistas locais que conhecem cada rua, condomínio e lançamento.' },
    ],
    defaultDifferentials: [
      { title: 'Fotos reais e ficha transparente', description: 'Metragem, condomínio, IPTU e diferenciais apresentados com clareza.' },
      { title: 'Agendamento ágil de visitas', description: 'Visitas presenciais ou por vídeo no horário mais conveniente para você.' },
      { title: 'Negociação transparente', description: 'Mediação direta para alcançar as melhores condições de fechamento.' },
    ],
    defaultFaqs: [
      { question: 'Como agendar uma visita a um imóvel?', answer: 'Informe o perfil desejado no formulário ou chame no WhatsApp para agendarmos sua visita.' },
      { question: 'Vocês auxiliam com financiamento imobiliário?', answer: 'Sim! Fazemos simulação e acompanhamos toda a etapa junto aos principais bancos.' },
      { question: 'Posso anunciar meu imóvel para venda ou locação?', answer: 'Sim, fazemos avaliação de mercado, produção visual e divulgação qualificada.' },
    ],
    siteStructure: ['Hero arquitetônico com consultoria', 'Sobre a imobiliária e atuação regional', 'Categorias de imóveis e serviços', 'Diferenciais de segurança jurídica', 'Vitrine de imóveis', 'Clientes atendidos', 'FAQ', 'Formulário de perfil e contato'],
    socialCampaignThemes: ['Imóvel destaque da semana', 'Guia de bairros e valorização', 'Lançamento exclusivo na planta', 'Dicas para aprovação de financiamento'],
    socialToneDefault: 'premium',
    curatedPhotoUrl: '/brand-references/facade-sign-3d.jpg',
    curatedPhotoAlt: 'Referência arquitetônica de fachada e curadoria imobiliária',
    curatedPhotoLicense: 'Acervo próprio CLauthor',
  },
  padaria: {
    id: 'padaria',
    label: 'Padaria Artesanal & Confeitaria',
    keywords: ['padaria', 'panificadora', 'pao', 'pão', 'fermentacao', 'confeitaria', 'bolo', 'doce', 'doceria', 'bakery'],
    recommendedTheme: 'artisan_warm',
    palette: { primary: '#4A2C1D', secondary: '#FBF5EC', accent: '#D0813A', surfaceTint: '#FFFDF8' },
    typography: { headings: 'Playfair Display', body: 'Inter' },
    heroEyebrow: 'Fornada Fresca & Fermentação Natural',
    heroCta: 'Ver fornada e encomendar',
    secondaryCta: 'Nossa história',
    trustChips: ['Fermentação natural lenta', 'Fornadas quentinhas todo dia', 'Encomendas para eventos'],
    iconSvg: SVG_COFFEE,
    visualMotifs: ['pães artesanais dourados', 'croissants folhados', 'farinha e madeira rústica', 'vitrine aconchegante'],
    forbiddenElements: ['elementos corporativos frios', 'equipamentos esportivos'],
    defaultServicesTitle: 'Fornadas, Pães & Confeitaria',
    defaultServices: [
      { title: 'Pães de Fermentação Natural', description: 'Casca crocante, miolo macio e sabor autêntico com 24h de fermentação lenta.' },
      { title: 'Viennoiserie & Bolos Artesanais', description: 'Croissants amanteigados, brioches e bolos frescos perfeitos para o café.' },
      { title: 'Cestas & Encomendas Especiais', description: 'Kits de café da manhã e tábuas para empresas, presentes e celebrações.' },
    ],
    defaultBenefits: [
      { title: 'Ingredientes puros', description: 'Farinhas selecionadas, manteiga de verdade e zero conservantes artificiais.' },
      { title: 'Saindo do forno', description: 'Fornadas programadas ao longo do dia para garantir frescor.' },
      { title: 'Encomenda fácil', description: 'Reserve seus pães e cestas diretamente pelo WhatsApp.' },
    ],
    defaultDifferentials: [
      { title: 'Receitas artesanais', description: 'Técnica tradicional combinada a ingredientes locais frescos.' },
      { title: 'Vitrine sempre renovada', description: 'Sabores clássicos e criações especiais a cada fim de semana.' },
      { title: 'Retirada rápida ou entrega', description: 'Praticidade para levar pão fresco para sua mesa.' },
    ],
    defaultFaqs: [
      { question: 'Quais horários saem as fornadas?', answer: 'Temos fornadas frescas logo na abertura e ao longo da tarde; consulte a agenda do dia no WhatsApp.' },
      { question: 'Vocês fazem cestas de café da manhã sob encomenda?', answer: 'Sim! Montamos cestas personalizadas com pães, doces e acompanhamentos.' },
      { question: 'Como conservar o pão de fermentação natural?', answer: 'Guarde em saco de tecido ou papel e aqueça rapidamente antes de servir.' },
    ],
    siteStructure: ['Hero de fornada quente', 'Nossa fermentação natural', 'Pães e confeitaria', 'Diferenciais artesanais', 'Galeria da vitrine', 'Depoimentos', 'FAQ', 'Encomendas e localização'],
    socialCampaignThemes: ['Fornada do dia', 'Bastidores da fermentação natural', 'Cestas de presente', 'Combo café + croissant'],
    socialToneDefault: 'acolhedor',
    curatedPhotoUrl: '/brand-references/segments/02-padaria.png',
    curatedPhotoAlt: 'Referência visual de padaria artesanal com pães frescos e tons dourados',
    curatedPhotoLicense: 'Acervo próprio CLauthor / referência enviada pelo usuário',
  },
  sushi: {
    id: 'sushi',
    label: 'Sushi & Culinária Japonesa',
    keywords: ['sushi', 'japones', 'japonês', 'oriental', 'temaki', 'sashimi', 'izakaya', 'poke', 'ramen'],
    recommendedTheme: 'dark_luxury',
    palette: { primary: '#111215', secondary: '#F5F2EC', accent: '#D6453A', surfaceTint: '#181A1F' },
    typography: { headings: 'Playfair Display', body: 'Inter' },
    heroEyebrow: 'Alta Culinária Japonesa & Cortes Frescos',
    heroCta: 'Fazer pedido ou reservar',
    secondaryCta: 'Ver combinados',
    trustChips: ['Peixes frescos selecionados diariamente', 'Cortes de precisão pelo sushiman', 'Delivery refrigerado e salão'],
    iconSvg: SVG_UTENSILS,
    visualMotifs: ['combinados de sushi e sashimi', 'louça preta minimalista', 'hashi e madeira natural', 'iluminação intimista'],
    forbiddenElements: ['elementos de padaria ou hambúrguer', 'estética infantil'],
    defaultServicesTitle: 'Combinados, Sashimis & Pratos Quentes',
    defaultServices: [
      { title: 'Combinados Especiais do Chef', description: 'Seleção equilibrada de niguiris, sashimis frescos e uramakis autorais.' },
      { title: 'Sashimis & Cortes Nobres', description: 'Salmão, atum e peixe branco selecionados diariamente com corte preciso.' },
      { title: 'Pratos Quentes & Delivery Premium', description: 'Guiozas, temakis crocantes e embalagem exclusiva que preserva frescor.' },
    ],
    defaultBenefits: [
      { title: 'Frescor rigoroso', description: 'Controle de temperatura e seleção diária de insumos.' },
      { title: 'Estética e equilíbrio', description: 'Cada peça preparada na hora com arroz temperado no ponto exato.' },
      { title: 'Salão e entrega ágil', description: 'Aproveite no restaurante ou peça no conforto de casa.' },
    ],
    defaultDifferentials: [
      { title: 'Molhos e acompanhamentos autorais', description: 'Tare artesanal, shoyu selecionado e finalizações trufadas.' },
      { title: 'Opções sem peixe cru', description: 'Menu quente completo para agradar todos os paladares.' },
      { title: 'Apresentação impecável', description: 'Embalagens premium perfeitas para jantares especiais.' },
    ],
    defaultFaqs: [
      { question: 'Vocês fazem entrega na minha região?', answer: 'Informe seu bairro no WhatsApp ou formulário para confirmar taxa e prazo.' },
      { question: 'Posso montar um combinado personalizado?', answer: 'Sim! Monte a seleção conforme suas peças favoritas.' },
      { question: 'Preciso reservar para o jantar de fim de semana?', answer: 'Recomendamos reserva antecipada de sexta a domingo.' },
    ],
    siteStructure: ['Hero minimalista japonês', 'Filosofia do chef', 'Combinados e pratos', 'Frescor e técnica', 'Galeria', 'Avaliações', 'FAQ', 'Pedidos e reservas'],
    socialCampaignThemes: ['Combinado especial da noite', 'Cortes frescos de sashimi', 'Noite japonesa em casa', 'Menu degustação omakase'],
    socialToneDefault: 'premium',
    curatedPhotoUrl: '/brand-references/segments/04-sushi.png',
    curatedPhotoAlt: 'Referência visual de culinária japonesa e combinados de sushi',
    curatedPhotoLicense: 'Acervo próprio CLauthor / referência enviada pelo usuário',
  },
  salao: {
    id: 'salao',
    label: 'Salão de Beleza & Hair Studio',
    keywords: ['salao', 'salão', 'cabelo', 'hair', 'cabeleireiro', 'mechas', 'escova', 'manicure', 'beleza'],
    recommendedTheme: 'editorial',
    palette: { primary: '#1F1A18', secondary: '#FAF6F2', accent: '#C67B5C', surfaceTint: '#FFFFFF' },
    typography: { headings: 'Playfair Display', body: 'Inter' },
    heroEyebrow: 'Hair Studio & Beleza Autoral',
    heroCta: 'Agendar meu horário',
    secondaryCta: 'Ver serviços',
    trustChips: ['Coloração e cortes personalizados', 'Tratamentos de alta performance', 'Atendimento exclusivo com hora marcada'],
    iconSvg: SVG_SPARK,
    visualMotifs: ['cabelos iluminados e saudáveis', 'ambiente editorial clean', 'espelhos com luz quente', 'produtos profissionais'],
    forbiddenElements: ['barbearia masculina rústica', 'elementos industriais ou esportivos'],
    defaultServicesTitle: 'Serviços de Cabelo, Cor & Tratamento',
    defaultServices: [
      { title: 'Corte & Visagismo', description: 'Cortes modernos que valorizam movimento, textura natural e praticidade no dia a dia.' },
      { title: 'Mechas, Cor & Iluminação', description: 'Técnicas personalizadas com proteção da fibra capilar e brilho duradouro.' },
      { title: 'Terapia Capilar & Finalização', description: 'Cronograma de reconstrução, hidratação profunda e escova impecável.' },
    ],
    defaultBenefits: [
      { title: 'Diagnóstico personalizado', description: 'Avaliamos saúde dos fios e estilo antes de qualquer procedimento.' },
      { title: 'Marcas profissionais reconhecidas', description: 'Produtos de alta performance que protegem e tratam o cabelo.' },
      { title: 'Momento de autocuidado', description: 'Ambiente acolhedor e atendimento dedicado sem pressa.' },
    ],
    defaultDifferentials: [
      { title: 'Saúde do fio em primeiro lugar', description: 'Testes de mecha e protocolos de proteção em todas as colorações.' },
      { title: 'Equipe especializada', description: 'Profissionais dedicados a corte, cor, penteados e tratamentos.' },
      { title: 'Agenda prática no WhatsApp', description: 'Confirmação rápida e lembretes para sua comodidade.' },
    ],
    defaultFaqs: [
      { question: 'Como agendar uma avaliação de mechas ou cor?', answer: 'Chame no WhatsApp ou preencha o formulário informando o serviço desejado.' },
      { question: 'Vocês atendem noivas e eventos?', answer: 'Sim! Montamos pacotes de penteado e produção para ocasiões especiais.' },
      { question: 'Quanto tempo dura um atendimento de iluminação?', answer: 'Em média de 3 a 4 horas, incluindo tratamento e finalização.' },
    ],
    siteStructure: ['Hero editorial de beleza', 'Sobre o studio', 'Serviços de cabelo e tratamento', 'Diferenciais', 'Portfólio', 'Depoimentos', 'FAQ', 'Agendamento'],
    socialCampaignThemes: ['Transformação antes e depois', 'Cuidados pós-mechas', 'Agenda aberta da semana', 'Dica de saúde capilar'],
    socialToneDefault: 'editorial',
    curatedPhotoUrl: '/brand-references/segments/07-salao.png',
    curatedPhotoAlt: 'Referência visual de salão de beleza e hair studio',
    curatedPhotoLicense: 'Acervo próprio CLauthor / referência enviada pelo usuário',
  },
  maquiagem: {
    id: 'maquiagem',
    label: 'Maquiagem & Beauty Artist',
    keywords: ['maquiagem', 'makeup', 'maquiadora', 'cosmetico', 'cosmético', 'skincare', 'sobrancelha', 'cilios', 'cílios'],
    recommendedTheme: 'editorial',
    palette: { primary: '#1E1618', secondary: '#FCF6F5', accent: '#C86D72', surfaceTint: '#FFFFFF' },
    typography: { headings: 'Playfair Display', body: 'Inter' },
    heroEyebrow: 'Beleza Editorial & Maquiagem Profissional',
    heroCta: 'Reservar data',
    secondaryCta: 'Ver portfólio',
    trustChips: ['Pele resistente e acabamento natural', 'Produtos de alta durabilidade', 'Atendimento para eventos e noivas'],
    iconSvg: SVG_SPARK,
    visualMotifs: ['maquiagem editorial luminosa', 'pincéis e texturas cosméticas', 'iluminação beauty suave', 'paleta sofisticada'],
    forbiddenElements: ['elementos rústicos masculinos', 'comida ou arquitetura industrial'],
    defaultServicesTitle: 'Produções, Cursos & Atendimentos',
    defaultServices: [
      { title: 'Maquiagem Social & Eventos', description: 'Acabamento sofisticado, pele duradoura e paleta pensada para fotos e iluminação do evento.' },
      { title: 'Dia da Noiva & Madrinhas', description: 'Teste prévio personalizado e atendimento completo para um dia inesquecível.' },
      { title: 'Curso de Automaquiagem', description: 'Aulas práticas para aprender técnicas fáceis usando os seus próprios produtos.' },
    ],
    defaultBenefits: [
      { title: 'Realce da beleza natural', description: 'Técnicas atualizadas que valorizam seus traços sem aspecto pesado.' },
      { title: 'Alta fixação o evento inteiro', description: 'Preparação de pele profissional resistente a calor e emoção.' },
      { title: 'Atendimento no studio ou local', description: 'Flexibilidade para produzir você onde for mais confortável.' },
    ],
    defaultDifferentials: [
      { title: 'Higiene rigorosa de pincéis', description: 'Materiais higienizados e protocolos seguros para todos os tipos de pele.' },
      { title: 'Curadoria de produtos premium', description: 'Acabamento fotogênico em luz natural e flash.' },
      { title: 'Consultoria de cor e estilo', description: 'Harmonização com vestido, cabelo e horário do evento.' },
    ],
    defaultFaqs: [
      { question: 'Com quanto tempo de antecedência devo reservar?', answer: 'Para eventos sociais recomendamos 15 dias; para noivas, de 3 a 6 meses.' },
      { question: 'Os cílios postiços estão inclusos?', answer: 'Sim, escolhemos o modelo ideal para o formato dos seus olhos no atendimento.' },
      { question: 'Vocês atendem em domicílio ou hotel?', answer: 'Sim, consulte disponibilidade e taxa de deslocamento pelo WhatsApp.' },
    ],
    siteStructure: ['Hero beauty editorial', 'Sobre a artista', 'Serviços de maquiagem', 'Diferenciais', 'Portfólio', 'Depoimentos', 'FAQ', 'Reserva de data'],
    socialCampaignThemes: ['Produção para eventos e festas', 'Pele glow duradoura', 'Agenda de noivas aberta', 'Dica rápida de automaquiagem'],
    socialToneDefault: 'editorial',
    curatedPhotoUrl: '/brand-references/segments/08-maquiagem.png',
    curatedPhotoAlt: 'Referência visual de maquiagem profissional e beleza editorial',
    curatedPhotoLicense: 'Acervo próprio CLauthor / referência enviada pelo usuário',
  },
  spa: {
    id: 'spa',
    label: 'Spa & Bem-Estar',
    keywords: ['spa', 'massagem', 'relaxamento', 'terapia', 'aromaterapia', 'wellness', 'bem-estar', 'holistico'],
    recommendedTheme: 'clinic_clean',
    palette: { primary: '#24302B', secondary: '#F5F4EE', accent: '#6B8E78', surfaceTint: '#FCFCF9' },
    typography: { headings: 'Playfair Display', body: 'Inter' },
    heroEyebrow: 'Spa Sensorial & Bem-Estar',
    heroCta: 'Agendar experiência',
    secondaryCta: 'Conhecer rituais',
    trustChips: ['Rituais sensoriais exclusivos', 'Óleos essenciais puros', 'Vale-presente personalizado'],
    iconSvg: SVG_HEART_PULSE,
    visualMotifs: ['velas e pedras naturais', 'ambiente zen iluminado', 'folhagens e linho orgânico', 'óleos essenciais'],
    forbiddenElements: ['cores neon agressivas', 'elementos industriais ou barulhentos'],
    defaultServicesTitle: 'Rituais, Massagens & Day Spa',
    defaultServices: [
      { title: 'Massagem Relaxante & Aromaterapia', description: 'Manobras suaves com óleos essenciais selecionados para aliviar tensões.' },
      { title: 'Day Spa Completo', description: 'Jornada de descanso com escalda-pés, esfoliação, massagem e chá artesanal.' },
      { title: 'Vale-Presente & Experiências a Dois', description: 'Presenteie quem você ama com momentos memoráveis de pausa e cuidado.' },
    ],
    defaultBenefits: [
      { title: 'Desconexão imediata', description: 'Som ambiente, aromas suaves e iluminação acolhedora desde a chegada.' },
      { title: 'Terapeutas experientes', description: 'Atendimento personalizado respeitando sua pressão e sensibilidade.' },
      { title: 'Presente pronto em minutos', description: 'Vale-presente digital ou físico com validade flexível.' },
    ],
    defaultDifferentials: [
      { title: 'Insumos botânicos naturais', description: 'Óleos vegetais puros e formulações suaves para a pele.' },
      { title: 'Salas privativas silenciosas', description: 'Conforto térmico e privacidade em cada sessão.' },
      { title: 'Ritual de boas-vindas', description: 'Chá aromático e pausa guiada antes e depois da terapia.' },
    ],
    defaultFaqs: [
      { question: 'Como comprar um vale-presente?', answer: 'Solicite pelo WhatsApp ou formulário e enviamos o voucher personalizado.' },
      { question: 'Preciso levar alguma roupa específica?', answer: 'Não! Fornecemos roupão, toalhas e tudo o que você precisa para relaxar.' },
      { question: 'Posso agendar para duas pessoas juntas?', answer: 'Sim, temos salas preparadas para experiências em casal ou amigas.' },
    ],
    siteStructure: ['Hero zen de bem-estar', 'Filosofia do spa', 'Rituais e Day Spa', 'Diferenciais sensoriais', 'Ambiente', 'Depoimentos', 'FAQ', 'Agendamento'],
    socialCampaignThemes: ['Dia de pausa e autocuidado', 'Vale-presente Day Spa', 'Benefícios da aromaterapia', 'Ritual de fim de semana'],
    socialToneDefault: 'acolhedor',
    curatedPhotoUrl: '/brand-references/segments/10-spa.png',
    curatedPhotoAlt: 'Referência visual de spa sensorial, relaxamento e bem-estar',
    curatedPhotoLicense: 'Acervo próprio CLauthor / referência enviada pelo usuário',
  },
  pet: {
    id: 'pet',
    label: 'Pet Shop & Clínica Veterinária',
    keywords: ['pet', 'petshop', 'veterinar', 'cachorro', 'gato', 'banho e tosa', 'cao', 'cão', 'animais'],
    recommendedTheme: 'pet_care',
    palette: { primary: '#132A26', secondary: '#F0F9F6', accent: '#0D9488', surfaceTint: '#FFFFFF' },
    typography: { headings: 'Plus Jakarta Sans', body: 'Inter' },
    heroEyebrow: 'Cuidado Pet & Carinho Profissional',
    heroCta: 'Agendar banho ou consulta',
    secondaryCta: 'Ver serviços pet',
    trustChips: ['Equipe apaixonada por animais', 'Ambiente 100% seguro e pet-friendly', 'Agendamento rápido no WhatsApp'],
    iconSvg: SVG_PAW,
    visualMotifs: ['cães e gatos saudáveis e felizes', 'banho e tosa seguro', 'clínica veterinária acolhedora', 'patinhas e cores frescas'],
    forbiddenElements: ['elementos corporativos rígidos', 'gastronomia humana'],
    defaultServicesTitle: 'Serviços para o Seu Pet',
    defaultServices: [
      { title: 'Banho & Tosa com Carinho', description: 'Produtos hipoalergênicos, secagem silenciosa e cuidado especial para cada raça.' },
      { title: 'Consultas & Vacinação', description: 'Acompanhamento veterinário preventivo com prontuário e orientação clara.' },
      { title: 'Rações, Petiscos & Acessórios', description: 'Curadoria de nutrição saudável e brinquedos seguros para cães e gatos.' },
    ],
    defaultBenefits: [
      { title: 'Zero estresse no atendimento', description: 'Manejo gentil e espaço higienizado para seu pet se sentir em casa.' },
      { title: 'Notificação quando ficar pronto', description: 'Avisamos pelo WhatsApp assim que o banho ou consulta terminar.' },
      { title: 'Tudo em um só lugar', description: 'Estética, saúde e produtos selecionados para facilitar sua rotina.' },
    ],
    defaultDifferentials: [
      { title: 'Cosméticos dermatológicos', description: 'Shampoos suaves indicados para peles sensíveis.' },
      { title: 'Profissionais treinados', description: 'Cuidado atento para filhotes, idosos e pets tímidos.' },
      { title: 'Pacotes mensais de banho', description: 'Mantenha seu pet sempre cheiroso com condições especiais.' },
    ],
    defaultFaqs: [
      { question: 'Vocês buscam e entregam meu pet?', answer: 'Consulte disponibilidade do táxi dog para o seu bairro pelo WhatsApp.' },
      { question: 'Preciso levar a carteirinha de vacinação?', answer: 'Sim, para segurança de todos os pets, pedimos a vacinação em dia.' },
      { question: 'Vocês atendem gatos também?', answer: 'Sim! Temos manejo específico e horários tranquilos para felinos.' },
    ],
    siteStructure: ['Hero acolhedor pet', 'Nossa paixão pelos pets', 'Banho, tosa e clínica', 'Diferenciais de segurança', 'Galeria pet', 'Tutores satisfeitos', 'FAQ', 'Agendamento WhatsApp'],
    socialCampaignThemes: ['Agenda de banho e tosa', 'Dica de saúde e vacinação', 'Clientes fofos da semana', 'Clube mensal de banhos'],
    socialToneDefault: 'acolhedor',
    curatedPhotoUrl: '/brand-references/logo-clean-mark.jpg',
    curatedPhotoAlt: 'Referência visual para pet shop e clínica veterinária',
    curatedPhotoLicense: 'Acervo próprio CLauthor',
  },
  hamburgueria: {
    id: 'hamburgueria',
    label: 'Hamburgueria & Grill',
    keywords: ['hamburguer', 'hamburgueria', 'burger', 'burguer', 'smash', 'churrasco', 'grill', 'brasa', 'lanchonete'],
    recommendedTheme: 'burger_grill',
    palette: { primary: '#120E0B', secondary: '#1C1611', accent: '#F59E0B', surfaceTint: '#16120E' },
    typography: { headings: 'Oswald', body: 'Inter' },
    heroEyebrow: 'Blend Artesanal na Brasa',
    heroCta: 'Ver cardápio e pedir',
    secondaryCta: 'Conhecer nossos burgers',
    trustChips: ['Blend fresco moído no dia', 'Pão brioche selado na manteiga', 'Entrega quente e rápida'],
    iconSvg: SVG_UTENSILS,
    visualMotifs: ['smash burger suculento', 'brasa e fumaça leve', 'batatas crocantes', 'molhos artesanais'],
    forbiddenElements: ['estética médica ou minimalista branca', 'escritório'],
    defaultServicesTitle: 'Burgers, Combos & Porções',
    defaultServices: [
      { title: 'Burgers na Brasa & Smash', description: 'Blend bovino selecionado, queijo derretido e molho da casa no pão brioche.' },
      { title: 'Combos com Fritas & Bebida', description: 'Batatas rústicas crocantes com páprica e combos perfeitos para matar a fome.' },
      { title: 'Sobremesas & Delivery Rápido', description: 'Milkshakes cremosos e embalagem térmica que mantém tudo quente até sua porta.' },
    ],
    defaultBenefits: [
      { title: 'Carne fresca todos os dias', description: 'Nada de congelado: blend preparado diariamente com ponto suculento.' },
      { title: 'Molhos 100% artesanais', description: 'Receitas exclusivas da casa feitas em pequenos lotes.' },
      { title: 'Pedido rápido sem complicação', description: 'Peça pelo WhatsApp ou venha curtir no nosso salão.' },
    ],
    defaultDifferentials: [
      { title: 'Pão brioche de fermentação leve', description: 'Macio por dentro e selado na manteiga para segurar toda a suculência.' },
      { title: 'Opções veggie disponíveis', description: 'Hambúrguer vegetal grelhado na hora com o mesmo sabor marcante.' },
      { title: 'Embalagem inteligente', description: 'Fritas crocantes e burger quente do balcão até sua casa.' },
    ],
    defaultFaqs: [
      { question: 'Vocês entregam por delivery?', answer: 'Sim! Envie seu endereço no WhatsApp para consultar taxa e tempo médio.' },
      { question: 'Tem opção vegetariana?', answer: 'Sim, todos os burgers podem ser pedidos com nosso burger vegetal artesanal.' },
      { question: 'Qual o horário de funcionamento?', answer: 'Funcionamos de terça a domingo à noite; confirme feriados pelo WhatsApp.' },
    ],
    siteStructure: ['Hero na brasa com pedido', 'Nosso blend', 'Cardápio de burgers e combos', 'Diferenciais', 'Galeria', 'Avaliações', 'FAQ', 'Pedidos e endereço'],
    socialCampaignThemes: ['Combo especial da sexta', 'Close do smash derretendo', 'Lançamento de burger edição limitada', 'Bastidores da chapa'],
    socialToneDefault: 'energetico',
    curatedPhotoUrl: '/brand-references/segments/04-sushi.png',
    curatedPhotoAlt: 'Referência gastronômica para hamburgueria e grill',
    curatedPhotoLicense: 'Acervo próprio CLauthor',
  },
  moda: {
    id: 'moda',
    label: 'Moda, Vestuário & Lifestyle',
    keywords: ['moda', 'roupa', 'vestuario', 'vestuário', 'fashion', 'boutique', 'loja', 'colecao', 'coleção', 'acessorio', 'calcado'],
    recommendedTheme: 'editorial',
    palette: { primary: '#171513', secondary: '#FAF8F5', accent: '#B86B4B', surfaceTint: '#FFFFFF' },
    typography: { headings: 'Playfair Display', body: 'Inter' },
    heroEyebrow: 'Coleção Autoral & Caimento Editorial',
    heroCta: 'Explorar coleção',
    secondaryCta: 'Falar com consultora',
    trustChips: ['Modelagem autoral testada', 'Tecidos selecionados de alta durabilidade', 'Envio rápido e troca facilitada'],
    iconSvg: SVG_SPARK,
    visualMotifs: ['editorial de moda limpo', 'texturas de tecidos nobres', 'silhuetas bem iluminadas', 'paleta sofisticada'],
    forbiddenElements: ['comida ou ferramentas industriais', 'poluição visual'],
    defaultServicesTitle: 'Coleções & Curadoria de Estilo',
    defaultServices: [
      { title: 'Cápsula Essencial', description: 'Peças versáteis com corte impecável pensadas para multiplicar combinações.' },
      { title: 'Edição Autoral da Temporada', description: 'Lançamentos em tiragem limitada com tecidos nobres e paleta coordenada.' },
      { title: 'Consultoria de Medidas & Styling', description: 'Atendimento próximo no WhatsApp para acertar no tamanho e na composição.' },
    ],
    defaultBenefits: [
      { title: 'Caimento pensado para o corpo real', description: 'Provas rigorosas para unir conforto e elegância no dia a dia.' },
      { title: 'Acabamento de alfaiataria', description: 'Costuras reforçadas e aviamentos duráveis.' },
      { title: 'Primeira troca simples', description: 'Compre com tranquilidade e suporte rápido caso precise ajustar o tamanho.' },
    ],
    defaultDifferentials: [
      { title: 'Produção responsável', description: 'Pequenos lotes com controle próximo de cada peça.' },
      { title: 'Guia de medidas claro', description: 'Ajuda direta para escolher o caimento perfeito.' },
      { title: 'Embalagem presenteável', description: 'Experiência de unboxing memorável desde a abertura.' },
    ],
    defaultFaqs: [
      { question: 'Como escolher meu tamanho ideal?', answer: 'Chame nossa equipe no WhatsApp informando suas medidas para recomendação imediata.' },
      { question: 'Qual o prazo de envio e política de troca?', answer: 'Enviamos para todo o Brasil com primeira troca facilitada em até 7 dias.' },
      { question: 'Vocês têm loja física ou atendimento online?', answer: 'Atendemos online para todo o país e por agendamento conforme nossa localização.' },
    ],
    siteStructure: ['Hero editorial da coleção', 'Manifesto da marca', 'Categorias da coleção', 'Tecidos e diferenciais', 'Lookbook', 'Depoimentos', 'FAQ', 'Atendimento e compras'],
    socialCampaignThemes: ['Lançamento da nova cápsula', '3 formas de usar a mesma peça', 'Detalhes de tecido e acabamento', 'Guia de estilo da semana'],
    socialToneDefault: 'editorial',
    curatedPhotoUrl: '/brand-references/uniform-polo-3d.jpg',
    curatedPhotoAlt: 'Referência visual de moda e vestuário autoral',
    curatedPhotoLicense: 'Acervo próprio CLauthor',
  },
  tech: {
    id: 'tech',
    label: 'Tecnologia, SaaS & Serviços Digitais',
    keywords: ['tech', 'saas', 'software', 'app', 'plataforma', 'automacao', 'automação', 'ia', 'startup', 'digital', 'agencia', 'consultoria'],
    recommendedTheme: 'tech_bento',
    palette: { primary: '#0B1020', secondary: '#F1F5F9', accent: '#6366F1', surfaceTint: '#11182C' },
    typography: { headings: 'Plus Jakarta Sans', body: 'Inter' },
    heroEyebrow: 'Plataforma Digital & Escala Inteligente',
    heroCta: 'Agendar demonstração',
    secondaryCta: 'Ver recursos',
    trustChips: ['Implantação guiada e rápida', 'Segurança e estabilidade', 'Suporte técnico próximo'],
    iconSvg: SVG_SPARK,
    visualMotifs: ['interface limpa de dashboard', 'bento grid moderno', 'iluminação suave tech', 'tipografia geométrica'],
    forbiddenElements: ['comida ou fotos rústicas', 'clichês de robô futurista genérico'],
    defaultServicesTitle: 'Recursos, Módulos & Implantação',
    defaultServices: [
      { title: 'Automação de Fluxos', description: 'Elimine tarefas repetitivas com processos claros, rápidos e rastreáveis.' },
      { title: 'Painel de Indicadores em Tempo Real', description: 'Acompanhe métricas essenciais e tome decisões com dados confiáveis.' },
      { title: 'Onboarding & Suporte Especializado', description: 'Time dedicado para configurar integrações e treinar sua equipe.' },
    ],
    defaultBenefits: [
      { title: 'Mais produtividade desde a semana 1', description: 'Interface intuitiva que reduz curva de aprendizado da equipe.' },
      { title: 'Integrações flexíveis', description: 'Conecte ferramentas já usadas na sua operação sem retrabalho.' },
      { title: 'Segurança e governança', description: 'Controle de acessos, backups e transparência operacional.' },
    ],
    defaultDifferentials: [
      { title: 'Arquitetura escalável', description: 'Acompanha o crescimento da operação sem travamentos.' },
      { title: 'Suporte humano rápido', description: 'Especialistas prontos para resolver dúvidas sem burocracia.' },
      { title: 'ROI mensurável', description: 'Relatórios claros para validar ganhos de tempo e receita.' },
    ],
    defaultFaqs: [
      { question: 'Quanto tempo leva para implantar?', answer: 'A configuração inicial ocorre em poucos dias com acompanhamento do nosso time.' },
      { question: 'Posso testar antes de contratar?', answer: 'Sim! Agende uma demonstração guiada para conhecer o fluxo aplicado ao seu negócio.' },
      { question: 'Vocês oferecem suporte após a contratação?', answer: 'Sim, todos os planos contam com suporte dedicado e atualizações contínuas.' },
    ],
    siteStructure: ['Hero tech com demonstração', 'Problema e solução', 'Recursos em Bento Grid', 'Diferenciais técnicos', 'Telas e casos', 'Depoimentos', 'FAQ', 'Agendar demo'],
    socialCampaignThemes: ['Como economizar horas por semana', 'Tour pelos recursos principais', 'Antes vs depois da automação', 'Agende sua demonstração'],
    socialToneDefault: 'tecnico',
    curatedPhotoUrl: '/brand-references/logo-hero-dark.jpg',
    curatedPhotoAlt: 'Referência visual moderna para tecnologia e SaaS',
    curatedPhotoLicense: 'Acervo próprio CLauthor',
  },
};

// Expanded profiles share visual foundations but never inherit unrelated services,
 // photography, factual claims or promises from another segment.
function makeExpandedProfile(
  id: BrandingSegmentId, label: string, motifs: string, offerings: string,
  aliases: string | undefined, base: BrandingSegmentProfile,
): BrandingSegmentProfile {
  const subjects = motifs.split(', ');
  const items = offerings.split(', ');
  const service = (title: string) => ({ title, description: `Conheça as opções de ${title.toLowerCase()} e consulte a equipe para detalhes.` });
  return {
    id, label, keywords: [label, id.replace(/-/g, ' '), ...(aliases?.split(', ') ?? [])],
    recommendedTheme: base.recommendedTheme,
    palette: base.palette, typography: base.typography,
    heroEyebrow: label, heroCta: 'Entrar em contato', secondaryCta: 'Conhecer opções',
    trustChips: ['Conheça nosso trabalho', 'Informações sobre serviços', 'Contato direto'],
    iconSvg: SVG_SPARK,
    visualMotifs: subjects,
    forbiddenElements: ['marcas de terceiros', 'imagens de segmentos não relacionados', 'promessas ou selos não comprovados'],
    defaultServicesTitle: `Conheça: ${label}`,
    defaultServices: items.map(service),
    defaultBenefits: [
      { title: 'Informações claras', description: 'Consulte os detalhes de cada opção antes de decidir.' },
      { title: 'Sua necessidade', description: 'Converse com a equipe sobre o que procura.' },
    ],
    defaultDifferentials: [
      { title: 'Identidade própria', description: `Conheça a proposta e o trabalho em ${label.toLowerCase()}.` },
    ],
    defaultFaqs: [
      { question: 'Como conhecer as opções disponíveis?', answer: 'Entre em contato para consultar disponibilidade e detalhes.' },
      { question: 'Onde encontro valores e condições?', answer: 'Solicite informações pelo canal de atendimento.' },
    ],
    siteStructure: [`Apresentação de ${label}`, 'Sobre a marca', ...items, 'Galeria', 'FAQ', 'Contato'],
    socialCampaignThemes: [`${label}: apresentação da marca`, `Conheça ${items[0].toLowerCase()}`, `Destaque: ${subjects[0]}`, 'Bastidores e contato'],
    socialToneDefault: base.socialToneDefault,
    curatedPhotoAlt: `Direção visual para ${label}`,
    curatedPhotoLicense: 'Sem imagem de referência cadastrada',
  };
}
// Distinct starting directions for specialized cuisines; never inherit unrelated stock photos.
const CUISINE_PALETTES: Partial<Record<BrandingSegmentId, BrandingSegmentProfile['palette']>> = {
  'restaurante-arabe': { primary: '#343D2E', secondary: '#F3EADB', accent: '#AB613C', surfaceTint: '#FAF6EF' },
  'restaurante-italiano': { primary: '#303C2D', secondary: '#F7EDE1', accent: '#AD4337', surfaceTint: '#FFFAF5' },
  'restaurante-brasileiro': { primary: '#213E32', secondary: '#F6E9CF', accent: '#C98735', surfaceTint: '#FFF8EB' },
  'restaurante-mexicano': { primary: '#352537', secondary: '#F9E9CF', accent: '#D76A3A', surfaceTint: '#FFF7EF' },
  'restaurante-vegetal': { primary: '#254538', secondary: '#F1EEDF', accent: '#A38D42', surfaceTint: '#F8F9EE' },
  'restaurante-indiano': { primary: '#452D32', secondary: '#F8E9D7', accent: '#C78B3A', surfaceTint: '#FFF7ED' },
  'restaurante-tailandes': { primary: '#263E3C', secondary: '#F5E9D5', accent: '#BB563A', surfaceTint: '#FFF9ED' },
};

export const BRANDING_SEGMENT_PROFILES = { ...LEGACY_SEGMENT_PROFILES } as Record<BrandingSegmentId, BrandingSegmentProfile>;
for (const { entry: [rawId, label, motifs, offerings, aliases], base } of BRANDING_CATALOG_ENTRIES) {
  const id = rawId as BrandingSegmentId;
  const existing = BRANDING_SEGMENT_PROFILES[id];
  if (existing) {
    BRANDING_SEGMENT_PROFILES[id] = {
      ...existing,
      keywords: [...new Set([...existing.keywords, label, ...(aliases?.split(', ') ?? [])])],
    };
  } else {
    const profile = makeExpandedProfile(id, label, motifs, offerings, aliases, LEGACY_SEGMENT_PROFILES[base]);
    const cuisinePalette = CUISINE_PALETTES[id];
    BRANDING_SEGMENT_PROFILES[id] = cuisinePalette ? {
      ...profile, palette: cuisinePalette, iconSvg: SVG_UTENSILS, heroCta: 'Conhecer o cardápio',
      secondaryCta: 'Falar com a equipe', forbiddenElements: [...profile.forbiddenElements, 'pratos de culinárias diferentes sem autorização', 'caricaturas ou clichês culturais'],
      socialCampaignThemes: [`${label}: identidade e história`, `Direção gastronômica: ${profile.visualMotifs[0]}`, 'Bastidores e ingredientes realmente utilizados', 'Experiência e informações confirmadas'],
    } : profile;
  }
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Exact labels and identifiers take precedence over general keyword matches. */
export function findExactBrandingSegment(raw: string): BrandingSegmentId | null {
  const normalized = normalizeText(raw).trim();
  return BRANDING_SEGMENT_IDS.find(id => normalized === id || normalized === normalizeText(BRANDING_SEGMENT_PROFILES[id].label))
    ?? (BRANDING_CATALOG_ENTRIES.find(({ entry }) => normalizeText(entry[1]) === normalized)?.entry[0] as BrandingSegmentId | undefined)
    ?? null;
}

function rankBrandingSegments(raw: string) {
  const hay = ' ' + normalizeText(raw).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  return BRANDING_SEGMENT_IDS.map(id => {
    const profile = BRANDING_SEGMENT_PROFILES[id];
    const terms = [...new Set([id, ...profile.keywords].map(term => normalizeText(term).replace(/[^a-z0-9]+/g, ' ').trim()))];
    // Specific multiword segments outrank their broader categories.
    const score = Math.max(0, ...terms.filter(term => term && (hay.includes(' ' + term + ' ') || (term.endsWith('s') && hay.includes(' ' + term.slice(0, -1) + ' ')))).map(term => term.length + 10 * (term.split(' ').length - 1)));
    return { id, score };
  }).sort((a, b) => b.score - a.score);
}

/** Resolves the canonical segment profile from free-form segment/category/description text. */
export function resolveBrandingSegmentProfile(rawSegment?: string | null): BrandingSegmentProfile {
  if (!rawSegment?.trim()) return BRANDING_SEGMENT_PROFILES.cafeteria;
  const id = detectSegmentFromFilenameOrText(rawSegment);
  return BRANDING_SEGMENT_PROFILES[id ?? 'tech'];
}

export function detectSegmentFromFilenameOrText(text: string): BrandingSegmentId | null {
  const exact = findExactBrandingSegment(text);
  if (exact) return exact;
  const ranked = rankBrandingSegments(text);
  return ranked[0]?.score > 0 && ranked[0].score !== ranked[1]?.score ? ranked[0].id : null;
}

/* ───────────── 10-Reference Visual Upload & Summary Engine ───────────── */

export type ProjectVisualReference = {
  id: string;
  name: string;
  segment: BrandingSegmentId;
  format: 'feed' | 'story' | 'reels' | 'carrossel' | 'logo' | 'site' | 'geral';
  dataUrl?: string;
  imageUrl?: string;
  dominantColors?: string[];
  composition?: string;
  style?: string;
  lighting?: string;
  typographyStyle?: string;
  visualElements?: string[];
  notes?: string;
  uploadedAt: string;
};

export type VisualReferenceBatchValidation = {
  count: number;
  maxAllowed: number;
  exceedsLimit: boolean;
  targetSegment: BrandingSegmentId;
  distinctSegments: BrandingSegmentId[];
  mismatchedReferences: ProjectVisualReference[];
  hasSegmentMismatch: boolean;
  requiresUserConfirmation: boolean;
  warningMessage: string | null;
};

export function validateVisualReferencesBatch(
  references: ProjectVisualReference[],
  targetSegmentRaw?: string,
  confirmedMixedSegments = false,
): VisualReferenceBatchValidation {
  const targetSegment = resolveBrandingSegmentProfile(targetSegmentRaw).id;
  const distinctSegments = Array.from(new Set(references.map((r) => r.segment)));
  const mismatchedReferences = references.filter((r) => r.segment !== targetSegment);
  const hasSegmentMismatch = mismatchedReferences.length > 0 || distinctSegments.length > 1;
  const requiresUserConfirmation = hasSegmentMismatch && !confirmedMixedSegments;

  let warningMessage: string | null = null;
  if (references.length > MAX_VISUAL_REFERENCES) {
    warningMessage = `Você pode enviar no máximo ${MAX_VISUAL_REFERENCES} imagens de referência por projeto.`;
  } else if (requiresUserConfirmation) {
    const targetLabel = BRANDING_SEGMENT_PROFILES[targetSegment].label;
    const otherLabels = Array.from(
      new Set(mismatchedReferences.map((r) => BRANDING_SEGMENT_PROFILES[r.segment].label)),
    ).join(', ');
    warningMessage = `Detectamos ${mismatchedReferences.length} referência(s) fora do segmento "${targetLabel}" (${otherLabels || 'segmentos mistos'}). Reclassifique o segmento ou confirme se deseja combiná-las.`;
  }

  return {
    count: references.length,
    maxAllowed: MAX_VISUAL_REFERENCES,
    exceedsLimit: references.length > MAX_VISUAL_REFERENCES,
    targetSegment,
    distinctSegments,
    mismatchedReferences,
    hasSegmentMismatch,
    requiresUserConfirmation,
    warningMessage,
  };
}

export type ConsolidatedReferenceVisualSummary = {
  segment: BrandingSegmentId;
  segmentLabel: string;
  activeCount: number;
  excludedMismatchCount: number;
  colors: string[];
  composition: string;
  style: string;
  lighting: string;
  typography: string;
  visualElements: string[];
  antiCopyRule: string;
  promptSummary: string;
};

export function buildConsolidatedReferenceSummary(
  references: ProjectVisualReference[],
  targetSegmentRaw?: string,
  opts: { allowMixedSegments?: boolean } = {},
): ConsolidatedReferenceVisualSummary {
  const profile = resolveBrandingSegmentProfile(targetSegmentRaw);
  const capped = references.slice(0, MAX_VISUAL_REFERENCES);
  const active = opts.allowMixedSegments
    ? capped
    : capped.filter((r) => r.segment === profile.id);
  const excludedMismatchCount = capped.length - active.length;

  const colors = Array.from(
    new Set([
      ...active.flatMap((r) => r.dominantColors ?? []),
      profile.palette.primary,
      profile.palette.secondary,
      profile.palette.accent,
    ]),
  ).slice(0, 6);

  const compositions = Array.from(
    new Set(active.map((r) => r.composition?.trim()).filter(Boolean) as string[]),
  );
  const styles = Array.from(
    new Set(active.map((r) => r.style?.trim()).filter(Boolean) as string[]),
  );
  const lightings = Array.from(
    new Set(active.map((r) => r.lighting?.trim()).filter(Boolean) as string[]),
  );
  const typos = Array.from(
    new Set(active.map((r) => r.typographyStyle?.trim()).filter(Boolean) as string[]),
  );
  const visualElements = Array.from(
    new Set([
      ...active.flatMap((r) => r.visualElements ?? []),
      ...profile.visualMotifs,
    ]),
  ).slice(0, 8);

  const composition =
    compositions.join('; ') ||
    'Hierarquia limpa com assunto principal em foco, respiro visual e enquadramento equilibrado';
  const style =
    styles.join('; ') ||
    `Direção visual autêntica para ${profile.label}, coerente e sem clichês genéricos`;
  const lighting =
    lightings.join('; ') ||
    'Iluminação direcional natural e consistente em toda a série, com contraste equilibrado';
  const typography =
    typos.join('; ') ||
    `Títulos em ${profile.typography.headings} combinados com corpo legível em ${profile.typography.body}`;

  const antiCopyRule =
    'REGRA OBRIGATÓRIA DE ORIGINALIDADE: use as referências exclusivamente como orientação de paleta, iluminação, composição, tipografia e postura visual. NUNCA copie literalmente textos, logotipos, marcas registradas ou layouts protegidos das imagens enviadas.';

  const promptSummary = [
    `SEGMENTO PRINCIPAL: ${profile.label} (${active.length} referência(s) alinhadas${excludedMismatchCount > 0 ? `; ${excludedMismatchCount} de outro segmento ignoradas sem confirmação` : ''}).`,
    `PALETA DOMINANTE: ${colors.join(', ')}.`,
    `COMPOSIÇÃO: ${composition}.`,
    `ESTILO VISUAL: ${style}.`,
    `ILUMINAÇÃO: ${lighting}.`,
    `TIPOGRAFIA: ${typography}.`,
    `ELEMENTOS VISUAIS DO SEGMENTO: ${visualElements.join(', ')}.`,
    `EVITAR RIGOROSAMENTE: ${profile.forbiddenElements.join(', ')}.`,
    antiCopyRule,
  ].join('\n');

  return {
    segment: profile.id,
    segmentLabel: profile.label,
    activeCount: active.length,
    excludedMismatchCount,
    colors,
    composition,
    style,
    lighting,
    typography,
    visualElements,
    antiCopyRule,
    promptSummary,
  };
}

/* ───────────── Curated Licensed Reference Repository ───────────── */

export type ReferenceFormat = 'feed' | 'story' | 'reels' | 'carrossel' | 'logo' | 'site';

export type CuratedReferenceEntry = {
  id: string;
  name: string;
  segment: BrandingSegmentId;
  format: ReferenceFormat;
  campaign: string;
  style: string;
  theme: string;
  source: string;
  url: string;
  license: string;
  usageAuthorization: string;
  observation: string;
};

/**
 * Curated reference repository using ONLY verified local project assets (zero invented URLs).
 * Includes the 7 segment reference images uploaded by the workspace owner + existing CLauthor brand references.
 */
export const CURATED_REFERENCE_REPOSITORY: CuratedReferenceEntry[] = [
  {
    id: 'ref-cafe-01',
    name: 'Cafeteria Artesanal · Grãos, Xícara e Tons Quentes',
    segment: 'cafeteria',
    format: 'feed',
    campaign: 'Lançamento & Cardápio',
    style: 'Editorial quente e acolhedor',
    theme: 'Cafeteria especial',
    source: 'Acervo próprio CLauthor (arquivo enviado pelo usuário)',
    url: '/brand-references/segments/01-cafe.png',
    license: 'Próprio / Uso comercial liberado no projeto',
    usageAuthorization: 'Autorizado pelo proprietário do workspace',
    observation: 'Referência de paleta café/caramelo, iluminação natural quente e composição de mesa.',
  },
  {
    id: 'ref-padaria-02',
    name: 'Padaria Artesanal · Fornada Dourada e Fermentação',
    segment: 'padaria',
    format: 'feed',
    campaign: 'Fornada do Dia',
    style: 'Artesanal rústico contemporâneo',
    theme: 'Panificação e confeitaria',
    source: 'Acervo próprio CLauthor (arquivo enviado pelo usuário)',
    url: '/brand-references/segments/02-padaria.png',
    license: 'Próprio / Uso comercial liberado no projeto',
    usageAuthorization: 'Autorizado pelo proprietário do workspace',
    observation: 'Tons dourados, textura de crosta e composição gastronômica quente.',
  },
  {
    id: 'ref-sushi-04',
    name: 'Culinária Japonesa · Combinado & Apresentação Dark',
    segment: 'sushi',
    format: 'carrossel',
    campaign: 'Jantar Especial & Delivery',
    style: 'Minimalista dark gastronômico',
    theme: 'Sushi e restaurante japonês',
    source: 'Acervo próprio CLauthor (arquivo enviado pelo usuário)',
    url: '/brand-references/segments/04-sushi.png',
    license: 'Próprio / Uso comercial liberado no projeto',
    usageAuthorization: 'Autorizado pelo proprietário do workspace',
    observation: 'Fundo escuro elegante, louça minimalista e foco nos cortes frescos.',
  },
  {
    id: 'ref-salao-07',
    name: 'Salão de Beleza · Editorial Hair Studio',
    segment: 'salao',
    format: 'story',
    campaign: 'Agenda Aberta & Transformação',
    style: 'Editorial luminoso',
    theme: 'Cabelo, cor e visagismo',
    source: 'Acervo próprio CLauthor (arquivo enviado pelo usuário)',
    url: '/brand-references/segments/07-salao.png',
    license: 'Próprio / Uso comercial liberado no projeto',
    usageAuthorization: 'Autorizado pelo proprietário do workspace',
    observation: 'Luz suave de beleza, composição limpa e tipografia elegante.',
  },
  {
    id: 'ref-maquiagem-08',
    name: 'Maquiagem Profissional · Beauty Editorial',
    segment: 'maquiagem',
    format: 'reels',
    campaign: 'Produção Social & Noivas',
    style: 'Beauty sofisticado',
    theme: 'Maquiagem e cosméticos',
    source: 'Acervo próprio CLauthor (arquivo enviado pelo usuário)',
    url: '/brand-references/segments/08-maquiagem.png',
    license: 'Próprio / Uso comercial liberado no projeto',
    usageAuthorization: 'Autorizado pelo proprietário do workspace',
    observation: 'Iluminação beauty de alto acabamento e paleta cosmética refinada.',
  },
  {
    id: 'ref-barbearia-09',
    name: 'Barbearia Club · Navalha, Cadeira e Grooming',
    segment: 'barbearia',
    format: 'feed',
    campaign: 'Combo Corte + Barba',
    style: 'Masculino clássico dark/cobre',
    theme: 'Barbearia e grooming',
    source: 'Acervo próprio CLauthor (arquivo enviado pelo usuário)',
    url: '/brand-references/segments/09-barbearia.png',
    license: 'Próprio / Uso comercial liberado no projeto',
    usageAuthorization: 'Autorizado pelo proprietário do workspace',
    observation: 'Estética de barbearia clássica com contraste dramático, cobre e madeira.',
  },
  {
    id: 'ref-spa-10',
    name: 'Spa & Bem-Estar · Relaxamento e Luz Natural',
    segment: 'spa',
    format: 'story',
    campaign: 'Day Spa & Vale-Presente',
    style: 'Orgânico clean zen',
    theme: 'Spa, clínica e bem-estar',
    source: 'Acervo próprio CLauthor (arquivo enviado pelo usuário)',
    url: '/brand-references/segments/10-spa.png',
    license: 'Próprio / Uso comercial liberado no projeto',
    usageAuthorization: 'Autorizado pelo proprietário do workspace',
    observation: 'Atmosfera serena, tons neutros e limpeza visual aplicável a spa e clínica.',
  },
  {
    id: 'ref-logo-clean',
    name: 'Logo Minimalista · Símbolo Geométrico Clean',
    segment: 'tech',
    format: 'logo',
    campaign: 'Identidade de Marca',
    style: 'Minimalista vetorial',
    theme: 'Logotipo limpo',
    source: 'Acervo interno CLauthor Studio',
    url: '/brand-references/logo-clean-mark.jpg',
    license: 'Próprio / Uso interno CLauthor',
    usageAuthorization: 'Liberado para direção de estilo na plataforma',
    observation: 'Referência de equilíbrio entre ícone e wordmark sem ruído.',
  },
  {
    id: 'ref-logo-dark',
    name: 'Logo Premium Dark · Contraste Alto Padrão',
    segment: 'imobiliaria',
    format: 'logo',
    campaign: 'Posicionamento Alto Padrão',
    style: 'Luxo escuro editorial',
    theme: 'Identidade premium',
    source: 'Acervo interno CLauthor Studio',
    url: '/brand-references/logo-hero-dark.jpg',
    license: 'Próprio / Uso interno CLauthor',
    usageAuthorization: 'Liberado para direção de estilo na plataforma',
    observation: 'Ideal para marcas de imobiliária, arquitetura, barbearia e tecnologia.',
  },
  {
    id: 'ref-facade-imob',
    name: 'Fachada Arquitetônica · Presença Física & Imobiliária',
    segment: 'imobiliaria',
    format: 'site',
    campaign: 'Vitrine Institucional',
    style: 'Arquitetônico contemporâneo',
    theme: 'Fachada e site institucional',
    source: 'Acervo interno CLauthor Studio',
    url: '/brand-references/facade-sign-3d.jpg',
    license: 'Próprio / Uso interno CLauthor',
    usageAuthorization: 'Liberado para direção de estilo na plataforma',
    observation: 'Referência de aplicação de marca em fachada e páginas institucionais.',
  },
  {
    id: 'ref-bottle-fit',
    name: 'Garrafa Térmica Fitness · Energia e Performance',
    segment: 'academia',
    format: 'feed',
    campaign: 'Matrícula & Performance',
    style: 'Esportivo alto contraste',
    theme: 'Academia e produto fitness',
    source: 'Acervo interno CLauthor Studio',
    url: '/brand-references/bottle-thermal-3d.jpg',
    license: 'Próprio / Uso interno CLauthor',
    usageAuthorization: 'Liberado para direção de estilo na plataforma',
    observation: 'Direção limpa de produto e identidade para academias e marcas fitness.',
  },
  {
    id: 'ref-mug-cafe',
    name: 'Caneca Institucional · Aplicação Cafeteria & Escritório',
    segment: 'cafeteria',
    format: 'carrossel',
    campaign: 'Experiência de Marca',
    style: 'Editorial minimalista',
    theme: 'Mockup de café e papelaria',
    source: 'Acervo interno CLauthor Studio',
    url: '/brand-references/mug-3d.jpg',
    license: 'Próprio / Uso interno CLauthor',
    usageAuthorization: 'Liberado para direção de estilo na plataforma',
    observation: 'Complementa a paleta de cafeteria em peças de carrossel e loja.',
  },
];

export function filterCuratedReferences(filters: {
  segment?: BrandingSegmentId | 'all';
  format?: ReferenceFormat | 'all';
  query?: string;
}): CuratedReferenceEntry[] {
  const q = normalizeText(filters.query || '').trim();
  return CURATED_REFERENCE_REPOSITORY.filter((item) => {
    if (filters.segment && filters.segment !== 'all' && item.segment !== filters.segment) return false;
    if (filters.format && filters.format !== 'all' && item.format !== filters.format) return false;
    if (q) {
      const hay = normalizeText(
        `${item.name} ${item.segment} ${item.format} ${item.campaign} ${item.style} ${item.theme} ${item.observation}`,
      );
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function buildReferenceRepositoryReadme(entries: CuratedReferenceEntry[] = CURATED_REFERENCE_REPOSITORY): string {
  const lines = [
    '# Repositório de Referências Visuais — CLauthor Branding',
    '',
    'Todas as referências listadas abaixo pertencem ao acervo próprio da plataforma ou foram enviadas pelo proprietário do workspace com autorização de uso comercial. Nenhuma URL externa foi inventada.',
    '',
    '| Nome | Segmento | Formato | Campanha | Estilo | Fonte | URL | Licença | Autorização | Observação |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...entries.map(
      (e) =>
        `| ${e.name} | ${BRANDING_SEGMENT_PROFILES[e.segment].label} | ${e.format} | ${e.campaign} | ${e.style} | ${e.source} | ${e.url} | ${e.license} | ${e.usageAuthorization} | ${e.observation} |`,
    ),
    '',
  ];
  return lines.join('\n');
}
