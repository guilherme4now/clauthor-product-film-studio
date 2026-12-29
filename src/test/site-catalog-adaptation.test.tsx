import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ImportedSiteGallery } from '@/components/templates/imported-site-gallery';
vi.mock('@/components/templates/imported-site-editor',()=>({ImportedSiteEditor:({template}:{template:{name:string}})=><div>Editor de {template.name}</div>}));
afterEach(cleanup);
describe('site catalog adaptation experience', () => {
  it('shows only compatible restaurants for an Indian restaurant chat request, and labels the preview', () => {
    render(<ImportedSiteGallery inChat searchRequest={{id:1,query:'restaurante indiano'}}/>);
    expect(screen.getByTitle('Miniatura de Mesa de Brasa')).toBeTruthy();
    expect(screen.getByTitle('Miniatura de Sal & Âmbar')).toBeTruthy();
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(2);
    expect(screen.getByText(/Bases para restaurantes indianos/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Abrir site Mesa de Brasa'}));
    expect(screen.getByText(/Base para restaurantes indianos/i)).toBeTruthy();
    expect(screen.getByRole('button',{name:'Personalizar este site'})).toBeTruthy();
  });
  it('opens the matching Arabic template directly in the editor with one click', async () => {
    render(<ImportedSiteGallery inChat searchRequest={{id:2,query:'restaurante árabe'}}/>);
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button',{name:'Usar modelo Casa Levante'}));
    expect(await screen.findByText('Editor de Casa Levante')).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });
  it('clears a conflicting previous category when searching', () => {
    render(<ImportedSiteGallery inChat/>);
    fireEvent.change(screen.getByLabelText('Filtrar segmento'),{target:{value:'barbearia'}});
    fireEvent.change(screen.getByLabelText('Buscar sites por nome ou segmento'),{target:{value:'sushi'}});
    expect(screen.getByTitle('Miniatura de Sora Sushi')).toBeTruthy();
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(1);
  });
});
