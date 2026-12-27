import { storageProvider } from '@/lib/ai/providers.server';
import { listPublishedBrandingCatalogServer } from './admin-branding-catalog.server';
import { resolveStrictReferenceSegment, MAX_BRAND_REFERENCE_BYTES } from './admin-branding-upload-rules';
import type { BrandReferenceAsset } from './reference-library';
import { isBundledPremiumAssetUrl, premiumPostDirection } from './premium-social-directions';
import { detectBrandRasterMime } from './admin-branding-upload-rules';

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
    if (data && isBundledPremiumAssetUrl(data)) {
      try {
        const [{readFile}, {join}] = await Promise.all([import('node:fs/promises'), import('node:path')]);
        for (const folder of ['public', '.output/public']) {
          try {
            const bytes = await readFile(join(process.cwd(), folder, data.replace(/^\//,'')));
            if (bytes.length <= MAX_REFERENCE_BYTES && detectBrandRasterMime(bytes) === 'image/webp') return 'data:image/webp;base64,' + bytes.toString('base64');
          } catch { /* try next bundled path */ }
        }
      } catch { /* runtime does not have a filesystem */ }
      if (!process.env.VITEST) {
        // No arbitrary URL or redirect: the exact known static path on the first-party host.
        const res = await fetch('https://clauthor.com' + data, { redirect: 'error', signal: AbortSignal.timeout(5000) });
        if (res.ok && Number(res.headers.get('content-length') ?? 0) <= MAX_REFERENCE_BYTES) {
          const bytes = Buffer.from(await res.arrayBuffer());
          if (bytes.length <= MAX_REFERENCE_BYTES && detectBrandRasterMime(bytes) === 'image/webp') return 'data:image/webp;base64,' + bytes.toString('base64');
        }
      }
      return undefined;
    }
    if (data && data.length <= MAX_REFERENCE_BYTES * 4 / 3 + 100 && /^data:image\/(png|jpeg|webp);base64,/i.test(data)) return data;
  } catch {
    // A broken reference must not prevent the user from generating an artwork.
  }
  return undefined;
}

export async function loadAdminArtReferences(segment: string, limit = 3, postIndex?: number): Promise<Array<{ id: string; dataUrl: string }>> {
  const canonical = resolveStrictReferenceSegment(segment);
  if (!canonical) return [];
  const count = Math.max(0, Math.min(3, Math.floor(limit)));
  if (!count) return [];
  try {
    const collections = await listPublishedBrandingCatalogServer({ segment: canonical, surface: 'social' });
    const items = collections.flatMap((collection) => collection.items)
      .filter((item) => (item.kind === 'visual_art' || item.kind === 'reference') && Boolean((item.storagePath || isBundledPremiumAssetUrl(item.src)) && item.license && item.usageAuthorization))
      .sort((a, b) => {
        const preferred = postIndex ? premiumPostDirection(segment, postIndex)?.referenceId : undefined;
        return Number(b.id === preferred) - Number(a.id === preferred) || Number(Boolean(b.storagePath)) - Number(Boolean(a.storagePath)) || b.createdAt.localeCompare(a.createdAt);
      }).slice(0, count + 4);
    const loaded: Array<{id:string;dataUrl:string}> = [];
    for (const item of items) {
      const dataUrl = await readBrandReferenceImage({storagePath:item.storagePath,previewUrl:item.src});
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
