import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SINGLE_ALBUM_OFFER,
  TOKENS_PER_ALBUM_PHOTO,
} from '@/lib/billing/pricing-catalog';
import {
  AI_QUOTA_CONFIG,
  checkSlidingRateLimit,
  clearRateLimitWindows,
} from '@/lib/ai/usage-guard.server';
import { shareAlbumNatively } from '@/lib/studio/native-share';
import {
  BUILTIN_STUDIO_ALBUMS,
  filterPublishedAlbums,
} from '@/lib/studio/albums-catalog';

describe('Stress Test de Lançamento — /estudio → Pix → 15 Fotos → Baixar & Compartilhar', () => {
  beforeEach(() => {
    clearRateLimitWindows();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Galeria do /estudio possui mais de 20 cenários publicados (excluindo familia)', () => {
    const published = filterPublishedAlbums(BUILTIN_STUDIO_ALBUMS, 'estudio');
    const seen = new Set<string>();
    const scenes: string[] = [];
    for (const album of published) {
      for (const scene of album.scenes) {
        if (scene.subjectType === 'familia') continue;
        const key = scene.storagePath || scene.src;
        if (seen.has(key)) continue;
        seen.add(key);
        scenes.push(scene.id);
      }
    }
    expect(scenes.length).toBeGreaterThan(20);
  });

  it('2. Oferta Pix está consistente: 15 postagens por R$ 50,00 (5000 centavos)', () => {
    expect(SINGLE_ALBUM_OFFER.postsCount).toBe(15);
    expect(SINGLE_ALBUM_OFFER.priceBrl).toBe(50);
    expect(SINGLE_ALBUM_OFFER.priceCents).toBe(5000);
    expect(SINGLE_ALBUM_OFFER.paymentMethod).toBe('pix');
  });

  it('3. Matemática de tokens: 1 prévia grátis + 15 fotos pagas nunca trava por falta de saldo', () => {
    // New user starts with 1 free preview photo allowance
    const initialLimit = TOKENS_PER_ALBUM_PHOTO;
    const afterFreePreviewUsed = TOKENS_PER_ALBUM_PHOTO; // 50_000 used

    // After R$ 50 Pix approval, webhook & polling compute Math.max(limit, used) + 15 * TOKENS_PER_ALBUM_PHOTO
    const tokensToCredit = SINGLE_ALBUM_OFFER.postsCount * TOKENS_PER_ALBUM_PHOTO;
    const nextLimit = Math.max(initialLimit, afterFreePreviewUsed) + tokensToCredit;
    const remainingForCleanPhotos = nextLimit - afterFreePreviewUsed;

    expect(remainingForCleanPhotos).toBe(15 * TOKENS_PER_ALBUM_PHOTO);
    expect(Math.floor(remainingForCleanPhotos / AI_QUOTA_CONFIG.scene_swap.reserveTokens)).toBe(15);
  });

  it('4. Stress de geração em lote: 15 chamadas seguidas de scene_swap passam sem rate-limit', () => {
    const userId = 'stress-user-pix-paid';
    const maxPerMinute = AI_QUOTA_CONFIG.scene_swap.maxPerMinute;
    expect(maxPerMinute).toBeGreaterThanOrEqual(15);

    const now = Date.now();
    for (let i = 0; i < 15; i++) {
      const res = checkSlidingRateLimit(`${userId}:image`, maxPerMinute, now + i * 50);
      expect(res.allowed).toBe(true);
    }
  });

  it('5. Compartilhar / Salvar as 15 fotos no celular (Web Share API multi-arquivo)', async () => {
    const fakeBlob = new Blob(['fake-png-bytes'], { type: 'image/png' });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => fakeBlob,
      }),
    );

    const shareMock = vi.fn().mockResolvedValue(undefined);
    const canShareMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: canShareMock, configurable: true });

    const items = Array.from({ length: 15 }, (_, i) => ({
      imageUrl: `data:image/png;base64,iVBORw0KGgo=`,
      filename: `${String(i + 1).padStart(2, '0')}-cena-${i + 1}.png`,
    }));

    const res = await shareAlbumNatively({
      items,
      title: 'Álbum Clauthor (15 fotos em 2K)',
      text: 'Minhas 15 fotos prontas!',
    });

    expect(res.ok).toBe(true);
    if (res.ok) expect(res.count).toBe(15);
    expect(shareMock).toHaveBeenCalledTimes(1);
    const passedFiles = shareMock.mock.calls[0][0].files as File[];
    expect(passedFiles).toHaveLength(15);
    expect(passedFiles[0].type).toBe('image/png');
  });

  it('6. Desktop sem Web Share multi-arquivo sinaliza fallback limpo para .ZIP', async () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });

    const res = await shareAlbumNatively({
      items: [{ imageUrl: 'data:image/png;base64,iVBORw0KGgo=', filename: '01-cena.png' }],
      title: 'Álbum',
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.unsupported).toBe(true);
  });
});

it('opens native share immediately on the final tap with prepared photos', async () => {
  const { sharePreparedAlbumFiles } = await import('@/lib/studio/native-share');
  const share = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
  const files = [new File(['photo'], 'pet.png', { type: 'image/png' })];
  const pending = sharePreparedAlbumFiles({ files, title: 'Pets' });
  expect(share).toHaveBeenCalledWith({ files, title: 'Pets', text: undefined });
  expect((await pending).ok).toBe(true);
});
