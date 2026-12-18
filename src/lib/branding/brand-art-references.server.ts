import { storageProvider } from '@/lib/ai/providers.server';
import { listPublishedBrandingCatalogServer } from './admin-branding-catalog.server';
import { resolveStrictReferenceSegment, MAX_BRAND_REFERENCE_BYTES } from './admin-branding-upload-rules';
import type { BrandReferenceAsset } from './reference-library';

const MAX_REFERENCE_BYTES = MAX_BRAND_REFERENCE_BYTES;
const RASTER_TYPE = /^image\/(png|jpeg|webp)$/i;

/** Only resolve trusted storage paths or already-loaded raster data; never fetch user-supplied URLs. */
export async function readBrandReferenceImage(asset: { storagePath?: string | null; previewUrl?: string | null }): Promise<string | undefined> {
  try {
    if (asset.storagePath) {
      const file = await storageProvider.downloadBinary(asset.storagePath);
      if (!file || !RASTER_TYPE.test(file.contentType) || file.bytes.length > MAX_REFERENCE_BYTES) return undefined;
      return `data:${file.contentType};base64,${Buffer.from(file.bytes).toString('base64')}`;
    }
    const data = asset.previewUrl;
    if (data && data.length <= MAX_REFERENCE_BYTES * 4 / 3 + 100 && /^data:image\/(png|jpeg|webp);base64,/i.test(data)) return data;
  } catch {
    // A broken reference must not prevent the user from generating an artwork.
  }
  return undefined;
}

export async function loadAdminArtReferences(segment: string, limit = 3): Promise<Array<{ id: string; dataUrl: string }>> {
  const canonical = resolveStrictReferenceSegment(segment);
  if (!canonical) return [];
  const count = Math.max(0, Math.min(3, Math.floor(limit)));
  if (!count) return [];
  try {
    const collections = await listPublishedBrandingCatalogServer({ segment: canonical, surface: 'social' });
    const items = collections.flatMap((collection) => collection.items)
      .filter((item) => (item.kind === 'visual_art' || item.kind === 'reference') && Boolean(item.storagePath && item.license && item.usageAuthorization))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, count + 4);
    const loaded: Array<{id:string;dataUrl:string}> = [];
    for (const item of items) {
      const dataUrl = await readBrandReferenceImage(item);
      if (dataUrl) loaded.push({id:`admin:${item.id}`,dataUrl});
      if (loaded.length >= count) break;
    }
    return loaded;
  } catch { return []; }
}

export async function loadCuratedArtReferences(assets: BrandReferenceAsset[]): Promise<Array<{ id: string; dataUrl: string }>> {
  const loaded = await Promise.all(assets.slice(0, 3).map(async (asset) => ({
    id: `${asset.id}:v${asset.version}`, dataUrl: await readBrandReferenceImage(asset),
  })));
  return loaded.flatMap((item) => item.dataUrl ? [{ id: item.id, dataUrl: item.dataUrl }] : []);
}
