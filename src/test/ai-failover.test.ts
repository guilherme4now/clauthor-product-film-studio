import { describe, expect, it, beforeEach } from 'vitest';
import {
  DEFAULT_GEMINI_IMAGE_MODELS,
  DEFAULT_GEMINI_TEXT_MODELS,
  computeBackoffDelayMs,
  invalidateBackupAICredentialsCache,
  isProviderInCooldown,
  markProviderExhausted,
  resetProviderCooldowns,
  resolveChatProviderOrder,
  resolveImageProviderOrder,
} from '@/lib/ai/ai-failover.server';
import {
  AI_QUOTA_CONFIG,
  checkSlidingRateLimit,
  clearRateLimitWindows,
} from '@/lib/ai/usage-guard.server';
import { nextAdaptivePollDelayMs } from '@/lib/utils/adaptive-poll';
import { integrationRegistry } from '@/lib/integration-registry';

describe('Multi-Provider AI Failover & 1000-User Scale Shields', () => {
  beforeEach(() => {
    resetProviderCooldowns();
    invalidateBackupAICredentialsCache();
    clearRateLimitWindows();
  });

  it('coloca provedor esgotado (402/429/gateway_error) em cooldown imediato e libera após reset', () => {
    expect(isProviderInCooldown('lovable_image')).toBe(false);
    markProviderExhausted('lovable_image', 'payment_required');
    expect(isProviderInCooldown('lovable_image')).toBe(true);
    expect(isProviderInCooldown('google_gemini_image')).toBe(false);

    markProviderExhausted('lovable_chat', 'gateway_error');
    expect(isProviderInCooldown('lovable_chat')).toBe(true);

    resetProviderCooldowns();
    expect(isProviderInCooldown('lovable_image')).toBe(false);
    expect(isProviderInCooldown('lovable_chat')).toBe(false);
  });

  it('prioriza Google AI Studio como motor #1 para fotos e chat quando configurado em modo primary', () => {
    const imgPrimary = resolveImageProviderOrder({
      googleGeminiKey: 'AIzaTestKey123',
      googleGeminiPriority: 'primary',
    });
    expect(imgPrimary[0]).toBe('google_gemini_direct');
    expect(imgPrimary[1]).toBe('lovable');

    const chatPrimary = resolveChatProviderOrder({
      googleGeminiKey: 'AIzaTestKey123',
      googleGeminiPriority: 'primary',
    });
    expect(chatPrimary[0]).toBe('google_gemini_direct');
    expect(chatPrimary[1]).toBe('groq');
    expect(chatPrimary[chatPrimary.length - 1]).toBe('lovable');

    // Without key or in backup mode, Lovable stays first
    const imgBackup = resolveImageProviderOrder({
      googleGeminiKey: 'AIzaTestKey123',
      googleGeminiPriority: 'backup',
    });
    expect(imgBackup[0]).toBe('lovable');
    expect(imgBackup[1]).toBe('google_gemini_direct');

    const imgNoKey = resolveImageProviderOrder({
      googleGeminiKey: null,
      googleGeminiPriority: 'primary',
    });
    expect(imgNoKey[0]).toBe('lovable');

    expect(DEFAULT_GEMINI_IMAGE_MODELS[0]).toBe('gemini-3-pro-image');
    expect(DEFAULT_GEMINI_IMAGE_MODELS).toContain('gemini-2.5-flash-image');
    expect(DEFAULT_GEMINI_TEXT_MODELS).toContain('gemini-2.5-flash');
    expect(DEFAULT_GEMINI_TEXT_MODELS).toContain('gemini-2.5-flash-lite');
  });

  it('calcula backoff exponencial com jitter limitado para picos de 429', () => {
    const d0 = computeBackoffDelayMs(0, 1000);
    const d1 = computeBackoffDelayMs(1, 1000);
    const d5 = computeBackoffDelayMs(5, 1000);
    expect(d0).toBeGreaterThanOrEqual(1150);
    expect(d0).toBeLessThanOrEqual(1400);
    expect(d1).toBeGreaterThan(d0);
    expect(d5).toBeLessThanOrEqual(4500 * 1.4);
  });

  it('bloqueia rajadas por usuário na janela deslizante de 60s e libera após expirar', () => {
    const t0 = 1_700_000_000_000;
    expect(checkSlidingRateLimit('u1:image', 2, t0)).toEqual({ allowed: true });
    expect(checkSlidingRateLimit('u1:image', 2, t0 + 1000)).toEqual({ allowed: true });
    const blocked = checkSlidingRateLimit('u1:image', 2, t0 + 2000);
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) expect(blocked.retryAfterSec).toBeGreaterThan(0);

    // After 61 seconds the window opens again
    expect(checkSlidingRateLimit('u1:image', 2, t0 + 61_000)).toEqual({ allowed: true });
    expect(AI_QUOTA_CONFIG.scene_swap.reserveTokens).toBeGreaterThan(0);
  });

  it('aplica polling adaptativo progressivo (1.5s -> 3s -> 5s) para aliviar o Supabase', () => {
    expect(nextAdaptivePollDelayMs(0)).toBe(1500);
    expect(nextAdaptivePollDelayMs(3)).toBe(1500);
    expect(nextAdaptivePollDelayMs(4)).toBe(3000);
    expect(nextAdaptivePollDelayMs(11)).toBe(3000);
    expect(nextAdaptivePollDelayMs(12)).toBe(5000);
  });

  it('expõe todos os provedores de failover de IA e seletores do Google AI Studio no registro do Admin', () => {
    const aiIds = integrationRegistry.filter((i) => i.category === 'ai').map((i) => i.id);
    expect(aiIds).toEqual(
      expect.arrayContaining(['google_gemini', 'higgsfield_video', 'openai', 'openrouter', 'deepseek', 'groq']),
    );
    const googleDef = integrationRegistry.find((i) => i.id === 'google_gemini');
    expect(googleDef?.fields.map((f) => f.key)).toEqual(
      expect.arrayContaining(['api_key', 'routing_mode', 'image_model', 'text_model']),
    );
  });

  it('mantém planos globais, Tokens vs Créditos de Vídeo e prompt de animação de foto do álbum alinhados', async () => {
    const {
      ALBUM_VIDEO_CREDITS_COST,
      CURRENCY_GUIDE,
      GLOBAL_PLANS,
      INFLUENCER_VIDEO_CREDITS_COST,
      SINGLE_ALBUM_OFFER,
      TOKENS_PER_ALBUM_PHOTO,
    } = await import('@/lib/billing/pricing-catalog');
    const { AI_QUOTA_CONFIG } = await import('@/lib/ai/usage-guard.server');
    const { buildAlbumVideoPrompt, ALBUM_MOTION_PRESETS } = await import('@/lib/studio/album-video.functions');

    expect(TOKENS_PER_ALBUM_PHOTO).toBe(50_000);
    expect(AI_QUOTA_CONFIG.scene_swap.reserveTokens).toBe(TOKENS_PER_ALBUM_PHOTO);
    expect(ALBUM_VIDEO_CREDITS_COST).toBe(2);
    expect(INFLUENCER_VIDEO_CREDITS_COST).toBe(3);

    expect(GLOBAL_PLANS.map((p) => p.monthlyPriceBrl)).toEqual([117, 247, 597]);
    expect(GLOBAL_PLANS.map((p) => p.approxPhotos)).toEqual([40, 95, 260]);
    expect(GLOBAL_PLANS.every((p) => p.creditsIncluded >= ALBUM_VIDEO_CREDITS_COST)).toBe(true);
    // Every subscription plan must have lower cost per photo than single-album avulso and decrease across tiers
    const singlePerPhoto = SINGLE_ALBUM_OFFER.priceBrl / SINGLE_ALBUM_OFFER.postsCount;
    const planPerPhoto = GLOBAL_PLANS.map((p) => p.monthlyPriceBrl / p.approxPhotos);
    expect(planPerPhoto[0]).toBeLessThan(singlePerPhoto);
    expect(planPerPhoto[1]).toBeLessThan(planPerPhoto[0]);
    expect(planPerPhoto[2]).toBeLessThan(planPerPhoto[1]);
    expect(GLOBAL_PLANS.every((p) => p.tokensLimit === p.approxPhotos * TOKENS_PER_ALBUM_PHOTO)).toBe(true);
    expect(CURRENCY_GUIDE['pt-BR'].tokensTitle).toContain('Tokens');
    expect(CURRENCY_GUIDE['pt-BR'].creditsTitle).toContain('Créditos de Vídeo');
    expect(CURRENCY_GUIDE.en.creditsTitle).toContain('Video Credits');
    expect(CURRENCY_GUIDE.es.creditsTitle).toContain('Créditos de Video');

    expect(ALBUM_MOTION_PRESETS).toHaveLength(4);
    const prompt = buildAlbumVideoPrompt({
      sceneTitle: 'Bola de Cristal na Mão do Papai Noel',
      subjectCategory: 'produto',
      motionStyle: 'magic-christmas',
    });
    expect(prompt).toContain('Bola de Cristal na Mão do Papai Noel');
    expect(prompt).toContain('Preserve 100% of the exact physical product');
    expect(prompt).toContain('PURE CLEAN FRAME');
  });
});
