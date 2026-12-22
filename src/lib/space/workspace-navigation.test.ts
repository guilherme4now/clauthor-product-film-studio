import { describe, expect, it } from 'vitest';
import { defaultModuleVisibility } from './module-visibility';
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
  it('recognizes the default chat route', () => {
    expect(workspaceNavActive('/space?view=home', new URLSearchParams())).toBe(true);
  });
});
