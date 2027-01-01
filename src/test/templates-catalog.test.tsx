import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  TEMPLATES_CATALOG,
  VISIBLE_TEMPLATES_CATALOG,
  filterTemplatesCatalog,
  getEffectiveAttributionText,
  getTemplateProviders,
  getTemplateSegments,
} from '@/lib/templates/templates-catalog';
import { resolveTemplateDownloadUrlServer } from '@/lib/templates/templates-catalog.server';

// Mock Navbar/Footer for isolated page rendering in jsdom
vi.mock('@/components/landing/navbar', () => ({
  Navbar: () => <nav data-testid="mock-navbar">Navbar</nav>,
}));
vi.mock('@/components/landing/footer', () => ({
  Footer: () => <footer data-testid="mock-footer">Footer</footer>,
}));

const mockSignedCalls: Array<{ collectionId: string }> = [];
let mockDownloadMissing = false;

vi.mock('@/lib/templates/templates-catalog.functions', () => ({
  getTemplateDownloadUrl: Symbol('getTemplateDownloadUrl'),
}));

vi.mock('@tanstack/react-start', async () => {
  const { getTemplateDownloadUrl } = await import('@/lib/templates/templates-catalog.functions');
  const handler = async ({ data }: { data: { collectionId: string } }) => {
    mockSignedCalls.push(data);
    return resolveTemplateDownloadUrlServer(data.collectionId, {
      bucket: 'templates',
      signer: {
        async createSignedUrl(bucket, path) {
          if (mockDownloadMissing) {
            return { signedUrl: null, errorMessage: 'Object not found' };
          }
          return {
            signedUrl: `https://xcsftzwrfwhsomkpdchd.supabase.co/storage/v1/object/sign/${bucket}/${path}?token=test-sig`,
          };
        },
      },
    });
  };
  return {
    useServerFn: (sym: unknown) => {
      if (sym === getTemplateDownloadUrl) return handler;
      return async () => ({ ok: false });
    },
  };
});

import { TemplatesCatalogPage } from '@/components/templates/templates-catalog-page';

describe('Catálogo de Templates — Integridade, Busca, Filtros, Licenças e Downloads via Storage', () => {
  beforeEach(() => {
    mockSignedCalls.length = 0;
    mockDownloadMissing = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('carrega todos os 44 templates do JSON com archive_path válido e atribuição obrigatória em todos os HTML5 UP', () => {
    expect(TEMPLATES_CATALOG).toHaveLength(44);
    expect(getTemplateProviders().map((p) => p.provider)).toEqual(['Colorlib', 'HTML5 UP']);
    expect(getTemplateSegments().length).toBeGreaterThanOrEqual(30);

    for (const item of TEMPLATES_CATALOG) {
      expect(item.archive_path).toMatch(/^pacotes\/[a-z0-9-]+\/template\.zip$/);
      expect(item.license.length).toBeGreaterThan(0);
      expect(item.license_url).toMatch(/^https:\/\//);
      if (item.provider === 'HTML5 UP') {
        expect(item.attribution_required).toBe(true);
        expect(getEffectiveAttributionText(item)).toContain('HTML5 UP');
        expect(getEffectiveAttributionText(item)).toContain('CC BY 3.0');
        expect(item.preview_url).toMatch(/^https:\/\/html5up\.net\//);
      }
    }
  });

  it('associa corretamente cada registro do JSON ao caminho exato no bucket do Supabase Storage sem inventar URLs', async () => {
    const requestedPaths: Array<{ bucket: string; path: string; download?: string | boolean }> = [];
    const okRes = await resolveTemplateDownloadUrlServer('html5up-paradigm-shift', {
      bucket: 'templates',
      signer: {
        async createSignedUrl(bucket, path, _ttl, options) {
          requestedPaths.push({ bucket, path, download: options?.download });
          return {
            signedUrl: `https://xcsftzwrfwhsomkpdchd.supabase.co/storage/v1/object/sign/${bucket}/${path}?token=abc`,
          };
        },
      },
    });

    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.bucket).toBe('templates');
      expect(okRes.objectPath).toBe('pacotes/html5up-paradigm-shift/template.zip');
      expect(okRes.downloadUrl).toContain('/storage/v1/object/sign/templates/pacotes/html5up-paradigm-shift/template.zip');
      expect(okRes.filename).toBe('html5up-paradigm-shift.zip');
    }
    expect(requestedPaths).toEqual([
      {
        bucket: 'templates',
        path: 'pacotes/html5up-paradigm-shift/template.zip',
        download: 'html5up-paradigm-shift.zip',
      },
    ]);

    // When the ZIP is not uploaded yet, must return honest error without inventing a URL
    const missingRes = await resolveTemplateDownloadUrlServer('colorlib-atelier', {
      bucket: 'templates',
      signer: {
        async createSignedUrl() {
          return { signedUrl: null, errorMessage: 'Object not found' };
        },
      },
    });
    expect(missingRes.ok).toBe(false);
    if (!missingRes.ok) {
      expect(missingRes.code).toBe('not_uploaded');
      expect(missingRes.objectPath).toBe('pacotes/colorlib-atelier/template.zip');
    }

    // Unknown ID must be rejected
    const unknownRes = await resolveTemplateDownloadUrlServer('../secret.zip', {
      bucket: 'templates',
      signer: {
        async createSignedUrl() {
          throw new Error('should not be called');
        },
      },
    });
    expect(unknownRes.ok).toBe(false);
    if (!unknownRes.ok) {
      expect(unknownRes.code).toBe('not_found');
    }
  });

  it('filtra corretamente por busca textual (com acento), segmento, fornecedor e prévia ao vivo', () => {
    const bySearch = filterTemplatesCatalog(TEMPLATES_CATALOG, { query: 'restaurante' });
    expect(bySearch.map((i) => i.slug)).toContain('tavola');

    const bySegment = filterTemplatesCatalog(TEMPLATES_CATALOG, { segment: 'Blog e revista' });
    expect(bySegment.length).toBeGreaterThanOrEqual(4);
    expect(bySegment.every((i) => i.category === 'Blog e revista')).toBe(true);

    const byProvider = filterTemplatesCatalog(TEMPLATES_CATALOG, { provider: 'HTML5 UP' });
    expect(byProvider).toHaveLength(16);

    const withPreview = filterTemplatesCatalog(TEMPLATES_CATALOG, { onlyWithPreview: true });
    expect(withPreview).toHaveLength(16);
    expect(withPreview.every((i) => Boolean(i.preview_url))).toBe(true);
  });

  it('exibe exclusivamente os 35 sites com efeitos na página pública, sem abas ou cartões antigos', () => {
    render(<TemplatesCatalogPage />);
    expect(screen.getByRole('heading',{level:1,name:'Sites com efeitos'})).toBeTruthy();
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(78);
    expect(screen.queryByRole('button',{name:/Editáveis no Brand/})).toBeNull();
    expect(screen.queryByRole('button',{name:/Arquivos ZIP/})).toBeNull();
    expect(screen.queryAllByTestId(/^native-site-/)).toHaveLength(0);
    expect(screen.queryAllByTestId(/^template-card-/)).toHaveLength(0);
    expect(screen.queryByTestId('templates-results-count')).toBeNull();
    expect(screen.queryByText(/Prévia ilustrativa/i)).toBeNull();
    expect(mockSignedCalls).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('Buscar sites por nome ou segmento'),{
      target:{value:'lançamentos'}
    });
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button',{name:'Abrir site Liftoff'}));
    const preview=screen.getByTitle('Site original Liftoff');
    expect(preview.getAttribute('src')).toBe('/site-models/liftoff/index.html');
    expect(preview.getAttribute('sandbox')).toBe('allow-scripts');
    fireEvent.click(screen.getByRole('button',{name:'Celular'}));
    expect(preview.style.width).toBe('390px');
    fireEvent.click(screen.getByRole('button',{name:'Fechar prévia'}));
    expect(screen.queryByTitle('Site original Liftoff')).toBeNull();
    fireEvent.change(screen.getByLabelText('Buscar sites por nome ou segmento'),{target:{value:''}});
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(78);
  },20000);

  it('recomenda templates de acordo com o segmento da marca no Brand Launch e permite explorar outros segmentos e baixar ZIP', async () => {
    const { recommendTemplatesForBrandSegment } = await import('@/lib/templates/templates-catalog');
    const { BrandSegmentTemplatesSection } = await import(
      '@/components/brand-launch/brand-segment-templates'
    );

    // Retired business designs do not appear anywhere in discovery.
    expect(VISIBLE_TEMPLATES_CATALOG).toHaveLength(27);
    const foodRec = recommendTemplatesForBrandSegment('Restaurante italiano artesanal em São Paulo');
    expect(foodRec.templates.map(t=>t.slug)).not.toContain('tavola');
    const clinicRec = recommendTemplatesForBrandSegment('Clínica odontológica estética premium');
    expect(clinicRec.templates.map(t=>t.slug)).not.toContain('meridian');

    // SaaS / Fintech -> Ledgerline / Stratos / Stellar
    const saasRec = recommendTemplatesForBrandSegment('Startup SaaS de gestão financeira e pagamentos');
    expect(saasRec.isFallback).toBe(false);
    expect(saasRec.templates.some((t) => t.slug === 'ledgerline' || t.slug === 'stratos')).toBe(true);

    // Fallback for generic/unmatched segment
    const genericRec = recommendTemplatesForBrandSegment('Projeto experimental abstrato');
    expect(genericRec.isFallback).toBe(true);
    expect(genericRec.templates.length).toBeGreaterThan(0);

    // Render remaining fintech model through the Brand archive
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(
      <BrandSegmentTemplatesSection
        brandName="Finanças Bellini"
        segmentContext="Fintech SaaS de gestão financeira"
      />,
    );

    expect(screen.getByText(/Modelos de site recomendados para Finanças Bellini/i)).toBeTruthy();
    expect(screen.getByTestId('brand-template-card-colorlib-ledgerline')).toBeTruthy();
    expect(screen.queryByText(/Licença MIT/i)).toBeNull();

    // Open live preview right inside Brand Launch
    fireEvent.click(screen.getByTestId('brand-template-preview-colorlib-ledgerline'));
    expect(screen.getByRole('dialog', { name: /Prévia ao vivo do modelo Ledgerline/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Fechar prévia/i }));

    // Download directly from Brand Launch
    fireEvent.click(screen.getByTestId('brand-template-download-colorlib-ledgerline'));
    await waitFor(() => {
      expect(mockSignedCalls).toContainEqual({ collectionId: 'colorlib-ledgerline' });
      expect(screen.getByText(/Download iniciado \(colorlib-ledgerline\.zip\)/i)).toBeTruthy();
    });

    // The internal Brand archive still reports a missing ZIP clearly.
    mockDownloadMissing = true;
    fireEvent.click(screen.getByTestId('brand-template-download-colorlib-ledgerline'));
    await waitFor(() => {
      expect(screen.getByText(/pacotes\/colorlib-ledgerline\/template\.zip/i)).toBeTruthy();
    });

    // Switch to All templates and filter to HTML5 UP Blog e revista -> attribution visible
    fireEvent.click(screen.getByTestId('brand-templates-mode-all'));
    fireEvent.change(screen.getByTestId('brand-templates-segment-select'), {
      target: { value: 'Blog e revista' },
    });
    expect(screen.getByTestId('brand-template-attribution-html5up-massively')).toBeTruthy();
    expect(screen.queryByTestId('brand-template-card-colorlib-pressroom')).toBeNull();
    fireEvent.change(screen.getByTestId('brand-templates-segment-select'),{target:{value:'all'}});
    fireEvent.change(screen.getByTestId('brand-templates-search'),{target:{value:'Marigold'}});
    expect(screen.queryByTestId('brand-template-card-colorlib-marigold')).toBeNull();

    clickSpy.mockRestore();
  });
});
