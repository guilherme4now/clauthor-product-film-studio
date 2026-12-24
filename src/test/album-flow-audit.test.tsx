import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { albumPrimaryAction } from '@/lib/studio/album-primary-action';
import {
  ALBUM_RETENTION_DAYS,
  ALBUM_RETENTION_MS,
  partitionExpiredAlbums,
  type UserAlbumRecord,
} from '@/lib/studio/user-albums';
import {
  deleteUserAlbumServer,
  listUserAlbumsServer,
  saveUserAlbumServer,
  selectAlbumImageVersionServer,
} from '@/lib/studio/user-albums.server';
import type { StorageProvider } from '@/lib/ai/providers.server';
import { BUILTIN_STUDIO_ALBUMS, type StudioAlbum } from '@/lib/studio/albums-catalog';
import { saveStudioAlbumDraft } from '@/lib/onboarding/unified-session';
import { loadSharedAlbumSelection } from '@/lib/studio/album-selection-store';
import type { StudioCreditsSummary } from '@/lib/billing/studio-credits.functions';

// ── In-memory StorageProvider backing real user-albums.server.ts logic ──
function createInMemoryStorage(): StorageProvider & { files: Map<string, Uint8Array | string> } {
  const files = new Map<string, Uint8Array | string>();
  return {
    files,
    async readJson<T>(path: string, fallback: T): Promise<T> {
      const raw = files.get(path);
      if (typeof raw !== 'string') return fallback;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    },
    async writeJson(path: string, value: unknown): Promise<void> {
      files.set(path, JSON.stringify(value));
    },
    async uploadBinary(path: string, bytes: Uint8Array): Promise<void> {
      files.set(path, bytes);
    },
    async downloadBinary(path: string) {
      const raw = files.get(path);
      if (!(raw instanceof Uint8Array)) return null;
      return { bytes: raw, contentType: 'image/jpeg' };
    },
    async removeFiles(paths: string[]): Promise<void> {
      for (const p of paths) files.delete(p);
    },
    async createSignedUrl(path: string): Promise<string | null> {
      if (!files.has(path)) return null;
      return `https://signed.local/${path}`;
    },
  };
}

// ── Stateful mock backend for SeasonalStudioPanel integration tests ──
const USER_ID = 'user-audit-1';
let mockStorage = createInMemoryStorage();
let mockPhotosRemaining = 20;
let mockTokensLimit = 20 * 50_000;
let mockTokensUsed = 0;
let mockFailNextSwap = false;
let mockSwapCallCount = 0;
let mockLastSwapSession = "";
let mockSwapDelayMs = 0;
let mockFreePreviewAvailable = false;
let mockCreditHistory: StudioCreditsSummary['history'] = [
  {
    id: 'hist-init',
    kind: 'purchase',
    label: 'Recarga inicial (20 fotos)',
    deltaPhotos: 20,
    createdAt: '2026-12-14T10:00:00.000Z',
  },
];

const TEST_ALBUM: StudioAlbum = {
  id: 'album-natal-produtos',
  slug: 'natal-produtos',
  title: 'Natal Produtos',
  subtitle: 'Cenários natalinos para produtos',
  theme: 'Natal',
  subjectType: 'produto',
  badge: 'Natal',
  coverSrc: '/images/scene-1.jpg',
  showInEstudio: true,
  showInChat: true,
  isPublished: true,
  updatedAt: '2026-12-14T10:00:00.000Z',
  scenes: [
    {
      id: 'scene-prod-1',
      title: 'Pedestal Dourado',
      alt: 'Produto em pedestal dourado',
      src: '/images/scene-1.jpg',
      subjectType: 'produto',
      categories: ['produto'],
      swapPrompt: 'Place product on gold pedestal',
      isBuiltIn: true,
    },
    {
      id: 'scene-prod-2',
      title: 'Mesa Festiva',
      alt: 'Produto em mesa festiva',
      src: '/images/scene-2.jpg',
      subjectType: 'produto',
      categories: ['produto'],
      swapPrompt: 'Place product on festive table',
      isBuiltIn: true,
    },
  ],
};

let mockCatalog = [TEST_ALBUM];
let mockSwapSceneIds: string[] = [];

// Mock server function modules with symbols so useServerFn can dispatch cleanly
vi.mock('@/lib/studio/albums-catalog.functions', () => ({
  getPublishedStudioAlbums: Symbol('getPublishedStudioAlbums'),
}));
vi.mock('@/lib/studio/scene-swap.functions', () => ({
  generateSceneSwap: Symbol('generateSceneSwap'),
}));
vi.mock('@/lib/studio/album-video.functions', () => ({
  ALBUM_MOTION_PRESETS: [{ id: 'magic-christmas', label: 'Magia', hint: 'Brilho suave' }],
  getAlbumVideoBalance: Symbol('getAlbumVideoBalance'),
  startAlbumPhotoVideo: Symbol('startAlbumPhotoVideo'),
  pollAlbumPhotoVideo: Symbol('pollAlbumPhotoVideo'),
}));
vi.mock('@/lib/billing/studio-credits.functions', () => ({
  getStudioCreditsSummary: Symbol('getStudioCreditsSummary'),
}));
vi.mock('@/lib/studio/photo-validation.functions', () => ({
  validateStudioPhoto: Symbol('validateStudioPhoto'),
}));
vi.mock('@/lib/studio/user-albums.functions', () => ({
  listMyStudioAlbums: Symbol('listMyStudioAlbums'),
  saveMyStudioAlbum: Symbol('saveMyStudioAlbum'),
  selectMyStudioAlbumImageVersion: Symbol('selectMyStudioAlbumImageVersion'),
  deleteMyStudioAlbum: Symbol('deleteMyStudioAlbum'),
  duplicateMyStudioAlbum: Symbol('duplicateMyStudioAlbum'),
}));
vi.mock('@/lib/space/user-panel.functions', () => ({
  logUserPanelActivity: Symbol('logUserPanelActivity'),
  getUserPanelSnapshot: Symbol('getUserPanelSnapshot'),
  listUserNotifications: Symbol('listUserNotifications'),
  markUserNotificationRead: Symbol('markUserNotificationRead'),
}));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: USER_ID } } } }),
    },
  },
}));

vi.mock('@tanstack/react-start', async () => {
  const { getPublishedStudioAlbums } = await import('@/lib/studio/albums-catalog.functions');
  const { generateSceneSwap } = await import('@/lib/studio/scene-swap.functions');
  const { getAlbumVideoBalance } = await import('@/lib/studio/album-video.functions');
  const { getStudioCreditsSummary } = await import('@/lib/billing/studio-credits.functions');
  const { validateStudioPhoto } = await import('@/lib/studio/photo-validation.functions');
  const {
    listMyStudioAlbums,
    saveMyStudioAlbum,
    selectMyStudioAlbumImageVersion,
    deleteMyStudioAlbum,
  } = await import('@/lib/studio/user-albums.functions');

  const cache = new Map<unknown, (...args: never[]) => unknown>();
  const getOrCreate = (key: unknown, factory: () => (...args: never[]) => unknown) => {
    let fn = cache.get(key);
    if (!fn) {
      fn = factory();
      cache.set(key, fn);
    }
    return fn;
  };

  return {
    useServerFn: (fnSym: unknown) => {
      if (fnSym === getPublishedStudioAlbums) {
        return getOrCreate(fnSym, () => async () => ({ ok: true, albums: mockCatalog }));
      }
      if (fnSym === getAlbumVideoBalance) {
        return getOrCreate(fnSym, () => async () => ({ ok: true, credits: 0, isAdmin: false }));
      }
      if (fnSym === getStudioCreditsSummary) {
        return getOrCreate(fnSym, () => async (): Promise<StudioCreditsSummary> => ({
          ok: true,
          photosRemaining: mockPhotosRemaining,
          tokensLimit: mockTokensLimit,
          tokensUsed: mockTokensUsed,
          freePreviewAvailable: mockFreePreviewAvailable,
          totalAddedPhotos: Math.floor(mockTokensLimit / 50_000),
          totalUsedPhotos: Math.floor(mockTokensUsed / 50_000),
          isAdmin: false,
          subscriptionStatus: mockFreePreviewAvailable ? 'free' : 'active',
          history: [...mockCreditHistory],
        }));
      }
      if (fnSym === validateStudioPhoto) {
        return getOrCreate(fnSym, () => async () => ({
          status: 'approved',
          detected: 'produto',
          targetCategory: 'produto',
          confidence: 0.98,
          title: 'Foto compatível',
          message: 'Foto validada com sucesso.',
          canConfirmOverride: false,
        }));
      }
      if (fnSym === generateSceneSwap) {
        return getOrCreate(
          fnSym,
          () => async ({ data }: { data: { sceneId?: string; sceneTitle: string; subjectImageBase64: string; albumId?: string } }) => {
            mockSwapCallCount += 1;
            if (data.sceneId) mockSwapSceneIds.push(data.sceneId);
            mockLastSwapSession = data.albumId ?? "";
            if (mockSwapDelayMs > 0) {
              await new Promise((r) => setTimeout(r, mockSwapDelayMs));
            }
            if (mockFailNextSwap) {
              mockFailNextSwap = false;
              mockCreditHistory = [
                {
                  id: `refund-${Date.now()}`,
                  kind: 'refund',
                  label: `Estorno automático (${data.sceneTitle})`,
                  deltaPhotos: 1,
                  createdAt: new Date().toISOString(),
                },
                ...mockCreditHistory,
              ];
              return {
                ok: false,
                code: 'provider_error',
                notConfigured: false,
                message: 'Falha simulada na API de geração. Crédito estornado automaticamente.',
              };
            }
            const isFreePreviewTurn = mockFreePreviewAvailable && mockTokensUsed === 0;
            if (mockPhotosRemaining <= 0 && !isFreePreviewTurn) {
              return {
                ok: false,
                code: 'payment_required',
                notConfigured: false,
                message: 'Seus créditos acabaram.',
              };
            }
            if (isFreePreviewTurn) {
              mockFreePreviewAvailable = false;
            }
            mockPhotosRemaining = Math.max(0, mockPhotosRemaining - 1);
            mockTokensUsed += 50_000;
            mockCreditHistory = [
              {
                id: `use-${Date.now()}-${mockSwapCallCount}`,
                kind: 'usage',
                label: `${data.sceneTitle} (produto) · -1 crédito`,
                deltaPhotos: -1,
                createdAt: new Date().toISOString(),
              },
              ...mockCreditHistory,
            ];
            // Encode product signature in dataUrl so each product produces a unique verifiable image
            const tag = btoa(`${data.sceneId}:${data.subjectImageBase64.slice(0, 12)}:${mockSwapCallCount}`);
            return {
              ok: true,
              imageDataUrl: `data:image/jpeg;base64,${tag}`,
              format: 'reels',
              watermarked: isFreePreviewTurn,
            };
          },
        );
      }
      if (fnSym === listMyStudioAlbums) {
        return getOrCreate(fnSym, () => async () => {
          const res = await listUserAlbumsServer(USER_ID, { storage: mockStorage });
          return { ok: true, albums: res.albums, prunedCount: res.prunedCount };
        });
      }
      if (fnSym === saveMyStudioAlbum) {
        return getOrCreate(
          fnSym,
          () => async ({ data }: { data: Parameters<typeof saveUserAlbumServer>[1] }) => {
            const album = await saveUserAlbumServer(USER_ID, data, { storage: mockStorage });
            return { ok: true, album };
          },
        );
      }
      if (fnSym === selectMyStudioAlbumImageVersion) {
        return getOrCreate(
          fnSym,
          () => async ({ data }: { data: { albumId: string; imageId: string; versionId: string } }) => {
            return selectAlbumImageVersionServer(USER_ID, data, { storage: mockStorage });
          },
        );
      }
      if (fnSym === deleteMyStudioAlbum) {
        return getOrCreate(fnSym, () => async ({ data }: { data: { albumId: string } }) => {
          return deleteUserAlbumServer(USER_ID, data.albumId, { storage: mockStorage });
        });
      }
      return getOrCreate(fnSym, () => async () => ({ ok: true }));
    },
  };
});

import { SeasonalStudioPanel } from '@/components/studio/seasonal-studio-panel';

// Helper to create a mock File and mock FileReader/Image in jsdom
function mockUploadFile(container: HTMLElement, fileName: string, contentToken: string) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  expect(input).toBeTruthy();
  const file = new File([contentToken], fileName, { type: 'image/jpeg' });
  fireEvent.change(input, { target: { files: [file] } });
}

describe('Auditoria Completa do Fluxo de Geração de Álbuns (Testes 1 a 8)', () => {
  const OriginalFileReader = globalThis.FileReader;
  const OriginalImage = globalThis.Image;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.localStorage.setItem('clauthor-panel-album-tour-seen', '1');
    mockStorage = createInMemoryStorage();
    mockCatalog = [TEST_ALBUM];
    mockSwapSceneIds = [];
    mockPhotosRemaining = 20;
    mockTokensLimit = 20 * 50_000;
    mockTokensUsed = 0;
    mockFailNextSwap = false;
    mockSwapCallCount = 0;
    mockLastSwapSession = "";
    mockSwapDelayMs = 0;
    mockFreePreviewAvailable = false;
    mockCreditHistory = [
      {
        id: 'hist-init',
        kind: 'purchase',
        label: 'Recarga inicial (20 fotos)',
        deltaPhotos: 20,
        createdAt: '2026-12-14T10:00:00.000Z',
      },
    ];

    // Mock FileReader & Image so optimizeReferencePhoto works synchronously in jsdom
    class FakeFileReader {
      result: string | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL(file: File) {
        const encoded = btoa(`FAKE_IMG_${file.name}`);
        this.result = `data:image/jpeg;base64,${encoded}`;
        setTimeout(() => this.onload?.(), 0);
      }
    }
    class FakeImage {
      naturalWidth = 800;
      naturalHeight = 800;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    globalThis.FileReader = FakeFileReader as unknown as typeof FileReader;
    globalThis.Image = FakeImage as unknown as typeof Image;
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue({
      drawImage: vi.fn(),
    }) as never;
    HTMLCanvasElement.prototype.toDataURL = vi.fn().mockImplementation(() => {
      return `data:image/jpeg;base64,${btoa(`CANVAS_${Date.now()}_${Math.random()}`)}`;
    });
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    globalThis.FileReader = OriginalFileReader;
    globalThis.Image = OriginalImage;
  });

  it('public product page restores its own draft, generates 15 using the existing balance and does not open checkout', async () => {
    mockCatalog = BUILTIN_STUDIO_ALBUMS;
    const onOffer = vi.fn();
    saveStudioAlbumDraft({ albumId: 'album-natal-produtos', publicAlbumSlug: 'produto-no-natal', typeId: 'produto',
      uploadedImageDataUrl: 'data:image/jpeg;base64,UFJPRFVDVA==', uploadedImageName: 'produto-publico.jpg' });
    render(<SeasonalStudioPanel embedded publicAlbumSlug="produto-no-natal" initialAlbumId="album-natal-produtos" onOpenAlbumOffer={onOffer} />);
    const btn = await waitFor(() => {
      const button = screen.getByTestId('generate-album-cta');
      expect(button.textContent).toContain('Gerar meu álbum');
      expect((button as HTMLButtonElement).disabled).toBe(false);
      return button;
    });
    fireEvent.click(btn);
    await waitFor(() => expect(mockSwapCallCount).toBe(15), { timeout: 7000 });
    expect(onOffer).not.toHaveBeenCalled();
    expect(mockPhotosRemaining).toBe(5);
    const productIds = new Set(BUILTIN_STUDIO_ALBUMS.flatMap(a => a.scenes).filter(s => s.subjectType === 'produto').map(s => s.id));
    expect(mockSwapSceneIds.every(id => productIds.has(id))).toBe(true);
  }, 10000);

  it('public woman page opens only its own checkout, then generates the exact 15 selected scenes on approved payment', async () => {
    mockCatalog = BUILTIN_STUDIO_ALBUMS;
    mockPhotosRemaining = 1;
    mockTokensLimit = 50_000;
    mockFreePreviewAvailable = true;
    const onOffer = vi.fn();
    saveStudioAlbumDraft({ albumId: 'album-natal-mulher', publicAlbumSlug: 'mulher-no-natal', typeId: 'mulher',
      uploadedImageDataUrl: 'data:image/jpeg;base64,V09NQU4=', uploadedImageName: 'retrato-publico.jpg' });
    render(<SeasonalStudioPanel embedded publicAlbumSlug="mulher-no-natal" initialAlbumId="album-natal-mulher" onOpenAlbumOffer={onOffer} />);
    const btn = await waitFor(() => {
      const button = screen.getByTestId('generate-album-cta');
      expect(button.textContent).toContain('Continuar para meu álbum');
      expect((button as HTMLButtonElement).disabled).toBe(false);
      return button;
    });
    expect(screen.queryByText(/1ª prévia grátis/i)).toBeNull();
    expect(screen.queryAllByRole('button', { name: /Gerar só esta|Colocar meu pet aqui/i })).toHaveLength(0);
    fireEvent.click(btn);
    await waitFor(() => expect(onOffer).toHaveBeenCalledTimes(1));
    expect(onOffer.mock.calls[0][0].albumId).toBe('album-natal-mulher');
    const ids = loadSharedAlbumSelection().selectedSceneIds;
    expect(ids).toHaveLength(15);
    expect(mockSwapCallCount).toBe(0);
    mockPhotosRemaining = 15;
    mockTokensLimit = 15 * 50_000;
    mockFreePreviewAvailable = false;
    window.dispatchEvent(new CustomEvent('clauthor:pix-album-approved', { detail: onOffer.mock.calls[0][0] }));
    await waitFor(() => expect(mockSwapCallCount).toBe(15), { timeout: 7000 });
    expect(new Set(mockSwapSceneIds)).toEqual(new Set(ids));
    expect(mockPhotosRemaining).toBe(0);
  }, 10000);

  it('cat-only public page cannot charge for 15 scenes when only 3 are published and does not restore a dog draft', async () => {
    mockCatalog = BUILTIN_STUDIO_ALBUMS;
    const onOffer = vi.fn();
    saveStudioAlbumDraft({ albumId: 'album-pets', publicAlbumSlug: 'cachorro-no-natal', typeId: 'pet',
      uploadedImageDataUrl: 'data:image/jpeg;base64,RE9H', uploadedImageName: 'wrong-dog.jpg' });
    render(<SeasonalStudioPanel embedded publicAlbumSlug="gato-no-natal" initialAlbumId="album-pets" onOpenAlbumOffer={onOffer} />);
    const button = await waitFor(() => {
      const btn = screen.getByTestId('generate-album-cta');
      expect(btn.textContent).toContain('Enviar minha foto');
      return btn;
    });
    expect(screen.queryByText('wrong-dog.jpg')).toBeNull();
    fireEvent.click(button);
    expect(onOffer).not.toHaveBeenCalled();
    expect(mockSwapCallCount).toBe(0);
  });

  it('TESTES 1, 2, 3, 4, 5, 6 e 7: 3 gerações consecutivas sem reload, histórico preservado, créditos, exclusão e persistência após logout/login', async () => {
    const { container, unmount } = render(
      <SeasonalStudioPanel embedded initialAlbumId="album-natal-produtos" />,
    );

    // ── TESTE 5 (início): Conferir saldo inicial ──
    await waitFor(() => {
      expect(screen.getByTestId('studio-credits-balance').textContent).toContain('MEUS CRÉDITOS: 20');
    });

    // ── TESTE 1 — Primeira geração ──
    mockUploadFile(container, 'perfume-dourado.jpg', 'PRODUCT_1');
    await waitFor(() => {
      expect(screen.getByText('perfume-dourado.jpg')).toBeTruthy();
    });
    const genBtn1 = screen.getByTestId('generate-album-cta');
    expect((genBtn1 as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(genBtn1);

    await waitFor(() => {
      expect(screen.getByTestId('results-new-album-btn')).toBeTruthy();
      expect(screen.getByTestId('studio-credits-balance').textContent).toContain('MEUS CRÉDITOS: 18');
      expect(screen.getByTestId('toggle-my-albums-btn').textContent).toContain('MEUS ÁLBUNS (1)');
    });

    // ── TESTE 2 — Segunda geração (sem atualizar a página, clicando em + NOVO ÁLBUM) ──
    fireEvent.click(screen.getByTestId('results-new-album-btn'));
    await waitFor(() => {
      expect(screen.queryByText('perfume-dourado.jpg')).toBeNull();
      expect(screen.queryByTestId('results-new-album-btn')).toBeNull();
    });

    mockUploadFile(container, 'bolsa-vermelha.jpg', 'PRODUCT_2');
    await waitFor(() => {
      expect(screen.getByText('bolsa-vermelha.jpg')).toBeTruthy();
    });
    fireEvent.click(screen.getByTestId('generate-album-cta'));

    await waitFor(() => {
      expect(screen.getByTestId('results-new-album-btn')).toBeTruthy();
      expect(screen.getByTestId('studio-credits-balance').textContent).toContain('MEUS CRÉDITOS: 16');
      expect(screen.getByTestId('toggle-my-albums-btn').textContent).toContain('MEUS ÁLBUNS (2)');
    });

    // ── TESTE 3 — Terceira geração consecutiva ──
    fireEvent.click(screen.getByTestId('footer-new-album-btn'));
    await waitFor(() => {
      expect(screen.queryByText('bolsa-vermelha.jpg')).toBeNull();
    });

    mockUploadFile(container, 'relogio-prata.jpg', 'PRODUCT_3');
    await waitFor(() => {
      expect(screen.getByText('relogio-prata.jpg')).toBeTruthy();
    });
    fireEvent.click(screen.getByTestId('generate-album-cta'));

    await waitFor(() => {
      expect(screen.getByTestId('results-new-album-btn')).toBeTruthy();
      expect(screen.getByTestId('studio-credits-balance').textContent).toContain('MEUS CRÉDITOS: 14');
      expect(screen.getByTestId('toggle-my-albums-btn').textContent).toContain('MEUS ÁLBUNS (3)');
    });

    // ── TESTE 4 — Histórico (MEUS ÁLBUNS): verificar os 3 álbuns e abrir cada um ──
    fireEvent.click(screen.getByTestId('toggle-my-albums-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('my-albums-section')).toBeTruthy();
      expect(screen.getByText('perfume dourado')).toBeTruthy();
      expect(screen.getByText('bolsa vermelha')).toBeTruthy();
      expect(screen.getByText('relogio prata')).toBeTruthy();
    });

    const { albums: storedAll } = await listUserAlbumsServer(USER_ID, { storage: mockStorage });
    expect(storedAll).toHaveLength(3);
    // Guarantee distinct IDs & non-overwritten storage paths
    expect(new Set(storedAll.map((a) => a.id)).size).toBe(3);
    const allImageUrls = storedAll.flatMap((a) => a.images.map((i) => i.imageUrl));
    expect(new Set(allImageUrls).size).toBe(6);

    // Open Album #1 from history and confirm its notice appears
    const viewButtons = screen.getAllByRole('button', { name: /Visualizar/i });
    fireEvent.click(viewButtons[viewButtons.length - 1]);
    await waitFor(() => {
      expect(screen.getByText(/Visualizando álbum salvo: perfume dourado/i)).toBeTruthy();
    });

    // ── TESTE 5 (recarga): Adicionar créditos e conferir atualização imediata ──
    mockPhotosRemaining += 15;
    mockTokensLimit += 15 * 50_000;
    mockCreditHistory = [
      {
        id: 'purchase-15',
        kind: 'purchase',
        label: 'Recarga Mercado Pago (+15 fotos)',
        deltaPhotos: 15,
        createdAt: new Date().toISOString(),
      },
      ...mockCreditHistory,
    ];
    window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
    await waitFor(() => {
      expect(screen.getByTestId('studio-credits-balance').textContent).toContain('MEUS CRÉDITOS: 29');
    });

    // Open Meus Créditos history panel
    fireEvent.click(screen.getByTestId('toggle-credits-history-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('credits-history-panel')).toBeTruthy();
      expect(screen.getByText(/Recarga Mercado Pago/i)).toBeTruthy();
    });

    // ── TESTE 6 — Exclusão: excluir 1 álbum e confirmar outros preservados + créditos intactos ──
    const deleteBtn = await screen.findByLabelText('Excluir álbum bolsa vermelha');
    fireEvent.click(deleteBtn);
    const confirmBtn = await screen.findByTestId('confirm-delete-album-btn');
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.queryByText('bolsa vermelha')).toBeNull();
      expect(screen.getByText('perfume dourado')).toBeTruthy();
      expect(screen.getByText('relogio prata')).toBeTruthy();
      expect(screen.getByTestId('toggle-my-albums-btn').textContent).toContain('MEUS ÁLBUNS (2)');
    });
    // Credits MUST remain untouched after deleting an album
    expect(mockPhotosRemaining).toBe(29);
    expect(screen.getByTestId('studio-credits-balance').textContent).toContain('MEUS CRÉDITOS: 29');

    // ── TESTE 7 — Persistência após logout/login (unmount + clear localStorage + remount) ──
    unmount();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.localStorage.setItem('clauthor-panel-album-tour-seen', '1');

    render(<SeasonalStudioPanel embedded initialAlbumId="album-natal-produtos" />);
    await waitFor(() => {
      expect(screen.getByTestId('studio-credits-balance').textContent).toContain('MEUS CRÉDITOS: 29');
      expect(screen.getByTestId('toggle-my-albums-btn').textContent).toContain('MEUS ÁLBUNS (2)');
    });
    fireEvent.click(screen.getByTestId('toggle-my-albums-btn'));
    await waitFor(() => {
      expect(screen.getByText('perfume dourado')).toBeTruthy();
      expect(screen.getByText('relogio prata')).toBeTruthy();
    });
  }, 20_000);

  it('TESTE 8 — Falha na geração, tratamento de erro, retry funcional e proteção contra clique duplicado', async () => {
    const { container } = render(
      <SeasonalStudioPanel embedded initialAlbumId="album-natal-produtos" />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('studio-credits-balance').textContent).toContain('MEUS CRÉDITOS: 20');
      expect(screen.getByTestId('generate-album-cta').textContent).toContain('2');
    });

    mockUploadFile(container, 'tenis-branco.jpg', 'PRODUCT_FAIL');
    await waitFor(() => {
      const ctaBtn = screen.getByTestId('generate-album-cta') as HTMLButtonElement;
      expect(ctaBtn.textContent).toContain('Gerar Álbum');
      expect(ctaBtn.disabled).toBe(false);
    });

    // Simulate failure on the 1st scene + slight delay to test double-click protection
    mockFailNextSwap = true;
    mockSwapDelayMs = 40;
    const cta = screen.getByTestId('generate-album-cta');
    // Rapid double-click must NOT fire duplicate concurrent batches
    fireEvent.click(cta);
    fireEvent.click(cta);

    // Wait for the batch to complete (1 failed scene + 1 succeeded scene)
    await waitFor(
      () => {
        expect(screen.getByTestId('results-new-album-btn')).toBeEnabled();
      },
      { timeout: 5000 },
    );

    // Only 1 batch ran (double-click blocked): scene 1 failed once transiently, auto-retried & succeeded (2 calls) + scene 2 succeeded (1 call) = 3 calls
    expect(mockSwapCallCount).toBe(3);
    // Transient failure was NOT charged; only the 2 succeeded scenes consumed credits (20 -> 18)
    expect(mockPhotosRemaining).toBe(18);

    // Retry with + Novo Álbum works cleanly
    mockSwapDelayMs = 0;
    fireEvent.click(screen.getByTestId('results-new-album-btn'));
    mockUploadFile(container, 'tenis-retry.jpg', 'PRODUCT_RETRY');
    await waitFor(() => {
      const retryBtn = screen.getByTestId('generate-album-cta') as HTMLButtonElement;
      expect(retryBtn.textContent).toContain('Gerar Álbum');
      expect(retryBtn.disabled).toBe(false);
    });
    fireEvent.click(screen.getByTestId('generate-album-cta'));
    await waitFor(
      () => {
        expect(screen.getByTestId('studio-credits-balance').textContent).toContain('MEUS CRÉDITOS: 16');
      },
      { timeout: 5000 },
    );
  }, 15_000);

  it('Política de retenção de 30 dias: mantém álbuns <= 30 dias e exclui automaticamente após 30 dias', async () => {
    const baseMs = Date.parse('2026-11-01T12:00:00.000Z');
    const storage = createInMemoryStorage();

    // Save Album A at day 0
    await saveUserAlbumServer(
      USER_ID,
      {
        title: 'Natal Produtos',
        productName: 'Album Antigo',
        catalogAlbumId: 'album-natal-produtos',
        category: 'produto',
        format: 'reels',
        status: 'completed',
        expectedCount: 1,
        creditsUsed: 1,
        images: [
          {
            id: 'img-old-1',
            sceneId: 'scene-1',
            sceneTitle: 'Cena 1',
            sceneSrc: '/s1.jpg',
            seasonTag: 'Natal',
            category: 'produto',
            format: 'reels',
            watermarked: false,
            imageUrl: `data:image/jpeg;base64,${btoa('OLD_IMG')}`,
          },
        ],
      },
      { storage, nowMs: baseMs },
    );

    // Save Album B at day 20
    const day20Ms = baseMs + 20 * 24 * 60 * 60 * 1000;
    await saveUserAlbumServer(
      USER_ID,
      {
        title: 'Natal Produtos',
        productName: 'Album Recente',
        catalogAlbumId: 'album-natal-produtos',
        category: 'produto',
        format: 'reels',
        status: 'completed',
        expectedCount: 1,
        creditsUsed: 1,
        images: [
          {
            id: 'img-new-1',
            sceneId: 'scene-2',
            sceneTitle: 'Cena 2',
            sceneSrc: '/s2.jpg',
            seasonTag: 'Natal',
            category: 'produto',
            format: 'reels',
            watermarked: false,
            imageUrl: `data:image/jpeg;base64,${btoa('NEW_IMG')}`,
          },
        ],
      },
      { storage, nowMs: day20Ms },
    );

    // At day 29 both albums must still exist
    const atDay29 = await listUserAlbumsServer(USER_ID, {
      storage,
      nowMs: baseMs + (ALBUM_RETENTION_DAYS - 1) * 24 * 60 * 60 * 1000,
    });
    expect(atDay29.albums).toHaveLength(2);
    expect(atDay29.prunedCount).toBe(0);

    // At day 31 Album A (>30 days) is auto-pruned and its image deleted; Album B (11 days old) remains
    const atDay31 = await listUserAlbumsServer(USER_ID, {
      storage,
      nowMs: baseMs + ALBUM_RETENTION_MS + 24 * 60 * 60 * 1000,
    });
    expect(atDay31.prunedCount).toBe(1);
    expect(atDay31.albums).toHaveLength(1);
    expect(atDay31.albums[0].productName).toBe('Album Recente');

    // Pure partition helper check
    const partitioned = partitionExpiredAlbums(atDay29.albums as UserAlbumRecord[], baseMs + ALBUM_RETENTION_MS + 1000);
    expect(partitioned.expired).toHaveLength(1);
    expect(partitioned.active).toHaveLength(1);
  });

  it('albumPrimaryAction permite gerar imediatamente quando o usuário tem créditos mesmo após prévia anterior', () => {
    expect(
      albumPrimaryAction({ hasPhoto: true, hasPreview: true, photosRemaining: 15, busy: false }),
    ).toBe('generate');
    expect(
      albumPrimaryAction({ hasPhoto: true, hasPreview: true, photosRemaining: 0, busy: false }),
    ).toBe('checkout');
  });

  it('TESTE 9 — Conta nova gera a 1ª prévia grátis ao clicar sem abrir pagamento, sem tour travando e com atalho de histórico ao voltar', async () => {
    window.localStorage.removeItem('clauthor-panel-album-tour-seen');
    mockPhotosRemaining = 0;
    mockTokensLimit = 0;
    mockTokensUsed = 0;
    mockFreePreviewAvailable = true;

    const onOpenOffer = vi.fn();
    const { container, unmount } = render(
      <SeasonalStudioPanel initialAlbumId="album-natal-produtos" onOpenAlbumOffer={onOpenOffer} />,
    );

    // Tour overlay must NOT auto-open blocking the user from selecting albums
    expect(screen.queryByRole('dialog', { name: /Tour do álbum no painel/i })).toBeNull();

    mockUploadFile(container, 'meu-produto-gratis.jpg', 'FREE_PREVIEW_IMG');

    const cta = await waitFor(() => {
      const btn = screen.getByTestId('generate-album-cta');
      expect(btn.textContent).toMatch(/Gerar 1ª prévia grátis/i);
      expect(btn).toBeEnabled();
      return btn;
    });

    fireEvent.click(cta);

    // Must generate the 1st free preview (1 call only, NOT opening payment modal!)
    await waitFor(() => {
      expect(mockSwapCallCount).toBe(1);
    });
    expect(onOpenOffer).not.toHaveBeenCalled();

    // Wait for automatic history persistence
    await waitFor(
      () => {
        expect(screen.getByTestId('toggle-my-albums-btn').textContent).toContain('MEUS ÁLBUNS (1)');
      },
      { timeout: 4000 },
    );

    // Simulate user leaving and returning to the Album Studio -> saved history shortcut must appear immediately
    unmount();
    render(<SeasonalStudioPanel initialAlbumId="album-natal-produtos" onOpenAlbumOffer={onOpenOffer} />);
    await waitFor(() => {
      expect(screen.getByTestId('saved-albums-shortcut')).toBeTruthy();
      expect(screen.getByTestId('saved-albums-shortcut').textContent).toContain('Você tem 1 álbum salvo');
    });
  });

  it('TESTE 10 — Recompra de novo álbum após finalizar o anterior reinicia limpo para outro segmento sem queimar créditos e preserva álbuns passados', async () => {
    mockPhotosRemaining = 2;
    mockTokensLimit = 2 * 50_000;
    mockTokensUsed = 0;

    const { container } = render(<SeasonalStudioPanel initialAlbumId="album-natal-produtos" />);

    // 1. User completes Album 1 (2 scenes -> uses 2 credits -> balance reaches 0)
    mockUploadFile(container, 'album-1-produto.jpg', 'ALBUM_ONE_SIG');
    const cta1 = await waitFor(() => {
      const btn = screen.getByTestId('generate-album-cta');
      expect(btn.textContent).toMatch(/Gerar Álbum/i);
      return btn;
    });
    fireEvent.click(cta1);

    await waitFor(() => {
      expect(mockSwapCallCount).toBe(2);
    });
    await waitFor(
      () => {
        expect(screen.getByTestId('toggle-my-albums-btn').textContent).toContain('MEUS ÁLBUNS (1)');
      },
      { timeout: 4000 },
    );

    const callsBeforeRepeatPurchase = mockSwapCallCount;

    // 2. User buys a 2nd album (+15 credits) via Pix/Card
    mockPhotosRemaining = 15;
    mockTokensLimit += 15 * 50_000;
    expect(mockLastSwapSession).not.toBe('');
    window.dispatchEvent(new CustomEvent('clauthor:pix-album-approved', { detail: { albumId: 'other-album', sessionId: mockLastSwapSession } }));
    await waitFor(() => expect(screen.getByTestId('studio-credits-balance').textContent).toContain('MEUS CRÉDITOS: 15'));
    expect(screen.queryByTestId('new-album-ready-notice')).not.toBeInTheDocument();
    expect(mockSwapCallCount).toBe(callsBeforeRepeatPurchase);
    window.dispatchEvent(new CustomEvent('clauthor:pix-album-approved', { detail: { albumId: TEST_ALBUM.id, sessionId: mockLastSwapSession } }));

    // Must show ready notice for new segment and MUST NOT auto-burn the new 15 credits on Album 1's old photo!
    await waitFor(() => {
      expect(screen.getByTestId('new-album-ready-notice')).toBeTruthy();
      expect(screen.getByTestId('studio-credits-balance').textContent).toContain('MEUS CRÉDITOS: 15');
    });
    expect(mockSwapCallCount).toBe(callsBeforeRepeatPurchase);

    // 3. Past Album 1 is still safely preserved in Meus Álbuns
    expect(screen.getByTestId('toggle-my-albums-btn').textContent).toContain('MEUS ÁLBUNS (1)');
  });
});
