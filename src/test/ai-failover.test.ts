import { describe, expect, it, beforeEach } from 'vitest';
import {
  isProviderInCooldown,
  markProviderExhausted,
  resetProviderCooldowns,
} from '@/lib/ai/ai-failover.server';
import { integrationRegistry } from '@/lib/integration-registry';

describe('Multi-Provider AI Failover Engine', () => {
  beforeEach(() => {
    resetProviderCooldowns();
  });

  it('coloca provedor esgotado (402/429) em cooldown imediato e libera após reset', () => {
    expect(isProviderInCooldown('lovable_image')).toBe(false);
    markProviderExhausted('lovable_image', 'payment_required');
    expect(isProviderInCooldown('lovable_image')).toBe(true);
    expect(isProviderInCooldown('google_gemini_image')).toBe(false);

    resetProviderCooldowns();
    expect(isProviderInCooldown('lovable_image')).toBe(false);
  });

  it('expõe todos os provedores de failover de IA no registro de integrações do Admin', () => {
    const aiIds = integrationRegistry.filter((i) => i.category === 'ai').map((i) => i.id);
    expect(aiIds).toEqual(
      expect.arrayContaining(['google_gemini', 'higgsfield_video', 'openai', 'openrouter', 'deepseek', 'groq']),
    );
  });
});
