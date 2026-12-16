import { afterEach, describe, expect, it } from 'vitest';
import type { ImageProvider } from '@/lib/ai/image-providers/types';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import {
  LOGO_VECTORIZATION_DISCLAIMER,
  buildLogoBriefFromDna,
  buildLogoExplorationPrompt,
  buildLogoRefinementPrompt,
  buildLogoSystemDerivations,
  clampLogoConceptCount,
} from '@/lib/branding/logo-workflow';
import {
  runLogoPhaseAExplorationServer,
  runLogoPhaseBRefinementServer,
} from '@/lib/branding/logo-workflow.server';
import {
  contrastRatio,
  evaluateBrandConsistency,
} from '@/lib/branding/brand-consistency-checker';
import {
  SOCIAL_TONES_OF_VOICE,
  buildEditable15SocialMatrix,
  buildEditorialCalendar15,
  exportCampaignCalendarCsv,
  exportCampaignJson,
} from '@/lib/branding/social-campaign-15';
import {
  generateSocialCampaignArtServer,
  generateSocialPostCopyServer,
} from '@/lib/branding/social-campaign-15.server';
import { setGenerationCacheStoreForTests } from '@/lib/branding/generation-cache.server';
import { setGenerationHistoryStoreForTests } from '@/lib/branding/generation-history.server';
import { setReferenceLibraryStoreForTests } from '@/lib/branding/reference-library.server';

afterEach(() => {
  setGenerationCacheStoreForTests(null);
  setGenerationHistoryStoreForTests(null);
  setReferenceLibraryStoreForTests(null);
});

function createBeautyDna() {
  return normalizeBrandDNA(
    {
      brandName: 'Lumière Atelier',
      segment: 'Beleza & Estética',
      audience: 'Mulheres 28-50 anos que buscam resultados naturais',
      positioning: 'Estética editorial premium com naturalidade',
      values: ['Naturalidade', 'Rigor Técnico', 'Acolhimento'],
      personality: ['Sofisticada', 'Editorial', 'Calma'],
      wordsToUse: ['pele real', 'luz suave', 'beleza autoral'],
      wordsToAvoid: ['milagre', 'barato', 'promoção relâmpago'],
      slogan: 'Beleza real sob luz suave.',
      visualDirection: 'Estética premium de beleza em creme, dourado e preto com luz suave.',
      colorPalette: [
        { name: 'Ébano', hex: '#111114', role: 'primary' },
        { name: 'Creme Editorial', hex: '#F6F3EC', role: 'secondary' },
        { name: 'Dourado Suave', hex: '#C5A059', role: 'accent' },
        { name: 'Cinza Quente', hex: '#78716C', role: 'neutral' },
      ],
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
        notes: 'Serifa de alto contraste combinada com sans limpa.',
      },
    },
    { name: 'Lumière Atelier', brief: 'Clínica de estética facial premium', segment: 'Beleza & Estética' },
  )!;
}

function createFakeProvider(): ImageProvider & { calls: number } {
  const p: ImageProvider & { calls: number } = {
    id: 'nano-banana',
    name: 'Fake Nano Banana',
    capabilities: ['generate', 'edit', 'variations'],
    calls: 0,
    async generate(input) {
      p.calls += 1;
      return {
        ok: true,
        providerId: p.id,
        providerName: p.name,
        model: 'gemini-3-pro-image',
        imageDataUrl: `data:image/png;base64,FAKE_LOGO_OR_POST_${p.calls}`,
        estimatedCostUsd: 0.04,
        vectorReconstructionRecommended: input.outputKind === 'logo',
      };
    },
    async edit(input) {
      return p.generate({ prompt: input.instruction, aspectRatio: input.aspectRatio });
    },
    async createVariations(input) {
      return [await p.generate({ prompt: input.prompt, aspectRatio: input.aspectRatio })];
    },
    async healthCheck() {
      return {
        providerId: p.id,
        providerName: p.name,
        status: 'ready',
        configured: true,
        defaultModel: 'gemini-3-pro-image',
        capabilities: ['generate', 'edit', 'variations'],
        estimatedUnitCostUsd: 0.04,
        message: 'ok',
      };
    },
  };
  return p;
}

describe('Logo em 2 Fases (Seção 6)', () => {
  it('enforces 4-8 concepts, exact exploration/refinement base prompts, 11 derivations with separate typography, and honest vectorization disclaimer', async () => {
    setGenerationCacheStoreForTests({ entries: [], updatedAt: new Date().toISOString() });
    setGenerationHistoryStoreForTests({ records: [], updatedAt: new Date().toISOString() });
    setReferenceLibraryStoreForTests({ assets: [], collections: [], updatedAt: new Date().toISOString() });

    expect(clampLogoConceptCount(2)).toBe(4);
    expect(clampLogoConceptCount(12)).toBe(8);
    expect(clampLogoConceptCount(6)).toBe(6);

    const dna = createBeautyDna();
    const brief = buildLogoBriefFromDna(dna, { count: 4 });
    const explorationPrompt = buildLogoExplorationPrompt(brief);
    expect(explorationPrompt).toContain('sem texto, letras ou nome dentro do símbolo');
    expect(explorationPrompt).toContain('adequado para posterior reconstrução em vetor');

    const refPrompt = buildLogoRefinementPrompt({
      approvedConceptNumber: 2,
      brandName: dna.name,
      approvedPalette: ['#111114', '#C5A059'],
    });
    expect(refPrompt).toContain('Refine somente o conceito aprovado número 2.');
    expect(refPrompt).toContain('Simplifique os detalhes para facilitar a vetorização.');

    const provider = createFakeProvider();
    const phaseA = await runLogoPhaseAExplorationServer({
      userId: 'u1',
      projectId: 'p1',
      dna,
      count: 4,
      providerOverride: provider,
    });
    expect(phaseA.concepts).toHaveLength(4);
    expect(provider.calls).toBe(4);
    expect(phaseA.vectorizationDisclaimer).toBe(LOGO_VECTORIZATION_DISCLAIMER);

    // Repeat Phase A hits cache cleanly (0 extra calls)
    const phaseACached = await runLogoPhaseAExplorationServer({
      userId: 'u1',
      projectId: 'p1',
      dna,
      count: 4,
      providerOverride: provider,
    });
    expect(provider.calls).toBe(4);
    expect(phaseACached.concepts.every((c) => c.cacheState === 'cached')).toBe(true);

    // Phase B refines concept #2 and creates all 11 derivations
    const phaseB = await runLogoPhaseBRefinementServer({
      userId: 'u1',
      projectId: 'p1',
      dna,
      approvedConceptNumber: 2,
      approvedConceptImageUrl: phaseA.concepts[1]!.imageUrl ?? undefined,
      providerOverride: provider,
    });
    expect(phaseB.derivations).toHaveLength(11);
    const keys = phaseB.derivations.map((d) => d.key);
    expect(keys).toEqual([
      'primary_symbol',
      'horizontal_lockup',
      'vertical_lockup',
      'isolated_symbol',
      'black',
      'white',
      'single_color',
      'square_avatar',
      'favicon',
      'light_bg',
      'dark_bg',
    ]);
    const horizontal = phaseB.derivations.find((d) => d.key === 'horizontal_lockup')!;
    expect(horizontal.usesSeparateTypography).toBe(true);
    expect(horizontal.svg).toContain('Lumière Atelier');
    expect(horizontal.requiresVectorReconstructionNote).toBe(true);

    // Pure derivation builder without raster still returns 11 clean SVGs
    expect(buildLogoSystemDerivations({ dna })).toHaveLength(11);
  });
});

describe('Brand Consistency Checker (Seção 12)', () => {
  it('approves brand-aligned artwork and detects forbidden colors, poor contrast, invented prices, forbidden words and reference copy risk', () => {
    const dna = createBeautyDna();

    expect(contrastRatio('#111114', '#F6F3EC')).toBeGreaterThan(14);
    expect(contrastRatio('#E5E5E5', '#F6F3EC')).toBeLessThan(2);

    const good = evaluateBrandConsistency({
      dna,
      usedColors: ['#111114', '#F6F3EC', '#C5A059'],
      backgroundColor: '#F6F3EC',
      textColor: '#111114',
      usedFonts: ['Cormorant Garamond', 'DM Sans'],
      hasLogo: true,
      format: 'feed-4-5',
      artText: 'Beleza real sob luz suave.',
      captionText: 'Conheça o atendimento autoral da Lumière Atelier.',
      visualDirectionUsed: dna.visualDirection,
    });
    expect(good.passed).toBe(true);
    expect(good.score).toBeGreaterThanOrEqual(85);
    expect(good.issues).toHaveLength(0);
    expect(good.checks).toHaveLength(11);

    const bad = evaluateBrandConsistency({
      dna,
      usedColors: ['#FF00FF'],
      backgroundColor: '#E5E5E5',
      textColor: '#F6F3EC',
      usedFonts: ['Comic Sans'],
      hasLogo: false,
      format: 'feed-4-5',
      artText:
        'Promoção relâmpago milagre com 50% OFF por R$ 99 hoje apenas em um texto gigantesco com muito mais palavras do que o limite permitido para uma peça limpa de rede social',
      captionText: 'Texto literalmente copiado palavra por palavra da referência original de outra marca',
      referenceTextsToAvoidCopying: [
        'Texto literalmente copiado palavra por palavra da referência original de outra marca',
      ],
    });
    expect(bad.passed).toBe(false);
    expect(bad.score).toBeLessThan(65);
    expect(bad.issues.some((i) => i.includes('#FF00FF'))).toBe(true);
    expect(bad.issues.some((i) => /contraste/i.test(i))).toBe(true);
    expect(bad.issues.some((i) => /palavra proibida/i.test(i))).toBe(true);
    expect(bad.issues.some((i) => /preço ou desconto/i.test(i))).toBe(true);
    expect(bad.issues.some((i) => /cópia literal/i.test(i))).toBe(true);
    expect(bad.plainLanguageSummary).toContain('/100');
  });
});

describe('Matriz Editável de 15 Artes, Legendas, Calendário e Exportação (Seções 9 e 10)', () => {
  it('builds exact 3+3+3+2+2+2 pillar distribution, supports all 7 tones, never invents prices/testimonials, and exports CSV/JSON', async () => {
    setGenerationCacheStoreForTests({ entries: [], updatedAt: new Date().toISOString() });
    setGenerationHistoryStoreForTests({ records: [], updatedAt: new Date().toISOString() });
    setReferenceLibraryStoreForTests({ assets: [], collections: [], updatedAt: new Date().toISOString() });

    const dna = createBeautyDna();
    expect(SOCIAL_TONES_OF_VOICE).toHaveLength(7);

    const matrix = buildEditable15SocialMatrix({
      dna,
      toneOfVoice: 'sofisticado',
      visualDirectionDoc: 'Paleta creme, dourado e preto com luz suave. Usar como direção visual, sem copiar.',
      includeHashtags: true,
    });

    expect(matrix).toHaveLength(15);

    const byPillar = matrix.reduce<Record<string, number>>((acc, item) => {
      acc[item.pillar] = (acc[item.pillar] ?? 0) + 1;
      return acc;
    }, {});
    expect(byPillar['Institucional']).toBe(3);
    expect(byPillar['Educativo']).toBe(3);
    expect(byPillar['Produto ou Serviço']).toBe(3);
    expect(byPillar['Prova Social']).toBe(2);
    expect(byPillar['Chamada para Ação']).toBe(2);
    expect(byPillar['Promocional ou Sazonal']).toBe(2);

    // Covers all 4 formats
    const formats = new Set(matrix.map((m) => m.format));
    expect(formats.has('feed-1-1')).toBe(true);
    expect(formats.has('feed-4-5')).toBe(true);
    expect(formats.has('story-9-16')).toBe(true);
    expect(formats.has('reel-cover-9-16')).toBe(true);

    // Anti-invention: no fabricated prices/discounts in generated matrix
    for (const item of matrix) {
      expect(item.caption).not.toMatch(/R\$\s*\d+/i);
      expect(item.caption).not.toMatch(/\b\d+%\s*OFF/i);
      expect(item.hook).toBeTruthy();
      expect(item.shortVariation).toBeTruthy();
      expect(item.storyVariation).toBeTruthy();
      expect(item.brandAdherenceScore).toBeGreaterThanOrEqual(75);
      expect(item.visualPrompt).toContain('BIOMETRIC');
    }

    // Caption writer respects Brand DNA & fallback cleanly
    const copy = await generateSocialPostCopyServer({
      dna,
      post: matrix[0]!,
      toneOfVoice: 'premium',
    });
    expect(copy.hook).toBeTruthy();
    expect(copy.caption).toBeTruthy();
    expect(copy.cta).toBeTruthy();

    // Art generation uses retrieval-first cache + consistency report
    const provider = createFakeProvider();
    const firstGen = await generateSocialCampaignArtServer({
      userId: 'u1',
      projectId: 'p1',
      dna,
      post: matrix[0]!,
      visualDirectionDoc: 'Estética premium de beleza creme/dourado/preto',
      providerOverride: provider,
    });
    expect(firstGen.ok).toBe(true);
    expect(firstGen.cacheState).toBe('new_generation');
    expect(firstGen.consistencyReport.passed).toBe(true);

    const secondGen = await generateSocialCampaignArtServer({
      userId: 'u1',
      projectId: 'p1',
      dna,
      post: matrix[0]!,
      visualDirectionDoc: 'Estética premium de beleza creme/dourado/preto',
      providerOverride: provider,
    });
    expect(secondGen.cacheState).toBe('cached');
    expect(provider.calls).toBe(1);

    // Calendar & Exports
    const calendar = buildEditorialCalendar15(matrix);
    expect(calendar).toHaveLength(15);
    expect(calendar[0]!.week).toBe(1);
    expect(calendar[14]!.week).toBe(5);

    const csv = exportCampaignCalendarCsv(matrix);
    expect(csv.split('\n')).toHaveLength(16); // header + 15 rows
    expect(csv).toContain('Institucional');

    const json = JSON.parse(
      exportCampaignJson({
        brandName: dna.name,
        brandDnaVersion: dna.version,
        toneOfVoice: 'sofisticado',
        items: matrix,
      }),
    );
    expect(json.items).toHaveLength(15);
    expect(json.calendar).toHaveLength(15);
  });
});
