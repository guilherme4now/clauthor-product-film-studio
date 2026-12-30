import { describe, expect, it } from 'vitest';
import { chatModuleVisibility, defaultModuleVisibility } from './module-visibility';
import { visibleCreationItems, workspaceNavActive } from './workspace-navigation';

describe('workspace navigation', () => {
  it('distinguishes conversations from saved projects', () => {
    const search = new URLSearchParams('view=history&tab=creatives');
    expect(workspaceNavActive('/space?view=history&tab=creatives', search)).toBe(true);
    expect(workspaceNavActive('/space?view=history', search)).toBe(false);
    expect(workspaceNavActive('/space?view=history', new URLSearchParams('view=history'))).toBe(true);
  });
  it('never activates saved albums on another activity tab', () => {
    expect(workspaceNavActive('/space?view=activity&tab=albums', new URLSearchParams('view=activity&tab=albums'))).toBe(true);
    expect(workspaceNavActive('/space?view=activity&tab=albums', new URLSearchParams('view=activity&tab=wallet'))).toBe(false);
    expect(workspaceNavActive('/space?view=activity&tab=albums', new URLSearchParams('view=history&tab=albums'))).toBe(false);
  });
  it('does not expose creation modules hidden by admin', () => {
    const flags = defaultModuleVisibility(false);
    expect(visibleCreationItems(flags)).toEqual([]);
    flags.studio = true;
    expect(visibleCreationItems(flags).map(i => i.view)).toEqual(['studio']);
    flags.influencer = true;
    expect(visibleCreationItems(flags).map(i => i.view)).toEqual(['studio', 'influencer']);
  });
  it('offers one-click standalone tools and hides albums in the chat menu', () => {
    const items = visibleCreationItems(chatModuleVisibility(defaultModuleVisibility(true)));
    expect(items.map(({ label, href }) => [label, href])).toEqual([
      ['Marca completa', '/space?view=brand-launch&tool=complete'],
      ['15 postagens', '/space?view=brand-launch&tool=posts'],
      ['Site profissional', '/space?view=site-studio'],
      ['Logo', '/space?view=brand-launch&tool=logo'],
      ['Mockups', '/space?view=brand-launch&tool=mockups'],
      ['Influencer IA', '/space?view=influencer'],
      ['Vídeo publicitário', '/space?view=ad-video&tool=commercial'],
    ]);
    expect(new Set(items.map(item => item.href)).size).toBe(items.length);
  });
  it('gates every Brand shortcut on the same administrator flag, and influencer independently', () => {
    const flags = defaultModuleVisibility(false);
    flags.influencer = true;
    expect(visibleCreationItems(chatModuleVisibility(flags)).map(i => i.label)).toEqual(['Influencer IA']);
    flags['brand-launch'] = true;
    flags.influencer = false;
    expect(visibleCreationItems(chatModuleVisibility(flags)).map(i => i.label)).toEqual(['Marca completa', '15 postagens', 'Site profissional', 'Logo', 'Mockups']);
  });
  it('recognizes the default chat route', () => {
    expect(workspaceNavActive('/space?view=home', new URLSearchParams())).toBe(true);
    expect(workspaceNavActive('/space?view=home', new URLSearchParams('view=site-studio'))).toBe(true);
  });
});
