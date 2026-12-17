import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readBrandReferenceImage, loadAdminArtReferences } from '@/lib/branding/brand-art-references.server';
import { storageProvider } from '@/lib/ai/providers.server';
import { listPublishedBrandingCatalogServer } from '@/lib/branding/admin-branding-catalog.server';

vi.mock('@/lib/ai/providers.server', () => ({ storageProvider: { downloadBinary: vi.fn() } }));
vi.mock('@/lib/branding/admin-branding-catalog.server', () => ({ listPublishedBrandingCatalogServer: vi.fn() }));

describe('Brand artwork reference inputs', () => {
  beforeEach(() => { vi.resetAllMocks(); });

  it('reads stored raster references without requesting arbitrary external URLs', async () => {
    vi.mocked(storageProvider.downloadBinary).mockResolvedValue({ bytes: new Uint8Array([1, 2, 3]), contentType: 'image/png' });
    expect(await readBrandReferenceImage({ storagePath: 'system/branding-studio/media/art.png' })).toBe('data:image/png;base64,AQID');
    expect(await readBrandReferenceImage({ previewUrl: 'https://example.com/image.png' })).toBeUndefined();
    expect(await readBrandReferenceImage({ previewUrl: 'data:image/svg+xml;base64,PHN2Zz4=' })).toBeUndefined();
    expect(storageProvider.downloadBinary).toHaveBeenCalledTimes(1);
  });

  it('loads only published licensed visual uploads for the brand segment and social surface', async () => {
    const common = { license: 'Commercial', usageAuthorization: 'Admin', createdAt: '2026-01-01', storagePath: 'media/art.png' };
    vi.mocked(listPublishedBrandingCatalogServer).mockResolvedValue([{ items: [
      { ...common, id: 'art', kind: 'visual_art' },
      { ...common, id: 'logo', kind: 'logo' },
      { ...common, id: 'video', kind: 'video' },
      { ...common, id: 'unlicensed', kind: 'reference', license: '' },
    ] }] as unknown as Awaited<ReturnType<typeof listPublishedBrandingCatalogServer>>);
    vi.mocked(storageProvider.downloadBinary).mockResolvedValue({ bytes: new Uint8Array([1]), contentType: 'image/png' });
    expect(await loadAdminArtReferences('cafeteria')).toEqual([{ id: 'admin:art', dataUrl: 'data:image/png;base64,AQ==' }]);
    expect(listPublishedBrandingCatalogServer).toHaveBeenCalledWith({ segment: 'cafeteria', surface: 'social' });
  });
});
