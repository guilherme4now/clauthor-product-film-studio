import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PostAlbumOfferModal } from '@/components/space/post-album-offer-modal';
import { StudioFooter } from '@/components/studio/studio-footer';

vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/billing/pix-album.functions', () => ({
  createSingleAlbumPixCheckout: vi.fn(),
  checkSingleAlbumPixStatus: vi.fn(),
  chargeSingleAlbumCardInPopup: vi.fn(),
  getMercadoPagoInstallments: vi.fn().mockResolvedValue({ ok: false }),
  getMercadoPagoPublicConfig: vi.fn().mockResolvedValue({ ok: false }),
}));

afterEach(cleanup);

describe('Public paid campaign checkout', () => {
  it('offers only one-off payment, without a subscription or workspace exit', () => {
    render(<PostAlbumOfferModal open albumId="album-natal-homem" albumTitle="Homem no Natal" singleAlbumOnly onClose={vi.fn()} />);
    expect(screen.getByText('Finalizar pagamento')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Assinar Plano/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Comparar planos e benefícios/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Assinatura mensal/i })).not.toBeInTheDocument();
  });

  it('keeps gallery and legal links without a chat link in campaign footer', () => {
    render(<StudioFooter campaignHref="/album/homem-no-natal" order />);
    expect(screen.getByRole('link', { name: 'Galeria' })).toHaveAttribute('href', '/album/homem-no-natal#galeria');
    expect(screen.getByRole('link', { name: 'Termos de uso' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Abrir Chat/i })).not.toBeInTheDocument();
  });
});
