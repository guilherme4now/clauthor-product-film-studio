import type { BasicHostingBinding } from '@/lib/billing/site-hosting-offer';
import type { ImportedSiteDomain, ImportedSitePublication } from '@/lib/templates/imported-site-publication';
/**
 * Block-based Agency Website Builder for Brand Launch (pure, no I/O).
 * Generates structured, editable sections from BrandDNA + VisualIdentity + Mockups
 * with 6 agency-grade design templates (inspired by Tailark, Magic UI & Aceternity)
 * and strict text/URL sanitization.
 */
import type { BrandDNA } from './brand-dna';
import { getNativeSitePreset, nativeSitePresetPhotoUrl, type NativeSitePresetId } from './website-presets';
import { nativeWebsitePresetCss } from './website-preset-styles';
import type { BrandMockup } from './mockups';
import { contrastInk, escapeXml, type VisualIdentity } from './visual-identity';
import {
  resolveBrandingSegmentProfile,
  type BrandingSegmentId,
} from '@/lib/branding/segment-intelligence';

export const WEBSITE_THEMES = [
  'burger_grill',
  'pet_care',
  'barber_club',
  'editorial',
  'dark_luxury',
  'tech_bento',
  'clinic_clean',
  'artisan_warm',
  'modern_bold',
] as const;
export type WebsiteTheme = (typeof WEBSITE_THEMES)[number];

export const WEBSITE_THEME_LABELS: Record<WebsiteTheme, string> = {
  burger_grill: 'Hamburgueria & Grill',
  pet_care: 'Clínica Pet & Petshop',
  barber_club: 'Barbearia Club',
  editorial: 'Editorial Moda',
  dark_luxury: 'Luxo Escuro',
  tech_bento: 'Tech Bento',
  clinic_clean: 'Saúde Clean',
  artisan_warm: 'Artesanal',
  modern_bold: 'Alta Conversão',
};

export const WEBSITE_THEME_DESCRIPTIONS: Record<WebsiteTheme, string> = {
  burger_grill: 'Fundo black carvão, ícones de burger & brasa, fotos na grelha e foco em pedidos',
  pet_care: 'Design pet acolhedor com ícones de patinha, visual veterinário moderno e agendamento',
  barber_club: 'Estética masculina dark com acabamento cobre/ouro, ícones de barbearia e agenda',
  editorial: 'Estética revista/Vogue com tipografia refinada e respiro editorial',
  dark_luxury: 'Fundo obsidian, brilhos sutis e acabamento de alto padrão',
  tech_bento: 'Grid Bento estilo Linear/Magic UI com glow e marquee animado',
  clinic_clean: 'Visual limpo de alta confiança com foco em agendamento e WhatsApp',
  artisan_warm: 'Tons orgânicos quentes, storytelling e vitrine acolhedora',
  modern_bold: 'Alto contraste, blocos Bento e foco total em conversão',
};

export type WebsiteBlockKind =
  | 'hero'
  | 'about'
  | 'benefits'
  | 'products'
  | 'differentials'
  | 'gallery'
  | 'testimonials'
  | 'faq'
  | 'contact'
  | 'footer'
  | 'custom';

export type WebsiteItem = { title: string; description: string };
export type WebsiteFaqItem = { question: string; answer: string };

export type WebsiteBlock = {
  id: string;
  kind: WebsiteBlockKind;
  label: string;
  enabled: boolean;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaHref?: string;
  body?: string;
  items?: WebsiteItem[];
  faqs?: WebsiteFaqItem[];
  whatsappNumber?: string;
  contactEmail?: string;
  design?: import('@/lib/templates/custom-site-block').FreeSiteDesign;
};

export type WebsiteGenerationExtras = {
  segment?: string;
  location?: string;
  services?: string[];
  referenceSummary?: string;
  desiredStructure?: string[];
  availableImages?: string[];
  projectMemoryContext?: string;
};

export type WebsiteProject = {
  brandName: string;
  segment?: BrandingSegmentId;
  segmentLabel?: string;
  specialty?: string;
  location?: string;
  theme: WebsiteTheme;
  layoutPreset?: NativeSitePresetId;
  importedSite?: ImportedSitePublication;
  /** Native hosting entitlement is assigned only by the server at publication. */
  domainProof?: ImportedSiteDomain;
  nativeHosting?: {kind:'basic'; binding:BasicHostingBinding}|{kind:'crm'};
  /** Live revision is frozen while an owner edits the native draft. */
  publishedRevision?: Omit<WebsiteProject,'publishedRevision'>;
  subdomain: string;
  customDomain: string;
  published: boolean;
  conciergeEnabled?: boolean;
  publishedAt: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headingsFont: string;
  bodyFont: string;
  googleFontsUrl: string;
  heroImageUrl?: string;
  officialLogoDataUrl?: string;
  heroImageAlt?: string;
  heroImageCredit?: string;
  aboutImageUrl?: string;
  aboutImageAlt?: string;
  blocks: WebsiteBlock[];
  updatedAt: string;
  version: number;
};

/** Legacy published records remain readable; native edits keep the old revision online. */
export function getLiveWebsite(site:WebsiteProject|null|undefined):WebsiteProject|null {
  if(!site?.published)return null;
  return site.publishedRevision??site;
}
export function preserveLiveWebsite(current:WebsiteProject|null|undefined,draft:WebsiteProject):WebsiteProject {
  const live=getLiveWebsite(current);
  if(!live||current?.importedSite)return draft;
  const {publishedRevision: _nested,...revision}=live;
  return {...draft,published:true,publishedAt:live.publishedAt,publishedRevision:structuredClone(revision)};
}

/** Strips HTML tags and control chars so user/AI text never injects markup into the site. */
export function sanitizeSiteText(value: string, maxLen = 600): string {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSubdomain(raw: string): string {
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 40);
  return clean.length >= 3 ? clean : `${clean || 'marca'}-site`;
}

/** The only implemented public route is /site/:slug. A requested custom domain
 * is metadata, not proof of DNS ownership, host routing or a TLS certificate. */
export function publishedSiteUrl(subdomain: string, _customDomain?: string): string {
  const slug = /^[a-z0-9-]+$/.test(subdomain) ? subdomain : sanitizeSubdomain(subdomain);
  return `https://clauthor.com/site/${slug}`;
}

/** Automatically picks the best niche/agency theme based on BrandDNA category and vibe. */
export function pickRecommendedTheme(dna: BrandDNA): WebsiteTheme {
  const haystack = `${dna.name} ${dna.segment ?? ''} ${dna.category} ${dna.description} ${dna.positioning} ${dna.archetype} ${dna.visualDirection}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (/\b(hamburguer|hamburgueria|burger|burguer|smash|churrascaria|churrasco|steakhouse|grill|grelha|brasa|lanchonete|pizzaria)\b/.test(haystack)) {
    return 'burger_grill';
  }
  if (/\b(pet|petshop|pet shop|veterinar|veterinaria|clinica pet|cao|caes|cachorro|gato|banho e tosa|animais)\b/.test(haystack)) {
    return 'pet_care';
  }
  if (/\b(barbearia|barber|barbeiro|grooming|navalha|bigode)\b/.test(haystack)) {
    return 'barber_club';
  }
  if (/\b(clinica|saude|medic|odonto|estetica|psico|fisio|bem-estar|wellness|derm|nutri|terapia|spa)\b/.test(haystack)) {
    return 'clinic_clean';
  }
  if (/\b(saas|software|app|tech|ia|inteligencia artificial|startup|fintech|dev|plataforma|automacao|dados)\b/.test(haystack)) {
    return 'tech_bento';
  }
  if (/\b(cafe|cafeteria|restaurante|gastronomia|padaria|confeitaria|chocolate|vinho|artesanal|cerveja|bistro|food|culinaria)\b/.test(haystack)) {
    return 'artisan_warm';
  }
  if (/\b(luxo|joia|relogio|alta costura|premium|exclusive|boutique|arquitetura|imobiliaria|imoveis|perfume|sushi)\b/.test(haystack)) {
    return 'dark_luxury';
  }
  if (/\b(academia|musculacao|crossfit|treino|gym)\b/.test(haystack)) {
    return 'modern_bold';
  }
  if (/\b(moda|roupa|fitness|beleza|cosmetico|skincare|acessorio|fashion|editorial|studio|salao|maquiagem)\b/.test(haystack)) {
    return 'editorial';
  }
  return 'modern_bold';
}

export function generateWebsiteFromBrand(
  dna: BrandDNA,
  identity: VisualIdentity,
  mockups: BrandMockup[],
  opts: {
    theme?: WebsiteTheme;
    layoutPreset?: NativeSitePresetId;
    prevVersion?: number;
    subdomain?: string;
    customDomain?: string;
    extras?: WebsiteGenerationExtras;
  } = {},
): WebsiteProject {
  const segmentProfile = resolveBrandingSegmentProfile(
    opts.extras?.segment || dna.segment || dna.category || dna.description,
  );
  const primary = identity.primaryPalette[0]?.hex ?? segmentProfile.palette.primary;
  const secondary = identity.primaryPalette[1]?.hex ?? segmentProfile.palette.secondary;
  const accent = identity.primaryPalette[2]?.hex ?? segmentProfile.palette.accent;
  const subdomain = sanitizeSubdomain(opts.subdomain || dna.name);
  const name = sanitizeSiteText(dna.name, 60);
  const location = opts.extras?.location ? sanitizeSiteText(opts.extras.location, 100) : '';
  const slogan = sanitizeSiteText(dna.slogan || dna.positioning || `${name} — ${segmentProfile.label}`, 140);
  const valueProp = sanitizeSiteText(
    dna.valueProposition || dna.description || `${segmentProfile.heroEyebrow} sob medida para ${dna.audience || 'você'}.`,
    320,
  );

  const customServiceItems: WebsiteItem[] =
    opts.extras?.services && opts.extras.services.length > 0
      ? opts.extras.services.slice(0, 4).map((svc, idx) => ({
          title: sanitizeSiteText(svc, 70),
          description: sanitizeSiteText(
            segmentProfile.defaultServices[idx]?.description ||
              `Atendimento especializado em ${svc} para o segmento de ${segmentProfile.label}.`,
            180,
          ),
        }))
      : dna.specialty
        ? [{ title: sanitizeSiteText(dna.specialty, 70), description: 'Consulte as opções disponíveis e fale com a equipe para mais detalhes.' }]
        : segmentProfile.defaultServices;

  const curatedHero =
    opts.extras?.availableImages?.[0] ||
    (!dna.specialty ? segmentProfile.curatedPhotoUrl : undefined) ||
    undefined;

  const blocks: WebsiteBlock[] = [
    {
      id: 'hero',
      kind: 'hero',
      label: 'Hero (Topo)',
      enabled: true,
      eyebrow: sanitizeSiteText(dna.specialty || segmentProfile.heroEyebrow || dna.category, 60),
      title: slogan,
      subtitle: location ? `${valueProp} · ${location}` : valueProp,
      ctaLabel: segmentProfile.heroCta,
      ctaHref: '#contato',
    },
    {
      id: 'about',
      kind: 'about',
      label: 'Sobre a marca',
      enabled: true,
      eyebrow: `Sobre · ${segmentProfile.label}`,
      title: `A essência da ${name}`,
      body: sanitizeSiteText(
        dna.shortManifesto ||
          dna.description ||
          `A ${name} nasceu para elevar a experiência em ${segmentProfile.label}${location ? ` em ${location}` : ''}, unindo atendimento próximo e padrão consistente.`,
        700,
      ),
    },
    {
      id: 'benefits',
      kind: 'benefits',
      label: 'Benefícios',
      enabled: true,
      eyebrow: 'Experiência do cliente',
      title: `O que você encontra na ${name}`,
      items: (dna.specialty ? [
        { title: 'Conheça nossa proposta', description: `Informações sobre ${dna.specialty} e as opções disponíveis.` },
        { title: 'Esclareça suas dúvidas', description: 'Converse com a equipe sobre o que você procura.' },
      ] : segmentProfile.defaultBenefits).map((b) => ({
        title: sanitizeSiteText(b.title, 70),
        description: sanitizeSiteText(b.description, 190),
      })),
    },
    {
      id: 'products',
      kind: 'products',
      label: 'Produtos ou serviços',
      enabled: true,
      eyebrow: segmentProfile.label,
      title: segmentProfile.defaultServicesTitle,
      items: customServiceItems,
    },
    {
      id: 'differentials',
      kind: 'differentials',
      label: 'Diferenciais',
      enabled: true,
      eyebrow: 'Por que escolher',
      title: `Diferenciais da ${name}`,
      items: (dna.specialty ? (dna.differential ? [{ title: 'Nosso diferencial', description: dna.differential }] : [{ title: 'Nossa especialidade', description: dna.specialty }]) : segmentProfile.defaultDifferentials).map((d) => ({
        title: sanitizeSiteText(d.title, 70),
        description: sanitizeSiteText(d.description, 180),
      })),
    },
    {
      id: 'gallery',
      kind: 'gallery',
      label: 'Galeria',
      enabled: mockups.length > 0,
      eyebrow: 'Identidade em uso',
      title: `O universo visual de ${name}`,
      subtitle: `Aplicações reais de ${segmentProfile.label}.`,
    },
    {
      id: 'testimonials',
      kind: 'testimonials',
      label: 'Depoimentos',
      enabled: false,
      eyebrow: 'Depoimentos',
      title: `Quem já escolheu a ${name}`,
      items: [], // Only real, user-supplied testimonials may be added.
    },
    {
      id: 'faq',
      kind: 'faq',
      label: 'Perguntas frequentes',
      enabled: true,
      eyebrow: 'Dúvidas',
      title: 'Perguntas frequentes',
      faqs: dna.specialty ? [
        { question: 'Como conhecer as opções disponíveis?', answer: 'Entre em contato para consultar informações atualizadas e disponibilidade.' },
        { question: 'Como obter valores ou condições?', answer: 'Solicite os detalhes pelo canal de atendimento da marca.' },
      ] : segmentProfile.defaultFaqs,
    },
    {
      id: 'contact',
      kind: 'contact',
      label: 'Contato e WhatsApp',
      enabled: true,
      eyebrow: location ? `Atendimento · ${location}` : 'Vamos conversar',
      title: `Fale com a ${name}`,
      subtitle: location
        ? `Atendemos em ${location}. Envie sua mensagem ou chame no WhatsApp.`
        : 'Deixe sua mensagem ou chame direto no WhatsApp.',
      ctaLabel: segmentProfile.heroCta,
      whatsappNumber: '',
      contactEmail: '', // Do not invent a customer's contact address.
    },
    {
      id: 'footer',
      kind: 'footer',
      label: 'Rodapé',
      enabled: true,
      title: name,
      subtitle: location ? `${slogan} · ${location}` : slogan,
    },
  ];

  return {
    brandName: name,
    segment: segmentProfile.id,
    segmentLabel: segmentProfile.label,
    ...(dna.specialty ? { specialty: dna.specialty } : {}),
    location: location || undefined,
    theme: getNativeSitePreset(opts.layoutPreset)?.theme ?? opts.theme ?? (dna.specialty ? segmentProfile.recommendedTheme : pickRecommendedTheme(dna)),
    layoutPreset: opts.layoutPreset,
    subdomain,
    customDomain: opts.customDomain?.trim() ?? '',
    published: false,
    publishedAt: null,
    primaryColor: primary,
    secondaryColor: secondary,
    accentColor: accent,
    headingsFont: identity.typography.headings || segmentProfile.typography.headings,
    bodyFont: identity.typography.body || segmentProfile.typography.body,
    googleFontsUrl: identity.typography.googleFontsUrl,
    heroImageUrl: curatedHero,
    heroImageAlt: `${name} — ${segmentProfile.curatedPhotoAlt}`,
    heroImageCredit: curatedHero?.startsWith('/brand-references/')
      ? `Curadoria ${segmentProfile.label} · CLauthor`
      : undefined,
    blocks,
    updatedAt: new Date().toISOString(),
    version: (opts.prevVersion ?? 0) + 1,
  };
}

function isSafeImageSrc(url?: string): boolean {
  if (!url) return false;
  return (
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('data:image/') ||
    url.startsWith('/brand-references/')
  );
}

type ThemeTokens = {
  isDark: boolean;
  bg: string;
  bgAlt: string;
  surface: string;
  ink: string;
  muted: string;
  border: string;
  heroLayout: 'split' | 'centered' | 'editorial';
  radius: string;
  gridTexture: boolean;
  nicheAccentFallback?: string;
  nicheBadgeLabel: string;
  nicheIconSvg: string;
  trustChips: [string, string, string];
  agentTitle: string;
  agentGreeting: (brand: string) => string;
  agentPrompts: [string, string, string];
};

const ICON_BURGER =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11h16a1 1 0 0 0 1-1 7 7 0 0 0-18 0 1 1 0 0 0 1 1Z"/><path d="M3 15h18"/><path d="M5 19h14a2 2 0 0 0 2-2v-1H3v1a2 2 0 0 0 2 2Z"/></svg>';
const ICON_PAW =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/></svg>';
const ICON_SCISSORS =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88"/><path d="M14.47 14.48 20 20"/><path d="M8.12 8.12 12 12"/></svg>';
const ICON_HEART =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
const ICON_SPARK =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>';
const ICON_FLAME =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>';

function resolveThemeTokens(theme: WebsiteTheme): ThemeTokens {
  switch (theme) {
    case 'burger_grill':
      return {
        isDark: true,
        bg: '#090807',
        bgAlt: '#14110E',
        surface: 'rgba(255,245,230,0.045)',
        ink: '#FFF8F0',
        muted: 'rgba(255,244,230,0.70)',
        border: 'rgba(245,158,11,0.18)',
        heroLayout: 'split',
        radius: '18px',
        gridTexture: true,
        nicheAccentFallback: '#F59E0B',
        nicheBadgeLabel: 'Na Brasa & Artesanal',
        nicheIconSvg: ICON_BURGER,
        trustChips: ['Blend artesanal na brasa', 'Ingredientes selecionados', 'Entrega quente e rápida'],
        agentTitle: 'Atendente IA · Pedidos',
        agentGreeting: (b) => `Fala! Sou o atendente IA da ${b}. Quer ver os burgers da casa, combos ou fazer seu pedido agora?`,
        agentPrompts: ['Ver destaques do cardápio', 'Horário e entrega', 'Quero fazer um pedido'],
      };
    case 'pet_care':
      return {
        isDark: false,
        bg: '#FFFDF9',
        bgAlt: '#F0F9F6',
        surface: '#FFFFFF',
        ink: '#132A26',
        muted: '#4A6660',
        border: 'rgba(13,148,136,0.14)',
        heroLayout: 'split',
        radius: '24px',
        gridTexture: false,
        nicheAccentFallback: '#0D9488',
        nicheBadgeLabel: 'Cuidado Pet Especializado',
        nicheIconSvg: ICON_PAW,
        trustChips: ['Equipe veterinária apaixonada', 'Ambiente 100% pet-friendly', 'Agendamento rápido no WhatsApp'],
        agentTitle: 'Assistente Pet IA',
        agentGreeting: (b) => `Olá! Sou o assistente IA da ${b}. Como posso cuidar do seu pet hoje?`,
        agentPrompts: ['Agendar consulta ou banho', 'Quais serviços vocês oferecem?', 'Falar com a clínica'],
      };
    case 'barber_club':
      return {
        isDark: true,
        bg: '#0B0A09',
        bgAlt: '#161411',
        surface: 'rgba(255,255,255,0.04)',
        ink: '#FAF6F0',
        muted: 'rgba(250,246,240,0.68)',
        border: 'rgba(217,119,6,0.20)',
        heroLayout: 'split',
        radius: '16px',
        gridTexture: true,
        nicheAccentFallback: '#D97706',
        nicheBadgeLabel: 'Barbearia & Grooming',
        nicheIconSvg: ICON_SCISSORS,
        trustChips: ['Corte & barba de precisão', 'Hora marcada sem espera', 'Experiência de clube'],
        agentTitle: 'Concierge Barbearia IA',
        agentGreeting: (b) => `E aí! Sou o assistente IA da ${b}. Quer agendar seu corte/barba ou conhecer nossos planos?`,
        agentPrompts: ['Agendar horário', 'Ver serviços de corte e barba', 'Endereço e funcionamento'],
      };
    case 'dark_luxury':
      return {
        isDark: true,
        bg: '#09090B',
        bgAlt: '#111116',
        surface: 'rgba(255,255,255,0.035)',
        ink: '#FAFAFA',
        muted: 'rgba(250,250,250,0.68)',
        border: 'rgba(255,255,255,0.10)',
        heroLayout: 'split',
        radius: '18px',
        gridTexture: false,
        nicheBadgeLabel: 'Exclusividade & Alto Padrão',
        nicheIconSvg: ICON_SPARK,
        trustChips: ['Identidade autoral', 'Atendimento exclusivo', 'Acabamento de alto padrão'],
        agentTitle: 'Concierge IA',
        agentGreeting: (b) => `Bem-vindo(a) à ${b}. Sou seu concierge IA — como posso auxiliar hoje?`,
        agentPrompts: ['Conhecer soluções exclusivas', 'Solicitar atendimento VIP', 'Tirar uma dúvida'],
      };
    case 'tech_bento':
      return {
        isDark: true,
        bg: '#070A12',
        bgAlt: '#0D1220',
        surface: 'rgba(255,255,255,0.04)',
        ink: '#F8FAFC',
        muted: 'rgba(226,232,240,0.70)',
        border: 'rgba(148,163,184,0.16)',
        heroLayout: 'centered',
        radius: '22px',
        gridTexture: true,
        nicheBadgeLabel: 'Tecnologia & Escala',
        nicheIconSvg: ICON_SPARK,
        trustChips: ['Arquitetura moderna', 'Suporte especializado', 'Resultados mensuráveis'],
        agentTitle: 'Especialista IA',
        agentGreeting: (b) => `Olá! Sou o agente IA da ${b}. Quer entender como nossa plataforma resolve seu desafio?`,
        agentPrompts: ['Como funciona na prática?', 'Ver recursos principais', 'Agendar demonstração'],
      };
    case 'clinic_clean':
      return {
        isDark: false,
        bg: '#FFFFFF',
        bgAlt: '#F3F7F9',
        surface: '#FFFFFF',
        ink: '#0F172A',
        muted: '#475569',
        border: 'rgba(15,23,42,0.09)',
        heroLayout: 'split',
        radius: '20px',
        gridTexture: false,
        nicheBadgeLabel: 'Saúde & Bem-Estar',
        nicheIconSvg: ICON_HEART,
        trustChips: ['Atendimento humanizado', 'Protocolos atualizados', 'Agendamento facilitado'],
        agentTitle: 'Recepção IA',
        agentGreeting: (b) => `Olá! Sou a assistente IA da ${b}. Posso ajudar com agendamentos ou informações sobre atendimentos.`,
        agentPrompts: ['Agendar avaliação', 'Especialidades e serviços', 'Horários e localização'],
      };
    case 'artisan_warm':
      return {
        isDark: false,
        bg: '#FBF6EE',
        bgAlt: '#F3EAE0',
        surface: '#FFFDF9',
        ink: '#1F1814',
        muted: '#625248',
        border: 'rgba(31,24,20,0.10)',
        heroLayout: 'editorial',
        radius: '24px',
        gridTexture: false,
        nicheBadgeLabel: 'Feito à Mão com Alma',
        nicheIconSvg: ICON_FLAME,
        trustChips: ['Produção artesanal', 'Ingredientes de origem', 'Experiência acolhedora'],
        agentTitle: 'Atendente IA',
        agentGreeting: (b) => `Olá! Sou o assistente IA da ${b}. Quer conhecer nossas criações artesanais ou fazer uma encomenda?`,
        agentPrompts: ['Ver destaques da casa', 'Encomendas e entregas', 'Falar com a equipe'],
      };
    case 'modern_bold':
      return {
        isDark: false,
        bg: '#FFFFFF',
        bgAlt: '#F6F6F9',
        surface: '#FFFFFF',
        ink: '#111115',
        muted: '#52525B',
        border: 'rgba(17,17,21,0.10)',
        heroLayout: 'centered',
        radius: '16px',
        gridTexture: true,
        nicheBadgeLabel: 'Alta Performance',
        nicheIconSvg: ICON_SPARK,
        trustChips: ['Identidade marcante', 'Atendimento ágil', 'Foco em resultado'],
        agentTitle: 'Assistente IA',
        agentGreeting: (b) => `Olá! Sou o assistente IA da ${b}. Como posso ajudar você hoje?`,
        agentPrompts: ['Conhecer ofertas', 'Solicitar orçamento', 'Falar no WhatsApp'],
      };
    case 'editorial':
    default:
      return {
        isDark: false,
        bg: '#FAF8F5',
        bgAlt: '#F2EEE7',
        surface: '#FFFFFF',
        ink: '#151412',
        muted: '#57534E',
        border: 'rgba(21,20,18,0.10)',
        heroLayout: 'editorial',
        radius: '14px',
        gridTexture: false,
        nicheBadgeLabel: 'Curadoria Editorial',
        nicheIconSvg: ICON_SPARK,
        trustChips: ['Identidade autoral', 'Curadoria exclusiva', 'Padrão editorial'],
        agentTitle: 'Consultor IA',
        agentGreeting: (b) => `Olá! Sou o consultor IA da ${b}. Posso ajudar você a encontrar a opção ideal.`,
        agentPrompts: ['Ver coleção em destaque', 'Recomendação personalizada', 'Falar com a marca'],
      };
  }
}

/** Exports a self-contained, agency-grade, XSS-safe HTML5 landing page ready to preview or host anywhere. */
export function exportWebsiteHtml(
  site: WebsiteProject,
  identity: VisualIdentity | null,
  mockups: BrandMockup[] = [],
  opts: { interactiveEdit?: boolean; selectedBlockId?: string; demoMode?: boolean; previewMode?: boolean; presetPhotoUrl?: string } = {},
): string {
  const preset = getNativeSitePreset(site.layoutPreset);
  const baseTokens = resolveThemeTokens(site.theme);
  const segProfile = site.segment ? resolveBrandingSegmentProfile(site.segment) : null;
  const tokens: ThemeTokens = segProfile
    ? {
        ...baseTokens,
        nicheBadgeLabel: segProfile.heroEyebrow,
        nicheIconSvg: segProfile.iconSvg,
        trustChips: segProfile.trustChips,
      }
    : baseTokens;
  const accent = site.accentColor || tokens.nicheAccentFallback || '#E5484D';
  const accentInk = contrastInk(accent);
  const enabled = site.blocks.filter((b) => b.enabled);
  const visitorActionsEnabled=site.published&&!opts.demoMode&&!opts.previewMode&&!opts.interactiveEdit;

  const showcaseMockups = [...mockups]
    .sort((a, b) => Number(Boolean(b.aiImageUrl)) - Number(Boolean(a.aiImageUrl)))
    .slice(0, 6);

  const fallbackMockupHero =
    mockups.find((m) => m.kind === 'storefront' && isSafeImageSrc(m.aiImageUrl))?.aiImageUrl ??
    mockups.find((m) => m.kind === 'packaging' && isSafeImageSrc(m.aiImageUrl))?.aiImageUrl ??
    mockups.find((m) => m.kind === 'instagram_post' && isSafeImageSrc(m.aiImageUrl))?.aiImageUrl ??
    showcaseMockups.find((m) => isSafeImageSrc(m.aiImageUrl))?.aiImageUrl ??
    (!site.specialty ? segProfile?.curatedPhotoUrl : undefined) ??
    '';
  // A native photo is only used for its own business segment. Real customer photos
  // and uploaded mockup assets keep priority over stock imagery.
  const usePresetPhoto = Boolean(preset && !site.heroImageUrl?.startsWith('data:image/') && (opts.demoMode || (!site.specialty && site.segment === preset.segment &&
    (!site.heroImageUrl || site.heroImageUrl.startsWith('/brand-references/')) &&
    !showcaseMockups.some(m => isSafeImageSrc(m.aiImageUrl)))));
  const presetPhoto = isSafeImageSrc(opts.presetPhotoUrl) ? opts.presetPhotoUrl! : preset ? nativeSitePresetPhotoUrl(preset) : '';
  const heroSafeUrl = usePresetPhoto ? presetPhoto : isSafeImageSrc(site.heroImageUrl) ? site.heroImageUrl : fallbackMockupHero;
  const aboutSafeUrl = isSafeImageSrc(site.aboutImageUrl) ? site.aboutImageUrl : '';
  const heroAlt = site.heroImageAlt || `${site.brandName}${segProfile ? ` — ${segProfile.curatedPhotoAlt}` : ' — imagem principal'}`;
  const aboutAlt = site.aboutImageAlt || `Sobre a ${site.brandName}${segProfile ? ` (${segProfile.label})` : ''}`;

  const aiLogoSafeUrl = isSafeImageSrc(site.officialLogoDataUrl) ? site.officialLogoDataUrl! : isSafeImageSrc(identity?.aiLogoShowcaseUrl) ? identity!.aiLogoShowcaseUrl! : '';
  const brandInitials = site.brandName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || 'M';
  const headerBrandHtml = aiLogoSafeUrl
    ? `<img class="brand-emblem" src="${escapeXml(aiLogoSafeUrl)}" alt="Logotipo ${escapeXml(site.brandName)}" /><span class="brand-wordmark">${escapeXml(site.brandName)}</span>`
    : `<span class="brand-monogram" aria-hidden="true">${escapeXml(brandInitials)}</span><span class="brand-wordmark">${escapeXml(site.brandName)}</span>`;

  const contactBlock = enabled.find((b) => b.kind === 'contact');
  const waDigits = (contactBlock?.whatsappNumber ?? '').replace(/\D/g, '');
  const waHref = waDigits ? `https://wa.me/${waDigits}` : '';

  const navLinks = [
    enabled.some((b) => b.kind === 'about') ? '<a href="#sobre">Sobre</a>' : '',
    enabled.some((b) => b.kind === 'products') ? '<a href="#oferta">Serviços</a>' : '',
    enabled.some((b) => b.kind === 'gallery') && showcaseMockups.length > 0 ? '<a href="#galeria">Galeria</a>' : '',
    enabled.some((b) => b.kind === 'faq') ? '<a href="#faq">Dúvidas</a>' : '',
    enabled.some((b) => b.kind === 'contact') ? '<a href="#contato">Contato</a>' : '',
  ]
    .filter(Boolean)
    .join('');

  const wrapBlock = (b: WebsiteBlock, html: string) => {
    if (!html) return '';
    const isSel = opts.interactiveEdit && opts.selectedBlockId === b.id;
    return `<div class="cl-block${isSel ? ' cl-selected' : ''}" data-clauthor-block="${escapeXml(b.id)}" data-clauthor-kind="${escapeXml(b.kind)}" data-clauthor-label="${escapeXml(b.label)}">${html}</div>`;
  };

  const sections = enabled
    .map((b) => {
      const html = (() => {
      const t = escapeXml(b.title ?? '');
      const sub = escapeXml(b.subtitle ?? '');
      const eye = escapeXml(b.eyebrow ?? '');

      if (b.kind === 'hero') {
        const ctaLabel = escapeXml(b.ctaLabel || segProfile?.heroCta || 'Falar com a marca');
        const ctaTarget = preset && ['#sobre','#oferta','#contato','#faq'].includes(b.ctaHref ?? '') ? b.ctaHref : '#contato';
        const secondaryBtn = waHref
          ? `<a class="btn-ghost" href="${escapeXml(waHref)}" target="_blank" rel="noopener noreferrer">WhatsApp direto</a>`
          : `<a class="btn-ghost" href="#sobre">${escapeXml(segProfile?.secondaryCta || 'Conhecer a marca')}</a>`;

        const heroVisual = heroSafeUrl
          ? `<div class="hero-media">
              ${usePresetPhoto && preset ? `<div class="preset-photo"><img src="${escapeXml(heroSafeUrl)}" alt="${escapeXml(preset.photoAlt)}" loading="eager" /></div>` : `<img src="${escapeXml(heroSafeUrl)}" alt="${escapeXml(heroAlt)}" loading="eager" />`}
              ${site.heroImageCredit ? `<span class="media-badge">${escapeXml(site.heroImageCredit)}</span>` : ''}
            </div>`
          : '';

        const pillHtml = `<span class="pill"><span class="niche-ico">${tokens.nicheIconSvg}</span>${eye || escapeXml(tokens.nicheBadgeLabel)}</span>`;

        if ((preset ? preset.style !== 'center' : tokens.heroLayout === 'split') && heroVisual) {
          return `<section class="section hero hero-split" aria-label="Apresentação">
            <div class="container hero-grid">
              <div class="hero-copy">
                ${pillHtml}
                <h1>${t}</h1>
                <p class="lead">${sub}</p>
                <div class="actions">
                  <a class="btn-primary" href="${ctaTarget}">${ctaLabel} →</a>
                  ${secondaryBtn}
                </div>
              </div>
              ${heroVisual}
            </div>
          </section>`;
        }

        return `<section class="section hero hero-centered" aria-label="Apresentação">
          <div class="container">
            ${pillHtml}
            <h1>${t}</h1>
            <p class="lead">${sub}</p>
            <div class="actions center">
              <a class="btn-primary" href="${ctaTarget}">${ctaLabel} →</a>
              ${secondaryBtn}
            </div>
            ${heroVisual ? `<div class="hero-media-wide">${heroVisual}</div>` : ''}
          </div>
        </section>`;
      }

      if (b.kind === 'about') {
        const chipsHtml = tokens.trustChips
          .map((c) => `<span class="trust-chip"><span class="niche-ico">${tokens.nicheIconSvg}</span>${escapeXml(c)}</span>`)
          .join('');
        return `<section id="sobre" class="section section-alt">
          <div class="container about-grid">
            <div>
              ${eye ? `<p class="eyebrow">${eye}</p>` : ''}
              <h2>${t}</h2>
              ${aboutSafeUrl ? `<div class="about-media"><img src="${escapeXml(aboutSafeUrl)}" alt="${escapeXml(aboutAlt)}" loading="lazy" /></div>` : ''}
            </div>
            <div>
              <p class="body-lg">${escapeXml(b.body ?? '')}</p>
              <div class="trust-row">${chipsHtml}</div>
            </div>
          </div>
        </section>`;
      }

      if (b.kind === 'benefits' && b.items && b.items.length > 0) {
        const cards = b.items
          .map(
            (it, idx) => `<article class="bento-card ${idx === 0 && b.items!.length === 3 ? 'bento-span' : ''}">
              <span class="card-index">0${idx + 1}</span>
              <h3>${escapeXml(it.title)}</h3>
              <p>${escapeXml(it.description)}</p>
            </article>`,
          )
          .join('');
        return `<section class="section">
          <div class="container">
            <div class="sec-head">
              ${eye ? `<p class="eyebrow">${eye}</p>` : ''}
              <h2>${t}</h2>
            </div>
            <div class="bento-grid">${cards}</div>
          </div>
        </section>`;
      }

      if (b.kind === 'products' && b.items && b.items.length > 0) {
        const cards = b.items
          .map(
            (it, idx) => `<article class="feature-card">
              <div class="feature-top">
                <span class="dot"></span>
                <span class="feature-tag">Destaque 0${idx + 1}</span>
              </div>
              <h3>${escapeXml(it.title)}</h3>
              <p>${escapeXml(it.description)}</p>
              <a class="card-link" href="#contato">Solicitar detalhes →</a>
            </article>`,
          )
          .join('');
        return `<section id="oferta" class="section section-alt">
          <div class="container">
            <div class="sec-head">
              ${eye ? `<p class="eyebrow">${eye}</p>` : ''}
              <h2>${t}</h2>
            </div>
            <div class="cards-3">${cards}</div>
          </div>
        </section>`;
      }

      if (b.kind === 'differentials' && b.items && b.items.length > 0) {
        const cards = b.items
          .map(
            (it) => `<article class="diff-card">
              <span class="check-badge">✓</span>
              <div>
                <h3>${escapeXml(it.title)}</h3>
                <p>${escapeXml(it.description)}</p>
              </div>
            </article>`,
          )
          .join('');
        return `<section class="section">
          <div class="container">
            <div class="sec-head">
              ${eye ? `<p class="eyebrow">${eye}</p>` : ''}
              <h2>${t}</h2>
            </div>
            <div class="cards-3">${cards}</div>
          </div>
        </section>`;
      }

      if (b.kind === 'gallery' && showcaseMockups.length > 0) {
        const tiles = showcaseMockups
          .map((m) => {
            const src = isSafeImageSrc(m.aiImageUrl)
              ? m.aiImageUrl!
              : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(m.svg)}`;
            return `<figure class="gallery-tile">
              <img src="${escapeXml(src)}" alt="${escapeXml(m.label)}" loading="lazy" />
              <figcaption>${escapeXml(m.label)}</figcaption>
            </figure>`;
          })
          .join('');
        return `<section id="galeria" class="section section-alt">
          <div class="container">
            <div class="sec-head">
              ${eye ? `<p class="eyebrow">${eye}</p>` : ''}
              <h2>${t}</h2>
              ${sub ? `<p class="sec-sub">${sub}</p>` : ''}
            </div>
            <div class="gallery-grid">${tiles}</div>
          </div>
        </section>`;
      }

      if (b.kind === 'testimonials' && b.items && b.items.length > 0) {
        const cards = b.items
          .map(
            (it) => `<blockquote class="quote-card">

              <p>${escapeXml(it.description)}</p>
              <footer>${escapeXml(it.title)}</footer>
            </blockquote>`,
          )
          .join('');
        return `<section class="section">
          <div class="container">
            <div class="sec-head center">
              ${eye ? `<p class="eyebrow">${eye}</p>` : ''}
              <h2>${t}</h2>
            </div>
            <div class="marquee-wrap">
              <div class="marquee-track">${cards}${cards}</div>
            </div>
          </div>
        </section>`;
      }

      if (b.kind === 'faq' && b.faqs && b.faqs.length > 0) {
        const qs = b.faqs
          .map(
            (f) => `<details class="faq-item">
              <summary>${escapeXml(f.question)}</summary>
              <p>${escapeXml(f.answer)}</p>
            </details>`,
          )
          .join('');
        return `<section id="faq" class="section section-alt">
          <div class="container narrow">
            <div class="sec-head center">
              ${eye ? `<p class="eyebrow">${eye}</p>` : ''}
              <h2>${t}</h2>
            </div>
            <div class="faq-list">${qs}</div>
          </div>
        </section>`;
      }

      if (b.kind === 'contact') {
        const email = escapeXml(b.contactEmail ?? '');
        const waBtn = waHref
          ? `<a class="btn-wa" href="${escapeXml(waHref)}" target="_blank" rel="noopener noreferrer">Chamar no WhatsApp</a>`
          : '';
        return `<section id="contato" class="section">
          <div class="container narrow">
            <div class="cta-box">
              ${eye ? `<p class="eyebrow">${eye}</p>` : ''}
              <h2>${t}</h2>
              <p class="sec-sub">${sub}</p>
              ${site.nativeHosting?.kind==='basic' ? waBtn : `${!visitorActionsEnabled ? `<form class="contact-form" onsubmit="event.preventDefault();this.querySelector('.form-ok').style.display='block';">` : `<form class="contact-form" data-subdomain="${escapeXml(site.subdomain)}" onsubmit="event.preventDefault();var f=this,ok=f.querySelector('.form-ok'),btn=f.querySelector('button[type=submit]');if(btn)btn.disabled=true;if(ok)ok.style.display='none';fetch('/api/public/site-lead',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({subdomain:f.dataset.subdomain,name:f.elements.leadName.value,contact:f.elements.leadContact.value,message:f.elements.leadMessage.value})}).then(function(r){return r.json().then(function(data){if(!r.ok||!data.ok)throw new Error('Falha');});}).then(function(){if(ok){ok.textContent='Mensagem recebida!';ok.style.display='block';}f.reset();}).catch(function(){if(ok){ok.textContent='Não foi possível enviar. Seus dados continuam preenchidos; tente novamente.';ok.style.display='block';}}).finally(function(){if(btn)btn.disabled=false;});">`}
                <div class="form-row">
                  <input name="leadName" type="text" required placeholder="Seu nome" aria-label="Seu nome" />
                  <input name="leadContact" type="text" required placeholder="Seu e-mail ou WhatsApp" aria-label="Seu e-mail ou WhatsApp" />
                </div>
                <textarea name="leadMessage" rows="3" required placeholder="Conte rapidamente o que você precisa..." aria-label="Mensagem"></textarea>
                <div class="actions center">
                  <button type="submit" class="btn-primary">${escapeXml(b.ctaLabel || 'Enviar mensagem')}</button>
                  ${waBtn}
                </div>
                <p class="form-ok" role="status" style="display:none">${opts.demoMode ? 'Formulário de demonstração — nenhuma mensagem foi enviada.' : !visitorActionsEnabled ? 'Prévia do formulário — nenhuma mensagem foi enviada.' : ''}</p>
              </form>`}
              ${email ? `<p class="contact-email">${email}</p>` : ''}
            </div>
          </div>
        </section>`;
      }

      if (b.kind === 'custom') {
        const items=(b.items??[]).filter(it=>it.title.trim()||it.description.trim()).map(it=>`<article class="feature-card"><h3>${escapeXml(it.title)}</h3><p>${escapeXml(it.description)}</p></article>`).join('');
        const faqs=(b.faqs??[]).filter(f=>f.question.trim()&&f.answer.trim()).map(f=>`<details class="faq-item"><summary>${escapeXml(f.question)}</summary><p>${escapeXml(f.answer)}</p></details>`).join('');
        return `<section id="sec-${escapeXml(b.id)}" class="section section-alt"><div class="container"><div class="sec-head"><h2>${t}</h2>${b.body?`<p class="sec-sub" style="white-space:pre-wrap">${escapeXml(b.body)}</p>`:''}</div>${items?`<div class="custom-block-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:20px">${items}</div>`:''}${faqs?`<div class="faq-list">${faqs}</div>`:''}</div></section>`;
      }

      if (b.kind === 'footer') {
        return `<footer class="site-footer">
          <div class="container footer-inner">
            <div>
              <strong>${t}</strong>
              <p>${sub}</p>
            </div>
            <span class="footer-note">Criado com CLauthor Brand Launch</span>
          </div>
        </footer>`;
      }

      return '';
      })();
      return wrapBlock(b, html);
    })
    .join('\n');

  const floatingWa = waHref
    ? `<a class="wa-float" href="${escapeXml(waHref)}" target="_blank" rel="noopener noreferrer" aria-label="Falar no WhatsApp">WhatsApp</a>`
    : '';

  const heroBlock = enabled.find((b) => b.kind === 'hero');
  const aboutBlock = enabled.find((b) => b.kind === 'about');
  const productsBlock = enabled.find((b) => b.kind === 'products');
  const faqBlock = enabled.find((b) => b.kind === 'faq');

  const agentContextJson = JSON.stringify({
    subdomain: site.subdomain,
    brandName: site.brandName,
    theme: site.theme,
    slogan: heroBlock?.title ?? '',
    about: aboutBlock?.body ?? '',
    products: (productsBlock?.items ?? []).map((i) => `${i.title}: ${i.description}`),
    faqs: (faqBlock?.faqs ?? []).map((f) => ({ q: f.question, a: f.answer })),
    whatsapp: contactBlock?.whatsappNumber ?? '',
    email: contactBlock?.contactEmail ?? '',
  }).replace(/</g, '\\u003c');

  const agentQuickButtons = tokens.agentPrompts
    .map((p) => `<button type="button" class="cl-agent-chip" data-q="${escapeXml(p)}">${escapeXml(p)}</button>`)
    .join('');

  const aiAgentWidget = site.conciergeEnabled === false ? '' : `
  <div class="cl-agent-wrap" id="cl-agent-wrap">
    <div class="cl-agent-panel" id="cl-agent-panel" hidden role="dialog" aria-label="${escapeXml(tokens.agentTitle)}">
      <div class="cl-agent-head">
        <div class="cl-agent-title">
          <span class="cl-agent-badge">${tokens.nicheIconSvg}</span>
          <div>
            <strong>${escapeXml(tokens.agentTitle)}</strong>
            <span>${escapeXml(site.brandName)} · Assistente virtual</span>
          </div>
        </div>
        <button type="button" class="cl-agent-close" id="cl-agent-close" aria-label="Fechar atendimento">✕</button>
      </div>
      <div class="cl-agent-msgs" id="cl-agent-msgs">
        <div class="cl-msg cl-msg-bot">${escapeXml(tokens.agentGreeting(site.brandName))}</div>
      </div>
      <div class="cl-agent-chips" id="cl-agent-chips">${agentQuickButtons}</div>
      <form class="cl-agent-form" id="cl-agent-form">
        <input type="text" id="cl-agent-input" placeholder="Pergunte qualquer coisa..." autocomplete="off" required />
        <button type="submit" aria-label="Enviar">→</button>
      </form>
    </div>
    <button type="button" class="cl-agent-btn" id="cl-agent-btn" aria-expanded="false" aria-controls="cl-agent-panel">
      <span class="cl-agent-dot" aria-hidden="true"></span>
      <span class="niche-ico">${tokens.nicheIconSvg}</span>
      <span>${escapeXml(tokens.agentTitle)}</span>
    </button>
  </div>`;

  const seoDesc = escapeXml(
    heroBlock?.subtitle || heroBlock?.title || `Site oficial da marca ${site.brandName}.`,
  );
  const seoUrl = escapeXml(publishedSiteUrl(site.subdomain, site.customDomain));
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: site.brandName,
    url: publishedSiteUrl(site.subdomain, site.customDomain),
    description: heroBlock?.subtitle || site.brandName,
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeXml(site.brandName)} — Site Oficial</title>
  <meta name="description" content="${seoDesc}" />
  <meta property="og:title" content="${escapeXml(site.brandName)}" />
  <meta property="og:description" content="${seoDesc}" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${seoUrl}" />
  <script type="application/ld+json">${jsonLd}</script>
  ${site.googleFontsUrl ? `<link rel="stylesheet" href="${escapeXml(site.googleFontsUrl)}" />` : ''}
  <style>
    :root {
      --bg: ${tokens.bg};
      --bg-alt: ${tokens.bgAlt};
      --surface: ${tokens.surface};
      --ink: ${tokens.ink};
      --muted: ${tokens.muted};
      --border: ${tokens.border};
      --accent: ${escapeXml(accent)};
      --accent-ink: ${accentInk};
      --radius: ${tokens.radius};
      --font-head: '${escapeXml(site.headingsFont)}', system-ui, -apple-system, sans-serif;
      --font-body: '${escapeXml(site.bodyFont)}', system-ui, -apple-system, sans-serif;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--font-body);
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
      ${tokens.gridTexture ? `background-image: radial-gradient(${tokens.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)'} 1px, transparent 1px); background-size: 24px 24px;` : ''}
    }
    img { max-width: 100%; display: block; }
    a { color: inherit; }
    .container { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 24px; }
    .container.narrow { max-width: 780px; }

    /* Sticky glassmorphism header + scroll elevation */
    .scroll-progress {
      position: fixed; top: 0; left: 0; height: 2px; width: 0%; z-index: 80;
      background: linear-gradient(90deg, var(--accent), color-mix(in srgb, var(--accent) 55%, #fff));
      box-shadow: 0 0 12px var(--accent);
      transition: width .08s linear;
    }
    .site-header {
      position: sticky; top: 0; z-index: 40;
      backdrop-filter: blur(18px) saturate(160%); -webkit-backdrop-filter: blur(18px) saturate(160%);
      background: ${tokens.isDark ? 'rgba(9,9,11,0.72)' : 'rgba(255,255,255,0.78)'};
      border-bottom: 1px solid var(--border);
      transition: background .3s ease, box-shadow .3s ease, border-color .3s ease;
    }
    .site-header.scrolled {
      background: ${tokens.isDark ? 'rgba(9,9,11,0.88)' : 'rgba(255,255,255,0.92)'};
      box-shadow: 0 12px 36px -18px rgba(0,0,0,${tokens.isDark ? '0.65' : '0.16'});
    }
    .header-inner {
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      height: 70px;
    }
    .brand-logo {
      display: inline-flex; align-items: center; gap: 11px; text-decoration: none;
    }
    .brand-emblem {
      width: 36px; height: 36px; border-radius: 10px; object-fit: cover;
      border: 1px solid var(--border); box-shadow: 0 4px 12px rgba(0,0,0,0.18);
    }
    .brand-monogram {
      width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center;
      background: var(--accent); color: var(--accent-ink);
      font-family: var(--font-head); font-size: 13px; font-weight: 800; letter-spacing: 0.04em;
    }
    .brand-wordmark {
      font-family: var(--font-head); font-size: 18px; font-weight: 800;
      letter-spacing: -0.03em; color: var(--ink);
    }
    .nav-links { display: flex; gap: 26px; font-size: 13.5px; color: var(--muted); font-weight: 500; }
    .nav-links a { text-decoration: none; position: relative; transition: color .2s; }
    .nav-links a::after {
      content: ''; position: absolute; left: 0; bottom: -4px; width: 0; height: 1.5px;
      background: var(--accent); transition: width .25s cubic-bezier(.16,1,.3,1);
    }
    .nav-links a:hover { color: var(--ink); }
    .nav-links a:hover::after { width: 100%; }

    /* Buttons & pills (Magic UI shimmer + pulsing dot) */
    .pill {
      display: inline-flex; align-items: center; gap: 9px;
      padding: 7px 16px; border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--accent) 32%, var(--border));
      background: color-mix(in srgb, var(--accent) 8%, var(--surface));
      font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase;
      font-weight: 700; color: var(--accent);
      backdrop-filter: blur(8px);
    }
    .pill::before {
      content: ''; width: 6px; height: 6px; border-radius: 999px; background: var(--accent);
      box-shadow: 0 0 0 0 var(--accent);
      animation: cl-pulse 2.2s infinite;
    }
    @keyframes cl-pulse {
      0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 65%, transparent); }
      70% { box-shadow: 0 0 0 8px transparent; }
      100% { box-shadow: 0 0 0 0 transparent; }
    }
    .eyebrow {
      margin: 0 0 12px; font-size: 11px; letter-spacing: 2.2px;
      text-transform: uppercase; font-weight: 700; color: var(--accent);
    }
    .btn-primary {
      position: relative; overflow: hidden;
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      background: var(--accent); color: var(--accent-ink);
      padding: 14px 28px; border-radius: 999px; border: 0; cursor: pointer;
      font-size: 14px; font-weight: 700; text-decoration: none;
      transition: transform .25s cubic-bezier(.16,1,.3,1), box-shadow .25s ease, opacity .2s;
      box-shadow: 0 14px 34px -10px color-mix(in srgb, var(--accent) 65%, transparent);
    }
    .btn-primary::before {
      content: ''; position: absolute; inset: 0;
      background: linear-gradient(110deg, transparent 25%, rgba(255,255,255,0.34) 50%, transparent 75%);
      transform: translateX(-120%); transition: transform .65s cubic-bezier(.16,1,.3,1);
    }
    .btn-primary:hover::before { transform: translateX(120%); }
    .btn-primary:hover { transform: translateY(-2px); box-shadow: 0 18px 40px -10px color-mix(in srgb, var(--accent) 80%, transparent); }
    .btn-ghost {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 14px 24px; border-radius: 999px;
      border: 1px solid var(--border); background: var(--surface);
      font-size: 14px; font-weight: 600; text-decoration: none;
      backdrop-filter: blur(8px);
      transition: background .25s, border-color .25s, transform .25s cubic-bezier(.16,1,.3,1);
    }
    .btn-ghost:hover { background: var(--bg-alt); border-color: color-mix(in srgb, var(--accent) 40%, var(--border)); transform: translateY(-1px); }
    .btn-sm { padding: 9px 18px; font-size: 13px; box-shadow: none; }
    .btn-wa {
      display: inline-flex; align-items: center; justify-content: center;
      background: #25D366; color: #fff; padding: 14px 24px; border-radius: 999px;
      font-size: 14px; font-weight: 700; text-decoration: none;
      transition: transform .25s cubic-bezier(.16,1,.3,1), box-shadow .25s;
      box-shadow: 0 12px 28px -10px rgba(37,211,102,0.55);
    }
    .btn-wa:hover { transform: translateY(-2px); }
    .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
    .actions.center { justify-content: center; }

    /* Sections & Editorial Typography */
    .section { padding: 96px 0; position: relative; }
    .section-alt { background: var(--bg-alt); border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
    h1, h2, h3 { font-family: var(--font-head); margin: 0; letter-spacing: -0.03em; }
    h1 {
      font-size: clamp(38px, 5.8vw, 72px); line-height: 1.02; margin-top: 20px;
      ${tokens.isDark ? 'background: linear-gradient(180deg, #FFFFFF 0%, rgba(255,255,255,0.72) 100%); -webkit-background-clip: text; background-clip: text; color: transparent;' : ''}
    }
    h2 { font-size: clamp(28px, 4vw, 46px); line-height: 1.1; }
    h3 { font-size: 19px; line-height: 1.3; margin-bottom: 8px; letter-spacing: -0.015em; }
    .lead { font-size: clamp(16px, 2vw, 20px); color: var(--muted); max-width: 640px; margin: 20px 0 0; line-height: 1.65; }
    .sec-head { margin-bottom: 44px; max-width: 700px; }
    .sec-head.center { margin-left: auto; margin-right: auto; text-align: center; }
    .sec-sub { margin: 14px 0 0; color: var(--muted); font-size: 16.5px; }

    /* Hero with Animated Aurora Mesh */
    .hero {
      padding: 88px 0 96px;
      overflow: hidden;
      isolation: isolate;
    }
    .hero::before, .hero::after {
      content: ''; position: absolute; pointer-events: none; z-index: -1; border-radius: 999px;
      filter: blur(88px); opacity: ${tokens.isDark ? '0.32' : '0.18'};
      animation: cl-aurora 14s ease-in-out infinite alternate;
    }
    .hero::before {
      width: 560px; height: 420px; top: -180px; left: 50%; transform: translateX(-50%);
      background: radial-gradient(circle, var(--accent), transparent 70%);
    }
    .hero::after {
      width: 420px; height: 340px; bottom: -140px; right: -80px;
      background: radial-gradient(circle, color-mix(in srgb, var(--accent) 70%, #6366F1), transparent 72%);
      animation-delay: -5s;
    }
    @keyframes cl-aurora {
      0% { transform: translate(-50%, 0) scale(1); }
      100% { transform: translate(-44%, 26px) scale(1.12); }
    }
    .hero-centered { text-align: center; }
    .hero-centered .lead { margin-left: auto; margin-right: auto; }
    .hero-grid { display: grid; gap: 48px; grid-template-columns: 1.05fr 1fr; align-items: center; }
    .hero-media {
      position: relative; border-radius: calc(var(--radius) + 4px); overflow: hidden;
      border: 1px solid color-mix(in srgb, var(--accent) 20%, var(--border)); background: var(--bg-alt);
      box-shadow: 0 36px 80px -24px rgba(0,0,0,${tokens.isDark ? '0.72' : '0.26'});
      transition: transform .45s cubic-bezier(.16,1,.3,1), box-shadow .45s ease;
      transform-style: preserve-3d;
    }
    .hero-media:hover { transform: translateY(-4px) scale(1.01); }
    .hero-media img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; transition: transform .7s cubic-bezier(.16,1,.3,1); }
    .hero-media:hover img { transform: scale(1.04); }
    .hero-media-wide { margin-top: 52px; max-width: 980px; margin-left: auto; margin-right: auto; }
    .hero-media-wide .hero-media img { aspect-ratio: 16 / 9; }
    .media-badge {
      position: absolute; right: 14px; bottom: 14px;
      background: rgba(0,0,0,0.65); color: #fff; backdrop-filter: blur(10px);
      padding: 5px 12px; border-radius: 999px; font-size: 10.5px; font-weight: 600;
      border: 1px solid rgba(255,255,255,0.14);
    }

    /* About */
    .about-grid { display: grid; gap: 36px; grid-template-columns: 0.9fr 1.1fr; align-items: start; }
    .body-lg { margin: 0; font-size: 17.5px; color: var(--muted); line-height: 1.8; }
    .trust-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 26px; }
    .trust-chip {
      font-size: 12px; font-weight: 600; padding: 7px 14px; border-radius: 999px;
      border: 1px solid var(--border); background: var(--surface);
      backdrop-filter: blur(8px);
    }

    /* Bento & Cards with Aceternity/Linear Mouse-Tracking Spotlight */
    .bento-grid { display: grid; gap: 20px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .bento-span { grid-column: span 2; }
    .bento-card, .feature-card, .diff-card {
      position: relative; overflow: hidden;
      background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius); padding: 30px;
      transition: transform .35s cubic-bezier(.16,1,.3,1), border-color .3s ease, box-shadow .35s ease;
    }
    .bento-card::before, .feature-card::before, .diff-card::before, .cta-box::before {
      content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0;
      background: radial-gradient(420px circle at var(--mx, 50%) var(--my, 50%), color-mix(in srgb, var(--accent) ${tokens.isDark ? '18%' : '11%'}, transparent), transparent 65%);
      transition: opacity .35s ease;
    }
    .bento-card:hover::before, .feature-card:hover::before, .diff-card:hover::before, .cta-box:hover::before { opacity: 1; }
    .bento-card:hover, .feature-card:hover, .diff-card:hover {
      transform: translateY(-4px);
      border-color: color-mix(in srgb, var(--accent) 48%, var(--border));
      box-shadow: 0 24px 50px -24px rgba(0,0,0,${tokens.isDark ? '0.65' : '0.16'});
    }
    .bento-card p, .feature-card p, .diff-card p { margin: 0; color: var(--muted); font-size: 14.5px; }
    .card-index { display: inline-block; font-size: 12px; font-weight: 800; color: var(--accent); margin-bottom: 14px; letter-spacing: 1.4px; }
    .cards-3 { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
    .feature-top { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; }
    .dot { width: 8px; height: 8px; border-radius: 999px; background: var(--accent); box-shadow: 0 0 10px var(--accent); }
    .feature-tag { font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; color: var(--muted); font-weight: 700; }
    .card-link { display: inline-flex; align-items: center; gap: 4px; margin-top: 18px; font-size: 13px; font-weight: 700; color: var(--accent); text-decoration: none; transition: gap .2s; }
    .card-link:hover { gap: 8px; }
    .diff-card { display: flex; gap: 14px; align-items: flex-start; }
    .check-badge {
      flex: none; width: 30px; height: 30px; border-radius: 999px;
      display: grid; place-items: center; font-size: 13px; font-weight: 800;
      background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent);
      border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
    }

    /* Gallery */
    .gallery-grid { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
    .gallery-tile {
      margin: 0; overflow: hidden; border-radius: var(--radius);
      border: 1px solid var(--border); background: var(--surface);
      transition: transform .35s cubic-bezier(.16,1,.3,1), border-color .3s, box-shadow .35s;
    }
    .gallery-tile:hover {
      transform: translateY(-5px);
      border-color: color-mix(in srgb, var(--accent) 45%, var(--border));
      box-shadow: 0 24px 48px -22px rgba(0,0,0,${tokens.isDark ? '0.68' : '0.18'});
    }
    .gallery-tile img { width: 100%; aspect-ratio: 3 / 2; object-fit: cover; transition: transform .55s cubic-bezier(.16,1,.3,1); }
    .gallery-tile:hover img { transform: scale(1.06); }
    .gallery-tile figcaption { padding: 14px 18px; font-size: 13px; font-weight: 600; color: var(--muted); }

    /* Marquee Testimonials */
    .marquee-wrap { overflow: hidden; mask-image: linear-gradient(to right, transparent, black 8%, black 92%, transparent); }
    .marquee-track { display: flex; gap: 20px; width: max-content; animation: marquee 30s linear infinite; }
    .marquee-track:hover { animation-play-state: paused; }
    @keyframes marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
    @media (prefers-reduced-motion: reduce) {
      .marquee-track { animation: none; flex-wrap: wrap; width: auto; }
      .hero::before, .hero::after, .pill::before { animation: none; }
    }
    .quote-card {
      margin: 0; width: 330px; flex: none; padding: 26px;
      border-radius: var(--radius); border: 1px solid var(--border); background: var(--surface);
      transition: border-color .25s, transform .25s;
    }
    .quote-card:hover { border-color: color-mix(in srgb, var(--accent) 40%, var(--border)); transform: translateY(-2px); }
    .stars { color: #F59E0B; font-size: 13px; letter-spacing: 2px; margin-bottom: 12px; }
    .quote-card p { margin: 0 0 14px; font-size: 14.5px; color: var(--ink); line-height: 1.65; }
    .quote-card footer { font-size: 12px; color: var(--muted); font-weight: 600; }

    /* FAQ */
    .faq-list { display: grid; gap: 12px; }
    .faq-item {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 16px; padding: 18px 22px;
      transition: border-color .25s ease;
    }
    .faq-item[open] { border-color: color-mix(in srgb, var(--accent) 40%, var(--border)); }
    .faq-item summary { font-weight: 700; cursor: pointer; list-style: none; display: flex; justify-content: space-between; align-items: center; }
    .faq-item summary::after { content: '+'; font-size: 18px; color: var(--accent); font-weight: 400; transition: transform .2s; }
    .faq-item[open] summary::after { content: '−'; }
    .faq-item p { margin: 12px 0 0; color: var(--muted); font-size: 14.5px; }

    /* Contact CTA */
    .cta-box {
      position: relative; overflow: hidden;
      padding: 48px 36px; border-radius: calc(var(--radius) + 6px);
      border: 1px solid color-mix(in srgb, var(--accent) 25%, var(--border));
      background: var(--bg-alt); text-align: center;
      box-shadow: 0 28px 64px -28px rgba(0,0,0,${tokens.isDark ? '0.65' : '0.16'});
    }
    .contact-form { margin-top: 26px; display: grid; gap: 12px; text-align: left; }
    .form-row { display: grid; gap: 12px; grid-template-columns: 1fr 1fr; }
    .contact-form input, .contact-form textarea {
      width: 100%; padding: 13px 15px; border-radius: 12px;
      border: 1px solid var(--border); background: var(--surface); color: var(--ink);
      font-family: inherit; font-size: 14px; transition: border-color .2s, box-shadow .2s;
    }
    .contact-form input:focus, .contact-form textarea:focus {
      outline: none; border-color: var(--accent);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent);
    }
    .form-ok { text-align: center; color: #10B981; font-size: 13px; font-weight: 600; margin: 4px 0 0; }
    .contact-email { margin: 18px 0 0; font-size: 13px; color: var(--muted); font-weight: 600; }

    /* Footer & Floating WhatsApp */
    .site-footer { padding: 40px 0; border-top: 1px solid var(--border); font-size: 13px; color: var(--muted); }
    .footer-inner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .footer-inner p { margin: 4px 0 0; font-size: 13px; }
    .footer-note { font-size: 12px; opacity: .75; }
    .wa-float {
      position: fixed; left: 20px; bottom: 20px; z-index: 50;
      background: #25D366; color: #fff; font-weight: 700; font-size: 13px;
      padding: 12px 20px; border-radius: 999px; text-decoration: none;
      box-shadow: 0 12px 28px rgba(37,211,102,0.4);
      transition: transform .25s cubic-bezier(.16,1,.3,1);
    }
    .wa-float:hover { transform: translateY(-2px) scale(1.03); }

    /* Niche SVG icon & About editorial photo */
    .niche-ico { display: inline-flex; align-items: center; justify-content: center; flex: none; }
    .trust-chip { display: inline-flex; align-items: center; gap: 7px; }
    .about-media {
      margin-top: 24px; border-radius: var(--radius); overflow: hidden;
      border: 1px solid var(--border); box-shadow: 0 22px 48px -22px rgba(0,0,0,${tokens.isDark ? '0.65' : '0.18'});
    }
    .about-media img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; transition: transform .55s cubic-bezier(.16,1,.3,1); }
    .about-media:hover img { transform: scale(1.04); }

    /* Built-in Live AI Concierge Widget */
    .cl-agent-wrap { position: fixed; right: 20px; bottom: 20px; z-index: 70; display: flex; flex-direction: column; align-items: flex-end; gap: 12px; }
    .cl-agent-btn {
      display: inline-flex; align-items: center; gap: 9px;
      background: var(--accent); color: var(--accent-ink); border: 0; cursor: pointer;
      padding: 13px 20px; border-radius: 999px; font: 700 13.5px/1 var(--font-body);
      box-shadow: 0 16px 38px -10px color-mix(in srgb, var(--accent) 75%, transparent);
      transition: transform .25s cubic-bezier(.16,1,.3,1), box-shadow .25s;
    }
    .cl-agent-btn:hover { transform: translateY(-2px) scale(1.02); }
    .cl-agent-dot { width: 8px; height: 8px; border-radius: 999px; background: #22C55E; box-shadow: 0 0 0 3px rgba(34,197,94,0.28); }
    .cl-agent-panel {
      width: min(360px, calc(100vw - 32px)); max-height: 480px;
      display: flex; flex-direction: column; overflow: hidden;
      border-radius: 22px; border: 1px solid var(--border);
      background: ${tokens.isDark ? 'rgba(14,14,18,0.96)' : 'rgba(255,255,255,0.98)'};
      color: var(--ink); backdrop-filter: blur(20px);
      box-shadow: 0 28px 70px -20px rgba(0,0,0,0.5);
    }
    .cl-agent-panel[hidden] { display: none; }
    .cl-agent-head {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 14px 16px; border-bottom: 1px solid var(--border);
      background: color-mix(in srgb, var(--accent) 10%, transparent);
    }
    .cl-agent-title { display: flex; align-items: center; gap: 10px; }
    .cl-agent-badge {
      width: 34px; height: 34px; border-radius: 12px; display: grid; place-items: center;
      background: var(--accent); color: var(--accent-ink);
    }
    .cl-agent-title strong { display: block; font-size: 13px; line-height: 1.2; }
    .cl-agent-title span { display: block; font-size: 11px; color: var(--muted); }
    .cl-agent-close { background: transparent; border: 0; color: var(--muted); cursor: pointer; font-size: 15px; padding: 4px 8px; border-radius: 8px; }
    .cl-agent-close:hover { background: var(--surface); color: var(--ink); }
    .cl-agent-msgs { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 9px; min-height: 170px; max-height: 260px; }
    .cl-msg { max-width: 86%; padding: 10px 13px; border-radius: 15px; font-size: 13px; line-height: 1.5; white-space: pre-wrap; }
    .cl-msg-bot { align-self: flex-start; background: var(--bg-alt); border: 1px solid var(--border); color: var(--ink); border-bottom-left-radius: 4px; }
    .cl-msg-user { align-self: flex-end; background: var(--accent); color: var(--accent-ink); font-weight: 500; border-bottom-right-radius: 4px; }
    .cl-agent-chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 14px 10px; }
    .cl-agent-chip {
      border: 1px solid var(--border); background: var(--surface); color: var(--ink);
      font-size: 11px; padding: 6px 10px; border-radius: 999px; cursor: pointer; transition: border-color .2s;
    }
    .cl-agent-chip:hover { border-color: var(--accent); }
    .cl-agent-form { display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid var(--border); }
    .cl-agent-form input {
      flex: 1; border: 1px solid var(--border); background: var(--surface); color: var(--ink);
      border-radius: 999px; padding: 9px 14px; font-size: 13px; font-family: inherit;
    }
    .cl-agent-form input:focus { outline: none; border-color: var(--accent); }
    .cl-agent-form button {
      width: 36px; height: 36px; border-radius: 999px; border: 0; cursor: pointer;
      background: var(--accent); color: var(--accent-ink); font-weight: 800; font-size: 15px;
    }

    /* Scroll-Triggered Stagger Reveal (safe progressive enhancement) */
    .cl-block { position: relative; }
    .cl-js .cl-reveal {
      opacity: 0; transform: translateY(26px) scale(0.985);
      transition: opacity .75s cubic-bezier(.16,1,.3,1), transform .75s cubic-bezier(.16,1,.3,1);
      transition-delay: var(--cl-delay, 0ms);
    }
    .cl-js .cl-reveal.cl-in { opacity: 1; transform: translateY(0) scale(1); }

    /* Accessibility: skip link & keyboard focus rings */
    .skip-link {
      position: absolute; left: -9999px; top: 8px; z-index: 120;
      padding: 10px 16px; border-radius: 999px; background: var(--accent); color: var(--accent-ink);
      font-weight: 700; font-size: 13px; text-decoration: none;
    }
    .skip-link:focus { left: 12px; }
    a:focus-visible, button:focus-visible, summary:focus-visible, input:focus-visible, textarea:focus-visible {
      outline: 2px solid var(--accent); outline-offset: 2px;
    }
    .nav-toggle {
      display: none; align-items: center; justify-content: center;
      width: 38px; height: 38px; border-radius: 10px;
      border: 1px solid var(--border); background: var(--surface); color: var(--ink);
      cursor: pointer; font-size: 18px;
    }
    .nav-mobile {
      display: none; flex-direction: column; gap: 10px;
      padding: 12px 24px 18px; border-top: 1px solid var(--border);
      background: ${tokens.isDark ? 'rgba(9,9,11,0.96)' : 'rgba(255,255,255,0.98)'};
    }
    .nav-mobile.is-open { display: flex; }
    .nav-mobile a { text-decoration: none; font-size: 14px; font-weight: 600; color: var(--ink); padding: 6px 0; }

    @media (max-width: 820px) {
      .nav-links { display: none; }
      .nav-toggle { display: inline-flex; }
      .hero-grid, .about-grid, .bento-grid, .form-row { grid-template-columns: 1fr; }
      .bento-span { grid-column: auto; }
      .section { padding: 60px 0; }
      .cta-box { padding: 34px 22px; }
    }
    ${
      opts.interactiveEdit
        ? `
    [data-clauthor-block] { cursor: pointer; }
    [data-clauthor-block]:hover { outline: 2px dashed #38BDF8; outline-offset: -2px; }
    [data-clauthor-block]:hover::after {
      content: 'Clique para editar: ' attr(data-clauthor-label);
      position: absolute; top: 10px; right: 14px; z-index: 60;
      background: #0EA5E9; color: #fff; font: 600 11px/1 Inter, system-ui, sans-serif;
      padding: 5px 10px; border-radius: 999px; pointer-events: none;
      box-shadow: 0 6px 18px rgba(14,165,233,.35);
    }
    [data-clauthor-block].cl-selected { outline: 2px solid #38BDF8; outline-offset: -2px; }
    `
        : ''
    }
    ${preset ? nativeWebsitePresetCss(preset) : ''}
  </style>
</head>
<body${preset ? ` data-native-template="${preset.id}"` : ''}>
  <a class="skip-link" href="#conteudo-principal">Pular para o conteúdo principal</a>
  <div class="scroll-progress" id="cl-progress" aria-hidden="true"></div>
  <header class="site-header" id="cl-header">
    <div class="container header-inner">
      <a class="brand-logo" href="#conteudo-principal" aria-label="${escapeXml(site.brandName)} — início">${headerBrandHtml}</a>
      <nav class="nav-links" aria-label="Navegação principal">${navLinks}</nav>
      <div style="display:flex;align-items:center;gap:8px;">
        <a class="btn-primary btn-sm" href="#contato">Contato</a>
        <button type="button" class="nav-toggle" id="cl-nav-toggle" aria-label="Abrir menu" aria-expanded="false" aria-controls="cl-nav-mobile">☰</button>
      </div>
    </div>
    <nav class="nav-mobile" id="cl-nav-mobile" aria-label="Menu móvel">${navLinks}</nav>
  </header>
  <main id="conteudo-principal">${sections}</main>
  ${floatingWa}
  ${opts.demoMode ? '' : aiAgentWidget}
  <script>
  (function() {
    var navToggle = document.getElementById('cl-nav-toggle');
    var navMobile = document.getElementById('cl-nav-mobile');
    if (navToggle && navMobile) {
      navToggle.addEventListener('click', function() {
        var open = navMobile.classList.toggle('is-open');
        navToggle.setAttribute('aria-expanded', String(open));
      });
      navMobile.querySelectorAll('a').forEach(function(a) {
        a.addEventListener('click', function() {
          navMobile.classList.remove('is-open');
          navToggle.setAttribute('aria-expanded', 'false');
        });
      });
    }
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var bar = document.getElementById('cl-progress');
    var hdr = document.getElementById('cl-header');
    function onScroll() {
      var y = window.scrollY || 0;
      if (hdr) hdr.classList.toggle('scrolled', y > 18);
      if (bar) {
        var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        bar.style.width = Math.min(100, (y / max) * 100).toFixed(1) + '%';
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Mouse-tracking spotlight glow on cards (Aceternity / Linear effect)
    document.querySelectorAll('.bento-card, .feature-card, .diff-card, .cta-box').forEach(function(card) {
      card.addEventListener('pointermove', function(e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        card.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });

    // Progressive scroll-reveal with stagger (safe inside compact preview iframes)
    if (!reduced && 'IntersectionObserver' in window) {
      document.documentElement.classList.add('cl-js');
      var targets = document.querySelectorAll('.sec-head, .bento-card, .feature-card, .diff-card, .gallery-tile, .cta-box, .about-grid > div');
      var io = new IntersectionObserver(function(entries) {
        entries.forEach(function(entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('cl-in');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.01, rootMargin: '80px 0px 80px 0px' });
      targets.forEach(function(el, i) {
        el.classList.add('cl-reveal');
        el.style.setProperty('--cl-delay', ((i % 4) * 60) + 'ms');
        var rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight + 80) {
          el.classList.add('cl-in');
        } else {
          io.observe(el);
        }
      });
      // Safety net: never leave any section permanently hidden if iframe/scroll observer stalls
      setTimeout(function() {
        targets.forEach(function(el) { el.classList.add('cl-in'); });
      }, 1200);
    }

    // Built-in Live AI Concierge Agent
    var ctx = ${agentContextJson};
    var panel = document.getElementById('cl-agent-panel');
    var btn = document.getElementById('cl-agent-btn');
    var closeBtn = document.getElementById('cl-agent-close');
    var msgs = document.getElementById('cl-agent-msgs');
    var form = document.getElementById('cl-agent-form');
    var inp = document.getElementById('cl-agent-input');
    var chips = document.getElementById('cl-agent-chips');
    var history = [];
    function toggleAgent(open) {
      if (!panel || !btn) return;
      panel.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (open && inp) setTimeout(function(){ inp.focus(); }, 60);
    }
    if (btn) btn.addEventListener('click', function() { toggleAgent(panel && panel.hidden); });
    if (closeBtn) closeBtn.addEventListener('click', function() { toggleAgent(false); });
    function appendMsg(role, text) {
      if (!msgs) return null;
      var d = document.createElement('div');
      d.className = 'cl-msg ' + (role === 'user' ? 'cl-msg-user' : 'cl-msg-bot');
      d.textContent = text;
      msgs.appendChild(d);
      msgs.scrollTop = msgs.scrollHeight;
      return d;
    }
    function sendToAgent(text) {
      if (${Boolean(opts.demoMode)}) return;
      var q = (text || '').trim();
      if (!q) return;
      appendMsg('user', q);
      if (!${visitorActionsEnabled}) {
        appendMsg('assistant', 'Esta é uma prévia do assistente. Publique o site para habilitar o atendimento real.');
        return;
      }
      if (chips) chips.style.display = 'none';
      var typing = appendMsg('assistant', 'Digitando…');
      fetch('/api/public/site-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subdomain: ctx.subdomain, message: q.slice(0,600), history: history.slice(-6) })
      })
        .then(function(r) { return r.json(); })
        .then(function(data) {
          var reply = (data && data.reply) ? String(data.reply) : ('Obrigado pelo contato com a ' + ctx.brandName + '! Use o formulário ou WhatsApp para falar com nossa equipe.');
          if (typing) typing.textContent = reply;
          history.push({ role: 'user', content: q }, { role: 'assistant', content: reply });
        })
        .catch(function() {
          var local = 'O atendimento por IA está indisponível agora. Consulte os canais de contato exibidos neste site.';
          if (typing) typing.textContent = local;
        });
    }
    if (form) form.addEventListener('submit', function(e) {
      e.preventDefault();
      if (!inp) return;
      var v = inp.value;
      inp.value = '';
      sendToAgent(v);
    });
    if (chips) chips.querySelectorAll('.cl-agent-chip').forEach(function(c) {
      c.addEventListener('click', function() { sendToAgent(c.getAttribute('data-q') || c.textContent || ''); });
    });
  })();
  </script>
  ${
    opts.interactiveEdit
      ? `<script>
  function clHighlight(id) {
    document.querySelectorAll('[data-clauthor-block].cl-selected').forEach(function(n) { n.classList.remove('cl-selected'); });
    if (!id) return;
    var target = document.querySelector('[data-clauthor-block="' + id.replace(/"/g, '') + '"]');
    if (target) target.classList.add('cl-selected');
  }
  window.addEventListener('message', function(ev) {
    if (ev.data && ev.data.type === 'clauthor:highlight-block') {
      clHighlight(ev.data.blockId || '');
    }
  });
  document.addEventListener('click', function(ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-clauthor-block]') : null;
    if (!el) return;
    ev.preventDefault();
    ev.stopPropagation();
    var bid = el.getAttribute('data-clauthor-block');
    clHighlight(bid);
    window.parent.postMessage({
      type: 'clauthor:select-block',
      blockId: bid,
      kind: el.getAttribute('data-clauthor-kind'),
      label: el.getAttribute('data-clauthor-label')
    }, '*');
  }, true);
  </script>`
      : ''
  }
</body>
</html>`;
}
