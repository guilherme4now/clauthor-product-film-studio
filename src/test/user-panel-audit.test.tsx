import { describe, expect, it, vi } from 'vitest';
import { TOKENS_PER_ALBUM_PHOTO } from '@/lib/billing/pricing-catalog';
import {
  buildUserActivityFeed,
  buildUserDashboardAnalytics,
  buildUserWalletSummary,
  mergeDerivedNotifications,
  type UserPanelAggregationInput,
} from '@/lib/space/user-panel';
import {
  markUserNotificationReadServer,
  pushUserNotificationServer,
  readUserNotificationsServer,
} from '@/lib/space/user-panel.server';
import {
  duplicateUserAlbumServer,
  getUserAlbumServer,
  listUserAlbumsServer,
  saveUserAlbumServer,
} from '@/lib/studio/user-albums.server';
import { getAlbumProgressPercent, type UserAlbumRecord } from '@/lib/studio/user-albums';
import { checkSlidingRateLimit, AI_QUOTA_CONFIG } from '@/lib/ai/usage-guard.server';
import type { StorageProvider } from '@/lib/ai/providers.server';

function createInMemoryStorage(): StorageProvider {
  const jsonStore = new Map<string, unknown>();
  const binaryStore = new Map<string, Uint8Array>();

  return {
    async readJson<T>(path: string, fallback: T): Promise<T> {
      return jsonStore.has(path) ? (structuredClone(jsonStore.get(path)) as T) : fallback;
    },
    async writeJson(path: string, data: unknown): Promise<void> {
      jsonStore.set(path, structuredClone(data));
    },
    async uploadBinary(path: string, data: Uint8Array): Promise<void> {
      binaryStore.set(path, data);
    },
    async createSignedUrl(path: string): Promise<string | null> {
      return binaryStore.has(path) || jsonStore.has(path) ? `https://signed.local/${path}` : null;
    },
    async removeFiles(paths: string[]): Promise<void> {
      for (const p of paths) {
        binaryStore.delete(p);
        jsonStore.delete(p);
      }
    },
    async downloadBinary(path: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
      const bytes = binaryStore.get(path);
      return bytes ? { bytes, contentType: 'image/png' } : null;
    },
  };
}

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('Auditoria Completa do Painel do Usuário — 10 Cenários Obrigatórios', () => {
  it('Cenário 1: Usuário adiciona R$ 100,00 em créditos; pagamento confirmado aparece e pendente não libera saldo', () => {
    const input: UserPanelAggregationInput = {
      userId: 'user-a',
      profile: {
        id: 'user-a',
        plan: 'essential',
        subscription_status: 'active',
        tokens_limit: 30 * TOKENS_PER_ALBUM_PHOTO, // 30 fotos (R$ 100,00 = 2x R$ 50 Pix de 15 fotos)
        tokens_used: 0,
        credits: 5,
      },
      payments: [
        {
          id: 'mp-1001',
          userId: 'user-a',
          createdAt: '2026-12-10T10:00:00.000Z',
          status: 'approved',
          amountBrl: 50,
          totalPaidBrl: 50,
          paymentMethod: 'pix',
          albumTitle: 'Álbum Natalino (15 fotos)',
          photoCount: 15,
        },
        {
          id: 'mp-1002',
          userId: 'user-a',
          createdAt: '2026-12-10T11:00:00.000Z',
          status: 'approved',
          amountBrl: 50,
          totalPaidBrl: 50,
          paymentMethod: 'pix',
          albumTitle: 'Álbum Produtos (15 fotos)',
          photoCount: 15,
        },
        {
          id: 'mp-pending-99',
          userId: 'user-a',
          createdAt: '2026-12-10T12:00:00.000Z',
          status: 'pending',
          amountBrl: 69,
          totalPaidBrl: 69,
          paymentMethod: 'pix',
          albumTitle: 'Pacote Pendente',
          photoCount: 20,
        },
      ],
      auditLogs: [],
      subscriptionEvents: [],
      albums: [],
      videos: [],
      agentRuns: [],
    };

    const wallet = buildUserWalletSummary(input);
    expect(wallet.totalPurchasedBrl).toBe(100);
    expect(wallet.pendingPurchasedBrl).toBe(69);
    expect(wallet.photosPurchased).toBe(30);
    expect(wallet.photosAvailable).toBe(30);
    expect(wallet.videoCreditsAvailable).toBe(5);
    const pendingTx = wallet.transactions.find((t) => t.referenceId === 'mp-pending-99');
    expect(pendingTx?.status).toBe('pending');
    expect(pendingTx?.creditsDelta).toBe(0);
  });

  it('Cenário 2: Usuário cria um álbum em andamento; sistema reserva créditos e acompanha progresso real', () => {
    const processingAlbum: UserAlbumRecord = {
      id: 'alb_in_progress',
      ownerUserId: 'user-a',
      title: 'Campanha Verão',
      productName: 'Perfume Solar',
      catalogAlbumId: 'album-natal-produtos',
      category: 'produto',
      format: 'feed-4-5',
      status: 'processing',
      imageCount: 6,
      expectedCount: 15,
      creditsUsed: 6,
      images: [],
      createdAt: '2026-12-12T14:00:00.000Z',
      updatedAt: '2026-12-12T14:02:00.000Z',
      expiresAt: '2027-01-11T14:00:00.000Z',
    };

    const wallet = buildUserWalletSummary({
      userId: 'user-a',
      profile: {
        id: 'user-a',
        tokens_limit: 30 * TOKENS_PER_ALBUM_PHOTO,
        tokens_used: 6 * TOKENS_PER_ALBUM_PHOTO,
        credits: 0,
      },
      payments: [],
      auditLogs: [],
      subscriptionEvents: [],
      albums: [processingAlbum],
      videos: [],
      agentRuns: [],
    });

    expect(getAlbumProgressPercent(processingAlbum)).toBe(40); // 6 / 15 = 40%
    expect(wallet.photosReserved).toBe(9); // 15 - 6 pending
    expect(wallet.photosAvailable).toBe(15); // 24 remaining - 9 reserved = 15 free
  });

  it('Cenário 3: Geração concluída confirma consumo e atualiza saldo disponível', () => {
    const completedAlbum: UserAlbumRecord = {
      id: 'alb_done_1',
      ownerUserId: 'user-a',
      title: 'Campanha Verão',
      productName: 'Perfume Solar',
      catalogAlbumId: 'album-natal-produtos',
      category: 'produto',
      format: 'feed-4-5',
      status: 'completed',
      imageCount: 15,
      expectedCount: 15,
      creditsUsed: 15,
      images: [],
      createdAt: '2026-12-12T14:00:00.000Z',
      updatedAt: '2026-12-12T14:05:00.000Z',
      expiresAt: '2027-01-11T14:00:00.000Z',
    };

    const wallet = buildUserWalletSummary({
      userId: 'user-a',
      profile: {
        id: 'user-a',
        tokens_limit: 30 * TOKENS_PER_ALBUM_PHOTO,
        tokens_used: 15 * TOKENS_PER_ALBUM_PHOTO,
        credits: 0,
      },
      payments: [],
      auditLogs: [],
      subscriptionEvents: [],
      albums: [completedAlbum],
      videos: [],
      agentRuns: [],
    });

    expect(getAlbumProgressPercent(completedAlbum)).toBe(100);
    expect(wallet.photosReserved).toBe(0);
    expect(wallet.photosConsumed).toBe(15);
    expect(wallet.photosAvailable).toBe(15);
  });

  it('Cenário 4: Falha de API devolve créditos automaticamente e registra estorno no extrato e notificações', () => {
    const input: UserPanelAggregationInput = {
      userId: 'user-a',
      profile: {
        id: 'user-a',
        tokens_limit: 15 * TOKENS_PER_ALBUM_PHOTO,
        tokens_used: 0,
        credits: 0,
      },
      payments: [],
      auditLogs: [
        {
          id: 'log-refund-1',
          user_id: 'user-a',
          action: 'studio_photo_refunded',
          details: {
            tokensReleased: TOKENS_PER_ALBUM_PHOTO,
            reason: 'API de geração temporariamente indisponível — crédito devolvido.',
          },
          created_at: '2026-12-13T10:00:00.000Z',
        },
      ],
      subscriptionEvents: [],
      albums: [
        {
          id: 'alb_fail_1',
          ownerUserId: 'user-a',
          title: 'Álbum Teste Falha',
          productName: 'Tênis Runner',
          catalogAlbumId: 'album-natal-produtos',
          category: 'produto',
          format: 'feed-4-5',
          status: 'failed',
          imageCount: 0,
          expectedCount: 15,
          creditsUsed: 0,
          images: [],
          createdAt: '2026-12-13T09:59:00.000Z',
          updatedAt: '2026-12-13T10:00:00.000Z',
          expiresAt: '2027-01-12T10:00:00.000Z',
        },
      ],
      videos: [],
      agentRuns: [],
    };

    const wallet = buildUserWalletSummary(input);
    expect(wallet.photosAvailable).toBe(15);
    expect(wallet.photosRefunded).toBe(1);
    expect(wallet.transactions.some((t) => t.type === 'refund' && t.creditsDelta === 1)).toBe(true);

    const notifs = mergeDerivedNotifications('user-a', wallet, input.albums, []);
    expect(notifs.some((n) => n.type === 'refund_issued')).toBe(true);
    expect(notifs.some((n) => n.type === 'generation_error')).toBe(true);
  });

  it('Cenário 5: Usuário sai do painel e retorna; álbum continua salvo com o mesmo progresso', async () => {
    const storage = createInMemoryStorage();
    const saved = await saveUserAlbumServer(
      'user-a',
      {
        albumId: 'alb_persist_1',
        title: 'Álbum Persistente',
        productName: 'Bolsa Couro',
        catalogAlbumId: 'album-natal-produtos',
        category: 'produto',
        format: 'feed-4-5',
        status: 'partial',
        expectedCount: 15,
        creditsUsed: 4,
        images: [
          {
            id: 'img-1',
            sceneId: 'scene-1',
            sceneTitle: 'Vitrine Luxo',
            sceneSrc: '/scene-1.jpg',
            seasonTag: 'Estúdio',
            category: 'produto',
            format: 'feed-4-5',
            watermarked: false,
            imageUrl: SAMPLE_PNG_DATA_URL,
          },
        ],
      },
      { storage },
    );

    // Simula saída e retorno (nova leitura direta do Storage)
    const listed = await listUserAlbumsServer('user-a', { storage });
    expect(listed.albums).toHaveLength(1);
    expect(listed.albums[0].id).toBe(saved.id);
    expect(listed.albums[0].status).toBe('partial');
    expect(listed.albums[0].imageCount).toBe(1);
    expect(listed.albums[0].expectedCount).toBe(15);
  });

  it('Cenário 6: Usuário cria vários álbuns (incluindo cópia); todos aparecem sem sobrescrever anteriores', async () => {
    const storage = createInMemoryStorage();
    const a1 = await saveUserAlbumServer(
      'user-a',
      {
        title: 'Álbum 1',
        productName: 'Relógio Ouro',
        catalogAlbumId: 'album-natal-produtos',
        category: 'produto',
        format: 'feed-4-5',
        status: 'completed',
        expectedCount: 15,
        creditsUsed: 15,
        images: [],
      },
      { storage, nowMs: 1_700_000_001_000 },
    );
    const a2 = await saveUserAlbumServer(
      'user-a',
      {
        title: 'Álbum 2',
        productName: 'Óculos Escuros',
        catalogAlbumId: 'album-natal-produtos',
        category: 'produto',
        format: 'stories',
        status: 'completed',
        expectedCount: 15,
        creditsUsed: 15,
        images: [],
      },
      { storage, nowMs: 1_700_000_002_000 },
    );
    const copy = await duplicateUserAlbumServer('user-a', a1.id, { storage, nowMs: 1_700_000_003_000 });

    const listed = await listUserAlbumsServer('user-a', { storage, nowMs: 1_700_000_004_000 });
    expect(listed.albums).toHaveLength(3);
    expect(new Set(listed.albums.map((a) => a.id)).size).toBe(3);
    expect(copy?.title).toContain('(Cópia)');
    expect(listed.albums.find((a) => a.id === a1.id)?.productName).toBe('Relógio Ouro');
    expect(listed.albums.find((a) => a.id === a2.id)?.productName).toBe('Óculos Escuros');

    // Rate limit allows consecutive 15-photo albums without self-throttling
    expect(AI_QUOTA_CONFIG.scene_swap.maxPerMinute).toBeGreaterThanOrEqual(45);
    const key = `test-consecutive-${Date.now()}`;
    for (let i = 0; i < 30; i++) {
      expect(checkSlidingRateLimit(key, AI_QUOTA_CONFIG.scene_swap.maxPerMinute).allowed).toBe(true);
    }
  });

  it('Cenário 7: Gráficos e KPIs correspondem exatamente às transações e atividades registradas', () => {
    const nowMs = Date.parse('2026-12-14T18:00:00.000Z');
    const input: UserPanelAggregationInput = {
      userId: 'user-a',
      profile: {
        id: 'user-a',
        tokens_limit: 30 * TOKENS_PER_ALBUM_PHOTO,
        tokens_used: 15 * TOKENS_PER_ALBUM_PHOTO,
        credits: 2,
      },
      payments: [
        {
          id: 'pay-real-1',
          userId: 'user-a',
          createdAt: '2026-12-12T10:00:00.000Z',
          status: 'approved',
          amountBrl: 100,
          totalPaidBrl: 100,
          photoCount: 30,
        },
      ],
      auditLogs: [
        {
          id: 'use-1',
          user_id: 'user-a',
          action: 'studio_photo_generated',
          details: { tokensUsed: 15 * TOKENS_PER_ALBUM_PHOTO, sceneTitle: 'Pacote completo' },
          created_at: '2026-12-13T15:00:00.000Z',
        },
      ],
      subscriptionEvents: [],
      albums: [
        {
          id: 'alb-chart-1',
          ownerUserId: 'user-a',
          title: 'Álbum Real',
          productName: 'Cafeteira',
          catalogAlbumId: 'album-natal-produtos',
          category: 'produto',
          format: 'feed-4-5',
          status: 'completed',
          imageCount: 15,
          expectedCount: 15,
          creditsUsed: 15,
          images: [],
          createdAt: '2026-12-13T15:00:00.000Z',
          updatedAt: '2026-12-13T15:05:00.000Z',
          expiresAt: '2027-01-12T15:00:00.000Z',
        },
      ],
      videos: [
        {
          id: 'vid-1',
          user_id: 'user-a',
          status: 'completed',
          credits_used: 2,
          prompt: 'Vídeo produto',
          created_at: '2026-12-13T16:00:00.000Z',
        },
      ],
      agentRuns: [],
    };

    const { kpis, charts } = buildUserDashboardAnalytics(input, '7d', nowMs);
    expect(kpis.currentCredits).toBe(15);
    expect(kpis.totalCreditsAcquired).toBe(30);
    expect(kpis.totalCreditsConsumed).toBe(15);
    expect(kpis.totalPurchasedBrl).toBe(100);
    expect(kpis.totalAlbumsCreated).toBe(1);
    expect(kpis.totalImagesGenerated).toBe(15);
    expect(kpis.generationsCompleted).toBe(2); // 1 album + 1 video
    expect(kpis.generationsFailed).toBe(0);

    expect(charts.purchasedVsConsumed.reduce((s, p) => s + p.purchased, 0)).toBe(30);
    expect(charts.purchasedVsConsumed.reduce((s, p) => s + p.consumed, 0)).toBe(15);
    expect(charts.albumsByPeriod).toEqual([{ date: '2026-12-13', label: '13/12', albums: 1, images: 15 }]);
    expect(charts.featureDistribution.find((f) => f.key === 'albums')?.count).toBe(1);
    expect(charts.featureDistribution.find((f) => f.key === 'videos')?.count).toBe(1);

    const feed = buildUserActivityFeed(input);
    expect(feed.length).toBeGreaterThanOrEqual(3);
  });

  it('Cenário 8: Isolamento entre usuários bloqueia acesso a álbuns, carteira e notificações de outra conta', async () => {
    const storage = createInMemoryStorage();
    const secretAlbum = await saveUserAlbumServer(
      'user-owner',
      {
        title: 'Álbum Privado',
        productName: 'Produto Confidencial',
        catalogAlbumId: 'album-natal-produtos',
        category: 'produto',
        format: 'feed-4-5',
        status: 'completed',
        expectedCount: 5,
        creditsUsed: 5,
        images: [],
      },
      { storage },
    );

    // Outro usuário não consegue acessar o álbum do owner
    const intruderRead = await getUserAlbumServer('user-intruder', secretAlbum.id, { storage });
    expect(intruderRead).toBeNull();

    // Carteira do intruso ignora pagamentos e álbuns do owner
    const intruderWallet = buildUserWalletSummary({
      userId: 'user-intruder',
      profile: { id: 'user-intruder', tokens_limit: 0, tokens_used: 0, credits: 0 },
      payments: [
        {
          id: 'pay-owner-only',
          userId: 'user-owner',
          createdAt: '2026-12-14T10:00:00.000Z',
          status: 'approved',
          amountBrl: 500,
          totalPaidBrl: 500,
          photoCount: 100,
        },
      ],
      auditLogs: [],
      subscriptionEvents: [],
      albums: [secretAlbum],
      videos: [],
      agentRuns: [],
    });
    expect(intruderWallet.totalPurchasedBrl).toBe(0);
    expect(intruderWallet.transactions).toHaveLength(0);

    // Notificações são isoladas por usuário e persistentes
    await pushUserNotificationServer(
      'user-owner',
      { type: 'payment_confirmed', title: 'Privado', message: 'R$ 500' },
      storage,
    );
    const intruderNotifs = await readUserNotificationsServer('user-intruder', storage);
    expect(intruderNotifs).toHaveLength(0);

    const ownerNotifs = await readUserNotificationsServer('user-owner', storage);
    expect(ownerNotifs).toHaveLength(1);
    const readRes = await markUserNotificationReadServer('user-owner', ownerNotifs[0].id, storage);
    expect(readRes.unreadCount).toBe(0);
  });

  it('Cenário 9: Tentativa sem créditos suficientes nunca gera saldo negativo e sinaliza bloqueio', () => {
    const wallet = buildUserWalletSummary({
      userId: 'user-empty',
      profile: {
        id: 'user-empty',
        tokens_limit: 2 * TOKENS_PER_ALBUM_PHOTO,
        tokens_used: 5 * TOKENS_PER_ALBUM_PHOTO, // mesmo se tokens_used exceder, nunca negativo
        credits: -3,
      },
      payments: [],
      auditLogs: [],
      subscriptionEvents: [],
      albums: [],
      videos: [],
      agentRuns: [],
    });

    expect(wallet.tokensRemaining).toBe(0);
    expect(wallet.photosAvailable).toBe(0);
    expect(wallet.videoCreditsAvailable).toBe(0);
  });

  it('Cenário 10: Notificação de pagamento duplicada não adiciona créditos nem valor em R$ duas vezes', () => {
    const wallet = buildUserWalletSummary({
      userId: 'user-a',
      profile: {
        id: 'user-a',
        tokens_limit: 15 * TOKENS_PER_ALBUM_PHOTO,
        tokens_used: 0,
        credits: 0,
      },
      payments: [
        {
          id: 'mp-dup-555',
          userId: 'user-a',
          createdAt: '2026-12-14T10:00:00.000Z',
          status: 'approved',
          amountBrl: 50,
          totalPaidBrl: 50,
          photoCount: 15,
        },
      ],
      auditLogs: [
        {
          id: 'audit-dup-1',
          user_id: 'user-a',
          action: 'mp_pack_credited',
          details: {
            paymentId: 'mp-dup-555',
            amountBrl: 50,
            tokens: 15 * TOKENS_PER_ALBUM_PHOTO,
          },
          created_at: '2026-12-14T10:00:01.000Z',
        },
        {
          id: 'audit-dup-2',
          user_id: 'user-a',
          action: 'mp_pack_credited',
          details: {
            paymentId: 'mp-dup-555',
            amountBrl: 50,
            tokens: 15 * TOKENS_PER_ALBUM_PHOTO,
          },
          created_at: '2026-12-14T10:00:02.000Z',
        },
      ],
      subscriptionEvents: [],
      albums: [],
      videos: [],
      agentRuns: [],
    });

    // Mesmo com múltiplas notificações/logs para mp-dup-555, totalPurchasedBrl e extrato contabilizam 1x
    expect(wallet.totalPurchasedBrl).toBe(50);
    expect(wallet.transactions.filter((t) => t.referenceId === 'mp-dup-555')).toHaveLength(1);
    expect(vi.isMockFunction(buildUserWalletSummary)).toBe(false);
  });
});
