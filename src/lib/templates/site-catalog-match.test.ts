import { describe, expect, it } from 'vitest';
import { matchSiteCatalog } from './site-catalog-match';
import { extractSiteCatalogQuery } from './site-chat-intent';

describe('semantic site catalog', () => {
  it.each(['restaurante árabe','restaurante arabé','restaurante mexicano','restaurante indiano','restaurante vegetariano','culinária libanesa'])('offers restaurant structures for %s without unrelated cuisines', (brief) => {
    const result = matchSiteCatalog(brief);
    expect(result.kind).toBe('adaptation');
    expect(result.templates.map(t => t.id)).toEqual(['mesa-de-brasa','sal-e-ambar']);
  });
  it('prefers an exact specialty when it exists', () => {
    expect(matchSiteCatalog('restaurante japonês').templates.map(t => t.id)).toEqual(['sora-sushi']);
    expect(matchSiteCatalog('pizzaria').templates.map(t => t.id)).toEqual(['fatia-e-fogo']);
    expect(matchSiteCatalog('escola de idiomas').templates.map(t => t.id)).toEqual(['fala-mundo']);
  });
  it('labels a school layout as an adaptation, not a regular-school model', () => {
    expect(matchSiteCatalog('escola')).toMatchObject({kind:'adaptation',templates:[{id:'fala-mundo'}]});
  });
  it('reuses structures for other sectors and does not show unrelated models', () => {
    expect(matchSiteCatalog('confeitaria').templates.map(t => t.segment)).toContain('padaria');
    expect(matchSiteCatalog('escola de futebol')).toMatchObject({kind:'adaptation'});
    expect(matchSiteCatalog('psicologia').templates).toEqual([]);
    expect(matchSiteCatalog('naoexiste').templates).toEqual([]);
  });
  it('preserves direct template and substring searches', () => {
    expect(matchSiteCatalog('Sora Sushi').templates.map(t => t.id)).toEqual(['sora-sushi']);
    expect(matchSiteCatalog('biciclet').templates).toHaveLength(2);
    expect(matchSiteCatalog('Marigold').templates).toHaveLength(0);
    expect(matchSiteCatalog('juridica').templates.map(t => t.id)).toEqual(['ancora-juridica']);
  });
  it('accepts bare specialty only while browsing, not when editing or asking questions', () => {
    expect(extractSiteCatalogQuery('Crie um site para meu restaurante árabe')).toBe('restaurante árabe');
    expect(extractSiteCatalogQuery('Faça um site para uma escola')).toBe('escola');
    expect(extractSiteCatalogQuery('restaurante arabé',true)).toBe('restaurante arabé');
    expect(extractSiteCatalogQuery('Eu tenho um restaurante árabe',true)).toBe('restaurante árabe');
    expect(extractSiteCatalogQuery('restaurante árabe')).toBeNull();
    expect(extractSiteCatalogQuery('Mude a foto do restaurante árabe',true)).toBeNull();
    expect(extractSiteCatalogQuery('Quanto custa um restaurante?',true)).toBeNull();
  });
});
