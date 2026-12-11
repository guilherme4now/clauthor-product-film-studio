import { describe, expect, it } from 'vitest';
import { adaptScenePromptForSubjectFirst } from '@/lib/studio/scene-direction';
describe('Identidade do cliente no álbum', () => {
  it('não troca a fonte do cabelo e sorriso por uma pessoa do cenário', () => {
    const prompt = adaptScenePromptForSubjectFirst('Image 1 (the real customer) with flowing hair and bright smile in Image 2.');
    expect(prompt).toContain('exact real hair from Image 1 (the real customer)');
    expect(prompt).toContain('natural expression/smile from Image 1 (the real customer)');
    expect(prompt).not.toContain('hair from Image 2');
  });
  it('inverte referências antigas antes de acrescentar a direção de identidade', () => {
    const prompt = adaptScenePromptForSubjectFirst('Image 1 is the studio, Image 2 is the person with flowing hair.');
    expect(prompt).toContain('Image 2 (the scene template) is the studio');
    expect(prompt).toContain('Image 1 (the real customer) is the person');
    expect(prompt).toContain('exact real hair from Image 1 (the real customer)');
  });
});