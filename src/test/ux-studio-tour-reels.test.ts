import { describe, expect, it } from 'vitest';
import {
  STUDIO_OUTPUT_FORMATS,
  getProductPackScenes,
  getStudioFormatSpec,
} from '@/lib/studio/format-export';
import { buildAlbumScenePrompt } from '@/lib/studio/album-image';
import {
  INTERACTIVE_TOUR_STEPS,
  computeTourCardPosition,
} from '@/lib/space/tour-steps';
import {
  DUALITY_STYLE_PRESETS,
  DUALITY_TAG_PRESETS,
  defaultDesign,
} from '@/lib/reels/reels-types';

describe('Pacote de Natal & formatos de entrega', () => {
  it('suporta Reels (9:16), Stories (9:16), Feed (4:5) e Feed (1:1)', () => {
    expect(STUDIO_OUTPUT_FORMATS.map((f) => f.id)).toEqual([
      'reels',
      'stories',
      'feed-4-5',
      'feed-1-1',
    ]);
    expect(getStudioFormatSpec('reels')).toMatchObject({ width: 1080, height: 1920, ratioLabel: '9:16' });
    expect(getStudioFormatSpec('stories')).toMatchObject({ width: 1080, height: 1920, ratioLabel: '9:16' });
    expect(getStudioFormatSpec('feed-4-5')).toMatchObject({ width: 1080, height: 1350, ratioLabel: '4:5' });
    expect(getStudioFormatSpec('feed-1-1')).toMatchObject({ width: 1080, height: 1080, ratioLabel: '1:1' });
  });

  it('seleciona todos os cenários de produto para o disparo em lote do Pacote de Natal', () => {
    const pack = getProductPackScenes();
    expect(pack.length).toBeGreaterThanOrEqual(7);
    expect(pack.every((scene) => scene.categories.includes('Produtos'))).toBe(true);
  });

  it('injeta o formato escolhido no prompt da cena preservando o produto', () => {
    const prompt = buildAlbumScenePrompt({
      productImage: 'data:image/png;base64,abc',
      sceneIndex: 0,
      sceneCount: 7,
      outputFormat: 'stories',
    });
    expect(prompt).toContain('Stories (9:16) (9:16 · 1080x1920)');
    expect(prompt).toContain('Preservar 100% da geometria, proporção real, cores oficiais');
    expect(prompt).toContain('NEVER deform the product');
  });
});

describe('Tour guiado interativo (Conheça o Chat do ClauThor)', () => {
  it('cobre as 7 etapas essenciais dentro do Chat sem tirar o usuário da conversa', () => {
    expect(INTERACTIVE_TOUR_STEPS).toHaveLength(7);
    expect(INTERACTIVE_TOUR_STEPS.every((s) => s.targetView === 'home')).toBe(true);
    expect(INTERACTIVE_TOUR_STEPS.every((s) => s.selector.startsWith('[data-tour="'))).toBe(true);
    expect(INTERACTIVE_TOUR_STEPS.some((s) => s.id === 'team-selector')).toBe(true);
    expect(INTERACTIVE_TOUR_STEPS.some((s) => s.id === 'ad-team')).toBe(true);
    expect(INTERACTIVE_TOUR_STEPS.some((s) => s.id === 'library-btn')).toBe(true);
  });

  it('posiciona o cartão HUD sem sair da viewport', () => {
    const posRight = computeTourCardPosition(
      { top: 100, left: 20, width: 220, height: 500 },
      { width: 1440, height: 900 },
      { width: 380, height: 260 },
      'right',
    );
    expect(posRight.left).toBeGreaterThanOrEqual(240);
    expect(posRight.left + 380).toBeLessThanOrEqual(1440);

    const posFallback = computeTourCardPosition(
      { top: 20, left: 10, width: 340, height: 600 },
      { width: 375, height: 667 },
      { width: 343, height: 260 },
      'right',
    );
    expect(posFallback.left).toBeGreaterThanOrEqual(16);
    expect(posFallback.top).toBeGreaterThanOrEqual(16);
    expect(posFallback.top + 260).toBeLessThanOrEqual(667 - 16);
  });
});

describe('Reels Studio & Dualidade V2 presets', () => {
  it('fornece 4 estilos editoriais de Dualidade e presets de tags', () => {
    expect(DUALITY_STYLE_PRESETS.map((p) => p.id)).toEqual([
      'editorial',
      'glass',
      'minimal',
      'crimson',
    ]);
    expect(DUALITY_TAG_PRESETS.some((t) => t.top === 'ANTES' && t.bottom === 'DEPOIS')).toBe(true);
    expect(defaultDesign().dualityStyle).toBe('editorial');
    expect(defaultDesign().dualityGap).toBe(4);
  });
});
