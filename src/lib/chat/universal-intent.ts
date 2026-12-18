export type UniversalIntent =
  | { kind: 'domain'; target?: string }
  | { kind: 'inpi'; target?: string }
  | { kind: 'logo' }
  | { kind: 'album'; subject?: 'pet' | 'bebe' | 'produto' | 'familia' | 'mulher' | 'homem'; christmas: boolean }
  | { kind: 'web' }
  | { kind: 'other' };

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const action = /\b(quero|preciso|criar|crie|fazer|faca|gerar|gere|abrir|abra|ver|mostre|consultar|consulte|verificar|verifique|checar|cheque|pesquisar|pesquise|buscar|busque|confira|esta|tem)\b/;
export function extractDomain(text: string): string | undefined {
  return text.match(/\b(?:www\.)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z]{2,15}){1,2})\b/i)?.[1]?.toLowerCase();
}
function namedTarget(text: string): string | undefined {
  const quoted = text.match(/["“”']([^"“”']{2,60})["“”']/)?.[1];
  const after = text.match(/\b(?:marca|nome)\s+(?:chamad[ao]\s+)?([^?!.\n]{2,60})/i)?.[1];
  const target = (quoted ?? after)?.trim().replace(/\s+(?:no|na)\s+INPI$/i, '');
  return target && !/^(minha|meu|uma|um|registrada|dispon[ií]vel)(\s|$)/i.test(target) ? target : undefined;
}
export function detectUniversalIntent(text: string): UniversalIntent {
  const clean = normalize(text);
  const asks = action.test(clean);
  const short = clean.trim().replace(/[.!?]+$/, '');
  if (/^(logo|logotipo|logomarca)$/.test(short)) return { kind: 'logo' };
  if (/^dominios?$/.test(short)) return { kind: 'domain' };
  if (short === 'inpi') return { kind: 'inpi' };
  const lookup = /\b(consult\w*|verific\w*|chec\w*|pesquis\w*|busc\w*|disponivel|liberado|registrad\w*)\b/.test(clean);
  const educational = /^\s*(como|o que|qual a diferenca|explique|por que)\b/.test(clean);
  if (!educational && (lookup || /\bver\b/.test(clean)) && /\binpi\b/.test(clean)) return { kind: 'inpi', target: namedTarget(text) };
  if (!educational && (lookup || /\bver\b/.test(clean)) && (/\bdominios?\b/.test(clean) || extractDomain(text)) && !/\b(concorrentes?|analise|analisar)\b/.test(clean)) return { kind: 'domain', target: extractDomain(text) ?? namedTarget(text) };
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

export function resolveLookupFollowUp(text: string, pending: 'domain' | 'inpi' | null): UniversalIntent {
  const explicit = detectUniversalIntent(text);
  if (explicit.kind !== 'other' || !pending) return explicit;
  const target = text.trim();
  if (target.length < 2 || target.length > 60 || /[?!\n]/.test(target) || action.test(normalize(target)) || /^(sim|nao|cancelar|pare|voltar|obrigad[oa])$/i.test(normalize(target))) return explicit;
  return { kind: pending, target: pending === 'domain' ? extractDomain(target) ?? target : target };
}
