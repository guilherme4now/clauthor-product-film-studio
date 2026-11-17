import { describe, expect, it } from 'vitest';
import { EMPTY_DRAFT, STUDIO_VIDEO_DURATIONS, buildGeneratedImages, formatBRL } from '@/lib/studio-campaign';

describe('Estúdio video upgrade', () => {
  it('offers videos of 10, 14 and 20 seconds', () => {
    expect(STUDIO_VIDEO_DURATIONS.map((d) => d.seconds)).toEqual([10, 14, 20]);
  });

  it('charges R$ 42,00 for every video length', () => {
    for (const d of STUDIO_VIDEO_DURATIONS) {
      expect(d.priceCents).toBe(4200);
      expect(formatBRL(d.priceCents).replace(/\s/g, ' ')).toBe('R$ 42,00');
    }
  });

  it('shows one simulated image for a single image and the chosen count for an album', () => {
    expect(buildGeneratedImages({ ...EMPTY_DRAFT, actionId: 'imagem', imageCount: 8 })).toHaveLength(1);
    expect(buildGeneratedImages({ ...EMPTY_DRAFT, actionId: 'album', imageCount: 8 })).toHaveLength(8);
  });
});
