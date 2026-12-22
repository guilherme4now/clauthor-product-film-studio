import { describe, expect, it } from 'vitest';
import { EMPTY_SOCIAL_LINKS, normalizeSocialLink, normalizeSocialLinks } from '@/lib/site/social-links';
describe('public social links', () => {
  it('hides every network by default', () => expect(normalizeSocialLinks({})).toEqual(EMPTY_SOCIAL_LINKS));
  it('keeps only configured network values', () => expect(normalizeSocialLinks({ instagram: ' https://www.instagram.com/clauthor/ ' })).toEqual({ ...EMPTY_SOCIAL_LINKS, instagram: 'https://www.instagram.com/clauthor/' }));
  it('rejects generic roots and unsafe or wrong hosts', () => {
    for (const url of ['https://instagram.com/', 'http://instagram.com/clauthor', 'javascript:alert(1)', 'https://instagram.com.example.org/clauthor', 'https://instagram.com@evil.example/clauthor', 'https://user@instagram.com/clauthor']) {
      expect(() => normalizeSocialLink('instagram', url)).toThrow();
    }
  });
  it('allows clearing saved values', () => expect(normalizeSocialLink('facebook', '   ')).toBe(''));
  it('accepts official social channel URLs', () => expect(normalizeSocialLink('youtube', 'https://www.youtube.com/@clauthor')).toBe('https://www.youtube.com/@clauthor'));
});
