import { describe, expect, it } from 'vitest';
import { validateProductStep, emptyProductAnswers } from '@/lib/influencer-draft';
import { validateInfluencerPlanTiming } from '@/lib/influencer-quality-rules';
import { VIDEO_DURATIONS } from '@/lib/influencer-campaign';

describe('Influencer product fidelity', () => {
  it('requires a real product image before continuing', () => {
    const product = { ...emptyProductAnswers, name: 'Sérum', description: 'Hidratação diária', confirmed: true };
    expect(validateProductStep(product, false)).toContain('Envie uma foto real e nítida do produto para manter a embalagem fiel no vídeo.');
    expect(validateProductStep(product, true)).toEqual([]);
  });
});

describe('Influencer short-video quality rules', () => {
  it('offers eight seconds for product-image generation', () => {
    expect(VIDEO_DURATIONS).toEqual([8]);
  });

  it.each([
    [4, 1, 7],
    [6, 2, 11],
    [8, 2, 15],
  ])('limits %is videos to %i scenes and %i spoken words', (duration, maxScenes, maxWords) => {
    const scenes = Array.from({ length: maxScenes }, (_, index) => ({
      duracaoSegundos: duration / maxScenes,
      fala: index === 0 ? Array.from({ length: maxWords }, () => 'olá').join(' ') : '',
    }));
    expect(validateInfluencerPlanTiming({ roteiro: { cenas: scenes } }, duration)).toEqual([]);

    const tooLong = scenes.map((scene, index) => index === 0 ? { ...scene, fala: `${scene.fala} extra` } : scene);
    expect(validateInfluencerPlanTiming({ roteiro: { cenas: tooLong } }, duration)).toEqual([
      expect.stringContaining(`o máximo para ${duration}s é ${maxWords}`),
    ]);
  });

  it('rejects extra scenes and timing that does not match four seconds', () => {
    const plan = { roteiro: { cenas: [
      { duracaoSegundos: 2, fala: 'Hidratação leve' },
      { duracaoSegundos: 3, fala: '' },
    ] } };
    expect(validateInfluencerPlanTiming(plan, 4)).toEqual([
      'Use entre 1 e 1 cena(s) para 4 segundos.',
      'As cenas somam 5s; elas precisam somar exatamente 4s.',
    ]);
  });
});
