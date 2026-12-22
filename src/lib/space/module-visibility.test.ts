import { describe, expect, it } from 'vitest';
import { MODULES, defaultModuleVisibility, moduleVisible, teamModuleVisible } from './module-visibility';
describe('workspace module visibility', () => {
  it('preserves all existing modules by default', () => {
    const flags = defaultModuleVisibility(true);
    expect(MODULES.every(({ id }) => moduleVisible(flags, id))).toBe(true);
  });
  it('hides an optional module, but preserves the core chat and history', () => {
    const flags = { ...defaultModuleVisibility(true), influencer: false, propostas: false };
    expect(moduleVisible(flags, 'influencer')).toBe(false);
    expect(moduleVisible(flags, 'propostas')).toBe(false);
    expect(moduleVisible(flags, 'home')).toBe(true);
    expect(moduleVisible(flags, 'history')).toBe(true);
    expect(moduleVisible(flags, 'account')).toBe(true);
    expect(moduleVisible(flags, 'reels')).toBe(true);
    expect(teamModuleVisible(flags, { id: 'squad-influencer-ia', mode: 'influencer' })).toBe(false);
  });
  it('filters both albums and the public ad team from chat', () => {
    const flags = { ...defaultModuleVisibility(true), studio: false, 'ad-video': false };
    expect(moduleVisible(flags, 'studio-pets')).toBe(false);
    expect(moduleVisible(flags, 'studio-natal')).toBe(false);
    expect(teamModuleVisible(flags, { id: 'custom-album', mode: 'studio' })).toBe(false);
    expect(teamModuleVisible(flags, { id: 'time-publicitario', mode: 'ad-team' })).toBe(false);
  });
});
