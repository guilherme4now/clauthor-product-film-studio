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

/** An action alone is not a briefing. Keep genuinely unknown/specialized business descriptions. */
export function isBareNewBrandCommand(text: string): boolean {
  const clean = normalize(text).replace(/[,;:.!?]+/g, ' ').trim().replace(/\s+/g, ' ');
  return /^(?:(?:eu )?(?:quero|preciso|gostaria de|vamos)\s+)?(?:(?:criar|crie|cria|fazer|faca|faz|montar|monte|desenvolver|desenvolva|lancar|lance|iniciar|inicie|gerar|gere)\s+)?(?:(?:uma?|a minha|minha|a)\s+)?(?:nova\s+)?marca(?:\s+(?:nova|completa|inteira|do zero|do inicio|para mim|pra mim|para meu negocio|para minha empresa|por favor))*$/.test(clean);
}
export function isBareNamingCommand(text: string): boolean {
  return /^(?:(?:eu )?(?:quero|preciso|gostaria de|me de|me sugira|sugira|sugerir|crie|criar|cria|gere|gerar|faca|faz|fazer)\s+)*(?:\d{1,2}\s+)?(?:novos?\s+)?(?:nomes?|naming)(?:\s+(?:para (?:a|minha|uma) marca|por favor))*[.!?]?$/i.test(normalize(text).trim());
}

/** Only an explicitly given name is prefilled; "marca para sushi" is not a name. */
export function explicitNewBrandBrief(text: string): { name: string; segment: string } | null {
  const match = text.match(/\bmarca(?:\s+(?:nova|completa))*\s+(?:chamad[ao]|com o nome|de nome|se chama)\s+(.+)/i);
  if (!match) return null;
  const raw = match[1].trim();
  const quoted = raw.match(/^["“']([^"”']{2,60})["”'](.*)$/);
  const split = quoted ? [quoted[1], quoted[2].replace(/^\s*[,;.:]?\s*(?:para|no segmento de|do segmento de)?\s*/i, '')] : raw.split(/\s+(?:para|no segmento de|do segmento de)\s+|\s*[,;]\s*/i, 2);
  const name = split[0].trim().replace(/[.!?]+$/, '').trim();
  if (name.length < 2 || name.length > 60) return null;
  return { name, segment: (split[1] || '').trim().slice(0, 400) };
}
const action = /\b(quero|preciso|criar|crie|cria|fazer|faca|faz|gerar|gere|abrir|abra|ver|mostre|consultar|consulte|verificar|verifique|checar|cheque|pesquisar|pesquise|buscar|busque|confira|esta|tem)\b/;
export function extractDomain(text: string): string | undefined {
  return text.match(/\b(?:www\.)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z]{2,15}){1,2})\b/i)?.[1]?.toLowerCase();
}
export function namedBrandTarget(text: string): string | undefined {
  const quoted = text.match(/(?:marca|nome|inpi|dom[ií]nio)\s+(?:(?:chamad[ao]|de|do|da|para)\s+)?["“”']([^"“”']{2,60})["“”']/i)?.[1];
  const after = text.match(/\b(?:marca|nome)\s+(?:(?:completa|nova)\s+)?(?:chamad[ao]\s+)?([^?!.;\n]{2,90})/i)?.[1];
  const afterLookup = text.match(/\b(?:dom[ií]nio|inpi|impi)\s+(?:de|do|da|para)\s+([^?!.;\n]{2,90})/i)?.[1];
  const target = (quoted ?? after ?? afterLookup)?.trim()
    .split(/[,;]|\s+(?:no|na)\s+INPI\b|\s+se\b|\s+e\s+(?:(?:o|a|os|as)\s+)?(?:dom[ií]nios?|domibio|inpi|impi|concorrentes?|pesquis[ae]r?|consult\w*|verifi\w*|crie|criar|gere|gerar|site|logo|postagens?|influencer|infleuncer)\b/i)[0]?.trim();
  return target && !/^(minha|meu|uma|um|essa|esta|esse|este|atual|com|para|que|deve|registrada|dispon[ií]vel|tem|se|no|na|de|do|da|para|e|dom[ií]nio|inpi|crie|gere|analise|veja)(\s|$)/i.test(target) ? target.slice(0, 60) : undefined;
}
export function isLookupIntent(intent: UniversalIntent): intent is LookupIntent {
  return intent.kind === 'domain' || intent.kind === 'inpi' || intent.kind === 'both';
}
export const isPriceQuestion = (text: string) => /^\s*(?:quanto(?: custa| vou pagar| fica| cobrar)|qual(?: e)? (?:o (?:preco|valor|custo)|a (?:mensalidade|taxa))|tem custo|e gratis)\b/.test(normalize(text));
export const isChatQuestion = (text: string) => isPriceQuestion(text) || /^\s*(quanto tempo|como funciona|posso|consigo)\b/.test(normalize(text));
const instructional = (clean: string) => isChatQuestion(clean) || /^\s*(como|o que|qual a diferenca|explique|por que|nao\s+(?:quero|preciso|gere|gerar|crie|criar|cria|faca|fazer|faz|consulte|consultar|pesquise|verifique))\b/.test(clean);
function positiveCommand(text: string): string {
  if (!/^\s*nao\b/.test(normalize(text))) return text;
  return text.match(/[,;]\s*(?:(?:mas|s[oó]|apenas)\s+)*(?=(?:consulte|verifique|pesquise|analise|crie|cria|criar|gere|faca|faça|faz|fazer|abra)\b)(.+)/i)?.[1] ?? text;
}
export type ChatApp = 'gmail' | 'drive' | 'calendar' | 'github' | 'slack' | 'notion' | 'other';
export function detectChatApp(text: string): ChatApp | undefined {
  const clean = normalize(text);
  if (instructional(clean)) return undefined;
  // An agenda on a clinic's site, an email business or a Drive landing page
  // is not an instruction to connect the customer's Google account.
  const creativeBrief = /\b(quero|preciso|criar|crie|cria|gerar|gere|faca|faz|fazer|montar|monte|desenvolver|desenvolva)\b[^;.!?]{0,55}\b(marca|nomes?|logos?|logotipo|site|website|landing page|mockups?|posts?|postagens?|artes?|campanha|influencer|ugc|video)\b/.test(clean);
  const accountFirst = /^\s*(?:(?:eu )?(?:quero|preciso|gostaria de)\s+)?(?:conect\w*|integr\w*|sincroniz\w*|autoriz\w*|acesse|abra|leia|ler|confira|consult\w*|pesquis\w*|busc\w*|envie|enviar|respond\w*)\b/.test(clean);
  if (creativeBrief && !accountFirst) return undefined;
  const route = /\b(conect\w*|integr\w*|sincroniz\w*|autoriza\w*|leit\w*|leia|ler|confira|consult\w*|ver|mostre|pesquis\w*|busc\w*|envie|enviar|responda|respond\w*|salve|salvar|agend\w*|abra|acesse|quero|meus|minhas)\b/.test(clean);
  if (!route && !/^(gmail|google drive|google agenda|google calendar|github|slack|notion|apps|plugins|mcp|integracoes)$/.test(clean.trim())) return undefined;
  if (/\b(gmail|e-mails?|emails?|caixa de entrada)\b/.test(clean)) return 'gmail';
  if (/\b(google drive|drive)\b/.test(clean)) return 'drive';
  if (/\b(google (?:agenda|calendar)|agenda|calendar)\b/.test(clean)) return 'calendar';
  if (/\b(github|slack|notion)\b/.test(clean)) return clean.match(/\b(github|slack|notion)\b/)![1] as 'github' | 'slack' | 'notion';
  if (/\b(?:conect\w*|integr\w*|sincroniz\w*|autoriza\w*|abra|acesse)\b/.test(clean) && /\b(google|canva|figma|whatsapp|n8n|mercado pago|elevenlabs)\b/.test(clean) || /^(?:apps|plugins|mcp|integracoes)$/.test(clean.trim())) return 'other';
  return undefined;
}
export function isProjectHistoryCommand(text: string): boolean {
  return /\b(meus projetos|minhas marcas|historico (?:de|das) marcas|marca (?:de ontem|criada ontem)|retom\w* (?:minha|meu|a|o) (?:marca|projeto))\b/.test(normalize(text));
}
export function isContextualEdit(text: string): boolean {
  return !instructional(normalize(text)) && /\b(edite|edita|altere|alterar|troque|trocar|mude|mudar|ajuste|deixe|melhore|refine|faz (?:ela|ele)|faca (?:ela|ele))\b/.test(normalize(text));
}
export function isCancelCommand(text: string): boolean { return /^(?:cancelar|cancele|pare|esquece|deixa pra la)[.!]?$/i.test(normalize(text).trim()); }
export function detectUniversalIntent(text: string): UniversalIntent {
  const clean = normalize(text);
  // A negated first clause must not suppress an explicit, positive second request.
  const positive = positiveCommand(text);
  if (positive !== text) return detectUniversalIntent(positive);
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
    return { kind: 'both', target: namedBrandTarget(text), ...(domainTarget ? { domainTarget } : {}) };
  }
  if (!educational && lookup && hasInpi) return { kind: 'inpi', target: namedBrandTarget(text) };
  if (!educational && lookup && hasDomain && (!/https?:\/\//.test(text) || /\bdominios?\b/.test(clean))) return { kind: 'domain', target: extractDomain(text) ?? namedBrandTarget(text) };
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
  if (detectChatApp(target) || isProjectHistoryCommand(target) || isContextualEdit(target) || isCancelCommand(target) || detectBrandChatActions(target).length > 0 || target.length < 2 || target.length > 60 || /[?!\n]/.test(target) || action.test(normalize(target)) || instructional(normalize(target)) || /^(sim|nao|cancelar|pare|voltar|obrigad[oa])$/i.test(normalize(target))) return explicit;
  const kind = typeof pending === 'string' ? pending : pending.kind;
  if (kind !== 'domain' && extractDomain(target)) return explicit;
  const domainTarget = typeof pending === 'object' ? pending.domainTarget : undefined;
  return { kind, target: kind === 'domain' ? extractDomain(target) ?? target : target, ...(domainTarget ? { domainTarget } : {}) };
}

export type BrandChatAction = 'new_brand' | 'names' | 'logo' | 'identity' | 'influencer' | 'posts' | 'monthly' | 'website' | 'edit_website' | 'references' | 'mockups' | 'dna' | 'brandbook' | 'research';
export const BRAND_ACTION_LABELS: Record<BrandChatAction, string> = {
  new_brand: 'Nova marca', names: 'Naming', logo: 'Logo', identity: 'Identidade visual',
  influencer: 'UGC', posts: '15 artes e posts', monthly: 'Planejamento de campanha',
  website: 'Site', edit_website: 'Editar site', references: 'Referências', mockups: 'Mockups',
  dna: 'Brand DNA', brandbook: 'Manual da marca', research: 'Pesquisar concorrentes',
};
export function detectBrandChatActions(text: string): BrandChatAction[] {
  const positive = positiveCommand(text);
  if (positive !== text) return detectBrandChatActions(positive);
  const clean = normalize(text);
  if (instructional(clean) || detectChatApp(text)) return [];
  const actions: BrandChatAction[] = [];
  const add = (type: BrandChatAction, match: boolean) => { if (match) actions.push(type); };
  const wants = /\b(cri\w*|ger\w*|fac[ao]|faz|fazer|quero|mont\w*|desenvolv\w*|edit\w*|alter\w*|mud\w*|ajust\w*|atualiz\w*|melhor\w*|revise|refin\w*|abr\w*|veja|mostre|planej\w*|sugir\w*|lanc\w*|me de|deixe|troqu\w*|troc\w*|coloque|public\w*)\b/.test(clean);
  const edit = /\b(edit\w*|alter\w*|mud\w*|ajust\w*|atualiz\w*|troqu\w*|troc\w*)\b/.test(clean);
  const site = /\b(site|website|landing page|pagina)\b/.test(clean);
  const businessBrief = /\b(?:quero|pretendo|vou|preciso)\s+(?:abrir|montar|criar|lancar|ter)\s+(?:um|uma|meu|minha)\s+(?:restaurante|cafeteria|padaria|loja|clinica|barbearia|hamburgueria|pizzaria|empresa|negocio|academia|salao|escritorio|pet shop|mercado)\b/.test(clean);
  add('new_brand', isBareNewBrandCommand(text) || businessBrief || /\b(criar|crie|cria|fazer|faca|faz|lancar|lance|montar|monte|desenvolver|desenvolva|quero)\s+(?:(?:uma|a minha|minha|a)\s+)?(?:nova\s+)?marca\b/.test(clean));
  add('names', (isBareNamingCommand(text) || wants || /\b(novos|outros|mais) nomes\b/.test(clean)) && /\b(nomes?|naming)\b/.test(clean) && !isLookupIntent(detectUniversalIntent(text)));
  add('logo', !(site && edit) && (wants || /^(logo|logotipo|logomarca)$/.test(clean)) && /\b(logos?|logotipo|logomarca)\b/.test(clean));
  add('identity', wants && /\b(identidade visual|paleta|tipografia)\b/.test(clean));
  add('influencer', /\b(influencer|ugc)\b|\bapresentador[ae] (virtual|ia|de ia)\b/.test(clean) && (wants || /\b(influencer ia|ugc|foto|video)\b/.test(clean)));
  const monthly = /\b(mensal|mensais|proximo mes|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|calendario)\b/.test(clean) && /\b(campanhas?|posts?|postagens?|conteudo|planejamento|calendario)\b/.test(clean);
  add('monthly', monthly);
  add('posts', !monthly && (wants || /\b15\s+(artes|posts|postagens)\b/.test(clean)) && /\b(posts?|postagens?|artes?|campanhas? de (social|instagram))\b/.test(clean));
  add('edit_website', site && edit);
  add('website', site && !edit && wants && (!isLookupIntent(detectUniversalIntent(text)) || /\b(crie|criar|cria|gere|gerar|monte|montar|faca|faz|fazer)\b[^,;.]{0,36}\b(site|website|landing page)\b/.test(clean)));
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
