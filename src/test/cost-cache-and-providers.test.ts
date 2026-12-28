import { afterEach, describe, expect, it } from 'vitest';
import {
  getImageProvider,
  getImageProvidersHealth,
  listImageProviders,
  resolveActiveImageProvider,
} from '@/lib/ai/image-providers/registry.server';
import type { ImageProvider } from '@/lib/ai/image-providers/types';
import {
  buildBrandDnaFingerprint,
  buildGenerationCacheKey,
  computeCostTelemetry,
  normalizeBriefForCache,
} from '@/lib/branding/generation-cache';
import {
  executeRetrievalFirstImageGenerationServer,
  setGenerationCacheStoreForTests,
} from '@/lib/branding/generation-cache.server';
import {
  getAdminCostSummaryServer,
  getProjectCostSummaryServer,
  listProjectGenerationTimelineServer,
  restoreGenerationVersionServer,
  reviewGenerationRecordServer,
  setGenerationHistoryStoreForTests,
  toggleGenerationConsentServer,
} from '@/lib/branding/generation-history.server';
import {
  setReferenceLibraryAdminCheckerForTests,
  setReferenceLibraryStoreForTests,
  updateAssetApprovalServer,
} from '@/lib/branding/reference-library.server';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import { resetFeatureFlagOverrides, setFeatureFlagOverride } from '@/lib/feature-flags';

afterEach(() => {
  setGenerationCacheStoreForTests(null);
  setGenerationHistoryStoreForTests(null);
  setReferenceLibraryStoreForTests(null);
  setReferenceLibraryAdminCheckerForTests(null);
  resetFeatureFlagOverrides();
});

function createFakeImageProvider(): ImageProvider & { calls: number } {
  const provider: ImageProvider & { calls: number } = {
    id: 'nano-banana',
    name: 'Fake Nano Banana',
    capabilities: ['generate', 'edit', 'variations'],
    calls: 0,
    async generate(input) {
      provider.calls += 1;
      return {
        ok: true,
        providerId: provider.id,
        providerName: provider.name,
        model: 'gemini-3-pro-image',
        imageDataUrl: `data:image/png;base64,FAKE_IMG_${provider.calls}_${input.aspectRatio ?? '1:1'}`,
        estimatedCostUsd: 0.04,
        vectorReconstructionRecommended: input.outputKind === 'logo',
      };
    },
    async edit(input) {
      return provider.generate({ prompt: input.instruction, aspectRatio: input.aspectRatio });
    },
    async createVariations(input) {
      return [await provider.generate({ prompt: input.prompt, aspectRatio: input.aspectRatio })];
    },
    async healthCheck() {
      return {
        providerId: provider.id,
        providerName: provider.name,
        status: 'ready',
        configured: true,
        defaultModel: 'gemini-3-pro-image',
        capabilities: ['generate', 'edit', 'variations'],
        estimatedUnitCostUsd: 0.04,
        message: 'Fake ready',
      };
    },
  };
  return provider;
}

describe('ImageProvider Adapter Layer (Seção 13)', () => {
  it('registers all 6 image providers and reports honest not_configured when credentials are absent', async () => {
    const all = listImageProviders();
    expect(all.map((p) => p.id)).toEqual([
      'nano-banana',
      'openai-images',
      'ideogram',
      'replicate',
      'fal-ai',
      'adobe-firefly',
    ]);

    const ideogram = getImageProvider('ideogram')!;
    const genRes = await ideogram.generate({ prompt: 'Logo geométrico' });
    expect(genRes.ok).toBe(false);
    if (!genRes.ok) {
      expect(genRes.code).toBe('not_configured');
    }

    const health = await getImageProvidersHealth();
    expect(health).toHaveLength(6);
    const fireflyHealth = health.find((h) => h.providerId === 'adobe-firefly')!;
    expect(fireflyHealth.status).toBe('not_configured');
    expect(fireflyHealth.configured).toBe(false);

    // Feature flag gates experimental providers
    expect(resolveActiveImageProvider('ideogram').id).toBe('nano-banana');
    setFeatureFlagOverride('experimentalImageProviders', true);
    expect(resolveActiveImageProvider('ideogram').id).toBe('ideogram');
  });
});

describe('Retrieval-First, Cache Determinístico, Isolamento e Controle de Custos (Seção 5)', () => {
  it('produces identical cache keys for equivalent briefs/refs and isolates keys per client', () => {
    const dna = normalizeBrandDNA(
      { brandName: 'Lumière', segment: 'Beleza' },
      { name: 'Lumière', brief: 'Clínica de estética facial' },
    )!;
    const fp = buildBrandDnaFingerprint(dna);

    expect(normalizeBriefForCache('  Estética   Editorial!!  ')).toBe('estetica editorial');

    const k1 = buildGenerationCacheKey({
      ownerScope: 'client:u1',
      brief: 'Post editorial creme e dourado',
      brandDnaFingerprint: fp,
      referenceIds: ['ref-2', 'ref-1'],
      provider: 'nano-banana',
      model: 'gemini-3-pro-image',
      params: { tone: 'premium', layout: 'clean' },
      format: '4:5',
      outputType: 'social_post',
    });

    const k2 = buildGenerationCacheKey({
      ownerScope: 'client:u1',
      brief: '  POST  editorial   creme e dourado! ',
      brandDnaFingerprint: fp,
      referenceIds: ['ref-1', 'ref-2'],
      provider: 'nano-banana',
      model: 'gemini-3-pro-image',
      params: { layout: 'clean', tone: 'premium' },
      format: '4:5',
      outputType: 'social_post',
    });

    const kOtherClient = buildGenerationCacheKey({
      ownerScope: 'client:u2',
      brief: 'Post editorial creme e dourado',
      brandDnaFingerprint: fp,
      referenceIds: ['ref-1', 'ref-2'],
      provider: 'nano-banana',
      model: 'gemini-3-pro-image',
      params: { layout: 'clean', tone: 'premium' },
      format: '4:5',
      outputType: 'social_post',
    });

    expect(k1.cacheKey).toBe(k2.cacheKey);
    expect(k1.cacheKey).not.toBe(kOtherClient.cacheKey);
  });

  it('executes retrieval-first: generates once, hits cache on repeat, never leaks across clients, and never reuses a different social artwork', async () => {
    setGenerationCacheStoreForTests({ entries: [], updatedAt: new Date().toISOString() });
    setGenerationHistoryStoreForTests({ records: [], updatedAt: new Date().toISOString() });
    setReferenceLibraryStoreForTests({ assets: [], collections: [], updatedAt: new Date().toISOString() });
    setReferenceLibraryAdminCheckerForTests(async (uid) => uid === 'admin-1');

    const fakeProvider = createFakeImageProvider();
    const dna = normalizeBrandDNA(
      { brandName: 'Lumière', segment: 'Beleza & Estética' },
      { name: 'Lumière', brief: 'Clínica de estética facial premium' },
    )!;

    // 1. First request invokes provider -> new_generation, default consent = false
    const first = await executeRetrievalFirstImageGenerationServer({
      userId: 'client-a',
      projectId: 'proj-a',
      title: 'Post 01 Institucional',
      brief: 'Post editorial de beleza premium creme e dourado',
      segment: 'Beleza & Estética',
      brandDna: dna,
      outputType: 'social_post',
      assetType: 'social_post',
      format: '4:5',
      providerOverride: fakeProvider,
    });
    expect(first.ok).toBe(true);
    expect(first.cacheState).toBe('new_generation');
    expect(first.providerCalled).toBe(true);
    expect(first.estimatedCostUsd).toBe(0.04);
    expect(first.savedCostUsd).toBe(0);
    expect(first.record.consentForPlatformLibrary).toBe(false);
    expect(first.retrievedReferences.length).toBeGreaterThan(0);
    expect(fakeProvider.calls).toBe(1);

    // 2. Equivalent request from SAME client -> cached (0 provider calls, saved $0.04)
    const second = await executeRetrievalFirstImageGenerationServer({
      userId: 'client-a',
      projectId: 'proj-a',
      title: 'Post 01 Institucional',
      brief: '  POST editorial de beleza premium creme e dourado! ',
      segment: 'Beleza & Estética',
      brandDna: dna,
      outputType: 'social_post',
      assetType: 'social_post',
      format: '4:5',
      providerOverride: fakeProvider,
    });
    expect(second.ok).toBe(true);
    expect(second.cacheState).toBe('cached');
    expect(second.providerCalled).toBe(false);
    expect(second.estimatedCostUsd).toBe(0);
    expect(second.savedCostUsd).toBe(0.04);
    expect(second.imageUrl).toBe(first.imageUrl);
    expect(fakeProvider.calls).toBe(1);

    // 3. Different client making the exact same request NEVER receives client-a's private cache!
    const otherClient = await executeRetrievalFirstImageGenerationServer({
      userId: 'client-b',
      projectId: 'proj-b',
      title: 'Post 01 Cliente B',
      brief: 'Post editorial de beleza premium creme e dourado',
      segment: 'Beleza & Estética',
      brandDna: dna,
      outputType: 'social_post',
      assetType: 'social_post',
      format: '4:5',
      providerOverride: fakeProvider,
    });
    expect(otherClient.cacheState).toBe('new_generation');
    expect(otherClient.providerCalled).toBe(true);
    expect(otherClient.imageUrl).not.toBe(first.imageUrl);
    expect(fakeProvider.calls).toBe(2);

    // 4. Approval must not reuse a DIFFERENT social artwork: text and composition are distinct.
    await updateAssetApprovalServer(
      { userId: 'client-a', isAdmin: false },
      first.record.assetId!,
      'approved',
    );
    const newPost = await executeRetrievalFirstImageGenerationServer({
      userId: 'client-a',
      projectId: 'proj-a',
      title: 'Post 01 Reaproveitado',
      brief: 'Post editorial de beleza creme e dourado variação leve',
      segment: 'Beleza & Estética',
      brandDna: dna,
      outputType: 'social_post',
      assetType: 'social_post',
      format: '4:5',
      providerOverride: fakeProvider,
    });
    expect(newPost.cacheState).toBe('new_generation');
    expect(newPost.providerCalled).toBe(true);
    expect(newPost.imageUrl).not.toBe(first.imageUrl);
    expect(newPost.savedCostUsd).toBe(0);
    expect(fakeProvider.calls).toBe(3);

    // 5. Telemetry for user and admin
    const projTelemetry = await getProjectCostSummaryServer('client-a', 'proj-a');
    expect(projTelemetry.totalRequests).toBe(3);
    expect(projTelemetry.newGenerationCount).toBe(2);
    expect(projTelemetry.cachedCount).toBe(1);
    expect(projTelemetry.reusedCount).toBe(0);
    expect(projTelemetry.totalEstimatedCostUsd).toBe(0.08);
    expect(projTelemetry.totalSavedCostUsd).toBe(0.04);
    expect(projTelemetry.cacheSavingsRatePercent).toBe(33);

    // Admin telemetry aggregates across all projects and providers; non-admin rejected
    await expect(getAdminCostSummaryServer('client-a')).rejects.toThrow(/somente administradores/i);
    const adminTelemetry = await getAdminCostSummaryServer('admin-1');
    expect(adminTelemetry.totalRequests).toBe(4);
    expect(adminTelemetry.byProject.length).toBe(2);
    expect(adminTelemetry.byProvider.length).toBe(1);
  });

  it('still reuses compatible approved non-social assets for the same project', async () => {
    setGenerationCacheStoreForTests({ entries: [], updatedAt: new Date().toISOString() });
    setGenerationHistoryStoreForTests({ records: [], updatedAt: new Date().toISOString() });
    setReferenceLibraryStoreForTests({ assets: [], collections: [], updatedAt: new Date().toISOString() });
    setReferenceLibraryAdminCheckerForTests(async () => false);
    const provider = createFakeImageProvider();
    const dna = normalizeBrandDNA({ brandName: 'Lumière', segment: 'Beleza & Estética' },
      { name: 'Lumière', brief: 'Clínica de estética facial premium' })!;
    const input = {
      userId: 'client-a', projectId: 'proj-a', title: 'Mockup embalagem',
      brief: 'Mockup de embalagem de beleza premium creme e dourado', segment: 'Beleza & Estética',
      brandDna: dna, outputType: 'mockup' as const, assetType: 'mockup' as const, format: '4:5' as const,
      providerOverride: provider,
    };
    const first = await executeRetrievalFirstImageGenerationServer(input);
    expect(first.ok).toBe(true);
    await updateAssetApprovalServer({ userId: input.userId, isAdmin: false }, first.record.assetId!, 'approved');
    const reused = await executeRetrievalFirstImageGenerationServer({ ...input, brief: input.brief + ' variação leve' });
    expect(reused.cacheState).toBe('reused');
    expect(reused.providerCalled).toBe(false);
    expect(reused.imageUrl).toBe(first.imageUrl);
    expect(provider.calls).toBe(1);
  });
});

describe('Histórico, Aprovação, Consentimento e Restauração de Versões (Seção 16)', () => {
  it('approves/rejects with feedback, toggles opt-in consent, and restores previous versions without losing history', async () => {
    setGenerationCacheStoreForTests({ entries: [], updatedAt: new Date().toISOString() });
    setGenerationHistoryStoreForTests({ records: [], updatedAt: new Date().toISOString() });
    setReferenceLibraryStoreForTests({ assets: [], collections: [], updatedAt: new Date().toISOString() });

    const fakeProvider = createFakeImageProvider();
    const dna = normalizeBrandDNA(
      { brandName: 'Aurelia', segment: 'Moda' },
      { name: 'Aurelia', brief: 'Moda minimalista premium' },
    )!;

    const v1 = await executeRetrievalFirstImageGenerationServer({
      userId: 'u1',
      projectId: 'p1',
      title: 'Logo Conceito 1',
      brief: 'Símbolo minimalista geométrico',
      segment: 'Moda',
      brandDna: dna,
      outputType: 'logo_exploration',
      assetType: 'symbol',
      format: '1:1',
      providerOverride: fakeProvider,
    });

    const v2 = await executeRetrievalFirstImageGenerationServer({
      userId: 'u1',
      projectId: 'p1',
      title: 'Logo Conceito 2',
      brief: 'Símbolo minimalista geométrico',
      segment: 'Moda',
      brandDna: dna,
      outputType: 'logo_exploration',
      assetType: 'symbol',
      format: '1:1',
      forceNewGeneration: true,
      providerOverride: fakeProvider,
    });
    expect(v1.record.version).toBe(1);
    expect(v2.record.version).toBe(2);

    const reviewed = await reviewGenerationRecordServer('u1', v2.record.id, {
      approvalStatus: 'rejected',
      feedback: 'Preferimos a silhueta mais simples da v1.',
    });
    expect(reviewed.approvalStatus).toBe('rejected');
    expect(reviewed.feedback).toContain('v1');

    const consented = await toggleGenerationConsentServer('u1', v1.record.id, true);
    expect(consented.consentForPlatformLibrary).toBe(true);

    // Restore v1 -> creates v3 with restoredFromRecordId pointing to v1
    const restored = await restoreGenerationVersionServer('u1', v1.record.id);
    expect(restored.version).toBe(3);
    expect(restored.restoredFromRecordId).toBe(v1.record.id);
    expect(restored.cacheState).toBe('reused');
    expect(restored.approvalStatus).toBe('approved');

    const timeline = await listProjectGenerationTimelineServer('u1', 'p1');
    expect(timeline.map((t) => t.version)).toEqual([3, 2, 1]);

    // Pure telemetry smoke check
    const pureSummary = computeCostTelemetry(timeline);
    expect(pureSummary.totalRequests).toBe(3);
  });
});
