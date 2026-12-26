// Local, pinned upstream source files. These are browsing demos, not published customer sites.
export const IMPORTED_SITE_TEMPLATES = [
  { id: 'tavola', name: 'Tavola', label: 'Restaurantes', segment: 'restaurante', pages: 2 },
  { id: 'havenhomes', name: 'Haven Homes', label: 'Imobiliárias', segment: 'imobiliaria', pages: 2 },
  { id: 'meridian', name: 'Meridian', label: 'Clínicas', segment: 'clinica', pages: 2 },
  { id: 'commerce', name: 'Commerce', label: 'Lojas e produtos', segment: 'produtos', pages: 3 },
  { id: 'lantern', name: 'Lantern', label: 'Hotéis e resorts', segment: 'hotel', pages: 2 },
  { id: 'stratos', name: 'Stratos', label: 'Tecnologia e SaaS', segment: 'tech', pages: 7 },
  { id: 'northmark', name: 'Northmark', label: 'Agências e empresas', segment: 'consultoria', pages: 2 },
  { id: 'atelier', name: 'Atelier', label: 'Portfólios criativos', segment: 'moda', pages: 2 },
  { id: 'drafthouse', name: 'Drafthouse', label: 'Arquitetura e interiores', segment: 'arquitetura', pages: 2 },
  { id: 'forecourt', name: 'Forecourt', label: 'Lojas de veículos', segment: 'loja-veiculos', pages: 2 },
] as const;

export type ImportedSiteTemplate = (typeof IMPORTED_SITE_TEMPLATES)[number];
export function importedSiteUrl(id: ImportedSiteTemplate['id']) {
  return `/site-models/${id}/index.html`;
}
