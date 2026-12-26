import type { AdminBrandingAssetKind, AdminBrandingCategory, AdminBrandingCollection } from './admin-branding-catalog';
import { detectSegmentFromFilenameOrText, type BrandingSegmentId } from './segment-intelligence';

export const MAX_BRAND_REFERENCE_BYTES = 4_000_000;
export const MAX_BRAND_IMAGE_INPUT_BYTES = 15_000_000;
export const BRANDING_KIND_BY_CATEGORY: Record<AdminBrandingCategory, readonly AdminBrandingAssetKind[]> = {
  artes_visuais: ['visual_art'], referencias: ['reference'], videos: ['video'],
  logos: ['logo'], sites_html: ['site_template','html_snippet'],
};
export function collectionAllowsKind(category: AdminBrandingCategory, kind: AdminBrandingAssetKind): boolean {
  return BRANDING_KIND_BY_CATEGORY[category].includes(kind);
}
// The two original curated collections deliberately contain more than one segment.
export function isMixedBuiltinCollection(collection: Pick<AdminBrandingCollection,'id'>): boolean {
  return collection.id === 'builtin-branding-segments-refs' || collection.id === 'builtin-branding-logos';
}
export function collectionMatchesSegment(collection: AdminBrandingCollection, segment: BrandingSegmentId): boolean {
  return collection.segment === segment || collection.items.some(item => item.segment === segment);
}
export function uploadScopeError(collection: AdminBrandingCollection, segment: BrandingSegmentId, kind: AdminBrandingAssetKind): string | null {
  if (isMixedBuiltinCollection(collection)) return 'Crie uma coleção específica do segmento para enviar novos arquivos.';
  if (segment !== collection.segment) return 'O segmento do arquivo deve ser o mesmo da coleção.';
  if (!collectionAllowsKind(collection.category, kind)) return 'O tipo de arquivo deve corresponder à categoria da coleção.';
  return null;
}
export function isAssetInCollectionScope(collection: AdminBrandingCollection, item: AdminBrandingCollection['items'][number]): boolean {
  return collectionAllowsKind(collection.category, item.kind) && (isMixedBuiltinCollection(collection) || item.segment === collection.segment);
}
// Never assign a segment from an unknown or equally ambiguous brief.
export function resolveStrictReferenceSegment(raw: string): BrandingSegmentId | null {
  return detectSegmentFromFilenameOrText(raw);
}

export function detectBrandRasterMime(bytes: Uint8Array): 'image/jpeg'|'image/png'|'image/webp'|null {
  if(bytes.length>=3 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return 'image/jpeg';
  if(bytes.length>=8 && [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)) return 'image/png';
  if(bytes.length>=12 && String.fromCharCode(...bytes.slice(0,4))==='RIFF' && String.fromCharCode(...bytes.slice(8,12))==='WEBP') return 'image/webp';
  return null;
}
