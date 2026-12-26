import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ClientPrivateAssetsPanel } from '@/components/brand-launch/client-private-assets-panel';
import { listPublishedBrandingCatalogFn } from '@/lib/branding/admin-branding-catalog.functions';
import { BRAND_IDENTITY_BOARD_COLLECTIONS } from '@/lib/branding/admin-branding-catalog';

vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/branding/admin-branding-catalog.functions', () => ({ listPublishedBrandingCatalogFn: vi.fn() }));
vi.mock('@/lib/branding/reference-library.functions', () => ({
  searchBrandReferencesFn: vi.fn(async () => ({ items: [], totalAccessible: 0 })),
  uploadClientPrivateAssetFn: vi.fn(),
}));
afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });

describe('Brand customer reference catalog', () => {
  it('gets published references for the current segment, selects one and changes segment without cross-contamination', async () => {
    vi.mocked(listPublishedBrandingCatalogFn).mockImplementation(async (options) =>
      BRAND_IDENTITY_BOARD_COLLECTIONS.filter(col => col.segment === (options?.data as { segment?: string } | undefined)?.segment));
    render(<ClientPrivateAssetsPanel projectId="test-brand" segment="restaurante" />);
    fireEvent.click(screen.getByRole('button', { name: 'Repositório Licenciado' }));
    expect(await screen.findByText('Brasa 27 · Identidade visual')).toBeInTheDocument();
    expect(screen.queryByText('Patuzu · Identidade visual')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Segmento principal:'), { target: { value: 'pet' } });
    expect(await screen.findByText('Patuzu · Identidade visual')).toBeInTheDocument();
    expect(screen.queryByText('Brasa 27 · Identidade visual')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Usar como referência do projeto' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Minhas referências (1/10)' })).toBeInTheDocument());
    expect(vi.mocked(listPublishedBrandingCatalogFn)).toHaveBeenLastCalledWith({ data: { segment: 'pet', surface: 'branding' } });
  });
});
