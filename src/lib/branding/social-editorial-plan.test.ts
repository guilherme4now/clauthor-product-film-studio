import { describe, expect, it } from 'vitest';
import { socialEditorialPlanSchema } from './social-editorial-plan';
const posts = Array.from({ length: 15 }, (_, i) => ({
  index: i + 1, title: 'Tema editorial ' + i, subtitle: 'Conheça os detalhes', artText: 'Um assunto novo ' + i,
  hook: 'Descubra os detalhes', caption: 'Uma legenda que explica o assunto com clareza.',
  cta: 'Saiba mais', shortVariation: 'Veja os detalhes', storyVariation: 'Confira no perfil',
  hashtags: ['#conteúdo'], imageSuggestion: 'Fotografia editorial e área de título com contraste e respiro.',
}));
describe('15-post editorial plan validation', () => {
  it('accepts exactly 15 valid diverse topics', () => expect(socialEditorialPlanSchema.safeParse({ posts }).success).toBe(true));
  it('rejects incomplete plans, repeated indices and headlines', () => {
    expect(socialEditorialPlanSchema.safeParse({ posts: posts.slice(1) }).success).toBe(false);
    expect(socialEditorialPlanSchema.safeParse({ posts: [...posts.slice(0, 14), { ...posts[14], index: 1 }] }).success).toBe(false);
    expect(socialEditorialPlanSchema.safeParse({ posts: [...posts.slice(0, 14), { ...posts[14], artText: posts[0].artText }] }).success).toBe(false);
  });
});
