import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { getVisibleSolutions, prepareSolutionDraft, SolutionsCatalog } from '@/components/space/solutions-catalog';
import { chatModuleVisibility, defaultModuleVisibility } from '@/lib/space/module-visibility';
import { chatCreationSurface } from '@/components/space/chat-creation-controls';
import { workspaceNavActive } from '@/lib/space/workspace-navigation';
import { readFileSync } from 'node:fs';
afterEach(cleanup);

describe('outcome-first chat catalog', () => {
  const flags = chatModuleVisibility(defaultModuleVisibility(true));
  it('shows only live tools and strategy prompts', () => {
    expect(getVisibleSolutions(flags).map(item => item.id)).toEqual(['website', 'complete', 'logo', 'mockups', 'posts', 'influencer', 'lookup', 'commercial', 'marketing', 'research']);
    expect(getVisibleSolutions(defaultModuleVisibility(false)).map(item => item.id)).toEqual(['marketing', 'research']);
    expect(getVisibleSolutions({ ...flags, 'brand-launch': false }).map(item => item.id)).toEqual(['influencer', 'commercial', 'marketing', 'research']);
  });
  it('selects the existing tool or prepares a prompt only on explicit click', () => {
    const select = vi.fn();
    const close = vi.fn();
    render(<SolutionsCatalog open visibility={flags} onSelect={select} onOpenChange={close} />);
    const dialog = within(screen.getByRole('dialog', { name: 'Soluções' }));
    expect(select).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole('button', { name: /Site Crie/ }));
    expect(select).toHaveBeenLastCalledWith({ kind: 'tool', tool: 'website' });
    fireEvent.click(dialog.getByRole('button', { name: /Plano de marketing/ }));
    const action = select.mock.lastCall?.[0];
    expect(action.kind).toBe('prompt');
    expect(action.prompt).toContain('plano de marketing');
    fireEvent.click(dialog.getByRole('button', { name: 'Fechar soluções' }));
    expect(close).toHaveBeenCalledWith(false);
  });
  it('does not overwrite an existing draft or duplicate the same prompt', () => {
    expect(prepareSolutionDraft('', 'Plano')).toBe('Plano');
    expect(prepareSolutionDraft('Minha empresa', 'Plano')).toBe('Minha empresa\n\nPlano');
    expect(prepareSolutionDraft('Minha empresa\n\nPlano', 'Plano')).toBe('Minha empresa\n\nPlano');
  });
  it('keeps the same welcome or compact chat and supports legacy navigation', () => {
    expect(chatCreationSurface('solutions', false, 0)).toBe('welcome');
    expect(chatCreationSurface('solutions', false, 2)).toBe('compact');
    for (const view of ['solutions', 'agents', 'explore']) {
      expect(workspaceNavActive('/space?view=solutions', new URLSearchParams({ view }))).toBe(true);
    }
    const page = readFileSync('src/components/pages/space-page.tsx', 'utf8');
    const select = page.slice(page.indexOf('const selectSolution:'), page.indexOf('const creationSurface ='));
    expect(select).toContain('selectCreationTool(action.tool)');
    expect(select).not.toMatch(/resetChatHome|openTeam\(|routeFreeText\(|addConversationMessage/);
    expect(page).not.toContain('Outros times');
    expect(page).not.toContain('<ChatTeamSelector');
  });
});
