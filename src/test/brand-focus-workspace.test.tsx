import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AgentWorkspaceLayout } from '@/components/shared/agent-workspace-layout';

afterEach(cleanup);
const roster = [{ id: 'nina', name: 'Nina', role: 'Estratégia', activity: 'Planejamento' }];

describe('Brand focused workspace', () => {
  it('starts the signed-in chat with agents collapsed and allows reopening on desktop and mobile', () => {
    render(<AgentWorkspaceLayout state="idle" roster={roster} liveMode="popover" initiallyCollapseAgents><div>Chat</div></AgentWorkspaceLayout>);
    expect(screen.getByRole('button', { name: 'Expandir barra de agentes' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('complementary', { name: 'Especialistas do time' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir lista de agentes' }));
    expect(screen.getByRole('complementary', { name: 'Especialistas do time' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar lista do time' }));
    fireEvent.click(screen.getByRole('button', { name: 'Expandir barra de agentes' }));
    expect(screen.getByRole('complementary', { name: 'Especialistas do time' })).toBeInTheDocument();
  });

  it('gives Brand the full workspace but keeps agents available and remembers chat preferences independently', () => {
    const renderWorkspace = (focusMode: boolean) => <AgentWorkspaceLayout state="idle" roster={roster} liveMode="popover" focusMode={focusMode}><div>Estúdio</div></AgentWorkspaceLayout>;
    const { rerender } = render(renderWorkspace(false));
    const collapse = screen.getByRole('button', { name: 'Recolher barra de agentes' });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');
    rerender(renderWorkspace(true));
    const expand = screen.getByRole('button', { name: 'Expandir barra de agentes' });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('complementary', { name: 'Especialistas do time' })).not.toBeInTheDocument();
    expect(screen.getByText('Estúdio')).toBeInTheDocument();
    fireEvent.click(expand);
    expect(screen.getByRole('complementary', { name: 'Especialistas do time' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recolher barra de agentes' }));
    rerender(renderWorkspace(false));
    expect(screen.getByRole('button', { name: 'Recolher barra de agentes' })).toHaveAttribute('aria-expanded', 'true');
    rerender(renderWorkspace(true));
    expect(screen.getByRole('button', { name: 'Expandir barra de agentes' })).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir lista de agentes' }));
    expect(screen.getByRole('complementary', { name: 'Especialistas do time' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar lista do time' }));
    expect(screen.queryByRole('complementary', { name: 'Especialistas do time' })).not.toBeInTheDocument();
  });
});
