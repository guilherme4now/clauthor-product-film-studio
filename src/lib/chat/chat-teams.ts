import { isChatQuestion } from './universal-intent';
import type { TeamTemplate } from '@/lib/product-squads-data';
import { NATAL_ALBUM_ID, PET_ALBUM_ID, type StudioAlbum } from '@/lib/studio/albums-catalog';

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
  albumId?: string;
  comingSoon?: boolean;
};

export const CHAT_TEAM_GENERAL_ID = 'clauthor-geral';
export const CHAT_TEAM_AD_ID = 'time-publicitario';
export const CHAT_TEAM_PET_ALBUM_ID = 'album-pets';

export const CORE_CHAT_TEAMS: ChatTeamItem[] = [
  {
    id: CHAT_TEAM_GENERAL_ID,
    name: 'Modo Automático',
    specialty: 'Escolhe o melhor time',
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
    comingSoon: true,
  },
  {
    id: CHAT_TEAM_PET_ALBUM_ID,
    name: 'Pets · Coleção de Natal',
    specialty: 'Ensaios natalinos para gato e cachorro',
    shortDescription: 'Coleção temática especial para pets.',
    category: 'Álbuns & Estúdio',
    badge: 'Novo',
    popularityScore: 97,
    recommended: true,
    isNew: true,
    keywords: ['pet', 'pets', 'cachorro', 'gato', 'dog', 'cat', 'álbum', 'natal', 'ensaio', 'foto'],
    mode: 'studio',
    squadId: 'squad-seasonal-studio',
    albumId: PET_ALBUM_ID,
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
    comingSoon: true,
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
    comingSoon: true,
  },
  {
    id: 'squad-influencer-ia',
    name: 'Time de Influencer IA',
    specialty: 'Foto e vídeo com apresentador de IA',
    shortDescription: 'Cria apresentadora virtual realista demonstrando seu produto real.',
    category: 'Publicidade & Vídeo',
    badge: 'Em alta',
    popularityScore: 92,
    recommended: true,
    keywords: ['influenciador', 'influencer', 'foto de influencer', 'vídeo de influencer', 'avatar', 'vídeo', 'ugc', 'publicidade', 'produto'],
    mode: 'influencer',
    squadId: 'squad-influencer-ia',
    comingSoon: true,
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
    comingSoon: true,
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
    comingSoon: true,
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
    comingSoon: true,
  },
  {
    id: 'squad-seasonal-studio',
    name: 'Estúdio de Álbuns',
    specialty: 'Coleções de produto, retratos e temas especiais',
    shortDescription: 'Transforma 1 foto do produto em artes prontas para Reels, Feed e Stories.',
    category: 'Álbuns & Estúdio',
    badge: 'Novo',
    popularityScore: 86,
    isNew: true,
    keywords: ['álbum', 'natal', 'sazonal', 'fotos', 'produto', 'stories', 'feed', 'redes sociais'],
    mode: 'studio',
    squadId: 'squad-seasonal-studio',
  },
  {
    id: 'squad-cfo-lucro',
    name: 'Financeiro & Margem',
    specialty: 'Precificação, margem e retorno',
    shortDescription: 'Analisa lucro líquido, ponto de equilíbrio e orçamento de mídia.',
    category: 'Estratégia & Gestão',
    popularityScore: 82,
    keywords: ['finanças', 'financeiro', 'cfo', 'lucro', 'margem', 'roas', 'estratégia', 'preço'],
    mode: 'squad',
    squadId: 'squad-cfo-lucro',
    comingSoon: true,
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
    comingSoon: true,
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
    comingSoon: true,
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
    comingSoon: true,
  },
];

/** Merges core curated chat teams with custom teams and published Admin studio albums cleanly without duplicates. */
export function buildChatTeamCatalog(
  extraTeams: TeamTemplate[],
  allowDevelopmentTeams = false,
  publishedAlbums: StudioAlbum[] = [],
): ChatTeamItem[] {
  const seen = new Set(CORE_CHAT_TEAMS.map((t) => t.id));
  const extra: ChatTeamItem[] = [];

  // Surface newly created custom albums from Admin directly in the Chat Team Selector
  for (const album of publishedAlbums) {
    if (album.id === PET_ALBUM_ID || album.id === NATAL_ALBUM_ID) continue;
    if (!album.isPublished || !album.showInChat || album.scenes.length === 0) continue;
    const itemId = `album-${album.id}`;
    if (seen.has(itemId) || seen.has(album.id)) continue;
    seen.add(itemId);
    extra.push({
      id: itemId,
      name: album.title,
      specialty: `${album.theme} · ${album.scenes.length} cenários prontos`,
      shortDescription: album.subtitle || `Álbum temático de ${album.theme} pronto para substituir sua foto.`,
      category: 'Álbuns & Estúdio',
      badge: 'Novo',
      popularityScore: 89,
      recommended: true,
      isNew: true,
      keywords: ['álbum', 'album', album.title, album.theme, album.subjectType, 'estúdio', 'fotos'],
      mode: 'studio',
      squadId: 'squad-seasonal-studio',
      albumId: album.id,
    });
  }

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

/** Generates a clear, structured Manus-style arrival briefing when a team joins the chat. */
export function buildTeamArrivalMessage(
  team: Pick<ChatTeamItem, 'name' | 'specialty' | 'mode' | 'albumId'>,
): string {
  if (team.mode === 'ad-team') {
    return [
      '### Time Publicitário pronto',
      'Vamos transformar seu produto em uma campanha completa com roteiro, storyboard e vídeo comercial.',
      '1. Envie a foto do produto ou descreva a ideia principal.',
      '2. Definimos estilo visual, gancho e cenas do storyboard.',
      '3. Você revisa e aprova antes da produção final.',
    ].join('\n');
  }
  if (team.mode === 'influencer') {
    return [
      '### Time de Influencer IA pronto',
      'Vamos criar um vídeo limpo e natural do apresentador mostrando seu produto real.',
      '1. Envie a foto de referência do produto abaixo.',
      '2. Revise e aprove o roteiro de fala sugerido.',
      '3. Geramos o vídeo final pronto para baixar.',
    ].join('\n');
  }
  if (team.mode === 'studio') {
    if (team.albumId === PET_ALBUM_ID) {
      return [
        '### Álbum de Pets pronto',
        'Todos os cenários preservam a pelagem, as cores e a expressão original do seu gato ou cachorro.',
        '1. Envie 1 foto nítida do seu pet abaixo.',
        '2. Escolha os cenários desejados (ou deixe todos selecionados).',
        '3. Gere as fotos e baixe todas juntas em `.ZIP`.',
      ].join('\n');
    }
    return [
      `### ${team.name} pronto`,
      'Vamos produzir o ensaio fotográfico completo preservando cada detalhe real do seu produto.',
      '1. Envie a foto principal do produto abaixo.',
      '2. Selecione o formato ideal e ajuste as cenas se quiser.',
      '3. Gere o álbum e baixe todas as fotos em 1 clique.',
    ].join('\n');
  }
  if (team.mode === 'reels') {
    return [
      '### Time de Conteúdo (Reels) pronto',
      'Vamos montar roteiros e vídeos verticais `9:16` alinhados à identidade da sua marca.',
      '1. Suba suas mídias ou conte o tema central da campanha.',
      '2. Revise os roteiros estruturados aqui na conversa.',
      '3. Aprove para exportar os Reels prontos.',
    ].join('\n');
  }
  return [
    `### ${team.name} pronto`,
    `Especialidade: **${team.specialty}**.`,
    '1. Descreva o objetivo ou anexe materiais de referência abaixo.',
    '2. O time organiza o plano e executa cada etapa ao vivo.',
    '3. Você acompanha e aprova tudo neste mesmo chat.',
  ].join('\n');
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

/** Detects when the user wants the Pet Album (dog or cat photo swap). */
export function detectPetAlbumIntent(text: string): boolean {
  const clean = normalize(text);
  if (!clean) return false;
  const patterns = [
    /\balbum de pet/,
    /\balbum pet\b/,
    /\bfoto(s)? do meu (cachorro|gato|pet)\b/,
    /\bensaio (de |do )?(pet|pets|cachorro|gato)\b/,
    /\bsubstituir (o |meu )?(pet|cachorro|gato)\b/,
    /\bcolocar meu (pet|cachorro|gato)\b/,
    /\b(cachorro|gato) de natal\b/,
    /\bpet de natal\b/,
  ];
  return patterns.some((rx) => rx.test(clean));
}

/** Detects direct requests for AI Influencer photos or videos. */
export function detectInfluencerIntent(text: string): boolean {
  const clean = normalize(text).replace(/\b(infleuncer|influecer|influenciador[ae]s?)\b/g, 'influencer');
  if (!clean || isChatQuestion(text) || /^\s*(como|o que|nao)\b/.test(clean)) return false;
  const patterns = [
    /\bfoto de (um |uma )?influencer\b/,
    /\bfoto com (um |uma )?influencer\b/,
    /\bvideo de (um |uma )?influencer\b/,
    /\binfluencer ia\b/,
    /\bapresentadora (virtual|de ia|ia)\b/,
    /\b(criar|crie|cria|gerar|gere|fazer|faca|faz|quero|montar|monte) (um |uma )?influencer\b/,
  ];
  return patterns.some((rx) => rx.test(clean));
}

/** Detects direct requests for Reels 9:16 production. */
export function detectReelsStudioIntent(text: string): boolean {
  const clean = normalize(text);
  if (!clean) return false;
  const patterns = [
    /\bcriar reels\b/,
    /\bfazer reels\b/,
    /\breels dualidade\b/,
    /\breels 9:16\b/,
    /\broteiro de reels\b/,
    /\btime de conteudo\b/,
  ];
  return patterns.some((rx) => rx.test(clean));
}

/** Detects requests for Seasonal / Studio albums. */
export function detectStudioAlbumIntent(text: string): boolean {
  const clean = normalize(text);
  if (!clean) return false;
  const patterns = [
    /\bpacote de natal\b/,
    /\balbum de natal\b/,
    /\balbum de produto\b/,
    /\bcenario(s)? de natal\b/,
    /\bestudio sazonal\b/,
    /\babrir estudio\b/,
  ];
  return patterns.some((rx) => rx.test(clean));
}

