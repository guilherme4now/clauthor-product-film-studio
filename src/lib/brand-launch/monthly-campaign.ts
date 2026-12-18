import type { BrandPostBriefItem, BrandPostsPlanInput, BrandPostPillar } from './brand-posts-15';
import { BRANDING_SEGMENT_PROFILES } from '@/lib/branding/segment-intelligence';
import { resolveStrictReferenceSegment } from '@/lib/branding/admin-branding-upload-rules';

export type BrandGrowthService = 'influencer' | 'creatives';
export function getBrandGrowthServices(category: string): BrandGrowthService[] {
  const segment = resolveStrictReferenceSegment(category);
  return segment && ['tech', 'clinica', 'imobiliaria'].includes(segment)
    ? ['creatives', 'influencer'] : ['influencer', 'creatives'];
}

const MONTH_FOCUS = [
  'novos começos', 'conexões e experiências', 'escolhas conscientes', 'detalhes que fazem diferença',
  'relações e cuidado', 'momentos especiais', 'descobertas', 'rotina e praticidade',
  'novas perspectivas', 'criatividade e renovação', 'escolhas de fim de ano', 'celebrações e próximos passos',
];
const ANGLES: Array<{ title: string; pillar: BrandPostPillar; action: string }> = [
  { title: 'Tema do mês', pillar: 'Desejo', action: 'Conheça nossa proposta' },
  { title: 'Produto ou serviço em foco', pillar: 'Benefício', action: 'Explore as opções disponíveis' },
  { title: 'Como escolher', pillar: 'Educativo', action: 'Salve para consultar depois' },
  { title: 'Por trás da ideia', pillar: 'Bastidores', action: 'Conheça nossa maneira de trabalhar' },
  { title: 'Pergunta frequente', pillar: 'Educativo', action: 'Envie sua dúvida' },
  { title: 'Detalhes em destaque', pillar: 'Desejo', action: 'Descubra mais detalhes' },
  { title: 'Conversa com o público', pillar: 'Autoridade', action: 'Conte o que você procura' },
  { title: 'Inspiração para a rotina', pillar: 'Benefício', action: 'Guarde esta inspiração' },
  { title: 'Escolhas e possibilidades', pillar: 'Educativo', action: 'Compare suas opções' },
  { title: 'Identidade em ação', pillar: 'Bastidores', action: 'Conheça nossa identidade' },
  { title: 'Momento de descoberta', pillar: 'Desejo', action: 'Veja o que combina com você' },
  { title: 'Guia de possibilidades', pillar: 'Educativo', action: 'Compartilhe com quem precisa' },
  { title: 'Convite para conhecer', pillar: 'Oferta', action: 'Consulte condições e disponibilidade' },
  { title: 'Sua opinião importa', pillar: 'Autoridade', action: 'Conte sua preferência' },
  { title: 'Próximo passo', pillar: 'Oferta', action: 'Fale com nossa equipe' },
];
const tag = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0,60);
export function currentBrandCampaignMonth(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).formatToParts(date);
  return parts.find(p => p.type === 'year')!.value + '-' + parts.find(p => p.type === 'month')!.value;
}
export function buildMonthlyBrandCampaign(input: BrandPostsPlanInput, month: string): BrandPostBriefItem[] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Mês de campanha inválido.');
  const brand = input.brandName.trim() || 'Sua marca';
  const category = input.category.trim() || 'Negócios';
  const segment = resolveStrictReferenceSegment(category);
  const themes = segment ? BRANDING_SEGMENT_PROFILES[segment].socialCampaignThemes : [category, 'identidade e diferenciação', 'experiência e atendimento', 'ideias e inspiração'];
  const number = Number(month.slice(5));
  const focus = MONTH_FOCUS[number - 1];
  return ANGLES.map((angle, idx) => {
    const theme = themes[(idx + number - 1 + Number(month.slice(0,4))) % themes.length] || category;
    return {
      index: idx + 1, id: 'monthly-' + month + '-' + (idx + 1),
      title: angle.title,
      pillar: angle.pillar,
      headline: (angle.title + ' · ' + theme).slice(0,200),
      visualDirection: ('Editorial commercial photography for ' + brand + ' in ' + category + '. Theme: ' + theme + '. Angle: ' + angle.title + '. Monthly mood: ' + focus + '. Preserve established brand identity and colors. Never invent a product, price, review, claim or promotion.').slice(0,600),
      caption: (brand + ' | ' + angle.title + ': ' + theme + '. ' + angle.action + '. ').slice(0,1000),
      hashtags: '#' + (tag(brand) || 'marca') + ' #' + (tag(category) || 'negocios'),
    };
  });
}
