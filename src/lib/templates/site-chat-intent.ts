import { cleanSiteBrief, isExplicitSiteBrief, isOtherSiteIntent } from './site-brief';

/** Explicit site requests (including unknown sectors) and free descriptions while browsing.
 * Outside the catalog, bare descriptions still belong to normal chat. */
export function extractSiteCatalogQuery(message: string, allowBareSegment = false): string | null {
  const text = message.trim();
  if (/^(?:todos os modelos|mostrar todos os modelos|limpar busca|voltar aos modelos)[.!]?$/i.test(text)) return '';
  if (!text || isOtherSiteIntent(text)) return null;
  const search = text.match(/^(?:(?:buscar|procure|pesquisar|mostr[ae]r?|ver|filtrar)\s+)?(?:os\s+)?modelos(?:\s+de\s+site)?(?:\s+(?:para|de|por)\s+(.+))?[.!]?$/i);
  if (search) return cleanSiteBrief(search[1] ?? '');
  if (isExplicitSiteBrief(text)) return cleanSiteBrief(text);
  if (!allowBareSegment || text.length > 300) return null;
  // Here the user is already in site creation, not general chat. Unknown
  // descriptions must reach the custom-site action instead of becoming dead ends.
  return cleanSiteBrief(text.replace(/^(?:eu\s+)?(?:tenho|quero|preciso de)\s+(?:um|uma)\s+/i,''));
}
