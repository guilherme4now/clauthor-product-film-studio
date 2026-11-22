import { describe, expect, it } from 'vitest';
import { EMPTY_BRIEF, briefProblem, normalizeAlbumConcept } from '@/lib/studio/album-concept';

const modelOutput = {
  conceptName: 'Natal que brilha',
  bigIdea: 'A pele pronta para as festas.',
  tone: 'acolhedor',
  visualDirection: 'luzes quentes',
  headline: 'Brilhe neste Natal',
  tagline: 'Cuidado que vira presente',
  callToAction: 'Garanta o seu',
  hashtags: ['natal', '#skincare'],
  pieces: [
    { title: 'Abertura', caption: 'Legenda 1' },
    { title: 'Detalhe', caption: 'Legenda 2' },
    { title: 'Presente', caption: 'Legenda 3' },
  ],
};

describe('Estúdio album concept', () => {
  it('needs objective, audience and product before generating', () => {
    expect(briefProblem(EMPTY_BRIEF)).not.toBeNull();
    expect(briefProblem({ objective: 'Vender kits de Natal', audience: '', product: 'Sérum' })).not.toBeNull();
    expect(briefProblem({ objective: 'Vender kits de Natal', audience: 'Mulheres 25-45', product: 'Sérum' })).toBeNull();
  });

  it('gives exactly one text per album image', () => {
    expect(normalizeAlbumConcept(modelOutput, 2)?.pieces).toHaveLength(2);
    expect(normalizeAlbumConcept(modelOutput, 6)?.pieces).toHaveLength(6);
  });

  it('formats every hashtag with #', () => {
    expect(normalizeAlbumConcept(modelOutput, 3)?.hashtags).toEqual(['#natal', '#skincare']);
  });

  it('rejects output without a concept name', () => {
    expect(normalizeAlbumConcept({ ...modelOutput, conceptName: '' }, 3)).toBeNull();
  });
});
