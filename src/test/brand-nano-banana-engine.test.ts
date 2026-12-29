import { describe, expect, it, vi, beforeEach } from 'vitest';

const mockGenerateImage = vi.fn();

vi.mock('@/lib/ai/ai-failover.server', () => ({
  generateImageWithFailover: (...args: unknown[]) => mockGenerateImage(...args),
}));

vi.mock('@/lib/brand-launch/asset-storage.server', () => ({
  persistBrandAssetImage: vi.fn(async (_dataUrl: string, meta: { kind: string }) => `https://cdn.clauthor.test/${meta.kind}.png`),
}));

vi.mock('@/lib/backend/clients.server', () => ({
  createServiceClient: () => ({
    from: () => ({
      insert: vi.fn(async () => ({ error: null })),
    }),
  }),
}));

vi.mock('@/lib/ai/usage-guard.server', () => ({
  acquireAiQuota: vi.fn(async () => ({
    ok: true,
    reservation: { userId: 'test-user', reservedTokens: 15_000, bypassed: false },
  })),
  settleAiQuota: vi.fn(async () => true),
  releaseAiQuota: vi.fn(async () => true),
}));

import {
  enhanceMockupsWithNanoBanana,
  generateBrandArtWithNanoBanana,
  generateNanoBananaLogoProposals,
} from '@/lib/brand-launch/nano-banana-assets.server';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import type { BrandMockup } from '@/lib/brand-launch/mockups';

const sampleDna: BrandDNA = {
  name: 'Aurelia',
  category: 'Moda Fitness Feminina Premium',
  description: 'Marca fitness minimalista de alto padrão',
  audience: 'Mulheres de 25 a 40 anos',
  positioning: 'Luxo silencioso e alta performance',
  valueProposition: 'Tecidos tecnológicos com corte editorial',
  personality: ['Sofisticada', 'Forte', 'Minimalista'],
  archetype: 'Governante',
  toneOfVoice: 'Confiante e elegante',
  wordsToUse: ['precisão', 'movimento', 'essência'],
  wordsToAvoid: ['barato', 'promoção'],
  slogan: 'Movimento em forma pura.',
  shortManifesto: 'Criada para quem exige performance sem abrir mão da estética.',
  visualDirection: 'Editorial minimalista de luxo',
  colorPalette: [
    { name: 'Obsidian', hex: '#111114', role: 'primary' },
    { name: 'Sand', hex: '#F3EFEA', role: 'secondary' },
    { name: 'Bronze', hex: '#B5895A', role: 'accent' },
  ],
  typography: { headings: 'Cormorant Garamond', body: 'Inter', notes: 'Alto contraste editorial' },
  logoDirection: 'Monograma arquitetônico limpo',
  photographyStyle: 'Luz natural arquitetônica',
  illustrationStyle: 'Linhas geométricas mínimas',
  usageRules: ['Preservar área de respiro'],
  version: 1,
  generatedAt: new Date().toISOString(),
};

describe('Brand Launch unified Nano Banana engine (same infra as Álbum de Natal)', () => {
  beforeEach(() => {
    mockGenerateImage.mockReset();
    mockGenerateImage.mockResolvedValue({
      ok: true,
      imageDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      provider: 'google_gemini_direct',
      model: 'gemini-3-pro-image-preview',
    });
  });

  it('generates 3 diverse logo proposals using strictGoogleNanoBanana and reports the exact model used', async () => {
    const res = await generateNanoBananaLogoProposals(sampleDna, { userId: 'u-1' });
    expect(res.errors).toHaveLength(0);
    expect(res.proposals).toHaveLength(3);
    expect(new Set(res.proposals.map((p) => p.direction)).size).toBe(3);
    expect(res.proposals[0]!.engine).toContain('gemini-3-pro-image-preview');
    expect(mockGenerateImage).toHaveBeenCalledTimes(3);
    for (const call of mockGenerateImage.mock.calls) {
      expect(call[0]).toMatchObject({ strictGoogleNanoBanana: true, aspectRatio: '1:1' });
    }
  });

  it('anchors mockups to the active brand logo via image-to-image reference', async () => {
    const mockups: BrandMockup[] = [
      {
        id: 'm-1',
        kind: 'business_card',
        label: 'Cartão de visita',
        description: 'Cartão',
        width: 960,
        height: 640,
        svg: '<svg/>',
        variant: 1,
        inKit: true,
        generatedAt: new Date().toISOString(),
      },
    ];
    const activeLogoData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const enhanced = await enhanceMockupsWithNanoBanana(sampleDna, mockups, {
      activeLogoUrl: activeLogoData,
      kinds: ['business_card'],
      userId: 'u-1',
    });
    expect(enhanced[0]!.aiImageUrl).toContain('https://cdn.clauthor.test/mockup-business_card');
    expect(mockGenerateImage).toHaveBeenCalledWith(
      expect.objectContaining({
        strictGoogleNanoBanana: true,
        referenceImageDataUrls: [activeLogoData],
      }),
    );
  });

  it('generates digital ads/social arts using strictGoogleNanoBanana anchored to the brand logo', async () => {
    const activeLogoData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const art = await generateBrandArtWithNanoBanana(sampleDna, {
      format: 'stories',
      instruction: 'Campanha de lançamento com estética de luxo silencioso',
      activeLogoUrl: activeLogoData,
      userId: 'u-1',
    });
    expect(art.url).toContain('https://cdn.clauthor.test/art-stories');
    expect(art.model).toBe('gemini-3-pro-image-preview');
    expect(art.provider).toBe('google_gemini_direct');
    expect(mockGenerateImage).toHaveBeenCalledWith(
      expect.objectContaining({
        strictGoogleNanoBanana: true,
        aspectRatio: '9:16',
        referenceImageDataUrls: [activeLogoData],
      }),
    );
  });

  it('keeps private artwork output as the generated raster, with no public CDN upload', async () => {
    const { persistBrandAssetImage } = await import('@/lib/brand-launch/asset-storage.server');
    vi.mocked(persistBrandAssetImage).mockClear();
    const art = await generateBrandArtWithNanoBanana(sampleDna, { format:'instagram_post', instruction:'Arte privada para Instagram', userId:'u-1', privateOutput:true });
    expect(art.url).toMatch(/^data:image\/png;base64,/);
    expect(mockGenerateImage).toHaveBeenCalledTimes(1);
    expect(persistBrandAssetImage).not.toHaveBeenCalled();
  });

});
