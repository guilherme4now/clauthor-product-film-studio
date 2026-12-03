import { describe, expect, it, beforeEach } from 'vitest';
import {
  computeBackoffDelayMs,
  isProviderInCooldown,
  markProviderExhausted,
  resetProviderCooldowns,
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
    clearRateLimitWindows();
  });

  it('coloca provedor esgotado (402/429) em cooldown imediato e libera após reset', () => {
    expect(isProviderInCooldown('lovable_image')).toBe(false);
    markProviderExhausted('lovable_image', 'payment_required');
    expect(isProviderInCooldown('lovable_image')).toBe(true);
    expect(isProviderInCooldown('google_gemini_image')).toBe(false);

    resetProviderCooldowns();
    expect(isProviderInCooldown('lovable_image')).toBe(false);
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

  it('expõe todos os provedores de failover de IA no registro de integrações do Admin', () => {
    const aiIds = integrationRegistry.filter((i) => i.category === 'ai').map((i) => i.id);
    expect(aiIds).toEqual(
      expect.arrayContaining(['google_gemini', 'higgsfield_video', 'openai', 'openrouter', 'deepseek', 'groq']),
    );
  });

  it('mantém planos globais, Tokens vs Créditos de Vídeo e prompt de animação de foto do álbum alinhados', async () => {
    const {
      ALBUM_VIDEO_CREDITS_COST,
      CURRENCY_GUIDE,
      GLOBAL_PLANS,
      INFLUENCER_VIDEO_CREDITS_COST,
      TOKENS_PER_ALBUM_PHOTO,
    } = await import('@/lib/billing/pricing-catalog');
    const { AI_QUOTA_CONFIG } = await import('@/lib/ai/usage-guard.server');
    const { buildAlbumVideoPrompt, ALBUM_MOTION_PRESETS } = await import('@/lib/studio/album-video.functions');

    expect(TOKENS_PER_ALBUM_PHOTO).toBe(50_000);
    expect(AI_QUOTA_CONFIG.scene_swap.reserveTokens).toBe(TOKENS_PER_ALBUM_PHOTO);
    expect(ALBUM_VIDEO_CREDITS_COST).toBe(2);
    expect(INFLUENCER_VIDEO_CREDITS_COST).toBe(3);

    expect(GLOBAL_PLANS.map((p) => p.monthlyPriceBrl)).toEqual([97, 197, 497]);
    expect(GLOBAL_PLANS.every((p) => p.creditsIncluded >= ALBUM_VIDEO_CREDITS_COST)).toBe(true);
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
