import { BRANDING_CATALOG_ENTRIES } from '@/lib/branding/segment-catalog';
import { BRANDING_SEGMENT_PROFILES, detectSegmentFromFilenameOrText, type BrandingSegmentId } from '@/lib/branding/segment-intelligence';
import { VISIBLE_IMPORTED_SITE_TEMPLATES, type ImportedSiteTemplate } from './imported-site-templates';

import { cleanSiteBrief, isSaasBrief, normalizeSiteText as normalize } from './site-brief';

// Some older models were tagged with their broad sector. Their content is
// more specific; don't advertise, for example, a language school as a regular school.
function actualSegment(template: ImportedSiteTemplate): string {
  switch (template.id) {
    case 'fala-mundo': return 'idiomas';
    case 'viva-pet': return 'veterinaria';
    case 'clareza-financeira': return 'consultoria-financeira';
    default: return template.segment;
  }
}

// Structural compatibility, not interchangeable business content. Never
// infer that two specialties have the same dishes, treatments or offerings.
const compatibleBases: Partial<Record<BrandingSegmentId, readonly string[]>> = {
  churrascaria: ['restaurante'],
  bar: ['restaurante'],
  'delivery-alimentos': ['restaurante'],
  'frango-frito': ['hamburgueria', 'restaurante'],
  donuteria: ['padaria'],
  confeitaria: ['padaria'],
  sorveteria: ['acai'],
  escola: ['idiomas'],
  'escola-infantil': ['escola', 'idiomas'],
  universidade: ['escola', 'idiomas'],
  'escola-musica': ['idiomas'],
  'escola-danca': ['idiomas'],
  'cursos-online': ['cursos-profissionais', 'infoprodutor'],
  'escola-futebol': ['academia'],
  psicologia: ['clinica'],
  'consultoria-financeira': ['consultoria'],
  contabilidade: ['consultoria'],
  consultoria: ['consultoria-financeira'],
  'aluguel-temporada': ['imobiliaria'],
  chale: ['hotel', 'imobiliaria'],
  resort: ['hotel'],
  ecommerce: ['produtos'],
  'produtos-luxo': ['produtos'],
  'produtos-naturais': ['produtos'],
};

function compatibleSegments(target: BrandingSegmentId): readonly string[] {
  if (target.startsWith('restaurante-')) return ['restaurante'];
  const explicit = compatibleBases[target];
  if (explicit) return explicit;
  const group = BRANDING_CATALOG_ENTRIES.find(({ entry }) => entry[0] === target);
  // Only a genuinely generic parent within the same sector is safe. Taxonomy
  // styling bases (e.g. technology for education) are not site recommendations.
  const genericParents = new Set(['clinica', 'salao', 'moda', 'imobiliaria', 'pet', 'tech', 'academia', 'produtos']);
  if (group && genericParents.has(group.base) && group.base !== target &&
      BRANDING_CATALOG_ENTRIES.some(({ group: id, entry }) => id === group.group && entry[0] === group.base)) return [group.base];
  return [];
}

export type SiteCatalogMatch = {
  templates: ImportedSiteTemplate[];
  target: string | null;
  kind: 'all' | 'exact' | 'text' | 'adaptation' | 'none';
};

export function matchSiteCatalog(raw: string, catalog: readonly ImportedSiteTemplate[] = VISIBLE_IMPORTED_SITE_TEMPLATES): SiteCatalogMatch {
  const brief = cleanSiteBrief(raw);
  const query = normalize(brief);
  if (!query) return { templates: [...catalog], target: null, kind: 'all' };
  const byName = catalog.filter(template => normalize(template.name) === query || normalize(template.id) === query);
  if (byName.length) return { templates: byName, target: null, kind: 'text' };
  // The user's explicit product type takes precedence over its customer's
  // industry: software for restaurants is not a restaurant website.
  if (isSaasBrief(brief)) {
    const specialized = !/^(?:saas|software as a service|software como servico)$/.test(query);
    const specialty: Partial<Record<ImportedSiteTemplate['id'], RegExp>> = {
      ledgerline: /\b(fintech|financeir[oa]s?|banco|credito|financas|pagamentos?)\b/,
      'saldo-claro': /\b(fintech|financeir[oa]s?|banco|credito|financas|pagamentos?)\b/,
      'pulso-social': /\b(redes sociais|social media|conteudo|publicacoes)\b/,
      'carta-fluxo': /\b(e[- ]?mail|crm|newsletter|automacao de marketing)\b/,
    };
    const relevant = catalog.filter(template => actualSegment(template)==='saas' && (!specialized || !specialty[template.id] || specialty[template.id]!.test(query)));
    return { templates:relevant, target:specialized?brief:'SaaS', kind:relevant.length?(specialized?'adaptation':'exact'):'none' };
  }
  // A precise site specialty can disambiguate a short label that the broader
  // marketing classifier otherwise treats as a tie (e.g. clinic vs aesthetics).
  const specialtyAliases: [RegExp, BrandingSegmentId][] = [
    [/^(?:clinica|centro|estudio) de estetica(?:\b|$)/, 'estetica'],
    [/^(?:locadora de (?:veiculos|carros)|aluguel de carros)(?:\b|$)/, 'locadora'],
    [/^(?:massoterapia|massagem relaxante)(?:\b|$)/, 'spa'],
    [/^auto[- ]?pecas(?:\b|$)/, 'autopecas'],
  ];
  const detected = specialtyAliases.find(([pattern])=>pattern.test(query))?.[1] ?? detectSegmentFromFilenameOrText(brief);
  if (detected) {
    const label = BRANDING_SEGMENT_PROFILES[detected].label;
    const exact = catalog.filter(template => actualSegment(template) === detected);
    if (exact.length) return { templates: exact, target: label, kind: 'exact' };
    const parents = compatibleSegments(detected);
    const bases = parents.flatMap(parent => catalog.filter(template => actualSegment(template) === parent));
    if (bases.length) return { templates: [...new Set(bases)], target: label, kind: 'adaptation' };
    // A detected specialty without a compatible model must not silently pick
    // another industry (or show a sibling's imagery as a finished site).
    return { templates: [], target: label, kind: 'none' };
  }
  const text = catalog.filter(template =>
    normalize(template.name + ' ' + template.label + ' ' + template.segment).includes(query));
  return { templates: text, target: null, kind: text.length ? 'text' : 'none' };
}
