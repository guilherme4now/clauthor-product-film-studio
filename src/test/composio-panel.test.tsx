import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ComposioPanel } from '@/components/connectors/composio-panel';
const calls = vi.hoisted(() => ({list:vi.fn(),begin:vi.fn(),finish:vi.fn(),preview:vi.fn(),cancel:vi.fn(),disconnect:vi.fn()}));
vi.mock('@tanstack/react-start', () => ({useServerFn:(fn:unknown)=>fn}));
vi.mock('@/lib/plugins/composio.functions', () => ({listComposioFn:calls.list,beginComposioFn:calls.begin,finishComposioFn:calls.finish,previewComposioFn:calls.preview,cancelComposioFn:calls.cancel,disconnectComposioFn:calls.disconnect}));
beforeEach(() => {vi.resetAllMocks();window.history.replaceState({},'', '/space');});
afterEach(() => {cleanup();vi.restoreAllMocks();});
describe('Clauthor Apps · Composio panel', () => {
  it('shows honest unavailable states with no connect or read controls', async () => {
    calls.list.mockResolvedValue(['github','slack','notion'].map(app=>({app,status:'setup_required'})));
    render(<ComposioPanel/>);await screen.findByText('GitHub');
    expect(screen.getAllByText('Ativação pendente')).toHaveLength(3);
    expect(screen.queryByRole('button',{name:'Conectar'})).not.toBeInTheDocument();
    expect(calls.begin).not.toHaveBeenCalled();expect(calls.preview).not.toHaveBeenCalled();
  });
  it('displays read results only after the user explicitly clicks', async () => {
    calls.list.mockResolvedValue([{app:'github',status:'authorized'},{app:'slack',status:'setup_required'},{app:'notion',status:'setup_required'}]);
    calls.preview.mockResolvedValue({items:[{title:'alice/public'}],verifiedAt:'2027-01-02T12:00:00Z'});
    render(<ComposioPanel requestedApp="github"/>);
    const button=await screen.findByRole('button',{name:'Ver repositórios'});expect(calls.preview).not.toHaveBeenCalled();
    fireEvent.click(button);await screen.findByText('alice/public');expect(calls.preview).toHaveBeenCalledExactlyOnceWith({data:{app:'github'}});
    vi.spyOn(window,'confirm').mockReturnValue(true);calls.disconnect.mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole('button',{name:'Desconectar'}));await waitFor(()=>expect(calls.disconnect).toHaveBeenCalledExactlyOnceWith({data:{app:'github'}}));
  });
  it('redeems only the opaque callback, removes sensitive parameters and does not auto-read', async () => {
    window.history.replaceState({},'', '/space?mcp_composio=1&session_uri=opaque&connected_account_id=ca_untrusted');
    calls.finish.mockResolvedValue({app:'notion'});calls.list.mockResolvedValue([{app:'notion',status:'authorized'}]);
    render(<ComposioPanel/>);await screen.findByText('Notion autorizado. Faça uma consulta para confirmar o acesso.');
    expect(calls.finish).toHaveBeenCalledExactlyOnceWith({data:{sessionUri:'opaque'}});expect(window.location.search).toBe('');expect(calls.preview).not.toHaveBeenCalled();
  });
});
