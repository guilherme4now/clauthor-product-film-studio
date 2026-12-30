import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { isProjectMediaPath, isSharedBrandProductPath } from '@/lib/branding/brand-project-media';
const mocks = vi.hoisted(() => ({ load: vi.fn(), upload: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/branding/brand-project-media.functions', () => ({ loadBrandProjectMediaFn: mocks.load, uploadBrandProjectMediaFn: mocks.upload }));
import { BrandProjectMediaPanel } from '@/components/brand-launch/brand-project-media-panel';

afterEach(() => { cleanup(); vi.resetAllMocks(); });
describe('Brand project media', () => {
  it('isolates every private path by owner, project and slot', () => {
    const path = 'owner-a/brand-media/brand-a/product/00000000-0000-4000-8000-000000000000.png';
    expect(isProjectMediaPath('owner-a','brand-a','product',path)).toBe(true);
    expect(isProjectMediaPath('owner-b','brand-a','product',path)).toBe(false);
    expect(isProjectMediaPath('owner-a','brand-b','product',path)).toBe(false);
    expect(isProjectMediaPath('owner-a','brand-a','logo',path)).toBe(false);
    expect(isProjectMediaPath('owner-a','brand-a','product',path + '/../../logo.png')).toBe(false);
    expect(isSharedBrandProductPath(path)).toBe(true);
    expect(isSharedBrandProductPath('owner-a/influencer/product-file.png')).toBe(false);
  });
  it('requires explicit permission then uploads to the current brand; package has no purchase action', async () => {
    mocks.load.mockResolvedValue({});
    mocks.upload.mockResolvedValue({ logo:{id:'logo',title:'Logo oficial',previewUrl:'https://example.test/logo.png',storagePath:'private/logo.png',createdAt:'2026-01-01'} });
    const onChange = vi.fn();
    render(<BrandProjectMediaPanel projectId="brand-a" onMediaChange={onChange} />);
    const input=screen.getByLabelText('Logo oficial');
    expect(input).toBeDisabled();
    await waitFor(() => expect(mocks.load).toHaveBeenCalledWith({data:{projectId:'brand-a'}}));
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input,{target:{files:[new File(['image'],'logo.png',{type:'image/png'})]}});
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledWith({data:{projectId:'brand-a',slot:'logo',authorized:true,imageDataUrl:expect.stringMatching(/^data:image\/png;base64,/)}}));
    expect(await screen.findByRole('img',{name:'Logo oficial'})).toBeInTheDocument();
    expect(screen.getByText(/Ver pacote completo.*99,00/)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Ver pacote completo.*99,00/));
    expect(screen.getByText(/compra ainda indisponível/)).toBeInTheDocument();
    expect(screen.queryByRole('button',{name:/comprar/i})).not.toBeInTheDocument();
  });
});
