import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ChatCreationDock, WorkspaceCreditsMenu } from '@/components/space/chat-creation-controls';
afterEach(cleanup);

describe('Chat creation shortcuts', () => {
  it('exposes the complete-brand workflow and individual tools in order and invokes only the selected navigation', () => {
    const select = vi.fn();
    render(<ChatCreationDock brand influencer albums={false} onSelect={select} />);
    const group = within(screen.getByRole('group', { name: 'Ferramentas de criação' }));
    expect(group.getAllByRole('button').map(button => button.textContent)).toEqual(['Marca completa', 'Logo', 'Mockups', 'Site', '15 postagens', 'Influencer IA']);
    fireEvent.click(group.getByRole('button', { name: 'Marca completa' }));
    expect(select).toHaveBeenCalledExactlyOnceWith('complete');
    fireEvent.click(group.getByRole('button', { name: 'Mockups' }));
    expect(select).toHaveBeenLastCalledWith('mockups');
    fireEvent.click(group.getByRole('button', { name: 'Site' }));
    expect(select).toHaveBeenLastCalledWith('website');
  });

  it('respects module visibility and prevents navigation while routing', () => {
    const select = vi.fn();
    const { rerender } = render(<ChatCreationDock brand={false} influencer albums={false} disabled onSelect={select} />);
    expect(screen.queryByRole('button', { name: 'Logo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marca completa' })).not.toBeInTheDocument();
    const influencer = screen.getByRole('button', { name: 'Influencer IA' });
    expect(influencer).toBeDisabled();
    fireEvent.click(influencer);
    expect(select).not.toHaveBeenCalled();
    rerender(<ChatCreationDock brand={false} influencer={false} albums={false} onSelect={select} />);
    expect(screen.queryByRole('group', { name: 'Ferramentas de criação' })).not.toBeInTheDocument();
  });

  it('consolidates all consumption in one control without navigating until explicitly requested', async () => {
    const openAccount = vi.fn();
    render(<WorkspaceCreditsMenu photos={1112} videos={1016} tokensUsed={16300000} tokensLimit={72000000} tokenPercent={23} isTest onOpenAccount={openAccount} />);
    const trigger = screen.getByRole('button', { name: 'Créditos e consumo' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    const content = await screen.findByRole('dialog', { name: 'Créditos e consumo' });
    expect(content).toHaveTextContent('1.112');
    expect(content).toHaveTextContent('1.016');
    expect(content).toHaveTextContent('Modo teste');
    expect(within(content).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '23');
    expect(openAccount).not.toHaveBeenCalled();
    fireEvent.click(within(content).getByRole('button', { name: 'Ver saldo e histórico' }));
    expect(openAccount).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});
