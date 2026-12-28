/** Only explicit catalog commands change the model search, never free-form edit requests. */
export function extractSiteCatalogQuery(message: string): string | null {
  const text = message.trim();
  if (/^(?:todos os modelos|mostrar todos os modelos|limpar busca|voltar aos modelos)[.!]?$/i.test(text)) return '';
  const search = text.match(/^(?:(?:buscar|procure|pesquisar|mostr[ae]r?|ver|filtrar)\s+)?(?:os\s+)?modelos(?:\s+de\s+site)?(?:\s+(?:para|de|por)\s+(.+))?[.!]?$/i);
  const site = text.match(/^(?:(?:quero|preciso)\s+)?(?:(?:criar|fazer|montar|um|de)\s+)*(?:site|website)\s+(?:para|de)\s+(.+)$/i);
  const raw = search ? search[1] ?? '' : site?.[1];
  if (raw === undefined) return null;
  return raw.replace(/^(?:um[ a]?|uma|meu|minha|o|a)\s+/i, '').replace(/[.?!]+$/, '').trim().slice(0, 100);
}
