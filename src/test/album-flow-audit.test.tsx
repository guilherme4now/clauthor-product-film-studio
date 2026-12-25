import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { preparePaidAlbum } from '@/lib/studio/album-delivery.functions';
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
import { loadSharedAlbumSelection, saveSharedAlbumSelection } from '@/lib/studio/album-selection-store';
import { selectPublicAlbumRoute } from '@/lib/studio/public-album-route';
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

// Public deep links must receive an explicit customer selection from the gallery.
function seedPublicSelection(slug: string, albumId: string, count = 15) {
  const album = selectPublicAlbumRoute(mockCatalog, slug).find(item => item.id === albumId);
  if (!album || album.scenes.length < count) throw new Error('Invalid campaign test fixture');
  const selectedScenes = album.scenes.slice(0, count).map(scene => ({ ...scene, albumId }));
  saveSharedAlbumSelection({ albumId, selectedSceneIds: selectedScenes.map(scene => scene.id), selectedScenes });
}


// Mock server function modules with symbols so useServerFn can dispatch cleanly
vi.mock('@/lib/studio/albums-catalog.functions', () => ({
  getPublishedStudioAlbums: Symbol('getPublishedStudioAlbums'),
}));
vi.mock('@/lib/studio/scene-swap.functions', () => ({
  generateSceneSwap: Symbol('generateSceneSwap'),
}));
vi.mock('@/lib/studio/album-delivery.functions',()=>({preparePaidAlbum:vi.fn().mockResolvedValue({status:'unpaid'})}));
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
      if (typeof fnSym==='function') return fnSym;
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
    vi.mocked(preparePaidAlbum).mockResolvedValue({status:'unpaid'});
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

  it('public product page requires its own checkout despite existing balances', async () => {
    mockCatalog = BUILTIN_STUDIO_ALBUMS;
    const onOffer = vi.fn();
    seedPublicSelection('produto-no-natal', 'album-natal-produtos');
    saveStudioAlbumDraft({ albumId: 'album-natal-produtos', publicAlbumSlug: 'produto-no-natal', typeId: 'produto',
      uploadedImageDataUrl: 'data:image/jpeg;base64,UFJPRFVDVA==', uploadedImageName: 'produto-publico.jpg' });
    render(<SeasonalStudioPanel embedded publicAlbumSlug="produto-no-natal" initialAlbumId="album-natal-produtos" onOpenAlbumOffer={onOffer} />);
    const btn = await waitFor(() => {
      const button = screen.getByTestId('generate-album-cta');
      expect(button.textContent).toContain('Continuar para o Pix');
      expect((button as HTMLButtonElement).disabled).toBe(false);
      return button;
    });
    fireEvent.click(btn);
    await waitFor(() => expect(onOffer).toHaveBeenCalledTimes(1));
    expect(mockSwapCallCount).toBe(0);
    expect(mockPhotosRemaining).toBe(20);
    window.dispatchEvent(new CustomEvent('clauthor:pix-album-approved',{detail:onOffer.mock.calls[0][0]}));
    await waitFor(()=>expect(onOffer).toHaveBeenCalledTimes(2));
    expect(mockSwapCallCount).toBe(0);
  }, 10000);

  it('public woman page opens only its own checkout, then generates the exact 15 selected scenes on approved payment', async () => {
    mockCatalog = BUILTIN_STUDIO_ALBUMS;
    mockPhotosRemaining = 1;
    mockTokensLimit = 50_000;
    mockFreePreviewAvailable = true;
    const onOffer = vi.fn();
    seedPublicSelection('mulher-no-natal', 'album-natal-mulher');
    saveStudioAlbumDraft({ albumId: 'album-natal-mulher', publicAlbumSlug: 'mulher-no-natal', typeId: 'mulher',
      uploadedImageDataUrl: 'data:image/jpeg;base64,V09NQU4=', uploadedImageName: 'retrato-publico.jpg' });
    render(<SeasonalStudioPanel embedded publicAlbumSlug="mulher-no-natal" initialAlbumId="album-natal-mulher" onOpenAlbumOffer={onOffer} />);
    const btn = await waitFor(() => {
      const button = screen.getByTestId('generate-album-cta');
      expect(button.textContent).toContain('Continuar para o Pix');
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
    vi.mocked(preparePaidAlbum).mockResolvedValue({status:'paid'});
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
      expect(btn.textContent).toContain('Complete 15 referências');
      expect(btn).toBeDisabled();
      return btn;
    });
    expect(screen.queryByText('wrong-dog.jpg')).toBeNull();
    fireEvent.click(button);
    expect(onOffer).not.toHaveBeenCalled();
    expect(mockSwapCallCount).toBe(0);
  });

  it('public checkout cannot silently fill an incomplete customer selection or start generation', async () => {
    mockCatalog = BUILTIN_STUDIO_ALBUMS;
    const onOffer = vi.fn();
    seedPublicSelection('produto-no-natal', 'album-natal-produtos', 14);
    saveStudioAlbumDraft({ albumId: 'album-natal-produtos', publicAlbumSlug: 'produto-no-natal', typeId: 'produto',
      uploadedImageDataUrl: 'data:image/jpeg;base64,UFJPRFVDVA==', uploadedImageName: 'produto.jpg' });
    render(<SeasonalStudioPanel embedded publicAlbumSlug="produto-no-natal" initialAlbumId="album-natal-produtos" onOpenAlbumOffer={onOffer} />);
    const button = await waitFor(() => {
      const current = screen.getByTestId('generate-album-cta');
      expect(current).toHaveTextContent('Complete 15 referências');
      expect(current).toBeDisabled();
      return current;
    });
    fireEvent.click(button);
    expect(loadSharedAlbumSelection().selectedSceneIds).toHaveLength(14);
    expect(onOffer).not.toHaveBeenCalled();
    expect(mockSwapCallCount).toBe(0);
  });

  it('blocks a batch with fewer than 15 selected references without consuming prior balance', async () => {
    const {container}=render(<SeasonalStudioPanel embedded initialAlbumId="album-natal-produtos" />);
    mockUploadFile(container,'produto.jpg','PRODUCT');
    const cta=await waitFor(()=>{const button=screen.getByTestId('generate-album-cta');expect(button).toBeEnabled();return button;});
    fireEvent.click(cta);
    await waitFor(()=>expect(screen.getAllByText('Selecione exatamente 15 referências para este álbum.').length).toBeGreaterThan(0));
    expect(mockSwapCallCount).toBe(0);expect(mockPhotosRemaining).toBe(20);
  });

  it('double clicks on an invalid selection never start generation or consume balance', async () => {
    const {container}=render(<SeasonalStudioPanel embedded initialAlbumId="album-natal-produtos" />);
    mockUploadFile(container,'produto.jpg','PRODUCT');
    const cta=await waitFor(()=>{const button=screen.getByTestId('generate-album-cta');expect(button).toBeEnabled();return button;});
    fireEvent.click(cta);fireEvent.click(cta);
    await waitFor(()=>expect(screen.getAllByText('Selecione exatamente 15 referências para este álbum.').length).toBeGreaterThan(0));
    expect(mockSwapCallCount).toBe(0);expect(mockPhotosRemaining).toBe(20);
  });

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

  it('legacy free-preview allowance cannot authorize an unpaid public album', async () => {
    mockCatalog=BUILTIN_STUDIO_ALBUMS;mockPhotosRemaining=0;mockTokensLimit=0;mockFreePreviewAvailable=true;
    const onOffer=vi.fn();
    seedPublicSelection('produto-no-natal', 'album-natal-produtos');
    saveStudioAlbumDraft({albumId:'album-natal-produtos',publicAlbumSlug:'produto-no-natal',typeId:'produto',uploadedImageDataUrl:'data:image/jpeg;base64,UFJPRFVDVA==',uploadedImageName:'produto.jpg'});
    render(<SeasonalStudioPanel embedded publicAlbumSlug="produto-no-natal" initialAlbumId="album-natal-produtos" onOpenAlbumOffer={onOffer}/>);
    const cta=await waitFor(()=>{const button=screen.getByTestId('generate-album-cta');expect(button).toBeEnabled();return button;});
    fireEvent.click(cta);await waitFor(()=>expect(onOffer).toHaveBeenCalledTimes(1));
    expect(mockSwapCallCount).toBe(0);expect(mockPhotosRemaining).toBe(0);
  });

  it('an approval event for another session does not start generation', async () => {
    mockCatalog=BUILTIN_STUDIO_ALBUMS;
    const onOffer=vi.fn();
    seedPublicSelection('produto-no-natal', 'album-natal-produtos');
    saveStudioAlbumDraft({albumId:'album-natal-produtos',publicAlbumSlug:'produto-no-natal',typeId:'produto',uploadedImageDataUrl:'data:image/jpeg;base64,UFJPRFVDVA==',uploadedImageName:'produto.jpg'});
    render(<SeasonalStudioPanel embedded publicAlbumSlug="produto-no-natal" initialAlbumId="album-natal-produtos" onOpenAlbumOffer={onOffer}/>);
    const cta=await waitFor(()=>{const button=screen.getByTestId('generate-album-cta');expect(button).toBeEnabled();return button;});
    fireEvent.click(cta);await waitFor(()=>expect(onOffer).toHaveBeenCalledTimes(1));
    window.dispatchEvent(new CustomEvent('clauthor:pix-album-approved',{detail:{...onOffer.mock.calls[0][0],sessionId:'other-session'}}));
    expect(mockSwapCallCount).toBe(0);expect(mockPhotosRemaining).toBe(20);
  });

});
