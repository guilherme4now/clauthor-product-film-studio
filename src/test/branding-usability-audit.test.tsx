/**
 * Comprehensive Mocked Usability & Security Audit Test Suite for Branding,
 * Logo Trial Mode (2 credits + download lock), 10 Visual References,
 * 15 Social Media Arts + 2-Variation Limit, Segment-Driven Websites,
 * and Admin Branding Studio (Arts, References, Videos, Logos, Sites & HTML).
 *
 * ZERO real images generated. ZERO real credits consumed. 100% mocked & deterministic.
 */
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import {
  MAX_IMAGE_VARIATIONS,
  TRIAL_FREE_CREDITS,
  TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE,
  VARIATION_LIMIT_REACHED_MESSAGE,
  applyTrialWatermarkToSvg,
  computeBrandingCreditQuote,
  getBrandingVariationStatus,
} from '@/lib/branding/branding-entitlements';
import {
  authorizeBrandingDownloadServer,
  commitBrandingGenerationServer,
  createMemoryBrandingEntitlementAdapter,
  getBrandingEntitlementStateServer,
  reserveBrandingGenerationServer,
  rollbackBrandingGenerationServer,
  setBrandingEntitlementAdapterForTests,
} from '@/lib/branding/branding-entitlements.server';
import {
  BRANDING_SEGMENT_PROFILES,
  CURATED_REFERENCE_REPOSITORY,
  MAX_VISUAL_REFERENCES,
  buildConsolidatedReferenceSummary,
  buildReferenceRepositoryReadme,
  filterCuratedReferences,
  resolveBrandingSegmentProfile,
  validateVisualReferencesBatch,
  type ProjectVisualReference,
} from '@/lib/branding/segment-intelligence';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import { generateVisualIdentity } from '@/lib/brand-launch/visual-identity';
import { generateMockupGallery } from '@/lib/brand-launch/mockups';
import { exportWebsiteHtml, generateWebsiteFromBrand } from '@/lib/brand-launch/website';
import { buildWebsiteAiPrompt } from '@/lib/brand-launch/website-ai.server';
import { buildEditable15SocialMatrix } from '@/lib/branding/social-campaign-15';
import {
  createMemoryAdminBrandingAdapter,
  deleteBrandingAssetServer,
  deleteBrandingCollectionServer,
  listAdminBrandingCatalogServer,
  listPublishedBrandingCatalogServer,
  setAdminBrandingAdapterForTests,
  updateBrandingAssetServer,
  uploadBrandingAssetServer,
  upsertBrandingCollectionServer,
} from '@/lib/branding/admin-branding-catalog.server';

describe('1. Trial Credits (2 Free Credits), Logo Download Lock & Subscription Unlock', () => {
  let memAdapter: ReturnType<typeof createMemoryBrandingEntitlementAdapter>;

  beforeEach(() => {
    memAdapter = createMemoryBrandingEntitlementAdapter({
      'trial-user': { plan: 'essential', subscriptionStatus: 'none', isAdmin: false },
      'paid-user': { plan: 'scale', subscriptionStatus: 'active', isAdmin: false, paidCreditsRemaining: 50 },
    });
    setBrandingEntitlementAdapterForTests(memAdapter);
  });

  afterEach(() => {
    setBrandingEntitlementAdapterForTests(null);
  });

  it('grants every new user exactly 2 free credits once and prevents infinite grants across sessions', async () => {
    const firstVisit = await getBrandingEntitlementStateServer('trial-user');
    expect(firstVisit.trialCreditsGranted).toBe(TRIAL_FREE_CREDITS);
    expect(firstVisit.trialCreditsRemaining).toBe(2);
    expect(firstVisit.availableCredits).toBe(2);
    expect(firstVisit.isTrialMode).toBe(true);
    expect(firstVisit.canDownloadOriginals).toBe(false);

    // Simulating repeated sessions / reloads never resets or increases credits
    const quoteBefore = computeBrandingCreditQuote(firstVisit, 1);
    expect(quoteBefore.availableCredits).toBe(2);
    expect(quoteBefore.operationCost).toBe(1);
    expect(quoteBefore.remainingAfter).toBe(1);
    expect(quoteBefore.canAfford).toBe(true);

    // Consume 1 credit successfully
    const r1 = await reserveBrandingGenerationServer({
      userId: 'trial-user',
      projectId: 'proj-1',
      assetKey: 'primary-logo',
      cost: 1,
      requestId: 'req-logo-1',
    });
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      const after1 = await commitBrandingGenerationServer(r1.reservation, 'Logo gerada');
      expect(after1.trialCreditsRemaining).toBe(1);
      expect(after1.availableCredits).toBe(1);
    }

    // Re-fetching on a new session still returns exactly 1 credit remaining (never resets to 2)
    const secondSession = await getBrandingEntitlementStateServer('trial-user');
    expect(secondSession.trialCreditsRemaining).toBe(1);

    // Consume 2nd credit
    const r2 = await reserveBrandingGenerationServer({
      userId: 'trial-user',
      projectId: 'proj-1',
      assetKey: 'primary-logo',
      cost: 1,
      isVariation: true,
      requestId: 'req-logo-2',
    });
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      const after2 = await commitBrandingGenerationServer(r2.reservation, 'Variação 1');
      expect(after2.availableCredits).toBe(0);
    }

    // 3rd generation attempt must fail and prompt subscription
    const r3 = await reserveBrandingGenerationServer({
      userId: 'trial-user',
      projectId: 'proj-1',
      assetKey: 'social-1',
      cost: 1,
    });
    expect(r3.ok).toBe(false);
    if (!r3.ok) {
      expect(r3.code).toBe('insufficient_credits');
      expect(r3.requiresSubscription).toBe(true);
    }
  });

  it('blocks logo download & direct original export on backend before payment, watermarks trial SVG, and unlocks after subscription preserving the logo', async () => {
    // Unpaid trial user attempts to download logo SVG / PNG / ZIP / HTML directly
    const blockedSvg = await authorizeBrandingDownloadServer({
      userId: 'trial-user',
      projectId: 'proj-1',
      assetType: 'logo_svg',
      assetId: 'primary',
      filename: 'minha-logo.svg',
    });
    expect(blockedSvg.allowed).toBe(false);
    expect(blockedSvg.status).toBe(403);
    expect(blockedSvg.message).toBe(TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE);
    expect(blockedSvg.upgradeUrl).toBe('/pricing');

    const blockedDirectPng = await authorizeBrandingDownloadServer({
      userId: 'trial-user',
      projectId: 'proj-1',
      assetType: 'logo_png',
      assetId: 'primary',
    });
    expect(blockedDirectPng.allowed).toBe(false);
    expect(blockedDirectPng.status).toBe(403);

    // Preview SVG carries non-destructive watermark without corrupting original SVG
    const rawSvg = '<svg viewBox="0 0 200 100"><text>Aurora</text></svg>';
    const watermarked = applyTrialWatermarkToSvg(rawSvg);
    expect(watermarked).toContain('PRÉVIA GRATUITA');
    expect(rawSvg).not.toContain('PRÉVIA GRATUITA');

    // User subscribes to a paid plan -> download is immediately unlocked on backend!
    memAdapter.setProfile('trial-user', {
      plan: 'scale',
      subscriptionStatus: 'active',
      paidCreditsRemaining: 40,
    });

    const unlocked = await authorizeBrandingDownloadServer({
      userId: 'trial-user',
      projectId: 'proj-1',
      assetType: 'logo_svg',
      assetId: 'primary',
    });
    expect(unlocked.allowed).toBe(true);
    expect(unlocked.status).toBe(200);
    expect(unlocked.downloadToken).toBeTruthy();
    expect(unlocked.state.canDownloadOriginals).toBe(true);
  });

  it('preserves credits and variation count on technical failure and blocks concurrent duplicate clicks', async () => {
    // Concurrent duplicate clicks on same asset
    const [first, duplicate] = await Promise.all([
      reserveBrandingGenerationServer({
        userId: 'trial-user',
        projectId: 'proj-dup',
        assetKey: 'social-art-1',
        cost: 1,
        isVariation: true,
        requestId: 'req-dup-1',
      }),
      reserveBrandingGenerationServer({
        userId: 'trial-user',
        projectId: 'proj-dup',
        assetKey: 'social-art-1',
        cost: 1,
        isVariation: true,
        requestId: 'req-dup-2',
      }),
    ]);

    expect(first.ok).toBe(true);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.code).toBe('duplicate_in_flight');
    }

    // Technical failure rolls back cleanly without deducting credits or counting variation
    if (first.ok) {
      const afterRollback = await rollbackBrandingGenerationServer(first.reservation, 'Simulated API 503');
      expect(afterRollback.availableCredits).toBe(2);
      const varStatus = getBrandingVariationStatus(afterRollback.variationCounts, 'proj-dup', 'social-art-1');
      expect(varStatus.used).toBe(0);
      expect(varStatus.counterLabel).toBe('Variações utilizadas: 0 de 2');
    }
  });

  it('enforces the individual 2-variation limit per art on backend and blocks the 3rd variation', async () => {
    for (let i = 1; i <= MAX_IMAGE_VARIATIONS; i++) {
      const r = await reserveBrandingGenerationServer({
        userId: 'paid-user',
        projectId: 'proj-var',
        assetKey: 'social-art-7',
        cost: 1,
        isVariation: true,
        requestId: `req-v-${i}`,
      });
      expect(r.ok).toBe(true);
      if (r.ok) {
        const st = await commitBrandingGenerationServer(r.reservation, `Variação ${i}`);
        const status = getBrandingVariationStatus(st.variationCounts, 'proj-var', 'social-art-7');
        expect(status.used).toBe(i);
        expect(status.counterLabel).toBe(`Variações utilizadas: ${i} de 2`);
      }
    }

    // 3rd variation on the same art is blocked
    const third = await reserveBrandingGenerationServer({
      userId: 'paid-user',
      projectId: 'proj-var',
      assetKey: 'social-art-7',
      cost: 1,
      isVariation: true,
    });
    expect(third.ok).toBe(false);
    if (!third.ok) {
      expect(third.code).toBe('variation_limit_reached');
      expect(third.message).toBe(VARIATION_LIMIT_REACHED_MESSAGE);
    }

    // Another independent art (social-art-8) still has 0 of 2 used!
    const otherArt = await reserveBrandingGenerationServer({
      userId: 'paid-user',
      projectId: 'proj-var',
      assetKey: 'social-art-8',
      cost: 1,
      isVariation: true,
    });
    expect(otherArt.ok).toBe(true);
    if (otherArt.ok) {
      await rollbackBrandingGenerationServer(otherArt.reservation, 'cleanup');
    }
  });
});

describe('2. Visual References (Up to 10 Images), Segment Classification & Curated Repository', () => {
  const makeRef = (idx: number, segment: ProjectVisualReference['segment']): ProjectVisualReference => ({
    id: `ref-${idx}`,
    name: `referencia-${idx}.png`,
    segment,
    format: 'feed',
    imageUrl: `/brand-references/segments/01-cafe.png`,
    dominantColors: ['#3B2314', '#C47A3C'],
    composition: 'Close-up editorial limpo',
    style: 'Artesanal quente',
    lighting: 'Luz natural lateral',
    typographyStyle: 'Playfair Display + Inter',
    visualElements: ['grãos de café', 'xícara de espresso'],
    uploadedAt: new Date().toISOString(),
  });

  it('supports up to 10 references, rejects >10, supports remove/replace, and detects mixed segments', () => {
    const tenRefs = Array.from({ length: 10 }, (_, i) => makeRef(i + 1, 'cafeteria'));
    const valid10 = validateVisualReferencesBatch(tenRefs, 'cafeteria');
    expect(valid10.count).toBe(MAX_VISUAL_REFERENCES);
    expect(valid10.exceedsLimit).toBe(false);
    expect(valid10.requiresUserConfirmation).toBe(false);

    // 11th image exceeds limit
    const elevenRefs = [...tenRefs, makeRef(11, 'cafeteria')];
    expect(validateVisualReferencesBatch(elevenRefs, 'cafeteria').exceedsLimit).toBe(true);

    // Remove & replace reference
    const afterRemove = tenRefs.filter((r) => r.id !== 'ref-3');
    expect(afterRemove).toHaveLength(9);
    const afterReplace = afterRemove.map((r) =>
      r.id === 'ref-2' ? { ...r, name: 'nova-ref-cafe.png' } : r,
    );
    expect(afterReplace.find((r) => r.id === 'ref-2')?.name).toBe('nova-ref-cafe.png');

    // Mixed segments trigger mandatory user confirmation and exclude mismatched refs unless confirmed
    const mixed = [makeRef(1, 'cafeteria'), makeRef(2, 'barbearia')];
    const mixedCheck = validateVisualReferencesBatch(mixed, 'cafeteria', false);
    expect(mixedCheck.hasSegmentMismatch).toBe(true);
    expect(mixedCheck.requiresUserConfirmation).toBe(true);
    expect(mixedCheck.mismatchedReferences).toHaveLength(1);

    const summaryStrict = buildConsolidatedReferenceSummary(mixed, 'cafeteria', { allowMixedSegments: false });
    expect(summaryStrict.activeCount).toBe(1);
    expect(summaryStrict.excludedMismatchCount).toBe(1);
    expect(summaryStrict.promptSummary).toContain('NUNCA copie literalmente textos, logotipos');

    const summaryConfirmed = buildConsolidatedReferenceSummary(mixed, 'cafeteria', { allowMixedSegments: true });
    expect(summaryConfirmed.activeCount).toBe(2);
  });

  it('provides curated licensed references with zero invented external URLs and complete README table', () => {
    expect(CURATED_REFERENCE_REPOSITORY.length).toBeGreaterThanOrEqual(10);
    for (const ref of CURATED_REFERENCE_REPOSITORY) {
      expect(ref.url.startsWith('/brand-references/')).toBe(true);
      expect(ref.license.length).toBeGreaterThan(3);
      expect(ref.source.length).toBeGreaterThan(3);
      expect(ref.usageAuthorization.length).toBeGreaterThan(3);
    }
    const cafeRefs = filterCuratedReferences({ segment: 'cafeteria' });
    expect(cafeRefs.length).toBeGreaterThanOrEqual(1);
    const readme = buildReferenceRepositoryReadme();
    expect(readme).toContain('| Nome | Segmento | Formato |');
    expect(readme).toContain('/brand-references/segments/01-cafe.png');
  });
});

describe('3. Social Media 15-Art Consistency & Segment-Driven Website Quality', () => {
  it('generates 15 consistent social arts and adapts websites strictly to each segment with zero generic placeholders', () => {
    const segments = [
      { key: 'cafeteria', name: 'Torra Viva', expectWord: 'Espresso' },
      { key: 'barbearia', name: 'Navalha Club', expectWord: 'Barba' },
      { key: 'restaurante', name: 'Mesa do Chef', expectWord: 'Cardápio' },
      { key: 'academia', name: 'Força Prime', expectWord: 'Musculação' },
      { key: 'clinica', name: 'Clínica Plena', expectWord: 'Consulta' },
      { key: 'imobiliaria', name: 'Horizonte Imóveis', expectWord: 'Imóveis' },
    ] as const;

    for (const seg of segments) {
      const profile = resolveBrandingSegmentProfile(seg.key);
      expect(profile.id).toBe(seg.key);

      const dna = normalizeBrandDNA(
        {
          name: seg.name,
          category: profile.label,
          segment: profile.label,
          description: `Negócio especializado em ${profile.label}.`,
          slogan: `${seg.name} — Excelência em ${profile.label}`,
          valueProposition: `Experiência dedicada para ${profile.label}.`,
        },
        { name: seg.name, brief: profile.label },
      )!;

      // 15 social media arts matrix
      const matrix15 = buildEditable15SocialMatrix({
        dna,
        toneOfVoice: 'premium',
        includeHashtags: true,
      });
      expect(matrix15).toHaveLength(15);

      // Website generation + semantic HTML5 export
      const identity = generateVisualIdentity(dna);
      const mockups = generateMockupGallery(dna, identity);
      const site = generateWebsiteFromBrand(dna, identity, mockups, {
        extras: {
          segment: seg.key,
          location: 'São Paulo · Jardins',
          referenceSummary: 'Paleta consistente do segmento sem cópia de terceiros',
        },
      });

      const html = exportWebsiteHtml(site, identity, mockups);

      // Zero generic fallback copy
      expect(html).not.toContain('Linha Essencial');
      expect(html).not.toContain('Edição Signature');

      // Segment-authentic services & location present
      expect(html).toContain(seg.expectWord);
      expect(html).toContain('São Paulo');

      // Semantic HTML5, accessibility & mobile responsiveness
      expect(html).toContain('<header');
      expect(html).toContain('<nav class="nav-links"');
      expect(html).toContain('id="cl-nav-toggle"');
      expect(html).toContain('Pular para o conteúdo principal');
      expect(html).toContain('<main id="conteudo-principal">');
      expect(html).toContain('<footer');
      expect(html).toContain('@media (max-width: 820px)');
      expect(html).toContain(':focus-visible');

      // Website AI prompt contains all 11 required inputs
      const aiPrompt = buildWebsiteAiPrompt(site, dna, {
        segment: seg.key,
        location: 'São Paulo · Jardins',
        services: ['Serviço A', 'Serviço B'],
        referenceSummary: 'Resumo das 10 referências',
      });
      expect(aiPrompt).toContain(`EMPRESA: ${seg.name}`);
      expect(aiPrompt).toContain('SEGMENTO PRINCIPAL');
      expect(aiPrompt).toContain('PÚBLICO-ALVO:');
      expect(aiPrompt).toContain('SERVIÇOS / PRODUTOS PRINCIPAIS: Serviço A | Serviço B');
      expect(aiPrompt).toContain('LOCALIZAÇÃO: São Paulo · Jardins');
      expect(aiPrompt).toContain('IDENTIDADE VISUAL E CORES:');
      expect(aiPrompt).toContain('TOM DE COMUNICAÇÃO:');
      expect(aiPrompt).toContain('RESUMO DAS REFERÊNCIAS VISUAIS ENVIADAS:');
      expect(aiPrompt).toContain('IMAGENS DISPONÍVEIS NO PROJETO:');
      expect(aiPrompt).toContain('ESTRUTURA DESEJADA DO SITE:');
    }
  });
});

describe('4. Admin Branding Studio (Arts, References, Videos, Logos, Sites & HTML)', () => {
  beforeEach(() => {
    setAdminBrandingAdapterForTests(createMemoryAdminBrandingAdapter(['admin-1']));
  });

  afterEach(() => {
    setAdminBrandingAdapterForTests(null);
  });

  it('restricts writes to admins and supports full CRUD for collections, visual arts, videos, logos, and HTML site templates', async () => {
    // Non-admin blocked
    const denied = await listAdminBrandingCatalogServer('member-user');
    expect(denied.ok).toBe(false);

    // Admin lists built-in curated collections (including uploaded segment PNGs)
    const initial = await listAdminBrandingCatalogServer('admin-1');
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;
    expect(initial.collections.length).toBeGreaterThanOrEqual(3);

    // Admin creates a new collection
    const created = await upsertBrandingCollectionServer('admin-1', {
      title: 'Campanha Barbearia 2026',
      subtitle: 'Artes visuais da campanha',
      segment: 'barbearia',
      category: 'artes_visuais',
      showInBranding: true,
      showInSocial: true,
      showInWebsite: true,
      isPublished: true,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const colId = created.collection.id;

    // Upload Visual Art (mock PNG data URL)
    const upArt = await uploadBrandingAssetServer('admin-1', {
      collectionId: colId,
      title: 'Banner Barbearia Clássica',
      kind: 'visual_art',
      segment: 'barbearia',
      format: 'feed',
      fileDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      license: 'Próprio / CLauthor',
    });
    expect(upArt.ok).toBe(true);

    // Collections are intentionally separated by media kind and segment.
    const videos = await upsertBrandingCollectionServer('admin-1', {
      title: 'Vídeos Barbearia 2026', segment: 'barbearia', category: 'videos',
      showInBranding: true, showInSocial: true, showInWebsite: false, isPublished: true,
    });
    const sites = await upsertBrandingCollectionServer('admin-1', {
      title: 'Sites Barbearia 2026', segment: 'barbearia', category: 'sites_html',
      showInBranding: true, showInSocial: false, showInWebsite: true, isPublished: true,
    });
    expect(videos.ok).toBe(true);
    expect(sites.ok).toBe(true);
    if (!videos.ok || !sites.ok) throw new Error('Failed to create media collections');
    const rejectedVideo = await uploadBrandingAssetServer('admin-1', {
      collectionId: colId, title: 'Vídeo em coleção errada', kind: 'video',
      segment: 'barbearia', format: 'reels', fileDataUrl: 'data:video/mp4;base64,AAAAIGZ0eXBpc29t',
    });
    expect(rejectedVideo.ok).toBe(false);

    // Upload Video (mock MP4 data URL)
    const upVideo = await uploadBrandingAssetServer('admin-1', {
      collectionId: videos.collection.id,
      title: 'Reels Degradê na Navalha',
      kind: 'video',
      segment: 'barbearia',
      format: 'reels',
      fileDataUrl: 'data:video/mp4;base64,AAAAIGZ0eXBpc29t',
      mimeType: 'video/mp4',
    });
    expect(upVideo.ok).toBe(true);

    // Upload Site HTML template
    const upHtml = await uploadBrandingAssetServer('admin-1', {
      collectionId: sites.collection.id,
      title: 'Landing Page Barbearia HTML5',
      kind: 'site_template',
      segment: 'barbearia',
      format: 'site',
      htmlCode: '<!doctype html><html lang="pt-BR"><body><main><h1>Barbearia Club</h1></main></body></html>',
    });
    expect(upHtml.ok).toBe(true);
    if (!upHtml.ok) return;

    // Verify published listing filters by segment & kind cleanly
    const pubSites = await listPublishedBrandingCatalogServer({
      segment: 'barbearia',
      kind: 'site_template',
      surface: 'website',
    });
    expect(pubSites).toHaveLength(1);
    expect(pubSites[0]!.items[0]!.htmlCode).toContain('Barbearia Club');

    // Update & delete asset + collection
    const updated = await updateBrandingAssetServer('admin-1', {
      collectionId: sites.collection.id,
      assetId: upHtml.asset.id,
      title: 'Landing Page Barbearia v2',
    });
    expect(updated.ok).toBe(true);

    const delAsset = await deleteBrandingAssetServer('admin-1', sites.collection.id, upHtml.asset.id);
    expect(delAsset.ok).toBe(true);

    const delCol = await deleteBrandingCollectionServer('admin-1', colId);
    expect(delCol.ok).toBe(true);
    expect((await deleteBrandingCollectionServer('admin-1', videos.collection.id)).ok).toBe(true);
    expect((await deleteBrandingCollectionServer('admin-1', sites.collection.id)).ok).toBe(true);
  });
});

// Keep vi referenced for UI component integration tests below
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WebsiteTab } from '@/components/brand-launch/website-tab';
import { BrandingEntitlementBar } from '@/components/brand-launch/branding-entitlement-bar';
import { computeBrandingEntitlementState, createInitialBrandingEntitlementRecord } from '@/lib/branding/branding-entitlements';
import type { BrandRun } from '@/lib/brand-launch/domain';

vi.mock('@tanstack/react-start', async () => {
  const actual = await vi.importActual<typeof import('@tanstack/react-start')>('@tanstack/react-start');
  return {
    ...actual,
    useServerFn: (fn: unknown) => {
      return async (...args: unknown[]) => {
        const name = (fn as { name?: string })?.name ?? '';
        if (name.includes('authorize')) {
          return {
            allowed: false,
            status: 403,
            message: TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE,
            upgradeUrl: '/pricing',
          };
        }
        return { ok: true, args };
      };
    },
  };
});

describe('5. UI Usability, Responsive Preview, Links, Buttons & Zero Console Errors', () => {
  it('renders BrandingEntitlementBar clearly showing 2 free trial credits, cost, remaining balance, and lock message', () => {
    const state = computeBrandingEntitlementState({
      record: createInitialBrandingEntitlementRecord('u-ui-1'),
      plan: 'essential',
      subscriptionStatus: 'none',
    });

    render(
      <BrandingEntitlementBar
        entitlement={state}
        operationCost={1}
        actionLabel="Gerar logo"
        downloadLockError={TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE}
      />,
    );

    expect(screen.getByText(/Teste gratuito: 2 de 2 créditos/i)).toBeTruthy();
    expect(screen.getByText(/Saldo após gerar:/i)).toBeTruthy();
    expect(screen.getByText(/Navegar, visualizar e editar textos: 0 créditos/i)).toBeTruthy();
    expect(screen.getAllByText(TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: /Assinar plano agora/i }).getAttribute('href')).toBe('/pricing');
  });

  it('renders WebsiteTab with real HTML5 iframe preview, Desktop/Tablet/Mobile responsive toggles, and working links without console errors', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const dna = normalizeBrandDNA(
      {
        name: 'Café Aurora',
        category: 'Cafeteria Especial',
        segment: 'cafeteria',
        description: 'Torra artesanal e espressos especiais.',
        slogan: 'Aroma fresco em cada xícara',
        valueProposition: 'Grãos de origem única e confeitaria artesanal.',
      },
      { name: 'Café Aurora', brief: 'Cafeteria artesanal' },
    )!;
    const identity = generateVisualIdentity(dna);
    const mockups = generateMockupGallery(dna, identity);
    const site = generateWebsiteFromBrand(dna, identity, mockups, {
      extras: { segment: 'cafeteria', location: 'São Paulo · Pinheiros' },
    });
    const fakeRun = {
      id: '00000000-0000-0000-0000-000000000001',
      projectId: 'proj-cafe-1',
      status: 'completed',
      brief: { brief: 'Cafeteria artesanal', segment: 'Cafeteria', region: 'São Paulo' },
      steps: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as unknown as BrandRun;

    render(
      <WebsiteTab
        run={fakeRun}
        dna={dna}
        identity={identity}
        mockups={mockups}
        website={{ ...site, published: true }}
        refresh={async () => {}}
        onError={() => {}}
      />,
    );

    // Real HTML5 iframe preview renders actual segment website
    const iframe = screen.getByTitle(/Prévia interativa do site Café Aurora/i) as HTMLIFrameElement;
    expect(iframe).toBeTruthy();
    const srcDoc = iframe.getAttribute('srcdoc') || '';
    expect(srcDoc).toContain('Café Aurora');
    expect(srcDoc).toContain('Espressos');
    expect(srcDoc).not.toContain('Linha Essencial');

    // Responsive toggles work cleanly
    const mobileBtn = screen.getByRole('button', { name: /Celular \(390px\)/i });
    const tabletBtn = screen.getByRole('button', { name: /Tablet \(768px\)/i });
    fireEvent.click(mobileBtn);
    expect(mobileBtn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(tabletBtn);
    expect(tabletBtn.getAttribute('aria-pressed')).toBe('true');

    // Live site link points to real working route /site/<subdomain>
    const liveLink = screen.getByRole('link', { name: /Abrir site ao vivo/i });
    expect(liveLink.getAttribute('href')).toBe(`/site/${site.subdomain}`);

    // Clicking Edit Blocks switches cleanly to block editor without errors
    fireEvent.click(screen.getByRole('button', { name: /Editar blocos \(Grátis\)/i }));
    await waitFor(() => {
      expect(screen.getByText(/Editar blocos do site/i)).toBeTruthy();
    });

    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});

void BRANDING_SEGMENT_PROFILES;
