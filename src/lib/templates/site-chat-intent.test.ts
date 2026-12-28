import { describe, expect, it } from 'vitest';
import { extractSiteCatalogQuery } from './site-chat-intent';
describe('in-chat template search', () => {
  it('extracts only explicit catalog and site requests', () => {
    expect(extractSiteCatalogQuery('Quero criar um site para minha barbearia')).toBe('barbearia');
    expect(extractSiteCatalogQuery('Buscar modelos de restaurante')).toBe('restaurante');
    expect(extractSiteCatalogQuery('Modelos de site para pet')).toBe('pet');
    expect(extractSiteCatalogQuery('Voltar aos modelos')).toBe('');
    expect(extractSiteCatalogQuery('Troque a cor do meu site para azul')).toBeNull();
    expect(extractSiteCatalogQuery('Quanto custa um site?')).toBeNull();
  });
});
