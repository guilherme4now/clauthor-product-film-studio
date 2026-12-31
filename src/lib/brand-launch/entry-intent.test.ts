import { describe, expect, it } from 'vitest';
import { brandEntryHref, brandEntryCategory, brandEntryNeedsNaming, parseBrandEntryTool } from './entry-intent';
describe('independent Brand entry', () => {
  it('routes each valid entry to its own studio', () => {
    expect(brandEntryCategory(parseBrandEntryTool('posts'))).toBe('artes');
    expect(brandEntryCategory(parseBrandEntryTool('website'))).toBe('website');
    expect(brandEntryCategory(parseBrandEntryTool('influencer'))).toBe('influencer');
    expect(brandEntryCategory(parseBrandEntryTool('commercial'))).toBe('commercial');
    expect(brandEntryCategory(parseBrandEntryTool('logo'))).toBe('marca');
    expect(parseBrandEntryTool('unknown')).toBe('complete');
  });
  it('builds direct chat entry URLs without album, mockup or naming fallbacks', () => {
    for (const tool of ['complete', 'posts', 'website', 'influencer', 'logo','commercial'] as const) {
      const route = new URL(brandEntryHref(tool), 'https://example.com');
      expect(route.pathname).toBe('/space');
      expect(route.searchParams.get('view')).toBe('brand-launch');
      expect(route.searchParams.has('album')).toBe(false);
      expect(parseBrandEntryTool(route.searchParams.get('tool'))).toBe(tool);
    }
  });
  it('only checks naming for the complete brand', () => {
    expect(brandEntryNeedsNaming('complete')).toBe(true);
    for (const tool of ['posts', 'website', 'influencer', 'logo','commercial'] as const) expect(brandEntryNeedsNaming(tool)).toBe(false);
  });
});
