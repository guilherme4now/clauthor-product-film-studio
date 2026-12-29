import { describe, expect, it } from 'vitest';
import { extractSiteCatalogQuery } from './site-chat-intent';
describe('in-chat template search', () => {
  it('extracts only explicit catalog and site requests', () => {
    expect(extractSiteCatalogQuery('Quero criar um site para minha barbearia')).toBe('barbearia');
    expect(extractSiteCatalogQuery('Faz um site para uma escola')).toBe('escola');
    expect(extractSiteCatalogQuery('Quero um site para clínica com agenda')).toBe('clínica com agenda');
    expect(extractSiteCatalogQuery('Faz uma marca para restaurante árabe', true)).toBeNull();
    expect(extractSiteCatalogQuery('Não crie um site', true)).toBeNull();
    expect(extractSiteCatalogQuery('Faz um logo', true)).toBeNull();
    expect(extractSiteCatalogQuery('Buscar modelos de restaurante')).toBe('restaurante');
    expect(extractSiteCatalogQuery('Modelos de site para pet')).toBe('pet');
    expect(extractSiteCatalogQuery('Voltar aos modelos')).toBe('');
    expect(extractSiteCatalogQuery('Troque a cor do meu site para azul')).toBeNull();
    expect(extractSiteCatalogQuery('Quanto custa um site?')).toBeNull();
  });
});
