export type LookupKind = 'domain' | 'inpi' | 'both';
export type LookupIntent = { kind: LookupKind; target?: string; domainTarget?: string };
export type PendingLookup = LookupKind | { kind: LookupKind; domainTarget?: string } | null;
export type UniversalIntent =
  | LookupIntent
  | { kind: 'logo' }
  | { kind: 'album'; subject?: 'pet' | 'bebe' | 'produto' | 'familia' | 'mulher' | 'homem'; christmas: boolean }
  | { kind: 'web' }
  | { kind: 'other' };

export const normalizeChatCommand = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\b(domibio|domimio|domino|domnio)\b/g, 'dominio').replace(/\b(impi|npi)\b/g, 'inpi')
  .replace(/\b(infleuncer|influecer|influenc(er|ers)|influenciador[ae]s?)\b/g, 'influencer');
const normalize = normalizeChatCommand;
const action = /\b(quero|preciso|criar|crie|fazer|faca|gerar|gere|abrir|abra|ver|mostre|consultar|consulte|verificar|verifique|checar|cheque|pesquisar|pesquise|buscar|busque|confira|esta|tem)\b/;
export function extractDomain(text: string): string | undefined {
  return text.match(/\b(?:www\.)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z]{2,15}){1,2})\b/i)?.[1]?.toLowerCase();
}
function namedTarget(text: string): string | undefined {
  const quoted = text.match(/["“”']([^"“”']{2,60})["“”']/)?.[1];
  const after = text.match(/\b(?:marca|nome)\s+(?:chamad[ao]\s+)?([^?!.;\n]{2,90})/i)?.[1];
  const afterLookup = text.match(/\b(?:dom[ií]nio|inpi|impi)\s+(?:de|do|da|para)\s+([^?!.;\n]{2,90})/i)?.[1];
  const target = (quoted ?? after ?? afterLookup)?.trim()
    .split(/[,;]|\s+(?:no|na)\s+INPI\b|\s+se\b|\s+e\s+(?:(?:o|a|os|as)\s+)?(?:dom[ií]nios?|domibio|inpi|impi|concorrentes?|pesquis[ae]r?|verifi\w*|crie|criar|gere|gerar|site|logo|postagens?|influencer|infleuncer)\b/i)[0]?.trim();
  return target && !/^(minha|meu|uma|um|essa|esta|esse|este|atual|registrada|dispon[ií]vel|tem|se|no|na|de|do|da|para|e|dom[ií]nio|inpi|crie|gere|analise|veja)(\s|$)/i.test(target) ? target.slice(0, 60) : undefined;
}
export function isLookupIntent(intent: UniversalIntent): intent is LookupIntent {
  return intent.kind === 'domain' || intent.kind === 'inpi' || intent.kind === 'both';
}
const instructional = (clean: string) => /^\s*(como|o que|qual a diferenca|explique|por que|nao\s+(?:quero|preciso|gere|gerar|crie|criar|faca|fazer|consulte|consultar|pesquise|verifique))\b/.test(clean);
export function detectUniversalIntent(text: string): UniversalIntent {
  const clean = normalize(text);
  const asks = action.test(clean);
  const short = clean.trim().replace(/[.!?]+$/, '');
  if (/^(logo|logotipo|logomarca)$/.test(short)) return { kind: 'logo' };
  if (/^dominios?$/.test(short)) return { kind: 'domain' };
  if (short === 'inpi') return { kind: 'inpi' };
  const lookup = /\b(consult\w*|verific\w*|chec\w*|pesquis\w*|busc\w*|disponivel|liberado|registrad\w*|analis\w*|confir\w*|veja|ver|tem|existe)\b/.test(clean);
  const educational = instructional(clean);
  const hasInpi = /\binpi\b/.test(clean);
  const hasDomain = /\bdominios?\b/.test(clean) || Boolean(extractDomain(text));
  if (!educational && (lookup || (hasInpi && /\bdominios?\b/.test(clean))) && hasInpi && hasDomain) {
    const domainTarget = extractDomain(text);
    return { kind: 'both', target: namedTarget(text), ...(domainTarget ? { domainTarget } : {}) };
  }
  if (!educational && lookup && hasInpi) return { kind: 'inpi', target: namedTarget(text) };
  if (!educational && lookup && hasDomain && (!/https?:\/\//.test(text) || /\bdominios?\b/.test(clean))) return { kind: 'domain', target: extractDomain(text) ?? namedTarget(text) };
  if (!educational && asks && /\b(logos?|logotipo|logomarca)\b/.test(clean) && !/\b(edite|editar|altere|alterar|troque|mude|refinar|refine|site|website|post|arte|video|album|mockup)\b/.test(clean)) return { kind: 'logo' };
  const album = /\b(album|albuns|ensaio)\b/.test(clean);
  if (!educational && album && (asks || /^(album|ensaio)\b/.test(clean))) {
    const christmas = /\b(natal|natalin\w*|christmas|noel)\b/.test(clean);
    const subject = /\b(pets?|cachorro|gato)\b/.test(clean) ? 'pet' : /\b(bebes?|baby|newborn|recem.nascid[oa])\b/.test(clean) ? 'bebe' : /\b(produtos?)\b/.test(clean) ? 'produto' : /\b(casal|familia)\b/.test(clean) ? 'familia' : /\b(mulher|feminino|feminina)\b/.test(clean) ? 'mulher' : /\b(homem|masculino)\b/.test(clean) ? 'homem' : undefined;
    return { kind: 'album', subject, christmas };
  }
  if (!educational && (/\b(pesquis\w*|busc\w*)\b.*\b(web|internet|concorrentes?|mercado)\b/.test(clean) || /\b(analise|analisar|leia|ler|extraia|extrair)\b/.test(clean) && /https?:\/\//.test(text))) return { kind: 'web' };
  return { kind: 'other' };
}

export function resolveLookupFollowUp(text: string, pending: PendingLookup): UniversalIntent {
  const explicit = detectUniversalIntent(text);
  if (explicit.kind !== 'other' || !pending) return explicit;
  const target = text.trim();
  if (target.length < 2 || target.length > 60 || /[?!\n]/.test(target) || action.test(normalize(target)) || instructional(normalize(target)) || /^(sim|nao|cancelar|pare|voltar|obrigad[oa])$/i.test(normalize(target))) return explicit;
  const kind = typeof pending === 'string' ? pending : pending.kind;
  if (kind !== 'domain' && extractDomain(target)) return explicit;
  const domainTarget = typeof pending === 'object' ? pending.domainTarget : undefined;
  return { kind, target: kind === 'domain' ? extractDomain(target) ?? target : target, ...(domainTarget ? { domainTarget } : {}) };
}

export type BrandChatAction = 'new_brand' | 'names' | 'logo' | 'identity' | 'influencer' | 'posts' | 'monthly' | 'website' | 'edit_website' | 'references' | 'mockups' | 'dna' | 'brandbook' | 'research';
export const BRAND_ACTION_LABELS: Record<BrandChatAction, string> = {
  new_brand: 'Nova marca', names: 'Naming', logo: 'Logo', identity: 'Identidade visual',
  influencer: 'Influencer IA', posts: '15 artes e posts', monthly: 'Planejamento de campanha',
  website: 'Site', edit_website: 'Editar site', references: 'Referências', mockups: 'Mockups',
  dna: 'Brand DNA', brandbook: 'Manual da marca', research: 'Pesquisar concorrentes',
};
export function detectBrandChatActions(text: string): BrandChatAction[] {
  const clean = normalize(text);
  if (instructional(clean)) return [];
  const actions: BrandChatAction[] = [];
  const add = (type: BrandChatAction, match: boolean) => { if (match) actions.push(type); };
  const wants = /\b(cri\w*|ger\w*|fac[ao]|fazer|quero|mont\w*|desenvolv\w*|edit\w*|alter\w*|mud\w*|ajust\w*|atualiz\w*|melhor\w*|revise|refin\w*|abr\w*|veja|mostre|planej\w*|sugir\w*|lanc\w*)\b/.test(clean);
  const edit = /\b(edit\w*|alter\w*|mud\w*|ajust\w*|atualiz\w*|troqu\w*|troc\w*)\b/.test(clean);
  const site = /\b(site|website|landing page|pagina)\b/.test(clean);
  add('new_brand', /\b(criar|crie|lancar|lance|montar|monte|desenvolver|desenvolva|quero)\s+(?:uma\s+)?(?:nova\s+)?marca\b/.test(clean));
  add('names', (wants || /\b(novos|outros|mais) nomes\b/.test(clean)) && /\b(nomes?|naming)\b/.test(clean) && !isLookupIntent(detectUniversalIntent(text)));
  add('logo', !(site && edit) && (wants || /^(logo|logotipo|logomarca)$/.test(clean)) && /\b(logos?|logotipo|logomarca)\b/.test(clean));
  add('identity', wants && /\b(identidade visual|paleta|tipografia)\b/.test(clean));
  add('influencer', /\binfluencer\b|\bapresentador[ae] (virtual|ia|de ia)\b/.test(clean) && (wants || /\b(influencer ia|foto|video)\b/.test(clean)));
  const monthly = /\b(mensal|mensais|proximo mes|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|calendario)\b/.test(clean) && /\b(campanhas?|posts?|postagens?|conteudo|planejamento|calendario)\b/.test(clean);
  add('monthly', monthly);
  add('posts', !monthly && (wants || /\b15\s+(artes|posts|postagens)\b/.test(clean)) && /\b(posts?|postagens?|artes?|campanhas? de (social|instagram))\b/.test(clean));
  add('edit_website', site && edit);
  add('website', site && !edit && wants && (!isLookupIntent(detectUniversalIntent(text)) || /\b(crie|criar|gere|gerar|monte|montar|faca|fazer)\b[^,;.]{0,36}\b(site|website|landing page)\b/.test(clean)));
  add('references', wants && /\breferencias?\b/.test(clean));
  add('mockups', wants && /\bmockups?\b/.test(clean));
  add('dna', wants && /\b(?:brand dna|dna da marca|dna)\b/.test(clean));
  add('brandbook', wants && /\b(manual da marca|brandbook|brand book|kit de marca)\b/.test(clean));
  add('research', /\b(concorrentes?|concorrencia)\b/.test(clean) && /\b(pesquis\w*|analis\w*|verific\w*|veja|ver|busc\w*|confir\w*|consult\w*)\b/.test(clean));
  return actions;
}
export function hasBrandContext(text: string): boolean {
  return /\b(marca|minha empresa|meu negocio|brand studio|branding|brand dna)\b/.test(normalize(text));
}
export function activeLookupTarget(intent: LookupIntent, approvedName?: string): string | undefined {
  return intent.target ?? approvedName;
}
