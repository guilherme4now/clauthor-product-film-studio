import { describe, expect, it } from 'vitest';
import { verifyAlbumImage } from '@/lib/studio/album-image-quality.server';
import { adaptScenePromptForSubjectFirst } from '@/lib/studio/scene-direction';

const customer = 'data:image/jpeg;base64,AAAA';
const template = 'data:image/jpeg;base64,BBBB';
const output = 'data:image/png;base64,CCCC';
const input = { customer, template, output, category: 'pet' };

describe('album output copy guard', () => {
  it('rejects copied template even if MIME and whitespace differ', () => {
    expect(verifyAlbumImage({ ...input, output: 'data:image/png;base64,BB BB' })).toBe('copy');
    expect(verifyAlbumImage({ ...input, output: customer })).toBe('copy');
  });
  it.each(['pet', 'produto', 'mulher', 'homem', 'familia', 'bebe'])('allows distinct image payloads for %s', category => {
    expect(verifyAlbumImage({ ...input, category })).toBe('pass');
  });
  it('rejects missing output', () => {
    expect(verifyAlbumImage({ ...input, output: '' })).toBe('unavailable');
  });
  it('preserves hairlessness instead of injecting portrait instructions into pet prompts', () => {
    const prompt = adaptScenePromptForSubjectFirst('Replace the pet in Image 1 with the pet from Image 2.', 'pet');
    expect(prompt).toContain('pet in Image 2 (the scene template)');
    expect(prompt).toContain('pet from Image 1 (the real customer)');
    expect(prompt).toContain('hairlessness');
    expect(prompt).not.toContain('template person');
  });
});
