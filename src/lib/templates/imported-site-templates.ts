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
  { id: 'ironworks', name: 'Ironworks', label: 'Academias e fitness', segment: 'academia', pages: 1 },
  { id: 'bedrock', name: 'Bedrock', label: 'Construção e engenharia', segment: 'construtora', pages: 2 },
  { id: 'summit-conf', name: 'Summit', label: 'Eventos e conferências', segment: 'festival', pages: 1 },
] as const;

export type ImportedSiteTemplate = (typeof IMPORTED_SITE_TEMPLATES)[number];
export function importedSiteUrl(id: ImportedSiteTemplate['id']) {
  return `/site-models/${id}/index.html`;
}

/** Original MIT-licensed HTML, CSS and JavaScript; the pinned version matches these demos. */
export function importedSiteSourceUrl(id: ImportedSiteTemplate['id']) {
  return `https://github.com/ColorlibHQ/bootstrap-templates/tree/feebd4716ef5c9149613b3c5a78030c34cbf846d/${id}`;
}
