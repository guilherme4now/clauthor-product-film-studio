import { describe, expect, it } from 'vitest';
import {
  officialInpiUrl,
  officialWipoSearchUrl,
  searchInternationalTrademarks,
} from '@/lib/brand-launch/international-trademark.server';
import { buildDeterministicFallbackAnalysis } from '@/lib/brand-launch/trademark-ai.server';
import { TrademarkSearchService } from '@/lib/brand-launch/trademark-service.server';
import { checkBrandDomains } from '@/lib/brand-launch/domain-check.server';

describe('Multi-source trademark & domain integrations', () => {
  it('reports requires_credentials honestly when no WIPO/Signa key is configured and provides official URL', async () => {
    const res = await searchInternationalTrademarks({
      query: 'Veloce Fit',
      niceClasses: [25],
      configOverride: { provider: null, url: null, apiKey: null },
    });
    expect(res.status).toBe('requires_credentials');
    expect(res.matches).toEqual([]);
    expect(res.officialUrl).toBe(officialWipoSearchUrl('Veloce Fit'));
    expect(officialInpiUrl()).toContain('busca.inpi.gov.br');
  });

  it('parses real authorized international API results and flags unavailable on HTTP 503', async () => {
    const cfg = { provider: 'signa' as const, url: 'https://api.signa.so/v1/trademarks/search', apiKey: 'test-key' };

    const okFetch = (async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              mark: 'VELOCE',
              ir_number: 'IR-1543210',
              country: 'EU',
              nice_classes: [25],
              status: 'Registered',
              holder: 'Veloce Europe SRL',
            },
          ],
        }),
        { status: 200 },
      )) as unknown as typeof fetch;

    const okRes = await searchInternationalTrademarks({ query: 'Veloce', niceClasses: [25], configOverride: cfg }, okFetch);
    expect(okRes.status).toBe('ok');
    expect(okRes.matches).toHaveLength(1);
    expect(okRes.matches[0]).toMatchObject({
      mark: 'VELOCE',
      processNumber: 'IR-1543210',
      country: 'EU',
      sameClass: true,
      holder: 'Veloce Europe SRL',
    });

    const failFetch = (async () => new Response('down', { status: 503 })) as unknown as typeof fetch;
    const failRes = await searchInternationalTrademarks({ query: 'Veloce', niceClasses: [25], configOverride: cfg }, failFetch);
    expect(failRes.status).toBe('unavailable');
    expect(failRes.matches).toEqual([]);
    expect(failRes.message).toContain('503');
  });

  it('keeps each source separated in consolidated analysis and flags unresponsive sources', async () => {
    const inpiSvc = new TrademarkSearchService();
    inpiSvc.importFromText({
      content: 'processo;marca;classe;situacao;titular\n911223344;VELOCE;NCL(13) 25;Pedido em andamento;Veloce Brasil Ltda',
      fileName: 'inpi.csv',
      baseVersion: '2026-12-13',
    });
    const inpi = inpiSvc.analyzeName({
      nameOptionId: 'n1',
      query: 'Veloce',
      briefText: 'Marca de roupas fitness',
    });

    const international = await searchInternationalTrademarks({
      query: 'Veloce',
      niceClasses: [25],
      configOverride: { provider: null, url: null, apiKey: null },
    });

    const fakeRdap = (async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes('.com.br')) return new Response(null, { status: 404 });
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
    const domains = await checkBrandDomains('Veloce', [], fakeRdap);

    const analysis = buildDeterministicFallbackAnalysis({ query: 'Veloce', inpi, international, domains });
    expect(analysis.conflictHighlights.some((h) => h.includes('INPI: 1 registro'))).toBe(true);
    expect(analysis.conflictHighlights.some((h) => h.includes('WIPO Internacional:'))).toBe(true);
    expect(analysis.conflictHighlights.some((h) => h.includes('veloce.com.br'))).toBe(true);
    expect(analysis.conflictHighlights.some((h) => h.includes('veloce.com'))).toBe(true);
    expect(analysis.disclaimer).toMatch(/não substitui/);
  });

  it('queries INPI Brazil live via Signa API (POST /v1/trademarks offices=BR) in analyzeNameLive when SIGNA_API_KEY is set', async () => {
    const prevKey = process.env.SIGNA_API_KEY;
    process.env.SIGNA_API_KEY = 'test-signa-key';
    try {
      const svc = new TrademarkSearchService();
      let capturedUrl = '';
      let capturedMethod = '';
      let capturedBody = '';
      const signaFetch = (async (url: string | URL | Request, init?: RequestInit) => {
        capturedUrl = String(url);
        capturedMethod = init?.method ?? 'GET';
        capturedBody = typeof init?.body === 'string' ? init.body : '';
        return new Response(
          JSON.stringify({
            data: [
              {
                mark_text: 'VELOCE FIT',
                application_number: '923456789',
                classifications: [{ nice_class: 25 }],
                status: { primary: 'active', stage: 'registered', raw: { code: 'REG', label: 'Registro de marca em vigor' } },
                owners: [{ name: 'Veloce Esportes Ltda' }],
              },
            ],
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      const report = await svc.analyzeNameLive(
        { nameOptionId: 'n-live', query: 'Veloce Fit', briefText: 'Marca de roupas fitness femininas' },
        signaFetch,
      );

      expect(capturedUrl).toBe('https://api.signa.so/v1/trademarks');
      expect(capturedMethod).toBe('POST');
      expect(capturedBody).toContain('"q":"Veloce Fit"');
      expect(capturedBody).toContain('"offices":["BR"]');
      expect(report.baseLoaded).toBe(true);
      expect(report.matches).toHaveLength(1);
      expect(report.matches[0]?.processNumber).toBe('923456789');
      expect(report.matches[0]?.status).toBe('Registro de marca em vigor');
      expect(report.risk).toBe('not_recommended');
    } finally {
      if (prevKey === undefined) delete process.env.SIGNA_API_KEY;
      else process.env.SIGNA_API_KEY = prevKey;
    }
  });
});
