import { useEffect, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { CreationWorkspaceWindow, RestoreCreationWorkspace, CreationWorkspaceCommand } from '@/components/space/creation-workspace-window';

import { ImportedSiteGallery } from '@/components/templates/imported-site-gallery';

vi.mock('@/components/templates/imported-site-editor', () => ({
  ImportedSiteEditor: ({ template }: { template: { name: string } }) => {
    const [name, setName] = useState(template.name);
    return <input aria-label="Nome da marca no editor" value={name} onChange={event => setName(event.target.value)} />;
  },
}));

afterEach(cleanup);

describe('Creation workspace window', () => {
  it('expands, minimizes, restores the exact editor and closes without losing the conversation', () => {
    const mount = vi.fn();
    const unmount = vi.fn();
    function Editor() {
      const [name, setName] = useState('Sal & Âmbar');
      useEffect(() => { mount(); return unmount; }, []);
      return <input aria-label="Nome do site" value={name} onChange={event => setName(event.target.value)} />;
    }
    function Chat() {
      const [open, setOpen] = useState(false);
      const [minimized, setMinimized] = useState(false);
      return <>
        <p>Conversa original preservada</p>
        <button onClick={() => { setOpen(true); setMinimized(false); }}>Site</button>
        {open && <CreationWorkspaceWindow title="Site" site minimized={minimized} onMinimize={() => setMinimized(true)} onClose={() => setOpen(false)}>
          <Editor />
        </CreationWorkspaceWindow>}
        {open && minimized && <RestoreCreationWorkspace title="Site" onRestore={() => setMinimized(false)} onClose={() => setOpen(false)} />}
      </>;
    }
    render(<Chat />);
    fireEvent.click(screen.getByRole('button', { name: 'Site' }));
    const dialog = screen.getByRole('dialog', { name: 'Site' });
    expect(dialog.parentElement?.parentElement).toBe(document.body);
    expect(mount).toHaveBeenCalledTimes(1);
    const input = within(dialog).getByRole('textbox', { name: 'Nome do site' });
    fireEvent.change(input, { target: { value: 'Minha marca' } });
    expect(dialog).toHaveAttribute('data-maximized', 'true');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restaurar tamanho da janela' }));
    expect(dialog).toHaveAttribute('data-maximized', 'false');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Expandir para tela inteira' }));
    expect(dialog).toHaveAttribute('data-maximized', 'true');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Minimizar estúdio' }));
    expect(screen.queryByRole('dialog', { name: 'Site' })).not.toBeInTheDocument();
    expect(unmount).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Retomar Site' }));
    expect(screen.getByRole('textbox', { name: 'Nome do site' })).toBe(input);
    expect(input).toHaveValue('Minha marca');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Site' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar estúdio minimizado' }));
    expect(unmount).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Conversa original preservada')).toBeInTheDocument();
  });

  it('opens the actual site catalog in the window and preserves the selected model and editor on minimizing', async () => {
    function SiteWindow() {
      const [minimized, setMinimized] = useState(false);
      return <>
        <CreationWorkspaceWindow title="Site" site minimized={minimized} onMinimize={() => setMinimized(true)} onClose={() => {}}>
          <ImportedSiteGallery inChat />
        </CreationWorkspaceWindow>
        {minimized && <RestoreCreationWorkspace title="Site" onRestore={() => setMinimized(false)} onClose={() => {}} />}
      </>;
    }
    render(<SiteWindow />);
    const search = screen.getByRole('searchbox', { name: 'Buscar sites por nome ou segmento' });
    fireEvent.change(search, { target: { value: 'Sal & Âmbar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir site Sal & Âmbar' }));
    expect(screen.getByTitle('Site original Sal & Âmbar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Personalizar este site' }));
    const input = await screen.findByRole('textbox', { name: 'Nome da marca no editor' });
    fireEvent.change(input, { target: { value: 'Restaurante Mexicano' } });
    fireEvent.click(screen.getByRole('button', { name: 'Minimizar estúdio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Retomar Site' }));
    expect(screen.getByRole('textbox', { name: 'Nome da marca no editor' })).toBe(input);
    expect(input).toHaveValue('Restaurante Mexicano');
  });

  it('fills a suggested command without sending it or consuming credits',()=>{
    const send=vi.fn(), change=vi.fn();
    render(<CreationWorkspaceCommand value="" onChange={change} onSend={send} placeholder="Peça uma alteração" suggestions={[{label:'Mudar cor',text:'mudar cor para '}]}/>);
    fireEvent.click(screen.getByRole('button',{name:'Mudar cor'}));
    expect(change).toHaveBeenCalledWith('mudar cor para ');
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox')).toHaveFocus();
  });

  it('only submits an explicit command and blocks duplicated pending requests', () => {
    const send = vi.fn();
    const change = vi.fn();
    const { rerender } = render(<CreationWorkspaceCommand value="" onChange={change} onSend={send} placeholder="Peça uma alteração" />);
    const button = screen.getByRole('button', { name: 'Enviar comando ao estúdio' });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mude a cor para azul' } });
    expect(change).toHaveBeenCalledWith('Mude a cor para azul');
    expect(send).not.toHaveBeenCalled();
    rerender(<CreationWorkspaceCommand value="Mude a cor para azul" onChange={change} onSend={send} placeholder="Peça uma alteração" busy />);
    expect(button).toBeDisabled();
    rerender(<CreationWorkspaceCommand value="Mude a cor para azul" onChange={change} onSend={send} placeholder="Peça uma alteração" reply="Alteração aplicada." />);
    fireEvent.click(button);
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('Alteração aplicada.');
  });
});
