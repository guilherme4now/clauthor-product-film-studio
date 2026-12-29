import { detectSegmentFromFilenameOrText } from '@/lib/branding/segment-intelligence';

/** Only explicit catalog commands change the model search, never free-form edit requests. */
export function extractSiteCatalogQuery(message: string, allowBareSegment = false): string | null {
  const text = message.trim();
  if (/^(?:todos os modelos|mostrar todos os modelos|limpar busca|voltar aos modelos)[.!]?$/i.test(text)) return '';
  const search = text.match(/^(?:(?:buscar|procure|pesquisar|mostr[ae]r?|ver|filtrar)\s+)?(?:os\s+)?modelos(?:\s+de\s+site)?(?:\s+(?:para|de|por)\s+(.+))?[.!]?$/i);
  const site = text.match(/^(?:(?:quero|preciso)\s+)?(?:(?:criar|crie|cria|fazer|faça|faca|montar|monte|gere|gerar|um|uma|de)\s+)*(?:site|website|landing\s+page)\s+(?:para|de)\s+(.+)$/i);
  const raw = search ? search[1] ?? '' : site?.[1];
  if (raw === undefined) {
    // Only while browsing models, a short specialty or description acts as
    // search. Never treat a question or an editing command as a new catalog.
    if (!allowBareSegment || text.length > 100 || /[?\n]/.test(text) || /^(?:mude|troque|altere|edite|ajuste|como|quanto|qual|por que|desfa[cç]a|ia:)/i.test(text)) return null;
    const brief = text.replace(/^(?:eu\s+)?(?:tenho|quero|preciso de)\s+(?:um|uma)\s+/i, '').trim();
    return detectSegmentFromFilenameOrText(brief) ? brief : null;
  }
  return raw.replace(/^(?:um[ a]?|uma|meu|minha|o|a)\s+/i, '').replace(/[.?!]+$/, '').trim().slice(0, 100);
}
