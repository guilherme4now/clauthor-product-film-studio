import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CREATIVE_AVAILABILITY_DISCLAIMER,
  brandBriefSchema,
  normalizeNameOptions,
} from '@/lib/brand-launch/domain';
import { buildFallbackNames } from '@/lib/brand-launch/name-generator.server';
import {
  normalizeBrandDNA,
  patchBrandDna,
  toStructuredBrandDnaJson,
} from '@/lib/brand-launch/brand-dna';
import type { StorageProvider } from '@/lib/ai/providers.server';
import { createMemoryBrandRepository } from '@/lib/brand-launch/repository';
import { createStorageBrandRepository } from '@/lib/brand-launch/storage-repository.server';
import {
  executeBrandRun,
  generateBrandDnaForRun,
  restoreBrandDnaVersionForRun,
  updateBrandDnaForRun,
} from '@/lib/brand-launch/pipeline.server';
import {
  getAllFeatureFlags,
  isFeatureEnabled,
  resetFeatureFlagOverrides,
  setFeatureFlagOverride,
} from '@/lib/feature-flags';

// These repository journey tests intentionally exercise the deterministic DNA fallback,
// never the real AI gateway or paid credits.
vi.mock('@/lib/ai/ai-failover.server', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/ai/ai-failover.server')>(),
  generateChatWithFailover: vi.fn(async () => ({ ok: false })),
}));

afterEach(() => {
  resetFeatureFlagOverrides();
});

describe('Feature Flags (Fase 1)', () => {
  it('exposes safe defaults and supports runtime overrides', () => {
    expect(isFeatureEnabled('brandingV2Naming')).toBe(true);
    expect(isFeatureEnabled('brandDnaVersioning')).toBe(true);
    expect(isFeatureEnabled('experimentalImageProviders')).toBe(false);

    setFeatureFlagOverride('experimentalImageProviders', true);
    expect(isFeatureEnabled('experimentalImageProviders')).toBe(true);

    const snapshot = getAllFeatureFlags();
    expect(snapshot.experimentalImageProviders).toBe(true);
    expect(snapshot.referenceLibrary).toBe(true);

    setFeatureFlagOverride('experimentalImageProviders', null);
    expect(isFeatureEnabled('experimentalImageProviders')).toBe(false);
  });
});

describe('Naming v2 & Projeto/Cliente (Seção 3)', () => {
  it('validates extended brief fields with defaults and suggestion count limits', () => {
    const brief = brandBriefSchema.parse({
      brief: 'Clínica de estética facial premium focada em beleza natural e skincare editorial',
      segment: 'Beleza & Estética',
      audience: 'Mulheres 28-50 anos classe A/B',
      region: 'São Paulo - SP',
      positioning: 'Luxo silencioso e naturalidade',
      desiredPersonality: ['sofisticada', 'acolhedora'],
      requiredWords: ['Lumière'],
      forbiddenWords: ['Express', 'Center', 'Top'],
      locale: 'pt-BR',
      suggestionCount: 8,
    });

    expect(brief.segment).toBe('Beleza & Estética');
    expect(brief.positioning).toBe('Luxo silencioso e naturalidade');
    expect(brief.desiredPersonality).toEqual(['sofisticada', 'acolhedora']);
    expect(brief.requiredWords).toEqual(['Lumière']);
    expect(brief.forbiddenWords).toEqual(['Express', 'Center', 'Top']);
    expect(brief.suggestionCount).toBe(8);
    expect(CREATIVE_AVAILABILITY_DISCLAIMER).toMatch(/sugestão criativa/i);
  });

  it('filters out forbidden words and enriches every suggestion with meaning, pronunciationEase, genericRisk, variations and slogans', () => {
    const raw = {
      names: [
        {
          name: 'Top Express',
          rationale: 'Deve ser descartado por palavra proibida',
          scores: { differentiation: 40, memorability: 60, segmentFit: 50 },
        },
        {
          name: 'Lumière Atelier',
          meaning: 'Luminosidade autoral em cuidado facial',
          rationale: 'Une sofisticação editorial com proximidade artesanal.',
          pronunciation: 'Lu-mi-ér A-te-li-ê',
          pronunciationEase: 'media',
          genericRisk: 'baixo',
          spellingVariations: ['Lumiere Atelier', 'LUMIÈRE'],
          sloganSuggestions: ['Beleza que ilumina sem excessos.'],
          concept: 'Luz natural e precisão estética',
          personality: ['Sofisticada', 'Editorial', 'Acolhedora'],
          scores: { differentiation: 91, memorability: 88, segmentFit: 94 },
        },
        {
          name: 'Savia',
          rationale: 'Curto e fácil de lembrar.',
          concept: 'Essência botânica pura',
          scores: { differentiation: 85, memorability: 89, segmentFit: 86 },
        },
      ],
    };

    const normalized = normalizeNameOptions(raw, {
      count: 6,
      forbiddenWords: ['express', 'center'],
    });

    expect(normalized).toHaveLength(2);
    expect(normalized.map((n) => n.name)).toEqual(['Lumière Atelier', 'Savia']);

    const first = normalized[0]!;
    expect(first.meaning).toBe('Luminosidade autoral em cuidado facial');
    expect(first.pronunciationEase).toBe('media');
    expect(first.genericRisk).toBe('baixo');
    expect(first.spellingVariations).toEqual(['Lumiere Atelier', 'LUMIÈRE']);
    expect(first.sloganSuggestions).toEqual(['Beleza que ilumina sem excessos.']);
    expect(first.availabilityStatus).toBe('creative_suggestion_only');

    const second = normalized[1]!;
    expect(second.meaning).toBe('Essência botânica pura');
    expect(second.pronunciationEase).toBe('alta');
    expect(second.genericRisk).toBe('baixo');
    expect(second.spellingVariations?.length).toBeGreaterThan(0);
    expect(second.sloganSuggestions?.length).toBeGreaterThan(0);
    expect(second.availabilityStatus).toBe('creative_suggestion_only');
  });

  it('fallback naming engine honors requiredWords, excludes forbiddenWords, and returns exact requested count', () => {
    const brief = brandBriefSchema.parse({
      brief: 'Clínica de estética facial premium com foco em protocolos naturais',
      segment: 'Beleza & Estética',
      requiredWords: ['Velvet'],
      forbiddenWords: ['Savia', 'Veloce'],
      suggestionCount: 6,
    });

    const generated = buildFallbackNames({
      brief,
      mode: 'more',
      exclude: [],
      count: 6,
    });

    expect(generated.names).toHaveLength(6);
    const names = generated.names.map((n) => String(n.name));
    expect(names.some((n) => n.toLowerCase().includes('velvet'))).toBe(true);
    expect(names.some((n) => n.toLowerCase().includes('savia'))).toBe(false);
    expect(names.some((n) => n.toLowerCase().includes('veloce'))).toBe(false);
  });
});

describe('Brand DNA Persistente, Estruturado e Versionado (Seção 11)', () => {
  it('normalizes and exports the canonical Brand DNA JSON structure', () => {
    const dna = normalizeBrandDNA(
      {
        brandName: 'Lumière Atelier',
        segment: 'Beleza Premium',
        audience: 'Mulheres exigentes 28-50 anos',
        positioning: 'Estética editorial natural',
        values: ['Naturalidade', 'Rigor Técnico', 'Acolhimento'],
        personality: ['Sofisticada', 'Calma', 'Editorial'],
        keywords: ['pele real', 'luz suave', 'beleza autoral'],
        toneOfVoice: ['premium', 'próximo'],
        colors: {
          primary: '#111114',
          secondary: ['#C5A059', '#F6F3EC'],
          background: '#F6F3EC',
          text: '#111114',
          forbidden: ['#FF00FF'],
        },
        typography: {
          heading: 'Cormorant Garamond',
          body: 'DM Sans',
          accent: 'Cinzel',
          notes: 'Alto contraste editorial.',
        },
        approvedReferences: ['ref-beauty-1'],
        approvedAssets: ['asset-logo-1'],
      },
      {
        name: 'Lumière Atelier',
        brief: 'Clínica de estética facial premium',
        segment: 'Beleza Premium',
      },
    );

    expect(dna).not.toBeNull();
    const json = toStructuredBrandDnaJson(dna!);
    expect(json.brandName).toBe('Lumière Atelier');
    expect(json.segment).toBe('Beleza Premium');
    expect(json.values).toEqual(['Naturalidade', 'Rigor Técnico', 'Acolhimento']);
    expect(json.keywords).toEqual(['pele real', 'luz suave', 'beleza autoral']);
    expect(json.toneOfVoice).toEqual(['premium', 'próximo']);
    expect(json.colors.primary).toBe('#111114');
    expect(json.colors.background).toBe('#F6F3EC');
    expect(json.colors.forbidden).toEqual(['#FF00FF']);
    expect(json.typography).toEqual({
      heading: 'Cormorant Garamond',
      body: 'DM Sans',
      accent: 'Cinzel',
    });
    expect(json.approvedReferences).toEqual(['ref-beauty-1']);
    expect(json.approvedAssets).toEqual(['asset-logo-1']);
    expect(json.socialRules.doNotInventData).toBe(true);
  });

  it('persists Brand DNA versions per project, isolates users, and restores prior versions cleanly', async () => {
    const repo = createMemoryBrandRepository();
    const brief = brandBriefSchema.parse({
      brief: 'Marca de skincare botânico premium para peles sensíveis',
      segment: 'Beleza & Skincare',
      checkTrademark: false,
      checkDomains: false,
      suggestionCount: 6,
    });

    const { project, run } = await repo.createProjectAndRun('client-1', brief);
    await executeBrandRun(
      {
        repo,
        generator: {
          async positioning() {
            return { text: 'Beleza botânica com rigor dermatológico', model: 'fake' };
          },
          async names({ count }) {
            return {
              raw: buildFallbackNames({ brief, mode: 'more', exclude: [], count }),
              model: 'fake',
            };
          },
        },
      },
      'client-1',
      run.id,
    );

    const names = await repo.listNames('client-1', run.id);
    expect(names).toHaveLength(6);
    expect(names[0]!.availabilityStatus).toBe('creative_suggestion_only');

    await repo.approveName('client-1', run.id, names[0]!.id);

    // Version 1 generated
    const v1 = await generateBrandDnaForRun({ repo }, 'client-1', run.id);
    expect(v1.version).toBe(1);

    // Version 2 edited manually
    const v2 = await updateBrandDnaForRun(
      repo,
      'client-1',
      run.id,
      {
        slogan: 'Ciência botânica com leveza editorial',
        values: ['Pureza', 'Ciência', 'Transparência'],
      },
      'Ajuste de slogan e valores',
    );
    expect(v2.version).toBe(2);
    expect(v2.slogan).toBe('Ciência botânica com leveza editorial');

    // User isolation: another user cannot list or restore versions
    expect(await repo.listBrandDnaVersions('client-2', project.id)).toEqual([]);
    expect(await repo.restoreBrandDnaVersion('client-2', project.id, 1)).toBeNull();

    // Restore v1 -> creates v3 with restoredFromVersion = 1
    const v3 = await restoreBrandDnaVersionForRun(repo, 'client-1', run.id, 1);
    expect(v3.version).toBe(3);
    expect(v3.restoredFromVersion).toBe(1);
    expect(v3.slogan).toBe(v1.slogan);

    const history = await repo.listBrandDnaVersions('client-1', project.id);
    expect(history.map((h) => h.version)).toEqual([3, 2, 1]);

    // Pure patch helper preserves existing palette and increments version
    const patched = patchBrandDna(v3, { segment: 'Clean Beauty' }, 'Refino de segmento');
    expect(patched.version).toBe(4);
    expect(patched.segment).toBe('Clean Beauty');
    expect(patched.colorPalette).toEqual(v3.colorPalette);
  });
});

function createSharedMockStorage(): StorageProvider {
  const jsonFiles = new Map<string, string>();
  const binaryFiles = new Map<string, { bytes: Uint8Array; contentType: string }>();
  return {
    async readJson<T>(path: string, fallback: T): Promise<T> {
      const raw = jsonFiles.get(path);
      return raw ? (JSON.parse(raw) as T) : structuredClone(fallback);
    },
    async writeJson(path: string, value: unknown): Promise<void> {
      jsonFiles.set(path, JSON.stringify(value));
    },
    async uploadBinary(path: string, bytes: Uint8Array, contentType: string): Promise<void> {
      binaryFiles.set(path, { bytes, contentType });
    },
    async downloadBinary(path: string) {
      return binaryFiles.get(path) ?? null;
    },
    async removeFiles(paths: string[]): Promise<void> {
      for (const p of paths) {
        jsonFiles.delete(p);
        binaryFiles.delete(p);
      }
    },
    async createSignedUrl(path: string): Promise<string | null> {
      return jsonFiles.has(path) || binaryFiles.has(path) ? `https://signed.local/${path}` : null;
    },
  };
}

describe('Persistência cross-isolate no Brand Launch (fix "Nome não encontrado.")', () => {
  it('persists generated names, approval, domain checks, and Brand DNA versions across separate worker instances', async () => {
    const sharedStorage = createSharedMockStorage();
    // Simulate Worker Isolate A creating the project and generating names
    const isolateA = createStorageBrandRepository(sharedStorage);
    const brief = brandBriefSchema.parse({
      brief: 'Clínica estética facial minimalista e editorial em São Paulo',
      segment: 'Beleza & Skincare',
      checkTrademark: false,
      checkDomains: false,
      suggestionCount: 6,
    });

    const { project, run } = await isolateA.createProjectAndRun('user-prod-1', brief);
    await executeBrandRun(
      {
        repo: isolateA,
        generator: {
          async positioning() {
            return { text: 'Beleza editorial minimalista', model: 'fake' };
          },
          async names({ count }) {
            return {
              raw: buildFallbackNames({ brief, mode: 'more', exclude: [], count }),
              model: 'fake',
            };
          },
        },
      },
      'user-prod-1',
      run.id,
    );

    const namesFromA = await isolateA.listNames('user-prod-1', run.id);
    expect(namesFromA.length).toBe(6);
    const clickedName = namesFromA[0]!;

    // Simulate Worker Isolate B handling the user clicking the brand name (domain check + approve)
    const isolateB = createStorageBrandRepository(sharedStorage);
    const namesFromB = await isolateB.listNames('user-prod-1', run.id);
    expect(namesFromB.find((n) => n.id === clickedName.id)?.name).toBe(clickedName.name);

    const approved = await isolateB.approveName('user-prod-1', run.id, clickedName.id);
    expect(approved).not.toBeNull();
    expect(approved?.approved).toBe(true);

    // Brand DNA generated in Isolate B is visible and restorable from Isolate C
    const dnaV1 = await generateBrandDnaForRun({ repo: isolateB }, 'user-prod-1', run.id);
    const isolateC = createStorageBrandRepository(sharedStorage);
    const versionsFromC = await isolateC.listBrandDnaVersions('user-prod-1', project.id);
    expect(versionsFromC).toHaveLength(1);
    expect(versionsFromC[0]?.dna.name).toBe(dnaV1.name);

    // Other users remain strictly isolated
    expect(await isolateC.listNames('other-user', run.id)).toEqual([]);
    expect(await isolateC.approveName('other-user', run.id, clickedName.id)).toBeNull();
  });
});


describe('Publicação dos modelos HTML no storage legado',()=>{
  it('persiste dois sites de clientes diferentes em workers simultâneos sem perder o índice de publicação',async()=>{
    const {publishImportedSite,unpublishImportedSite}=await import('@/lib/templates/imported-site-publication.server');
    const {initialSiteDraft}=await import('@/lib/templates/imported-site-editor');
    const storage=createSharedMockStorage();
    const [a,b]=await Promise.all([
      publishImportedSite(createStorageBrandRepository(storage),'cliente-a',{templateId:'tavola',draft:{...initialSiteDraft(),name:'Restaurante A',font:'Original'}},'active'),
      publishImportedSite(createStorageBrandRepository(storage),'cliente-b',{templateId:'tavola',draft:{...initialSiteDraft(),name:'Restaurante B',font:'Original'}},'active'),
    ]);
    const reader=createStorageBrandRepository(storage);
    expect((await reader.getPublishedWebsiteBySubdomain(a.subdomain))?.website.brandName).toBe('Restaurante A');
    expect((await reader.getPublishedWebsiteBySubdomain(b.subdomain))?.website.brandName).toBe('Restaurante B');
    await unpublishImportedSite(reader,'cliente-a',a.runId);
    expect(await reader.getPublishedWebsiteBySubdomain(a.subdomain)).toBeNull();
    expect(await reader.getPublishedWebsiteBySubdomain(b.subdomain)).not.toBeNull();
  });
});
