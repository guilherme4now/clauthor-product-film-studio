import { describe, expect, it } from 'vitest';
import { brandEntryCategory, brandEntryNeedsNaming, parseBrandEntryTool } from './entry-intent';
describe('independent Brand entry', () => {
  it('routes each valid entry to its own studio', () => {
    expect(brandEntryCategory(parseBrandEntryTool('posts'))).toBe('artes');
    expect(brandEntryCategory(parseBrandEntryTool('website'))).toBe('website');
    expect(brandEntryCategory(parseBrandEntryTool('influencer'))).toBe('influencer');
    expect(brandEntryCategory(parseBrandEntryTool('logo'))).toBe('marca');
    expect(parseBrandEntryTool('unknown')).toBe('complete');
  });
  it('only checks naming for the complete brand', () => {
    expect(brandEntryNeedsNaming('complete')).toBe(true);
    for (const tool of ['posts', 'website', 'influencer', 'logo'] as const) expect(brandEntryNeedsNaming(tool)).toBe(false);
  });
});
