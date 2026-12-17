import { describe, expect, it } from 'vitest';
import { initialAlbumSelection, visibleAlbumSelection } from '@/lib/studio/album-visible-selection';

describe('album scene selection', () => {
  it('does not submit scenes from a hidden category or duplicate IDs', () => {
    expect(visibleAlbumSelection(['produto', 'bebe-1', 'bebe-1', 'bebe-2'], ['bebe-1', 'bebe-2'])).toEqual(['bebe-1', 'bebe-2']);
  });
  it('preserves an explicitly cleared selection instead of automatically generating defaults', () => {
    expect(initialAlbumSelection({ savedIds: [], visibleIds: ['a', 'b'], defaultIds: ['a', 'b'], explicitlyCleared: true })).toEqual([]);
  });
  it('uses visible defaults when entering a different category', () => {
    expect(initialAlbumSelection({ savedIds: ['produto'], visibleIds: ['bebe'], defaultIds: ['bebe'], explicitlyCleared: false })).toEqual(['bebe']);
  });
  it('never returns more than fifteen scenes', () => {
    const ids = Array.from({ length: 20 }, (_, i) => String(i));
    expect(visibleAlbumSelection(ids, ids)).toHaveLength(15);
  });
});
