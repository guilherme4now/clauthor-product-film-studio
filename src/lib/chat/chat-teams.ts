import type { TeamTemplate } from '@/lib/product-squads-data';

export type ChatTeamBadge = 'Em alta' | 'Mais populares' | 'Recomendado' | 'Mais utilizados' | 'Novo';
export type ChatDiscoveryFilter = 'all' | 'em_alta' | 'recomendados' | 'populares' | 'novos';

export type ChatTeamItem = {
  id: string;
  name: string;
  specialty: string;
  shortDescription: string;
  category: string;
  badge?: ChatTeamBadge;
  popularityScore: number;
  recommended?: boolean;
  isNew?: boolean;
  keywords: string[];
  mode: 'general' | 'ad-team' | 'reels' | 'studio' | 'influencer' | 'squad';
  squadId?: string;
  comingSoon?: boolean;
};

export const CHAT_TEAM_GENERAL_ID = 'clauthor-geral';
export const CHAT_TEAM_AD_ID = 'time-publicitario';

export const CORE_CHAT_TEAMS: ChatTeamItem[] = [
  {
    id: CHAT_TEAM_GENERAL_ID,
    name: 'ClauThor Geral',
    specialty: 'Orquestração inteligente',
    shortDescription: 'Identifica seu pedido e aciona automaticamente o melhor time.',
    category: 'Geral',
    badge: 'Recomendado',
    popularityScore: 99,
    recommended: true,
    keywords: ['geral', 'automático', 'orquestrador', 'chat', 'ajuda', 'estratégia'],
    mode: 'general',
  },
  {
    id: CHAT_TEAM_AD_ID,
    name: 'Time Publicitário',
    specialty: 'Vídeos publicitários, anúncios e campanhas',
    shortDescription: 'Analisa seu produto, cria conceito, roteiro, storyboard e vídeo comercial.',
    category: 'Publicidade & Vídeo',
    badge: 'Em alta',
    popularityScore: 100,
    recommended: true,
    isNew: true,
    keywords: [
      'publicidade',
      'vídeo',
      'vídeos',
      'anúncio',
      'anúncios',
      'comercial',
      'propaganda',
      'campanha',
      'lançamento',
      'lançamentos',
      'reels',
      'tiktok',
      'stories',
      'influenciador',
      'avatar',
      'cinematográfico',
      'branding',
    ],
    mode: 'ad-team',
  },
  {
    id: 'squad-marketing',
    name: 'Time de Marketing',
    specialty: 'Campanhas 360°, tráfego e conversão',
    shortDescription: 'Estratégia, copywriting, oferta e criativos para escalar vendas.',
    category: 'Marketing',
    badge: 'Mais populares',
    popularityScore: 95,
    recommended: true,
    keywords: ['marketing', 'tráfego', 'campanha', 'copywriting', 'conversão', 'redes sociais', 'anúncios', 'lançamentos'],
    mode: 'squad',
    squadId: 'squad-marketing',
  },
  {
    id: 'squad-reels-ia',
    name: 'Time de Conteúdo',
    specialty: 'Reels 9:16, Dualidade e redes sociais',
    shortDescription: 'Produz roteiros e vídeos verticais prontos para Instagram e TikTok.',
    category: 'Conteúdo & Social',
    badge: 'Em alta',
    popularityScore: 93,
    recommended: true,
    keywords: ['conteúdo', 'reels', 'vídeos', 'redes sociais', 'dualidade', 'social', 'viral', 'instagram', 'tiktok'],
    mode: 'reels',
    squadId: 'squad-reels-ia',
  },
  {
    id: 'squad-oferta-irresistivel',
    name: 'Time de Estratégia',
    specialty: 'Posicionamento, branding e ofertas',
    shortDescription: 'Define proposta de valor, diferenciais e estrutura comercial de alto impacto.',
    category: 'Estratégia & Branding',
    badge: 'Recomendado',
    popularityScore: 88,
    recommended: true,
    keywords: ['estratégia', 'branding', 'posicionamento', 'oferta', 'lançamentos', 'marca', 'copywriting'],
    mode: 'squad',
    squadId: 'squad-oferta-irresistivel',
  },
  {
    id: 'squad-closer-dm',
    name: 'Time de Vendas',
    specialty: 'Fechamento em DM, WhatsApp e scripts',
    shortDescription: 'Converte leads em clientes com scripts persuasivos e quebra de objeções.',
    category: 'Vendas',
    badge: 'Mais utilizados',
    popularityScore: 90,
    recommended: true,
    keywords: ['vendas', 'fechamento', 'dm', 'whatsapp', 'copywriting', 'leads', 'comercial'],
    mode: 'squad',
    squadId: 'squad-closer-dm',
  },
  {
    id: 'squad-atendimento-vip',
    name: 'Time de Atendimento',
    specialty: 'Suporte VIP, FAQ e retenção',
    shortDescription: 'Responde clientes com clareza, rapidez e padrão oficial da sua marca.',
    category: 'Atendimento',
    badge: 'Recomendado',
    popularityScore: 84,
    recommended: true,
    keywords: ['atendimento', 'suporte', 'faq', 'clientes', 'whatsapp', 'pós-venda'],
    mode: 'squad',
    squadId: 'squad-atendimento-vip',
  },
  {
    id: 'squad-influencer-ia',
    name: 'Time de Influencer IA',
    specialty: 'Vídeos com apresentador e avatar de IA',
    shortDescription: 'Cria apresentadora virtual realista demonstrando seu produto real.',
    category: 'Publicidade & Vídeo',
    badge: 'Em alta',
    popularityScore: 91,
    recommended: true,
    keywords: ['influenciador', 'avatar', 'vídeo', 'vídeos', 'ugc', 'publicidade', 'produto'],
    mode: 'influencer',
    squadId: 'squad-influencer-ia',
  },
  {
    id: 'squad-seasonal-studio',
    name: 'Estúdio Sazonal & Álbum',
    specialty: 'Álbum de produto para Reels, Feed e Stories',
    shortDescription: 'Transforma 1 foto do produto em artes prontas para todos os formatos.',
    category: 'Conteúdo & Social',
    badge: 'Novo',
    popularityScore: 86,
    isNew: true,
    keywords: ['álbum', 'natal', 'sazonal', 'fotos', 'produto', 'stories', 'feed', 'redes sociais'],
    mode: 'studio',
    squadId: 'squad-seasonal-studio',
  },
  {
    id: 'squad-cfo-lucro',
    name: 'CFO & Finanças',
    specialty: 'Precificação, margem e ROAS',
    shortDescription: 'Analisa lucro líquido, ponto de equilíbrio e orçamento de mídia.',
    category: 'Estratégia & Gestão',
    popularityScore: 82,
    keywords: ['finanças', 'cfo', 'lucro', 'margem', 'roas', 'estratégia', 'preço'],
    mode: 'squad',
    squadId: 'squad-cfo-lucro',
  },
  {
    id: 'squad-hooks-3s',
    name: 'Time de Copy & Ganchos 3s',
    specialty: 'Copywriting e retenção nos 3 segundos',
    shortDescription: 'Escreve ganchos magnéticos, legendas e roteiros focados em retenção.',
    category: 'Conteúdo & Social',
    badge: 'Mais populares',
    popularityScore: 85,
    keywords: ['copywriting', 'copy', 'ganchos', 'hooks', 'conteúdo', 'vídeos', 'redes sociais'],
    mode: 'squad',
    squadId: 'squad-hooks-3s',
  },
  {
    id: 'squad-carrossel-viral',
    name: 'Time de Carrossel & Social',
    specialty: 'Carrosséis editoriais e engajamento',
    shortDescription: 'Estrutura posts de alto salvamento para Instagram e LinkedIn.',
    category: 'Conteúdo & Social',
    popularityScore: 80,
    keywords: ['carrossel', 'redes sociais', 'conteúdo', 'branding', 'instagram'],
    mode: 'squad',
    squadId: 'squad-carrossel-viral',
  },
  {
    id: 'squad-juridico',
    name: 'Time Jurídico & Compliance',
    specialty: 'Contratos, riscos e políticas',
    shortDescription: 'Revisa cláusulas, riscos legais e conformidade de campanhas.',
    category: 'Jurídico & Gestão',
    popularityScore: 76,
    keywords: ['jurídico', 'contratos', 'compliance', 'legal', 'regras'],
    mode: 'squad',
    squadId: 'squad-juridico',
  },
];

/** Merges core curated chat teams with any extra custom/system teams cleanly without duplicates. */
export function buildChatTeamCatalog(
  extraTeams: TeamTemplate[],
  allowDevelopmentTeams = false,
): ChatTeamItem[] {
  const seen = new Set(CORE_CHAT_TEAMS.map((t) => t.id));
  const extra: ChatTeamItem[] = [];

  for (const team of extraTeams) {
    if (seen.has(team.id)) continue;
    if (team.comingSoon && !allowDevelopmentTeams) continue;
    seen.add(team.id);
    extra.push({
      id: team.id,
      name: team.name,
      specialty: team.agents[0]?.role || 'Especialistas de IA',
      shortDescription: team.description,
      category: team.isCustom ? 'Personalizado' : 'Especialistas',
      badge: team.comingSoon ? 'Novo' : undefined,
      popularityScore: 70,
      isNew: Boolean(team.isCustom || team.comingSoon),
      keywords: [team.name, team.description, ...team.agents.map((a) => `${a.name} ${a.role}`)],
      mode: team.usesReelsStudio ? 'reels' : team.usesWizard ? 'influencer' : 'squad',
      squadId: team.id,
      comingSoon: team.comingSoon,
    });
  }

  return [...CORE_CHAT_TEAMS, ...extra];
}

function normalize(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Searches and filters teams by name, specialty, function, category, popularity, or recommendation. */
export function searchChatTeams(
  teams: ChatTeamItem[],
  query: string,
  filter: ChatDiscoveryFilter = 'all',
): ChatTeamItem[] {
  const q = normalize(query);

  let filtered = teams.filter((team) => {
    if (filter === 'em_alta') return team.badge === 'Em alta' || team.popularityScore >= 92;
    if (filter === 'recomendados') return Boolean(team.recommended);
    if (filter === 'populares') return team.popularityScore >= 85 || team.badge === 'Mais populares' || team.badge === 'Mais utilizados';
    if (filter === 'novos') return Boolean(team.isNew || team.badge === 'Novo');
    return true;
  });

  if (q) {
    const terms = q.split(/\s+/).filter(Boolean);
    filtered = filtered.filter((team) => {
      const hay = normalize(
        `${team.name} ${team.specialty} ${team.shortDescription} ${team.category} ${team.badge ?? ''} ${team.keywords.join(' ')}`,
      );
      return terms.every((term) => hay.includes(term));
    });
  }

  return [...filtered].sort((a, b) => b.popularityScore - a.popularityScore);
}

/** Detects automatically when a natural-language chat message belongs to the Time Publicitário. */
export function detectAdvertisingIntent(text: string): boolean {
  const clean = normalize(text);
  if (!clean) return false;

  const patterns = [
    /\bvideo publicitario\b/,
    /\banuncio cinematografico\b/,
    /\banuncio em video\b/,
    /\banuncio para\b/,
    /\bcriar um anuncio\b/,
    /\bfazer um anuncio\b/,
    /\bpropaganda\b/,
    /\bcomercial para\b/,
    /\bcomercial do\b/,
    /\breels de \d+\s*segundos\b/,
    /\bvideo de \d+\s*segundos\b/,
    /\banalise este produto e crie uma campanha\b/,
    /\bvideo com (um )?influenciador\b/,
    /\bvideo com avatar\b/,
    /\btime publicitario\b/,
    /\bstoryboard\b.*\b(produto|anuncio|video|marca)\b/,
    /\bcrie um video\b.*\b(produto|marca|campanha|conversao|instagram|tiktok|lancamento)\b/,
    /\bfaca um video\b.*\b(produto|marca|campanha|conversao|instagram|tiktok|lancamento)\b/,
  ];

  return patterns.some((rx) => rx.test(clean));
}
