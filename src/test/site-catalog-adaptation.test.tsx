import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ImportedSiteGallery } from '@/components/templates/imported-site-gallery';
afterEach(cleanup);
describe('site catalog adaptation experience', () => {
  it('shows only compatible restaurants for an Arabic restaurant chat request, and labels the preview', () => {
    render(<ImportedSiteGallery inChat searchRequest={{id:1,query:'restaurante arabé'}}/>);
    expect(screen.getByTitle('Miniatura de Mesa de Brasa')).toBeTruthy();
    expect(screen.getByTitle('Miniatura de Sal & Âmbar')).toBeTruthy();
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(2);
    expect(screen.getByText(/Bases para restaurantes árabes/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Abrir site Mesa de Brasa'}));
    expect(screen.getByText(/Base para restaurantes árabes/i)).toBeTruthy();
    expect(screen.getByRole('button',{name:'Personalizar este site'})).toBeTruthy();
  });
  it('clears a conflicting previous category when searching', () => {
    render(<ImportedSiteGallery inChat/>);
    fireEvent.change(screen.getByLabelText('Filtrar segmento'),{target:{value:'barbearia'}});
    fireEvent.change(screen.getByLabelText('Buscar sites por nome ou segmento'),{target:{value:'sushi'}});
    expect(screen.getByTitle('Miniatura de Sora Sushi')).toBeTruthy();
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(1);
  });
});
