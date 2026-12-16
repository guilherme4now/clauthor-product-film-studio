import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  GRAPHIC_MATERIALS_3D_SHOWCASE,
  LOGO_REFERENCE_SHOWCASE,
} from '@/lib/brand-launch/graphic-materials-showcase';
import {
  GRAPHIC_MATERIAL_TYPES,
  PLATFORM_SEED_REFERENCES,
  canAccessReferenceAsset,
  canIncludeInGeneralLibrary,
  classifyLicenseStatus,
  cosineSimilarity,
  filterAndRankReferences,
} from '@/lib/branding/reference-library';
import {
  buildGridCropCells,
  createManualCropCell,
  detectGridLayoutFromProfiles,
  removeCropCell,
  suggestGridDimensions,
  synthesizeVisualDirectionDoc,
  validateCollectionReadyToPublish,
} from '@/lib/branding/reference-grid-splitter';
import { analyzeReferenceCropServer } from '@/lib/branding/reference-analyzer.server';
import {
  deletePlatformReferenceServer,
  listReferenceCollectionsServer,
  publishReferenceCollectionServer,
  saveGeneratedResultAssetServer,
  searchReferencesServer,
  setReferenceLibraryAdminCheckerForTests,
  setReferenceLibraryStoreForTests,
  updateAssetApprovalServer,
  updateAssetConsentServer,
  uploadClientPrivateAssetServer,
  upsertPlatformReferenceServer,
} from '@/lib/branding/reference-library.server';
import { resolveAdminTab } from '@/lib/admin/admin-metrics';

afterEach(() => {
  setReferenceLibraryStoreForTests(null);
  setReferenceLibraryAdminCheckerForTests(null);
});

describe('Biblioteca de Referências — Domínio, Licenças e Privacidade (Seções 4, 7, 15)', () => {
  it('ships curated starter platform references covering all 13 graphic material types', () => {
    const covered = new Set(PLATFORM_SEED_REFERENCES.map((r) => r.type));
    for (const mat of GRAPHIC_MATERIAL_TYPES) {
      expect(covered.has(mat)).toBe(true);
    }
    expect(
      PLATFORM_SEED_REFERENCES.every(
        (r) => r.visibility === 'platform_reference' && r.managedBy === 'admin' && r.licenseStatus === 'commercial_cleared',
      ),
    ).toBe(true);
  });

  it('never classifies arbitrary internet/scraped images as commercial_cleared', () => {
    expect(
      classifyLicenseStatus({
        origin: 'pinterest_web',
        license: 'found_online',
        visibility: 'platform_reference',
      }),
    ).toBe('unknown_license');

    expect(
      classifyLicenseStatus({
        origin: 'instagram_inspiration',
        license: 'inspiração',
        visibility: 'platform_reference',
      }),
    ).toBe('inspiration_only');

    expect(
      classifyLicenseStatus({
        origin: 'clauthor_curated',
        license: 'clauthor_proprietary_cleared',
        visibility: 'platform_reference',
      }),
    ).toBe('commercial_cleared');
  });

  it('enforces admin-only writes on platform library and strict isolation for client private assets', async () => {
    setReferenceLibraryStoreForTests({ assets: [], collections: [], updatedAt: new Date().toISOString() });
    setReferenceLibraryAdminCheckerForTests(async (uid) => uid === 'admin-1');

    // Regular client cannot write to platform library
    await expect(
      upsertPlatformReferenceServer('client-a', {
        title: 'Tentativa não autorizada',
        type: 'social_post',
        category: 'Social',
        segment: 'Beleza',
        style: 'editorial',
      }),
    ).rejects.toThrow(/somente administradores/i);

    // Admin can create and delete platform references
    const plat = await upsertPlatformReferenceServer('admin-1', {
      title: 'Beleza Creme & Ouro — Card Editorial',
      type: 'social_post',
      category: 'Redes Sociais',
      segment: 'Beleza & Estética',
      style: 'editorial premium',
      predominantColors: ['#F6F3EC', '#C5A059', '#111114'],
      tags: ['beleza', 'creme', 'dourado', 'premium'],
      referenceRoles: ['composition', 'palette', 'typography'],
    });
    expect(plat.visibility).toBe('platform_reference');
    expect(plat.managedBy).toBe('admin');

    // Client A uploads a private logo
    const privA = await uploadClientPrivateAssetServer('client-a', {
      projectId: 'proj-a',
      title: 'Logo Original Privado A',
      type: 'logo',
      segment: 'Beleza & Estética',
      tags: ['logo', 'privado'],
    });
    expect(privA.visibility).toBe('client_private');
    expect(privA.managedBy).toBe('client');
    expect(privA.consentForPlatformLibrary).toBe(false);

    // Client B CANNOT see Client A's private asset, but CAN see admin platform reference
    expect(canAccessReferenceAsset(privA, { userId: 'client-b', isAdmin: false })).toBe(false);
    expect(canAccessReferenceAsset(privA, { userId: 'client-a', isAdmin: false })).toBe(true);
    expect(canAccessReferenceAsset(plat, { userId: 'client-b', isAdmin: false })).toBe(true);

    const searchB = await searchReferencesServer(
      { userId: 'client-b', isAdmin: false },
      { segment: 'Beleza', color: '#C5A059' },
    );
    expect(searchB.items.some((i) => i.asset.id === plat.id)).toBe(true);
    expect(searchB.items.some((i) => i.asset.id === privA.id)).toBe(false);

    // Delete works only for admin
    await expect(deletePlatformReferenceServer('client-a', plat.id)).rejects.toThrow(/somente administradores/i);
    const delRes = await deletePlatformReferenceServer('admin-1', plat.id);
    expect(delRes.deleted).toBe(true);
  });

  it('defaults generated results to private (consent = false) and shares only after explicit opt-in + approval', async () => {
    setReferenceLibraryStoreForTests({ assets: [], collections: [], updatedAt: new Date().toISOString() });
    setReferenceLibraryAdminCheckerForTests(async (uid) => uid === 'admin-1');

    const generated = await saveGeneratedResultAssetServer('client-a', {
      projectId: 'proj-1',
      title: 'Post 01 · Lançamento Lumière',
      type: 'social_post',
      segment: 'Beleza',
      style: 'editorial',
      format: '4:5',
      promptUsed: 'Editorial beauty campaign...',
      provider: 'nano-banana',
      model: 'gemini-3-pro-image',
    });

    // Default consent MUST be false and strictly private
    expect(generated.consentForPlatformLibrary).toBe(false);
    expect(generated.visibility).toBe('generated_result');
    expect(generated.managedBy).toBe('system');
    expect(canIncludeInGeneralLibrary(generated)).toBe(false);
    expect(canAccessReferenceAsset(generated, { userId: 'client-b', isAdmin: false })).toBe(false);

    // Opt-in consent + approval allows general library usage
    const consented = await updateAssetConsentServer('client-a', generated.id, true);
    expect(consented.consentForPlatformLibrary).toBe(true);
    expect(consented.visibility).toBe('shared_with_consent');
    expect(consented.licenseStatus).toBe('authorized_platform');

    const approved = await updateAssetApprovalServer(
      { userId: 'client-a', isAdmin: false },
      generated.id,
      'approved',
    );
    expect(canIncludeInGeneralLibrary(approved)).toBe(true);
    expect(canAccessReferenceAsset(approved, { userId: 'client-b', isAdmin: false })).toBe(true);

    // Revoking consent hides it immediately from other clients
    const revoked = await updateAssetConsentServer('client-a', generated.id, false);
    expect(revoked.visibility).toBe('generated_result');
    expect(canAccessReferenceAsset(revoked, { userId: 'client-b', isAdmin: false })).toBe(false);
  });

  it('ranks references semantically with vector cosine similarity + filters', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0, 5);

    const ranked = filterAndRankReferences(
      PLATFORM_SEED_REFERENCES,
      { userId: 'u1', isAdmin: false },
      { query: 'beleza creme dourado editorial', segment: 'Beleza', referenceRole: 'palette' },
    );
    expect(ranked.length).toBeGreaterThan(0);
    expect(ranked[0]!.asset.id).toBe('seed-ref-beauty-editorial-posts');
  });
});

describe('Grade Multi-Post Admin — Recorte 9/12, Análise Individual e Síntese Visual (Seção 8)', () => {
  it('generates 3x3 (9) and 3x4 (12) grid crops, supports manual mouse crop and deletion', () => {
    expect(suggestGridDimensions(1080, 1080)).toEqual({ rows: 3, cols: 3 });
    expect(suggestGridDimensions(1080, 1600)).toEqual({ rows: 4, cols: 3 });

    const grid9 = buildGridCropCells({ rows: 3, cols: 3, defaultSegment: 'Beleza' });
    expect(grid9).toHaveLength(9);

    const grid12 = buildGridCropCells({ rows: 4, cols: 3, gutterX: 0.01, gutterY: 0.01, defaultSegment: 'Beleza' });
    expect(grid12).toHaveLength(12);
    expect(grid12[0]!.rect.w).toBeGreaterThan(0.3);
    expect(grid12[11]!.rect.y + grid12[11]!.rect.h).toBeLessThanOrEqual(1.001);

    const manual = createManualCropCell({ x: 0.1, y: 0.2, w: 0.25, h: 0.3 }, { index: 13, segment: 'Beleza' });
    expect(manual).not.toBeNull();
    expect(manual!.source).toBe('mouse_crop');

    // Too small mouse drag is rejected cleanly
    expect(createManualCropCell({ x: 0.1, y: 0.2, w: 0.01, h: 0.01 }, { index: 14 })).toBeNull();

    const reduced = removeCropCell([...grid12, manual!], grid12[0]!.id);
    expect(reduced).toHaveLength(12);
  });

  it('auto-detects 3x4 (12 posts) layout from 1D row and column gutter profiles', () => {
    // Build synthetic 1D profiles: 4 high-energy row bands separated by low-energy gutters, and 3 col bands
    const makeProfile = (bands: number, bandSize: number, gutterSize: number) => {
      const out: number[] = [];
      for (let b = 0; b < bands; b++) {
        for (let i = 0; i < bandSize; i++) out.push(950);
        if (b < bands - 1) {
          for (let g = 0; g < gutterSize; g++) out.push(5);
        }
      }
      return out;
    };

    const rowProfile = makeProfile(4, 30, 6);
    const colProfile = makeProfile(3, 30, 6);

    const detected = detectGridLayoutFromProfiles({
      rowProfile,
      colProfile,
      width: 1080,
      height: 1440,
      defaultSegment: 'Beleza & Estética',
    });

    expect(detected.detectedByProfile).toBe(true);
    expect(detected.rows).toBe(4);
    expect(detected.cols).toBe(3);
    expect(detected.cells).toHaveLength(12);
  });

  it('requires explicit admin confirmation, analyzes individual crops, and synthesizes a non-copying Visual Direction Document', async () => {
    setReferenceLibraryStoreForTests({ assets: [], collections: [], updatedAt: new Date().toISOString() });
    setReferenceLibraryAdminCheckerForTests(async (uid) => uid === 'admin-1');

    const crops = buildGridCropCells({ rows: 3, cols: 3, defaultSegment: 'Beleza & Estética' });

    // Gate blocks publishing without explicit confirmation
    expect(
      validateCollectionReadyToPublish({
        title: 'Editorial Beleza',
        segment: 'Beleza & Estética',
        cells: crops,
        confirmedByAdmin: false,
      }).ok,
    ).toBe(false);

    // Individual analysis returns all 13 structured visual attributes
    const analyzed = await analyzeReferenceCropServer({
      segment: 'Beleza & Estética',
      aspectRatio: '4:5',
      style: 'editorial premium',
      label: 'Post 1',
    });
    expect(analyzed.analysis.palette.length).toBeGreaterThanOrEqual(3);
    expect(analyzed.analysis.approximateTypography).toBeTruthy();
    expect(analyzed.analysis.lighting).toBeTruthy();
    expect(analyzed.analysis.ctaStyle).toBeTruthy();
    expect(analyzed.analysis.recurringElements.length).toBeGreaterThan(0);

    // Publish full 9-post collection as admin
    const published = await publishReferenceCollectionServer('admin-1', {
      title: 'Beleza Premium Creme & Ouro',
      segment: 'Beleza & Estética',
      rows: 3,
      cols: 3,
      sheetWidth: 1080,
      sheetHeight: 1080,
      originalImageDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      confirmedByAdmin: true,
      crops,
    });

    expect(published.assets).toHaveLength(9);
    expect(published.collection.status).toBe('published');
    expect(published.collection.originalUrl).toBeTruthy();
    expect(published.collection.visualDirectionDoc).toMatch(/sem copiar textos, logos ou layouts específicos/i);

    // Client can read published collections for their segment
    const clientCols = await listReferenceCollectionsServer(
      { userId: 'client-1', isAdmin: false },
      { segment: 'Beleza' },
    );
    expect(clientCols).toHaveLength(1);
    expect(clientCols[0]!.id).toBe(published.collection.id);

    // Pure synthesizer check
    const synth = synthesizeVisualDirectionDoc({
      title: 'Teste',
      segment: 'Beleza',
      analyses: [analyzed.analysis],
    });
    expect(synth.document).toMatch(/direção visual/i);
    expect(synth.attributes.dominantPalette.length).toBeGreaterThan(0);
  });

  it('registers the new references admin tab cleanly', () => {
    expect(resolveAdminTab('references')).toBe('references');
  });

  it('ships all 11 3D graphic material references, 3 logo references, and seed previews on disk in public/', () => {
    expect(GRAPHIC_MATERIALS_3D_SHOWCASE).toHaveLength(11);
    expect(LOGO_REFERENCE_SHOWCASE).toHaveLength(3);

    for (const item of [...GRAPHIC_MATERIALS_3D_SHOWCASE, ...LOGO_REFERENCE_SHOWCASE]) {
      const diskPath = join(process.cwd(), 'public', item.imageUrl.replace(/^\/+/, ''));
      expect(existsSync(diskPath), `Missing 3D showcase file: ${item.imageUrl}`).toBe(true);
    }

    const seededWithPreviews = PLATFORM_SEED_REFERENCES.filter((a) => Boolean(a.previewUrl));
    expect(seededWithPreviews.length).toBeGreaterThanOrEqual(12);
    for (const seed of seededWithPreviews) {
      const diskPath = join(process.cwd(), 'public', seed.previewUrl!.replace(/^\/+/, ''));
      expect(existsSync(diskPath), `Missing seed preview file: ${seed.previewUrl}`).toBe(true);
    }
  });
});

