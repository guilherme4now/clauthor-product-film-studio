import { describe, expect, it } from 'vitest';
import { customerImageMessage } from '@/lib/ai/customer-image-message';
import { resolveImageProviderOrder } from '@/lib/ai/ai-failover.server';

describe('album image generation presentation and provider routing', () => {
  it('does not show provider names or model IDs to customers', () => {
    expect(customerImageMessage('Nano Banana (Google AI Studio): falha em google/gemini-3-pro-image')).toBe('geração de imagens: falha em geração de imagens');
    expect(customerImageMessage('Sua foto continua salva.')).toBe('Sua foto continua salva.');
  });
  it('keeps album generation on Gemini even without a direct API key', () => {
    expect(resolveImageProviderOrder({googleGeminiKey: null, googleGeminiPriority: 'backup'}, true)).toEqual(['lovable', 'openrouter']);
    expect(resolveImageProviderOrder({googleGeminiKey: 'test', googleGeminiPriority: 'primary'}, true)).toEqual(['google_gemini_direct', 'lovable', 'openrouter']);
    expect(resolveImageProviderOrder({googleGeminiKey: null, googleGeminiPriority: 'backup'})).toContain('openai');
  });
});
