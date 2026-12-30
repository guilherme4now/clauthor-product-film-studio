import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BRAND_COMMERCIAL_DURATION, buildBrandCommercialPrompt } from '@/lib/ad-studio/brand-commercial-prompt';
import { BRAND_COMMERCIAL_OFFER, BRAND_COMPLETE_OFFER, formatBrandCommercialPrice } from '@/lib/billing/brand-complete-offer';
import { BrandVideoExample } from '@/components/brand-launch/brand-video-example';
import { resolveMpStoreItem } from '@/lib/billing/mp-store-catalog';

afterEach(cleanup);
describe('Brand product commercials', () => {
  it('uses a product-only, original, cinematic eight-second direction', () => {
    const prompt = buildBrandCommercialPrompt();
    expect(BRAND_COMMERCIAL_DURATION).toBe(8);
    expect(prompt).toContain('foto real');
    expect(prompt).toContain('locução');
    expect(prompt).toContain('Nunca imite');
    expect(prompt).toContain('9:16');
    expect(prompt).toContain('últimos 2 segundos');
    expect(prompt).toContain('compreensível sem áudio');
    expect(prompt).toContain('Exposição legível em telas de celular');
    expect(buildBrandCommercialPrompt('Luz dourada')).toContain('Luz dourada');
    expect(buildBrandCommercialPrompt('a'.repeat(5000)).length).toBeLessThan(4000);
  });
  it('shows the reference videos with native controls, no autoplay and honest pending pricing', () => {
    const { container } = render(<><BrandVideoExample kind="commercial"/><BrandVideoExample kind="influencer"/></>);
    expect(container.querySelectorAll('video')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /Assistir exemplo · Vídeo publicitário/ }));
    fireEvent.click(screen.getByRole('button', { name: /Assistir exemplo · Influencer IA/ }));
    const videos = container.querySelectorAll('video');
    expect(videos).toHaveLength(2);
    expect(videos[0]?.getAttribute('src')).toContain('comercial-clauthor.mp4');
    expect(videos[1]?.getAttribute('src')).toContain('influencer-clauthor.mp4');
    for (const video of videos) {
      expect(video.controls).toBe(true);
      expect(video.autoplay).toBe(false);
    }
    expect(screen.getByText(/R\$\s?30,00/)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s?99,00/)).toBeInTheDocument();
    expect(screen.getByText(/compra em reais indisponível/)).toBeInTheDocument();
  });
  it('keeps both prospective offers separate from existing credit products', () => {
    expect(BRAND_COMMERCIAL_OFFER.priceCents).toBe(3000);
    expect(BRAND_COMPLETE_OFFER.priceCents).toBe(9900);
    expect(formatBrandCommercialPrice().replace(/\s/g, '')).toBe('R$30,00');
    expect(resolveMpStoreItem({ kind: 'credit_pack', packId: BRAND_COMMERCIAL_OFFER.id })).toBeNull();
  });
});
