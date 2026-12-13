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
});
