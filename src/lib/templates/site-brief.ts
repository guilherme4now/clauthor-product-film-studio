/** Normalize site-specific language, without changing the global Brand classifier. */
export const normalizeSiteText = (value:string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const prefix = /^(?:(?:eu\s+)?(?:quero|preciso(?:\s+de)?)\s+)?(?:(?:criar|crie|cria|fazer|faça|faca|faz|montar|monte|gere|gerar|um|uma|de)\s+)*(?:site|website|landing\s+page)\b(?:\s+(?:para|de|do|da|sobre)\b)?\s*/i;
export function cleanSiteBrief(raw:string) {
  return raw.trim().replace(prefix,'').replace(/^(?:um|uma|meu|minha|o|a)\s+/i,'').replace(/[.?!]+$/,'').trim().slice(0,300);
}
export function isExplicitSiteBrief(raw:string) { return prefix.test(raw.trim()); }
export function isSaasBrief(raw:string) {
  return /\b(?:saas|software\s+(?:as\s+a\s+service|como\s+servico))\b/.test(normalizeSiteText(raw));
}
export function isOtherSiteIntent(raw:string) {
  const text=normalizeSiteText(raw);
  return /[?\n]/.test(raw)||/^(?:ia|nome|cor|titulo|whatsapp|instagram|facebook)\s*:/i.test(text)||/^(?:mude|troque|altere|edite|ajuste|nao|como|quanto|qual|por que|desfaca|desfazer|ia:|nome:|cor:|titulo:|whatsapp:|instagram:|facebook:|analise|pesquise|consulte|verifique|registre|compre|publique|publicar|baixar|salvar|ajuda|obrigad[oa]|oi|ola|bom dia|boa tarde|boa noite)\b/.test(text)
    || /^(?:(?:eu )?(?:quero|preciso|gostaria de)\s+)?(?:crie|criar|cria|fazer|faca|faz|montar|monte|lancar|lance)\s+(?:(?:uma|minha|a minha|a)\s+)?(?:nova\s+)?marca\b/.test(text)
    || /^(?:(?:quero|crie|criar|cria|gerar|gere|faca|faz|fazer)\s+(?:um |uma |meu |minha )?)?(?:logo|logotipo|mockup|influencer|15 postagens|postagens|marca completa|dominio|inpi)\b/.test(text);
}
