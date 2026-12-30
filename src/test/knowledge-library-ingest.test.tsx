import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KnowledgeLibraryPanel } from '@/components/space/knowledge-library-panel';
import { DEFAULT_KNOWLEDGE_CATEGORIES } from '@/lib/knowledge/types';
const mocks = vi.hoisted(() => ({ workspace: vi.fn(), ingest: vi.fn(), unused: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/brand-launch/brand-launch.functions', () => ({ listBrandProjectsFn: async () => ({ items: [] }) }));
vi.mock('@/lib/knowledge/knowledge.functions', () => ({
  getKnowledgeWorkspace: mocks.workspace, ingestKnowledgeDocument: mocks.ingest,
  addCustomKnowledgeCategory: mocks.unused, deleteKnowledgeBrand: mocks.unused, deleteKnowledgeDocument: mocks.unused,
  deleteKnowledgeProduct: mocks.unused, queryKnowledgeBase: mocks.unused, saveKnowledgeBrand: mocks.unused,
  saveKnowledgeProduct: mocks.unused, updateKnowledgeDocument: mocks.unused,
}));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
async function open() {
  mocks.workspace.mockResolvedValue({ categories: DEFAULT_KNOWLEDGE_CATEGORIES, documents: [], products: [], brands: [], history: [], mostUsed: [], signedUrls: {} });
  render(<KnowledgeLibraryPanel/>);
  fireEvent.click(await screen.findByRole('button', {name: 'Adicionar conhecimento'}));
  return screen.getByRole('dialog', {name: 'Adicionar conhecimento'});
}
describe('Knowledge ingestion status', () => {
  it('distinguishes failed loading from an empty library and retries', async () => {
    mocks.workspace.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ categories: DEFAULT_KNOWLEDGE_CATEGORIES, documents: [], products: [], brands: [], history: [], mostUsed: [], signedUrls: {} });
    render(<KnowledgeLibraryPanel/>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar sua Biblioteca');
    expect(screen.queryByText('Nada cadastrado nesta seção')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name:'Tentar novamente'}));
    await screen.findByText('Nada cadastrado nesta seção');
    expect(mocks.workspace).toHaveBeenCalledTimes(2);
  });
  it('offers a clear recovery from an empty search and a contextual add action', async () => {
    mocks.workspace.mockResolvedValue({ categories: DEFAULT_KNOWLEDGE_CATEGORIES, documents: [], products: [], brands: [], history: [], mostUsed: [], signedUrls: {} });
    render(<KnowledgeLibraryPanel/>);
    const search = await screen.findByRole('textbox', {name:'Buscar na Biblioteca'});
    fireEvent.change(search, {target:{value:'inexistente'}});
    expect(screen.getByText('Nenhum resultado encontrado')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name:'Limpar filtros'}));
    expect(search).toHaveValue('');
    fireEvent.click(screen.getByRole('tab', {name:'Produtos'}));
    fireEvent.click(screen.getByRole('button', {name:'Adicionar primeiro item'}));
    expect(screen.getByRole('dialog', {name:'Adicionar conhecimento'})).toBeInTheDocument();
  });

  it('does not report success if the server persists an errored note', async () => {
    mocks.ingest.mockResolvedValue({status: 'erro', warnings: ['Falha de extração']});
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole('button', {name:'Texto'}));
    fireEvent.change(within(dialog).getByLabelText('Conteúdo'), {target:{value:'Dados oficiais da empresa'}});
    fireEvent.click(within(dialog).getByRole('button', {name:'Salvar na Biblioteca'}));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Falha de extração'));
    expect(screen.getByLabelText('Conteúdo')).toHaveValue('Dados oficiais da empresa');
    expect(screen.queryByText('Conteúdo salvo e indexado para os agentes.')).not.toBeInTheDocument();
  });
  it('reports oversized and partial files accurately and refreshes the library', async () => {
    mocks.ingest.mockResolvedValueOnce({status:'processado'}).mockResolvedValueOnce({status:'parcialmente_processado', warnings:['OCR incompleto']});
    const dialog = await open();
    const files = [new File(['ok'],'ok.txt'), new File(['partial'],'scan.pdf'), new File([new Uint8Array(15 * 1024 * 1024 + 1)],'big.pdf')];
    fireEvent.change(dialog.querySelector('input[type=file]')!, {target:{files}});
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('1 de 3 arquivo(s) indexado(s).'));
    expect(screen.getByRole('alert')).toHaveTextContent('OCR incompleto');
    expect(screen.getByRole('alert')).toHaveTextContent('ultrapassa 15 MB');
    expect(mocks.ingest).toHaveBeenCalledTimes(2);
    expect(mocks.workspace).toHaveBeenCalledTimes(2);
  });
});
