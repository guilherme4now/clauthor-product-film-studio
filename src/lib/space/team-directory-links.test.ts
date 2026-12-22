import { describe, expect, it } from 'vitest';
import { teamDirectoryHref } from './team-directory-links';
describe('team directory links', () => {
  it('opens the live directory', () => expect(teamDirectoryHref()).toBe('/space?view=agents'));
  it('deep-links to the exact team', () => expect(teamDirectoryHref('squad-custom-123')).toBe('/space?view=agents&team=squad-custom-123'));
  it('encodes agent IDs without injecting another query', () => {
    const url = new URL(teamDirectoryHref(null, 'agent&view=account'), 'https://clauthor.com');
    expect(url.searchParams.get('view')).toBe('agents');
    expect(url.searchParams.get('agent')).toBe('agent&view=account');
    expect(url.searchParams.has('team')).toBe(false);
  });
});
