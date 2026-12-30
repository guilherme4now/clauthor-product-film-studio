import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGenerateImage = vi.fn();

vi.mock('@/lib/ai/ai-failover.server', () => ({
  generateImageWithFailover: (...args: unknown[]) => mockGenerateImage(...args),
}));

vi.mock('@/lib/brand-launch/asset-storage.server', () => ({
  persistBrandAssetImage: vi.fn(
    async (_dataUrl: string, meta: { kind: string }) => `https://cdn.clauthor.test/${meta.kind}.png`,
  ),
}));

vi.mock('@/lib/ai/usage-guard.server', () => ({
  acquireAiQuota: vi.fn(async () => ({
    ok: true,
    reservation: { userId: 'u-test', reservedTokens: 15_000, bypassed: false },
  })),
  settleAiQuota: vi.fn(async () => true),
  releaseAiQuota: vi.fn(async () => true),
}));

vi.mock('@/lib/backend/clients.server', () => ({
  env: (k: string) => process.env[k],
  createServiceClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: vi.fn(async () => ({ data: null, error: null })) }) }),
      insert: vi.fn(async () => ({ error: null })),
    }),
  }),
}));

import {
  clearInfosimplesInpiCache,
  parseInfosimplesInpiPayload,
  queryInfosimplesInpiMarcas,
} from '@/lib/brand-launch/infosimples-inpi.server';
import { clearInfosimplesTokenCache } from '@/lib/brand-launch/infosimples-credentials.server';
import { TrademarkSearchService } from '@/lib/brand-launch/trademark-service.server';
import { brandBriefSchema, normalizeNameOptions } from '@/lib/brand-launch/domain';
import { createMemoryBrandRepository } from '@/lib/brand-launch/repository';
import { buildFallbackNames } from '@/lib/brand-launch/name-generator.server';
import { runTrademarkAnalysisForRun } from '@/lib/brand-launch/pipeline.server';
import { BRAND_MOCKUP_BOARDS, getBrandMockupBoard, pendingBrandMockupBoards } from '@/lib/brand-launch/mockup-boards';
import { applyBrandToMockupBoardWithNanoBanana } from '@/lib/brand-launch/nano-banana-assets.server';
import { integrationRegistry } from '@/lib/integration-registry';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';

const sampleDna: BrandDNA = {
  name: 'Veloce',
  category: 'Moda Esportiva Premium',
  description: 'Marca brasileira de performance e estilo urbano',
  audience: 'Jovens adultos 22–38 anos',
  positioning: 'Velocidade e elegância minimalista',
  valueProposition: 'Tecidos tecnológicos de alta durabilidade',
  personality: ['Ágil', 'Sofisticada', 'Moderna'],
  archetype: 'Herói',
  toneOfVoice: 'Direto e inspirador',
  wordsToUse: ['ritmo', 'precisão', 'energia'],
  wordsToAvoid: ['comum', 'lento'],
  slogan: 'Mova-se além do limite.',
  shortManifesto: 'Feita para quem transforma movimento em identidade.',
  visualDirection: 'Editorial esportivo contemporâneo',
  colorPalette: [
    { name: 'Azul Abismo', hex: '#0F172A', role: 'primary' },
    { name: 'Areia', hex: '#F5F2EB', role: 'secondary' },
    { name: 'Laranja Pulso', hex: '#F97316', role: 'accent' },
  ],
  typography: { headings: 'Sora', body: 'Inter', notes: 'Contraste geométrico esportivo' },
  logoDirection: 'Monograma V dinâmico minimalista',
  photographyStyle: 'Luz natural urbana em alto contraste',
  illustrationStyle: 'Linhas cinéticas limpas',
  usageRules: ['Preservar área de respiro'],
  version: 1,
  generatedAt: new Date().toISOString(),
};

describe('Infosimples INPI / Marcas API + 9 Brand Mockup Boards', () => {
  beforeEach(() => {
    clearInfosimplesInpiCache();
    clearInfosimplesTokenCache();
    mockGenerateImage.mockReset();
    delete process.env.INFOSIMPLES_API_TOKEN;
    delete process.env.SIGNA_API_KEY;
  });

  it('registers infosimples_inpi in Admin integration registry', () => {
    const entry = integrationRegistry.find((i) => i.id === 'infosimples_inpi');
    expect(entry).toBeDefined();
    expect(entry?.implemented).toBe(true);
    expect(entry?.docsUrl).toContain('infosimples.com/consultas/inpi-marcas');
  });

  it('parses Infosimples INPI JSON payload and caches repeated queries for 12h', async () => {
    const parsed = parseInfosimplesInpiPayload({
      code: 200,
      data: [
        {
          processos_total: 2,
          total_paginas: 1,
          processos: [
            {
              marca: 'VELOCE FIT',
              numero: '921000123',
              classe: 'NCL(11) 25',
              situacao: 'Registro de marca em vigor',
              titular: 'VELOCE CONFECCOES LTDA',
            },
          ],
        },
      ],
    });
    expect(parsed.totalProcesses).toBe(2);
    expect(parsed.records).toEqual([
      {
        mark: 'VELOCE FIT',
        processNumber: '921000123',
        niceClasses: [25],
        status: 'Registro de marca em vigor',
        holder: 'VELOCE CONFECCOES LTDA',
      },
    ]);

    let calls = 0;
    const mockFetch = (async () => {
      calls++;
      return new Response(
        JSON.stringify({
          code: 200,
          code_message: 'A requisição foi processada com sucesso.',
          data: [
            {
              processos_total: 1,
              processos: [
                {
                  marca: 'VELOCE',
                  numero: '921999888',
                  classe: '25',
                  situacao: 'Registro de marca em vigor',
                  titular: 'VELOCE BRASIL SA',
                },
              ],
            },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const first = await queryInfosimplesInpiMarcas(
      { token: 'tok-123', marca: 'Veloce', niceClasses: [25] },
      mockFetch,
    );
    const second = await queryInfosimplesInpiMarcas(
      { token: 'tok-123', marca: 'veloce', niceClasses: [25] },
      mockFetch,
    );

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(first.cached).toBe(false);
      expect(second.cached).toBe(true);
      expect(second.records).toHaveLength(1);
    }
    expect(calls).toBe(1);
  });

  it('handles Infosimples code 612 (nada consta) as low-risk valid INPI result in TrademarkSearchService', async () => {
    process.env.INFOSIMPLES_API_TOKEN = 'test-infosimples-token';
    let capturedUrl = '';
    const mockFetch = (async (input: RequestInfo | URL) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify({ code: 612, code_message: 'A consulta não retornou dados.' }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const svc = new TrademarkSearchService();
    const report = await svc.analyzeNameLive(
      {
        nameOptionId: 'opt-1',
        query: 'Zynkora',
        briefText: 'Marca de roupas esportivas',
        niceClasses: [25],
      },
      mockFetch,
    );

    expect(capturedUrl).toBe('https://api.infosimples.com/api/v2/consultas/inpi/marcas');
    expect(report.baseLoaded).toBe(true);
    expect(report.source).toContain('Infosimples');
    expect(report.matches).toHaveLength(0);
    expect(report.risk).toBe('low');
  });

  it('ships all 9 attached agency mockup board images in public/brand-mockups/ and replaces CLAUTHOR via Nano Banana', async () => {
    expect(BRAND_MOCKUP_BOARDS).toHaveLength(9);
    for (const b of BRAND_MOCKUP_BOARDS) {
      const diskPath = join(process.cwd(), 'public', b.templateSrc.replace(/^\/+/, ''));
      expect(existsSync(diskPath)).toBe(true);
    }

    mockGenerateImage.mockResolvedValue({
      ok: true,
      imageDataUrl:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      provider: 'google_gemini_direct',
      model: 'gemini-3-pro-image',
    });

    const board = getBrandMockupBoard('board-01')!;
    const res = await applyBrandToMockupBoardWithNanoBanana(sampleDna, {
      board,
      activeLogoUrl:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      userId: 'u-test',
    });

    expect(res.url).toContain('mockup-board-01');
    expect(mockGenerateImage).toHaveBeenCalledTimes(1);
    const callArg = mockGenerateImage.mock.calls[0]?.[0] as {
      prompt: string;
      referenceImageDataUrls?: string[];
      aspectRatio?: string;
    };
    expect(callArg.referenceImageDataUrls).toHaveLength(2);
    expect(callArg.referenceImageDataUrls?.[1]).toMatch(/^data:image\/jpeg;base64,/);
    expect(callArg.prompt).toContain('COMPLETELY ERASE');
    expect(callArg.prompt).toContain('CLAUTHOR');
    expect(callArg.prompt).toContain('Veloce');
    expect(callArg.prompt).toContain('#0F172A');
  });

  it('caps automatic Infosimples batch queries to 3 names during autoPipeline and allows full lookup on manual request', async () => {
    const repo = createMemoryBrandRepository();
    const brief = brandBriefSchema.parse({
      brief: 'Marca de skincare editorial minimalista',
      segment: 'Beleza',
      suggestionCount: 6,
    });
    const { run } = await repo.createProjectAndRun('u-inpi', brief);
    const rawNames = buildFallbackNames({ brief, mode: 'more', exclude: [], count: 6 });
    await repo.addNames('u-inpi', run.id, normalizeNameOptions(rawNames, { count: 6 }));

    let calls = 0;
    const fakeInfosimplesSvc = {
      async getDatasetStatusLive() {
        return {
          loaded: true,
          source: 'INPI Brasil (via Infosimples API · Tempo Real)',
          baseVersion: 'Consulta oficial ao vivo (pePI INPI)',
          importedAt: new Date().toISOString(),
          recordCount: 6_715_767,
          format: null,
        };
      },
      async analyzeNameLive(input: { nameOptionId: string; query: string; briefText: string }) {
        calls += 1;
        return {
          nameOptionId: input.nameOptionId,
          query: input.query,
          baseLoaded: true,
          risk: 'low' as const,
          matches: [],
          classesSearched: [3],
          source: 'INPI Brasil (via Infosimples API)',
          baseVersion: 'Consulta oficial INPI ao vivo',
          searchedAt: new Date().toISOString(),
          disclaimer: 'Aviso',
        };
      },
    } as unknown as TrademarkSearchService;

    const autoReports = await runTrademarkAnalysisForRun(repo, 'u-inpi', run.id, {
      trademarkService: fakeInfosimplesSvc,
      autoPipeline: true,
    });
    expect(autoReports).toHaveLength(3);
    expect(calls).toBe(3);

    const manualReports = await runTrademarkAnalysisForRun(repo, 'u-inpi', run.id, {
      trademarkService: fakeInfosimplesSvc,
      autoPipeline: false,
    });
    expect(manualReports).toHaveLength(6);
    expect(calls).toBe(9);
  });
});


describe('Mockup batch continuation', () => {
  it('only includes unfinished boards and never regenerates all complete boards', () => {
    const first = BRAND_MOCKUP_BOARDS[0];
    const saved = [{ boardId: first.id, aiImageUrl: 'https://example.test/board.png' }];
    expect(pendingBrandMockupBoards([])).toHaveLength(BRAND_MOCKUP_BOARDS.length);
    expect(pendingBrandMockupBoards(saved).map(board => board.id)).not.toContain(first.id);
    expect(pendingBrandMockupBoards([{ boardId: first.id, aiImageUrl: null }])).toHaveLength(BRAND_MOCKUP_BOARDS.length);
    expect(pendingBrandMockupBoards(BRAND_MOCKUP_BOARDS.map(board => ({ boardId: board.id, aiImageUrl: 'https://example.test/board.png' })))).toEqual([]);
  });
});
