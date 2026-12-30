import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUILTIN_BRANDING_COLLECTIONS, type AdminBrandingCollection } from '@/lib/branding/admin-branding-catalog';
import { selectBrandToolReferences } from '@/lib/branding/brand-tool-references';
import { BrandToolReferenceGallery } from '@/components/brand-launch/brand-tool-reference-gallery';

const load = vi.hoisted(() => vi.fn());
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/branding/admin-branding-catalog.functions', () => ({ listPublishedBrandingCatalogFn: load }));
afterEach(cleanup);

const source = BUILTIN_BRANDING_COLLECTIONS.find(c => c.category === 'logos')!;
const uploaded: AdminBrandingCollection = {
  ...source, id: 'custom-logos', title: 'Logos do acervo', isBuiltIn: false,
  items: [{ ...source.items[0], id: 'new-logo', title: 'Logo autoral', src: 'https://example.test/logo.png' },
    { ...source.items[0], id: 'hidden-logo', title: 'Logo não publicado', src: 'https://example.test/private.png', isPublished: false }],
};
const newMockups: AdminBrandingCollection = {
  ...uploaded, id: 'uploaded-mockups', title: 'Mockups novos', category: 'referencias',
  items: [{ ...uploaded.items[0], id: 'new-mockup', title: 'Embalagem autoral', kind: 'reference', format: 'feed', src: 'https://example.test/mockup.png' }],
};
describe('Published branding reference galleries', () => {
  it('prioritizes published custom items and excludes unpublished and disabled collections', () => {
    const collections = [...BUILTIN_BRANDING_COLLECTIONS, uploaded, newMockups, {...uploaded, id:'disabled', showInBranding:false, items: [{...uploaded.items[0], id:'disabled-item', src:'https://example.test/disabled.png'}]}];
    const logos = selectBrandToolReferences(collections, 'logo');
    expect(logos[0].title).toBe('Logo autoral');
    expect(logos.filter(i => i.identityBoard)).toHaveLength(8);
    expect(logos.some(i => i.title === 'Logo não publicado' || i.id === 'disabled-item')).toBe(false);
    expect(selectBrandToolReferences(collections, 'mockups')[0].title).toBe('Embalagem autoral');
  });
  it('loads the catalog and expands all nine studio boards plus current references', async () => {
    load.mockResolvedValue([...BUILTIN_BRANDING_COLLECTIONS, newMockups]);
    render(<BrandToolReferenceGallery tool="mockups"/>);
    await waitFor(() => expect(screen.getByAltText('Embalagem autoral')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Ver todas (18)' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver todas (18)' }));
    expect(within(screen.getByRole('region', {name: 'Referências de mockups'})).getAllByRole('img')).toHaveLength(18);
  });
  it('reports errors without implying custom references loaded', async () => {
    load.mockRejectedValueOnce(new Error('offline'));
    render(<BrandToolReferenceGallery tool="logo" />);
    await waitFor(() => expect(screen.getByText(/Acervo publicado indisponível/)).toBeInTheDocument());
    expect(screen.queryByAltText('Logo autoral')).not.toBeInTheDocument();
  });
});
