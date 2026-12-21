import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { albumSceneDisplayTitle } from '@/lib/studio/album-presentation';
import { resolveAlbumFocusStep } from '@/lib/studio/album-focus-journey';

const empty = { hasPhoto: false, photoNeedsReview: false, generating: false, resultCount: 0, target: 'gallery' as const };

describe('album-first guided workspace', () => {
  it('opens the gallery before upload and advances only with actual progress', () => {
    expect(resolveAlbumFocusStep(empty)).toBe(0);
    expect(resolveAlbumFocusStep({ ...empty, target: 'upload' })).toBe(1);
    expect(resolveAlbumFocusStep({ ...empty, hasPhoto: true })).toBe(2);
    expect(resolveAlbumFocusStep({ ...empty, hasPhoto: true, generating: true })).toBe(2);
    expect(resolveAlbumFocusStep({ ...empty, hasPhoto: true, resultCount: 1 })).toBe(3);
  });
  it('handles restored results, validation failure and continued generation', () => {
    expect(resolveAlbumFocusStep({ ...empty, resultCount: 15 })).toBe(3);
    expect(resolveAlbumFocusStep({ ...empty, hasPhoto: true, photoNeedsReview: true })).toBe(1);
    expect(resolveAlbumFocusStep({ ...empty, resultCount: 1, generating: true })).toBe(2);
  });
  it('keeps the chat available but collapsed in studio and avoids a duplicated composer selection', () => {
    const source = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    expect(source).toContain("hidden={view === 'studio' && !studioHistoryOpen}");
    expect(source).toContain("view !== 'studio' && sharedSelection.selectedScenes.length > 0");
    expect(source).toContain("collapseAgentsOnEntry={view === 'studio'}");
    expect(source).toContain("if (view === 'studio') return;");
  });
  it('normalizes imported filenames for display without changing named references', () => {
    expect(albumSceneDisplayTitle('082 christmas pet fcd67cb9b8e7061598f4cfa9b1377054', 0)).toBe('Cenário 082');
    expect(albumSceneDisplayTitle('Rena na Neve · Estúdio Teal', 4)).toBe('Rena na Neve · Estúdio Teal');
    expect(albumSceneDisplayTitle('', 2)).toBe('Cenário 03');
  });
  it('protects gallery space, payment access and actual album navigation', () => {
    const css = readFileSync('src/styles/album-focus.css', 'utf8');
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const panel = readFileSync('src/components/studio/seasonal-studio-panel.tsx', 'utf8');
    expect(page).toContain('hidden={studioComposerCollapsed}');
    expect(page).toContain('view === \'studio\' || albumRestricted');
    expect(page).toContain('cl-mobile-app-dock');
    expect(css).toContain('flex-basis: calc((100% - 10px) / 2)');
    expect(css).toContain('position: static; box-shadow: none');
    expect(panel).toContain('showTopPaymentCta && (focusStep === 2 || focusStep === 3)');
    expect(panel).toContain('Imagem indisponível');
  });
  it('scopes the larger uncropped photos and sticky guide to the embedded workspace', () => {
    const css = readFileSync('src/styles/album-focus.css', 'utf8');
    expect(css).toContain('position: sticky; top: 0');
    expect(css).toContain('.is-album-focus .seas-showcase-img-wrap img { object-fit:contain; }');
    expect(css).toContain('grid-template-columns: repeat(4,minmax(0,1fr))');
    expect(css).toContain('max-height:49dvh');
  });
});
