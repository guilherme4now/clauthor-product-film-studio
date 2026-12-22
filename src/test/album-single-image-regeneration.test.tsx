import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { StorageProvider } from '@/lib/ai/providers.server';
import type { StudioAlbum } from '@/lib/studio/albums-catalog';
import type { StudioCreditsSummary } from '@/lib/billing/studio-credits.functions';
import {
  MAX_IMAGE_VARIATIONS,
  VARIATION_LIMIT_MESSAGE,
  buildAlbumVisualContext,
  buildRegenerationPromptPreview,
  computeCreditOperationPreview,
  formatAlbumVisualContextForPrompt,
  getImageVariationState,
  isAlbumPaidRecord,
  shouldShowPaymentPromptForAlbumView,
} from '@/lib/studio/album-visual-context';
import { buildAlbumScenePrompt } from '@/lib/studio/album-image';
import {
  checkImageVariationAllowanceServer,
  listUserAlbumsServer,
  recordAlbumImageVariationServer,
  saveUserAlbumServer,
  selectAlbumImageVersionServer,
} from '@/lib/studio/user-albums.server';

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

// ── Stateful mocked backend for UI + backend contract verification (ZERO real AI / ZERO real credits) ──
const USER_ID = 'user-regen-test-1';
let mockStorage = createInMemoryStorage();
let mockPhotosRemaining = 10;
let mockTokensLimit = 10 * 50_000;
let mockTokensUsed = 0;
let mockFailNextRegen = false;
let mockSwapDelayMs = 0;
let mockSwapCalls: Array<{
  sceneId?: string;
  albumId?: string;
  imageId?: string;
  isRegeneration?: boolean;
  editedPrompt?: string;
  regenerationFeedback?: string;
  idempotencyKey?: string;
  referenceStoragePath?: string;
  visualContext?: unknown;
}> = [];
const mockInFlightKeys = new Set<string>();

const TEST_ALBUM: StudioAlbum = {
  id: 'album-natal-produtos',
  slug: 'natal-produtos',
  title: 'Natal Produtos',
  subtitle: 'Cenários comerciais natalinos para produtos',
  theme: 'Natal',
  subjectType: 'produto',
  badge: 'Natal',
  coverSrc: '/images/scene-1.jpg',
  showInEstudio: true,
  showInChat: true,
  isPublished: true,
  updatedAt: '2026-12-16T10:00:00.000Z',
  scenes: [
    {
      id: 'scene-prod-1',
      title: 'Pedestal Dourado',
      alt: 'Produto em pedestal de mármore dourado',
      src: '/images/scene-1.jpg',
      subjectType: 'produto',
      categories: ['produto'],
      swapPrompt: 'Place the exact product on the gold marble pedestal with warm festive lighting',
      isBuiltIn: true,
    },
    {
      id: 'scene-prod-2',
      title: 'Caixa de Presente Seda',
      alt: 'Produto dentro de caixa de presente com seda vermelha',
      src: '/images/scene-2.jpg',
      subjectType: 'produto',
      categories: ['produto'],
      swapPrompt: 'Place the exact product inside the crimson silk gift box with soft studio shadows',
      isBuiltIn: true,
    },
    {
      id: 'scene-prod-3',
      title: 'Globo de Neve Editorial',
      alt: 'Produto dentro de globo de neve iluminado',
      src: '/images/scene-3.jpg',
      subjectType: 'produto',
      categories: ['produto'],
      swapPrompt: 'Place the exact product upright inside the glowing snow globe with warm bokeh',
      isBuiltIn: true,
    },
  ],
};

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
        return getOrCreate(fnSym, () => async () => ({ ok: true, albums: [TEST_ALBUM] }));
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
          freePreviewAvailable: false,
          totalAddedPhotos: Math.floor(mockTokensLimit / 50_000),
          totalUsedPhotos: Math.floor(mockTokensUsed / 50_000),
          isAdmin: false,
          subscriptionStatus: 'active',
          history: [],
        }));
      }
      if (fnSym === validateStudioPhoto) {
        return getOrCreate(fnSym, () => async () => ({
          status: 'approved',
          detected: 'produto',
          targetCategory: 'produto',
          confidence: 0.99,
          title: 'Foto compatível',
          message: 'Foto de produto aprovada.',
          canConfirmOverride: false,
        }));
      }
      if (fnSym === generateSceneSwap) {
        return getOrCreate(fnSym, () => async ({ data }: { data: Record<string, unknown> }) => {
          const callInfo = {
            sceneId: data.sceneId as string | undefined,
            albumId: data.albumId as string | undefined,
            imageId: data.imageId as string | undefined,
            isRegeneration: Boolean(data.isRegeneration),
            editedPrompt: data.editedPrompt as string | undefined,
            regenerationFeedback: data.regenerationFeedback as string | undefined,
            idempotencyKey: data.idempotencyKey as string | undefined,
            referenceStoragePath: data.referenceStoragePath as string | undefined,
            visualContext: data.visualContext,
          };
          mockSwapCalls.push(callInfo);

          const lockKey = callInfo.isRegeneration
            ? `${USER_ID}:${callInfo.albumId}:${callInfo.imageId}`
            : null;
          if (lockKey && mockInFlightKeys.has(lockKey)) {
            return {
              ok: false,
              code: 'duplicate_request',
              message: 'Esta imagem já está sendo regenerada.',
            };
          }
          if (lockKey) mockInFlightKeys.add(lockKey);

          try {
            // Backend 2-variation enforcement using the real server helper!
            if (callInfo.isRegeneration && callInfo.albumId && callInfo.imageId) {
              const allowance = await checkImageVariationAllowanceServer(
                USER_ID,
                callInfo.albumId,
                callInfo.imageId,
                { storage: mockStorage },
              );
              if (!allowance.allowed) {
                return {
                  ok: false,
                  code: 'variation_limit_reached',
                  variationCount: allowance.variationCount,
                  message: allowance.message,
                };
              }
            }

            if (mockSwapDelayMs > 0) {
              await new Promise((r) => setTimeout(r, mockSwapDelayMs));
            }

            if (mockFailNextRegen) {
              mockFailNextRegen = false;
              return {
                ok: false,
                code: 'provider_error',
                retrySafe: true,
                message: 'Erro técnico simulado. Nenhum crédito ou variação foi consumido.',
              };
            }

            if (mockPhotosRemaining < 1) {
              return {
                ok: false,
                code: 'payment_required',
                message: 'Sem créditos suficientes.',
              };
            }

            mockPhotosRemaining -= 1;
            mockTokensUsed += 50_000;
            const callNum = mockSwapCalls.length;
            const fakeDataUrl = `data:image/jpeg;base64,${btoa(`IMG_${callInfo.sceneId}_V${callNum}`)}`;

            if (callInfo.isRegeneration && callInfo.albumId && callInfo.imageId) {
              const recorded = await recordAlbumImageVariationServer(
                USER_ID,
                {
                  albumId: callInfo.albumId,
                  imageId: callInfo.imageId,
                  sceneId: callInfo.sceneId,
                  newImageDataUrl: fakeDataUrl,
                  originalPrompt: 'Original prompt',
                  editedPrompt: callInfo.editedPrompt,
                  feedback: callInfo.regenerationFeedback,
                  finalPrompt: `FINAL(${callInfo.editedPrompt || 'orig'} | ${callInfo.regenerationFeedback || ''})`,
                  activateImmediately: false,
                  creditsCharged: 1,
                },
                { storage: mockStorage, nowMs: Date.now() + callNum },
              );
              if (recorded.ok) {
                return {
                  ok: true,
                  imageDataUrl: fakeDataUrl,
                  format: 'reels',
                  watermarked: false,
                  appliedPrompt: recorded.newVersion.finalPrompt,
                  variationCount: recorded.variationCount,
                  newVersionId: recorded.newVersion.id,
                  newVersionStoragePath: recorded.newVersion.storagePath,
                  updatedAlbum: recorded.album,
                };
              }
            }

            return {
              ok: true,
              imageDataUrl: fakeDataUrl,
              format: 'reels',
              watermarked: false,
            };
          } finally {
            if (lockKey) mockInFlightKeys.delete(lockKey);
          }
        });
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
        return getOrCreate(fnSym, () => async () => ({ ok: true, deleted: true }));
      }
      return getOrCreate(fnSym, () => async () => ({ ok: true }));
    },
  };
});

import { SeasonalStudioPanel } from '@/components/studio/seasonal-studio-panel';

async function seedPaidSavedAlbum(storage: StorageProvider) {
  const visualContext = buildAlbumVisualContext({
    albumId: 'alb_paid_001',
    albumTitle: 'Natal Produtos',
    theme: 'Natal',
    category: 'produto',
    productName: 'Perfume Aura Gold',
    outputFormat: 'reels',
    customNote: 'Luz dourada suave e rótulo cristalino',
  });

  return saveUserAlbumServer(
    USER_ID,
    {
      albumId: 'alb_paid_001',
      title: 'Natal Produtos',
      productName: 'Perfume Aura Gold',
      catalogAlbumId: 'album-natal-produtos',
      category: 'produto',
      format: 'reels',
      status: 'completed',
      isPaid: true,
      visualContext,
      expectedCount: 3,
      creditsUsed: 3,
      referenceDataUrl: `data:image/jpeg;base64,${btoa('ORIGINAL_PRODUCT_REFERENCE')}`,
      images: [
        {
          id: 'img-1',
          sceneId: 'scene-prod-1',
          sceneTitle: 'Pedestal Dourado',
          sceneSrc: '/images/scene-1.jpg',
          seasonTag: 'Natal',
          category: 'produto',
          format: 'reels',
          watermarked: false,
          imageUrl: `data:image/jpeg;base64,${btoa('IMG_1_ORIGINAL')}`,
          originalPrompt: 'Place the exact product on the gold marble pedestal with warm festive lighting',
        },
        {
          id: 'img-2',
          sceneId: 'scene-prod-2',
          sceneTitle: 'Caixa de Presente Seda',
          sceneSrc: '/images/scene-2.jpg',
          seasonTag: 'Natal',
          category: 'produto',
          format: 'reels',
          watermarked: false,
          imageUrl: `data:image/jpeg;base64,${btoa('IMG_2_ORIGINAL')}`,
          originalPrompt: 'Place the exact product inside the crimson silk gift box with soft studio shadows',
        },
        {
          id: 'img-3',
          sceneId: 'scene-prod-3',
          sceneTitle: 'Globo de Neve Editorial',
          sceneSrc: '/images/scene-3.jpg',
          seasonTag: 'Natal',
          category: 'produto',
          format: 'reels',
          watermarked: false,
          imageUrl: `data:image/jpeg;base64,${btoa('IMG_3_ORIGINAL')}`,
          originalPrompt: 'Place the exact product upright inside the glowing snow globe with warm bokeh',
        },
      ],
    },
    { storage, nowMs: Date.parse('2026-12-16T12:00:00.000Z') },
  );
}

describe('Sistema de regeneração individual, limite de 2 variações, contexto visual e controle de créditos', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.localStorage.setItem('clauthor-panel-album-tour-seen', '1');
    HTMLElement.prototype.scrollIntoView = vi.fn();
    mockStorage = createInMemoryStorage();
    mockPhotosRemaining = 10;
    mockTokensLimit = 10 * 50_000;
    mockTokensUsed = 0;
    mockFailNextRegen = false;
    mockSwapDelayMs = 0;
    mockSwapCalls = [];
    mockInFlightKeys.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('1. Contexto visual global reutilizável mantém consistência e regras anti-defeitos entre todas as imagens do álbum', () => {
    const ctx = buildAlbumVisualContext({
      albumId: 'alb-consistency',
      albumTitle: 'Natal Produtos',
      theme: 'Natal',
      category: 'produto',
      productName: 'Sérum Vitamina C',
      outputFormat: 'feed-4-5',
      customNote: 'Superfície de mármore branco com brilho sutil',
    });

    const formatted = formatAlbumVisualContextForPrompt(ctx);
    expect(formatted).toContain(ctx.colorPalette);
    expect(formatted).toContain(ctx.lighting.temperature);
    expect(formatted).toContain(ctx.lighting.direction);
    expect(formatted).toContain(ctx.lighting.shadows);
    expect(formatted).toContain(ctx.exposureAndContrast);
    expect(formatted).toContain(ctx.reflections);
    expect(formatted).toContain(ctx.perspectiveAndScale);
    expect(formatted).toContain('Zero deformações');
    expect(formatted).toContain('Zero objetos extras');
    expect(formatted).toContain('Zero textos inventados');
    expect(formatted).toContain('Zero logotipos incorretos');

    // Two different scenes inherit the EXACT same album global visual context
    const promptScene1 = buildAlbumScenePrompt({
      productImage: 'data:image/jpeg;base64,AAAA',
      sceneIndex: 0,
      sceneCount: 3,
      sceneHint: 'Produto sobre pedestal de mármore',
      visualContext: ctx,
    });
    const promptScene2 = buildAlbumScenePrompt({
      productImage: 'data:image/jpeg;base64,AAAA',
      sceneIndex: 1,
      sceneCount: 3,
      sceneHint: 'Close-up do rótulo com brilho suave',
      visualContext: ctx,
    });
    expect(promptScene1).toContain(formatted);
    expect(promptScene2).toContain(formatted);
    expect(promptScene1).toContain('Produto sobre pedestal de mármore');
    expect(promptScene2).toContain('Close-up do rótulo com brilho suave');

    // Prompt preview shows original, changes made, and final prompt
    const preview = buildRegenerationPromptPreview({
      originalPrompt: 'Produto sobre pedestal de mármore',
      editedPrompt: 'Produto centralizado sobre pedestal de mármore com mais espaço lateral',
      feedback: 'Iluminação muito forte no rótulo',
      visualContext: ctx,
      sceneTitle: 'Pedestal Dourado',
    });
    expect(preview.originalPrompt).toBe('Produto sobre pedestal de mármore');
    expect(preview.hasCustomChanges).toBe(true);
    expect(preview.changesSummary.join(' ')).toContain('Iluminação muito forte no rótulo');
    expect(preview.finalPrompt).toContain(formatted);
    expect(preview.finalPrompt).toContain('Iluminação muito forte no rótulo');
  });

  it('2. Regras puras de limite de 2 variações, cálculo de créditos e não-cobrança em álbum já pago', () => {
    const v0 = getImageVariationState(0);
    expect(v0.limitReached).toBe(false);
    expect(v0.nextVariationLabel).toBe('Variação 1 de 2');
    expect(v0.statusLabel).toBe('Variação disponível');

    const v1 = getImageVariationState(1);
    expect(v1.limitReached).toBe(false);
    expect(v1.currentCounterLabel).toBe('Variação 1 de 2');
    expect(v1.nextVariationLabel).toBe('Variação 2 de 2');

    const v2 = getImageVariationState(2);
    expect(v2.limitReached).toBe(true);
    expect(v2.currentCounterLabel).toBe('Variação 2 de 2');
    expect(v2.statusLabel).toBe('Limite atingido');
    expect(v2.limitMessage).toBe(VARIATION_LIMIT_MESSAGE);

    // Credit preview math
    const enough = computeCreditOperationPreview({ availableCredits: 5, operationCost: 1 });
    expect(enough).toMatchObject({
      availableCredits: 5,
      operationCost: 1,
      remainingAfter: 4,
      hasEnoughCredits: true,
    });
    const zero = computeCreditOperationPreview({ availableCredits: 0, operationCost: 1 });
    expect(zero).toMatchObject({
      availableCredits: 0,
      operationCost: 1,
      remainingAfter: 0,
      hasEnoughCredits: false,
    });

    // Paid album viewing NEVER asks for payment
    expect(
      isAlbumPaidRecord({ status: 'completed', images: [{ watermarked: false }] }),
    ).toBe(true);
    expect(
      shouldShowPaymentPromptForAlbumView({
        isViewingPaidAlbum: true,
        hasWatermarkedPreview: false,
        photosRemaining: 0,
        isRequestingNewGeneration: false,
      }),
    ).toBe(false);
    // Requesting a new generation with 0 credits requires credits
    expect(
      shouldShowPaymentPromptForAlbumView({
        isViewingPaidAlbum: true,
        hasWatermarkedPreview: false,
        photosRemaining: 0,
        isRequestingNewGeneration: true,
      }),
    ).toBe(true);
  });

  it('3. Backend persiste histórico de versões, valida limite de 2 variações, bloqueia a 3ª e preserva as demais imagens intactas', async () => {
    const storage = createInMemoryStorage();
    const initial = await seedPaidSavedAlbum(storage);
    const originalImg1Path = initial.images[0].storagePath;
    const originalImg2Path = initial.images[1].storagePath;
    const originalImg3Path = initial.images[2].storagePath;

    // Variation 1 on img-1 ONLY
    const var1 = await recordAlbumImageVariationServer(
      USER_ID,
      {
        albumId: 'alb_paid_001',
        imageId: 'img-1',
        newImageDataUrl: `data:image/jpeg;base64,${btoa('IMG_1_VAR_1')}`,
        originalPrompt: 'Original prompt 1',
        editedPrompt: 'Edited prompt 1',
        feedback: 'Luz mais suave',
        finalPrompt: 'Final prompt 1',
        activateImmediately: false,
      },
      { storage, nowMs: Date.parse('2026-12-16T12:05:00.000Z') },
    );
    expect(var1.ok).toBe(true);
    if (!var1.ok) return;
    expect(var1.variationCount).toBe(1);
    expect(var1.newVersion.label).toBe('Variação 1 de 2');
    expect(var1.newVersion.storagePath).not.toBe(originalImg1Path);
    expect(var1.album.creditsUsed).toBe(4); // 3 initial + 1 variation
    // Previous version preserved as active until accepted, and other images 100% untouched!
    expect(var1.album.images[0].storagePath).toBe(originalImg1Path);
    expect(var1.album.images[0].versions).toHaveLength(2);
    expect(var1.album.images[1].storagePath).toBe(originalImg2Path);
    expect(var1.album.images[1].variationCount).toBe(0);
    expect(var1.album.images[2].storagePath).toBe(originalImg3Path);
    expect(var1.album.images[2].variationCount).toBe(0);

    // Variation 2 on img-1
    const var2 = await recordAlbumImageVariationServer(
      USER_ID,
      {
        albumId: 'alb_paid_001',
        imageId: 'img-1',
        newImageDataUrl: `data:image/jpeg;base64,${btoa('IMG_1_VAR_2')}`,
        originalPrompt: 'Original prompt 1',
        editedPrompt: 'Edited prompt 2',
        feedback: 'Produto mais centralizado',
        finalPrompt: 'Final prompt 2',
        activateImmediately: true,
      },
      { storage, nowMs: Date.parse('2026-12-16T12:10:00.000Z') },
    );
    expect(var2.ok).toBe(true);
    if (!var2.ok) return;
    expect(var2.variationCount).toBe(2);
    expect(var2.newVersion.label).toBe('Variação 2 de 2');
    expect(var2.newVersion.storagePath).not.toBe(var1.newVersion.storagePath);
    expect(var2.album.images[0].versions).toHaveLength(3);
    expect(var2.album.images[0].activeVersionId).toBe(var2.newVersion.id);
    expect(var2.album.creditsUsed).toBe(5);

    // Attempt 3rd variation on img-1 MUST BE BLOCKED on backend!
    const allowance3 = await checkImageVariationAllowanceServer(USER_ID, 'alb_paid_001', 'img-1', { storage });
    expect(allowance3.allowed).toBe(false);
    if (!allowance3.allowed) {
      expect(allowance3.code).toBe('variation_limit_reached');
      expect(allowance3.message).toBe(VARIATION_LIMIT_MESSAGE);
    }

    const var3 = await recordAlbumImageVariationServer(
      USER_ID,
      {
        albumId: 'alb_paid_001',
        imageId: 'img-1',
        newImageDataUrl: `data:image/jpeg;base64,${btoa('IMG_1_VAR_3_SHOULD_FAIL')}`,
        originalPrompt: 'Original prompt 1',
        finalPrompt: 'Final prompt 3',
      },
      { storage, nowMs: Date.parse('2026-12-16T12:15:00.000Z') },
    );
    expect(var3.ok).toBe(false);
    if (!var3.ok) {
      expect(var3.code).toBe('variation_limit_reached');
      expect(var3.message).toBe(VARIATION_LIMIT_MESSAGE);
    }

    // img-2 STILL has its own independent 0/2 variations available!
    const allowanceImg2 = await checkImageVariationAllowanceServer(USER_ID, 'alb_paid_001', 'img-2', { storage });
    expect(allowanceImg2.allowed).toBe(true);
    if (allowanceImg2.allowed) {
      expect(allowanceImg2.variationCount).toBe(0);
      expect(allowanceImg2.nextVariationNumber).toBe(1);
    }

    // After hitting the limit on img-1, user can STILL revert back to Original version at 0 credits,
    // and variationCount MUST REMAIN 2 (never resets!).
    const originalVersionId = var2.album.images[0].versions![0].id;
    const reverted = await selectAlbumImageVersionServer(
      USER_ID,
      { albumId: 'alb_paid_001', imageId: 'img-1', versionId: originalVersionId },
      { storage },
    );
    expect(reverted.ok).toBe(true);
    if (!reverted.ok) return;
    expect(reverted.image.activeVersionId).toBe(originalVersionId);
    expect(reverted.image.storagePath).toBe(originalImg1Path);
    expect(reverted.image.variationCount).toBe(MAX_IMAGE_VARIATIONS);
    expect(reverted.album.creditsUsed).toBe(5); // unchanged!

    // Reloading from storage preserves everything (versions, active version, variationCount=2, visualContext)
    const reloaded = await listUserAlbumsServer(USER_ID, { storage });
    expect(reloaded.albums).toHaveLength(1);
    expect(reloaded.albums[0].isPaid).toBe(true);
    expect(reloaded.albums[0].visualContext?.productName).toBe('Perfume Aura Gold');
    expect(reloaded.albums[0].images[0].variationCount).toBe(2);
    expect(reloaded.albums[0].images[0].versions).toHaveLength(3);
  });

  it('4. Fluxo completo na UI: reabrir álbum já pago sem cobrança, editar prompt grátis, regenerar 1 imagem (com falha que não consome variação), comparar, aceitar/voltar, atingir limite 2/2 e persistir ao recarregar', async () => {
    await seedPaidSavedAlbum(mockStorage);
    mockPhotosRemaining = 5;
    mockTokensLimit = 5 * 50_000;
    const onOpenOffer = vi.fn();

    const { unmount } = render(
      <SeasonalStudioPanel initialAlbumId="album-natal-produtos" onOpenAlbumOffer={onOpenOffer} />,
    );

    // 1. Open saved paid album — ZERO credits consumed, NO payment popup, shows "Álbum já pago"
    await waitFor(() => {
      expect(screen.getByTestId('saved-albums-shortcut')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('Abrir último'));

    await waitFor(() => {
      expect(screen.getByTestId('album-already-paid-badge')).toBeTruthy();
    });
    expect(onOpenOffer).not.toHaveBeenCalled();
    expect(screen.queryByTestId('top-unlock-album-btn')).toBeNull();
    expect(mockPhotosRemaining).toBe(5);
    expect(mockSwapCalls).toHaveLength(0);

    // 2. Click "Editar imagem" — editing feedback/prompt consumes ZERO credits
    fireEvent.click(screen.getByTestId('cinema-edit-image-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('album-image-editor-modal')).toBeTruthy();
    });
    expect(screen.getByTestId('editor-paid-album-badge').textContent).toContain('Álbum já pago');
    expect(screen.getByTestId('editor-variation-counter').textContent).toContain('0 de 2 variações');

    fireEvent.change(screen.getByTestId('regen-feedback-input'), {
      target: { value: 'Deixar a luz mais suave no rótulo' },
    });
    fireEvent.click(screen.getByTestId('editor-advanced-toggle'));
    fireEvent.change(screen.getByTestId('regen-prompt-input'), {
      target: { value: 'Place the exact perfume bottle centered on gold marble pedestal with soft diffused lighting' },
    });

    // Prompt transparency: original, changes made, and final prompt with visualContext
    fireEvent.click(screen.getByTestId('editor-prompt-details-toggle'));
    expect(screen.getByTestId('prompt-preview-original').textContent).toContain('gold marble pedestal');
    expect(screen.getByTestId('prompt-preview-changes').textContent).toContain('Deixar a luz mais suave no rótulo');
    expect(screen.getByTestId('prompt-preview-final').textContent).toContain('ALBUM GLOBAL VISUAL CONTEXT');
    expect(screen.getByTestId('prompt-preview-final').textContent).toContain('Deixar a luz mais suave no rótulo');

    // Credit preview BEFORE confirmation: 5 available, 1 cost, 4 remaining
    expect(screen.getByTestId('regen-credits-available').textContent).toContain('5');
    expect(screen.getByTestId('regen-credits-cost').textContent).toContain('1 crédito');
    expect(screen.getByTestId('regen-credits-after').textContent).toContain('4');
    expect(mockPhotosRemaining).toBe(5);
    expect(mockSwapCalls).toHaveLength(0);

    // 3. Simulate a technical failure first -> MUST NOT consume variation or credit!
    mockFailNextRegen = true;
    fireEvent.click(screen.getByTestId('confirm-regen-submit-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('regen-status-failed')).toBeTruthy();
    });
    expect(mockPhotosRemaining).toBe(5); // 0 credits lost
    expect(screen.getByTestId('editor-variation-counter').textContent).toContain('0 de 2 variações');

    // 4. Retry with duplicate rapid double-click -> ONLY ONE generation runs! (Variação 1 de 2)
    mockSwapDelayMs = 60;
    const submitBtn = screen.getByTestId('confirm-regen-submit-btn');
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn); // duplicate click must be blocked!

    await waitFor(() => {
      expect(screen.getByTestId('regen-status-completed')).toBeTruthy();
    });
    // Total calls so far: 1 failed + 1 succeeded = 2 (NOT 3!)
    expect(mockSwapCalls).toHaveLength(2);
    expect(mockSwapCalls[1].isRegeneration).toBe(true);
    expect(mockSwapCalls[1].imageId).toBe('img-1');
    expect(mockSwapCalls[1].referenceStoragePath).toBeTruthy();
    expect(mockSwapCalls[1].visualContext).toBeTruthy();
    expect(mockPhotosRemaining).toBe(4); // only 1 credit charged!
    expect(screen.getByTestId('editor-variation-counter').textContent).toContain('Variação 1 de 2');

    // Compare view renders side-by-side previous vs new version and history
    expect(screen.getByTestId('version-compare-side-by-side')).toBeTruthy();
    expect(screen.getByTestId('version-history-item-0')).toBeTruthy();
    expect(screen.getByTestId('version-history-item-1')).toBeTruthy();

    // Accept the new version (0 credits!)
    fireEvent.click(screen.getByTestId('accept-new-version-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('album-image-editor-modal')).toBeNull();
    });
    expect(mockPhotosRemaining).toBe(4); // accepting version costs 0 credits!
    expect(screen.getByTestId('cinema-variation-status').textContent).toContain('Variação 1 de 2');

    // 5. Generate 2nd variation on img-1 -> reaches limit 2/2!
    mockSwapDelayMs = 0;
    fireEvent.click(screen.getByTestId('cinema-regen-image-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('album-image-editor-modal')).toBeTruthy();
    });
    expect(screen.getByTestId('regen-credits-available').textContent).toContain('4');
    expect(screen.getByTestId('regen-credits-after').textContent).toContain('3');
    fireEvent.click(screen.getByTestId('confirm-regen-submit-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('regen-status-completed')).toBeTruthy();
    });
    expect(mockPhotosRemaining).toBe(3);
    expect(screen.getByTestId('editor-variation-counter').textContent).toContain('Variação 2 de 2');
    expect(screen.getByTestId('editor-variation-counter').textContent).toContain('Limite atingido');

    // User clicks "Voltar para a anterior" (0 credits) then closes
    fireEvent.click(screen.getByTestId('revert-previous-version-btn'));
    await waitFor(() => expect(screen.queryByTestId('regen-status-completed')).toBeNull());
    fireEvent.click(screen.getByTestId('editor-tab-edit'));
    await waitFor(() => {
      expect(screen.getByTestId('variation-limit-banner').textContent).toContain(VARIATION_LIMIT_MESSAGE);
    });
    const confirmBtnAfterLimit = screen.getByTestId('confirm-regen-submit-btn') as HTMLButtonElement;
    expect(confirmBtnAfterLimit.disabled).toBe(true);

    // Close modal -> Cinema stage disables "Refazer imagem" and shows exact limit message
    fireEvent.click(screen.getByLabelText('Fechar editor da imagem'));
    await waitFor(() => {
      expect(screen.queryByTestId('album-image-editor-modal')).toBeNull();
    });
    const cinemaRegenBtn = screen.getByTestId('cinema-regen-image-btn') as HTMLButtonElement;
    expect(cinemaRegenBtn.disabled).toBe(true);
    expect(screen.getByTestId('cinema-variation-status').textContent).toContain(VARIATION_LIMIT_MESSAGE);

    // "Editar imagem" STILL WORKS after hitting the limit so user can compare & pick versions!
    expect((screen.getByTestId('cinema-edit-image-btn') as HTMLButtonElement).disabled).toBe(false);

    // 6. Leave and return to the album (unmount & remount) -> limit 2/2 and all 3 versions MUST persist!
    unmount();
    render(
      <SeasonalStudioPanel initialAlbumId="album-natal-produtos" onOpenAlbumOffer={onOpenOffer} />,
    );
    await waitFor(() => {
      expect(screen.getByTestId('saved-albums-shortcut')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('Abrir último'));
    await waitFor(() => {
      expect(screen.getByTestId('cinema-variation-status').textContent).toContain('Variação 2 de 2');
      expect(screen.getByTestId('cinema-variation-status').textContent).toContain(VARIATION_LIMIT_MESSAGE);
    });
    expect((screen.getByTestId('cinema-regen-image-btn') as HTMLButtonElement).disabled).toBe(true);
    expect(onOpenOffer).not.toHaveBeenCalled();
  }, 20_000);
});


describe('Regressões críticas de edição', () => {
  it('usa caminhos distintos mesmo para IDs de foto que excedem o limite de segmento', async () => {
    const storage = createInMemoryStorage();
    const album = await seedPaidSavedAlbum(storage);
    const longId = 'imagem-' + 'a'.repeat(110);
    const copy = await saveUserAlbumServer(USER_ID, {
      albumId: 'alb-long', title: 'Teste', productName: 'Produto', catalogAlbumId: album.catalogAlbumId,
      format: 'reels', category: 'produto', status: 'completed', isPaid:true, expectedCount:1, creditsUsed:1,
      referenceDataUrl: 'data:image/jpeg;base64,' + btoa('REFERENCIA'),
      images: [{id:longId,sceneId:'scene-long',sceneTitle:'Foto',sceneSrc:'/scene.jpg',seasonTag:'Natal',category:'produto',format:'reels',watermarked:false,imageUrl:'data:image/jpeg;base64,'+btoa('ORIGINAL')}],
    }, {storage});
    const originalPath = copy.images[0].storagePath;
    const originalBytes = storage.files.get(originalPath);
    const input = {albumId:copy.id,imageId:longId,originalPrompt:'Original',finalPrompt:'Nova versão',activateImmediately:false,newImageDataUrl:'data:image/jpeg;base64,'+btoa('VERSAO 1')};
    const first = await recordAlbumImageVariationServer(USER_ID,input,{storage});
    const second = await recordAlbumImageVariationServer(USER_ID,{...input,newImageDataUrl:'data:image/jpeg;base64,'+btoa('VERSAO 2')},{storage});
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(new Set([originalPath,first.newVersion.storagePath,second.newVersion.storagePath]).size).toBe(3);
    expect(storage.files.get(originalPath)).toEqual(originalBytes);
    expect(second.album.images[0].storagePath).toBe(originalPath);
  });
});
