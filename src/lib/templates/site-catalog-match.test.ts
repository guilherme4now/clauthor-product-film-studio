import { describe, expect, it } from 'vitest';
import { matchSiteCatalog } from './site-catalog-match';
import { extractSiteCatalogQuery } from './site-chat-intent';

describe('semantic site catalog', () => {
  it.each(['restaurante indiano','restaurante vegetariano'])('offers restaurant structures for %s without unrelated cuisines', (brief) => {
    const result = matchSiteCatalog(brief);
    expect(result.kind).toBe('adaptation');
    expect(result.templates.map(t => t.id)).toEqual(['mesa-de-brasa','sal-e-ambar']);
  });
  it('prefers an exact specialty when it exists', () => {
    expect(matchSiteCatalog('restaurante japonês').templates.map(t => t.id)).toEqual(['sora-sushi']);
    expect(matchSiteCatalog('pizzaria').templates.map(t => t.id)).toEqual(['fatia-e-fogo']);
    expect(matchSiteCatalog('escola de idiomas').templates.map(t => t.id)).toEqual(['fala-mundo']);
  });
  it('prefers original premium sites for the new specialties', () => {
    for (const [query,id] of [['escola','colegio-horizonte'],['restaurante árabe','casa-levante'],['restaurante arabé','casa-levante'],['culinária libanesa','casa-levante'],['restaurante mexicano','casa-milpa'],['clinica','clinica-essencial']]) {
      expect(matchSiteCatalog(query)).toMatchObject({kind:'exact',templates:[{id}]});
    }
  });
  it('reuses structures for other sectors and does not show unrelated models', () => {
    expect(matchSiteCatalog('confeitaria').templates.map(t => t.segment)).toContain('padaria');
    expect(matchSiteCatalog('escola de futebol')).toMatchObject({kind:'adaptation'});
    expect(matchSiteCatalog('psicologia')).toMatchObject({kind:'adaptation',templates:[{id:'clinica-essencial'}]});
    expect(matchSiteCatalog('naoexiste').templates).toEqual([]);
  });
  it('preserves direct template and substring searches', () => {
    expect(matchSiteCatalog('Sora Sushi').templates.map(t => t.id)).toEqual(['sora-sushi']);
    expect(matchSiteCatalog('biciclet').templates).toHaveLength(2);
    expect(matchSiteCatalog('Marigold').templates).toHaveLength(0);
    expect(matchSiteCatalog('juridica').templates.map(t => t.id)).toEqual(['ancora-juridica']);
  });
  it.each(['SaaS','site SaaS','um site SaaS','Crie um site SaaS','Crie um site para um SaaS'])('recognizes generic SaaS wording: %s',query=>{
    expect(matchSiteCatalog(query).templates.map(t=>t.id)).toEqual(['saldo-claro','pulso-social','dado-faro','vetor-operacional','carta-fluxo','ledgerline']);
    expect(extractSiteCatalogQuery(query,true)).toBe('SaaS');
  });
  it.each(['SaaS para gestão de restaurantes','SaaS de gestão de clientes','site SaaS para barbearia'])('prefers a software layout for %s rather than the client sector',query=>{
    const match=matchSiteCatalog(query);
    expect(match.kind).toBe('adaptation');
    expect(match.templates.map(t=>t.id)).toEqual(['dado-faro','vetor-operacional']);
    expect(extractSiteCatalogQuery(query,true)).toMatch(/SaaS/);
  });
  it('accepts explicit unknown businesses, but preserves normal chat and other actions',()=>{
    expect(extractSiteCatalogQuery('Crie um site para uma empresa de inspeção de turbinas eólicas')).toBe('empresa de inspeção de turbinas eólicas');
    expect(extractSiteCatalogQuery('empresa de inspeção de turbinas eólicas',true)).toBe('empresa de inspeção de turbinas eólicas');
    expect(extractSiteCatalogQuery('empresa de inspeção de turbinas eólicas')).toBeNull();
    for(const text of ['Olá','Crie um logo','Analise a marca','Domínio e INPI','IA: melhore o título','Quanto custa o site?']) expect(extractSiteCatalogQuery(text,true)).toBeNull();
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
