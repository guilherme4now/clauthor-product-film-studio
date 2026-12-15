import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  build15BrandPostsPlan,
  buildBrandPostNanoBananaPrompt,
} from '@/lib/brand-launch/brand-posts-15';
import { MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE, MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE } from '@/lib/studio/biometric-fidelity-rule';

const SAMPLE_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let mockCreditsRemaining = 20;
let mockFailPostIndex: number | null = null;
let mockGenerateCalls = 0;
let mockSavedAlbumCalls = 0;

vi.mock('@/lib/brand-launch/brand-posts-15.functions', () => ({
  generateBrandPostNanoBanana: Symbol('generateBrandPostNanoBanana'),
}));
vi.mock('@/lib/billing/studio-credits.functions', () => ({
  getStudioCreditsSummary: Symbol('getStudioCreditsSummary'),
}));
vi.mock('@/lib/studio/user-albums.functions', () => ({
  saveMyStudioAlbum: Symbol('saveMyStudioAlbum'),
}));
vi.mock('@/lib/space/user-panel.functions', () => ({
  logUserPanelActivity: Symbol('logUserPanelActivity'),
}));

vi.mock('@tanstack/react-start', () => ({
  useServerFn: (fnSym: symbol) => {
    const desc = fnSym.description;
    if (desc === 'getStudioCreditsSummary') {
      return async () => ({
        ok: true,
        plan: 'essential',
        isAdmin: false,
        photosRemaining: mockCreditsRemaining,
        tokensLimit: 20 * 50_000,
        tokensUsed: (20 - mockCreditsRemaining) * 50_000,
        tokensRemaining: mockCreditsRemaining * 50_000,
        videoCredits: 0,
        history: [],
      });
    }
    if (desc === 'generateBrandPostNanoBanana') {
      return async ({ data }: { data: { post: { index: number } } }) => {
        mockGenerateCalls++;
        if (mockFailPostIndex === data.post.index) {
          return { ok: false, code: 'quota_exceeded', message: 'Falha simulada no post' };
        }
        mockCreditsRemaining = Math.max(0, mockCreditsRemaining - 1);
        return { ok: true, imageDataUrl: SAMPLE_PNG, provider: 'google_gemini_direct', model: 'gemini-3-pro-image' };
      };
    }
    if (desc === 'saveMyStudioAlbum') {
      return async () => {
        mockSavedAlbumCalls++;
        return { ok: true };
      };
    }
    return async () => ({ ok: true });
  },
}));

describe('Pacote de 15 Postagens no Nano Banana', () => {
  beforeEach(() => {
    mockCreditsRemaining = 20;
    mockFailPostIndex = null;
    mockGenerateCalls = 0;
    mockSavedAlbumCalls = 0;
  });

  afterEach(() => {
    cleanup();
  });

  it('gera plano determinístico com exatamente 15 posts únicos, pilares, legendas e diretiva biométrica/8K', () => {
    const plan = build15BrandPostsPlan({
      brandName: 'Aura Café',
      category: 'Cafeteria Artesanal',
      slogan: 'Torra fresca todo dia',
      primaryColor: '#3b2416',
      accentColor: '#d97706',
    });

    expect(plan).toHaveLength(15);
    expect(new Set(plan.map((p) => p.id)).size).toBe(15);
    expect(plan[0].headline).toContain('Aura Café');
    expect(plan[0].hashtags).toContain('#auracafe');

    const promptWithRef = buildBrandPostNanoBananaPrompt(
      plan[0],
      { brandName: 'Aura Café', category: 'Cafeteria Artesanal', primaryColor: '#3b2416' },
      'feed-4-5',
      true,
    );
    expect(promptWithRef).toContain(MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE);
    expect(promptWithRef).toContain(MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE);
  });

  it('gera todas as 15 postagens no Nano Banana, atualiza créditos e salva automaticamente em Meus Álbuns', async () => {
    const { BrandPosts15Panel } = await import('@/components/brand-launch/brand-posts-15-panel');
    render(
      <BrandPosts15Panel
        brandName="Aura Café"
        category="Cafeteria Artesanal"
        slogan="Torra fresca todo dia"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('posts15-credits-badge').textContent).toContain('MEUS CRÉDITOS: 20');
    });

    fireEvent.click(screen.getByTestId('btn-generate-15-posts'));

    await waitFor(
      () => {
        expect(screen.getByTestId('btn-download-15-posts-zip')).toBeTruthy();
        expect(screen.getByText(/15\/15 postagens prontas/i)).toBeTruthy();
      },
      { timeout: 5000 },
    );

    expect(mockGenerateCalls).toBe(15);
    expect(mockCreditsRemaining).toBe(5);
    expect(mockSavedAlbumCalls).toBe(1);
  });

  it('bloqueia início da geração quando o usuário está com 0 créditos', async () => {
    mockCreditsRemaining = 0;
    const { BrandPosts15Panel } = await import('@/components/brand-launch/brand-posts-15-panel');
    render(<BrandPosts15Panel brandName="Aura Café" category="Cafeteria Artesanal" />);

    await waitFor(() => {
      expect(screen.getByTestId('posts15-credits-badge').textContent).toContain('MEUS CRÉDITOS: 0');
    });

    fireEvent.click(screen.getByTestId('btn-generate-15-posts'));
    await waitFor(() => {
      expect(screen.getByText(/sem créditos de foto disponíveis/i)).toBeTruthy();
    });
    expect(mockGenerateCalls).toBe(0);
  });
});
