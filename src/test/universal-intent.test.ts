import { describe, it, expect } from 'vitest';
import { activeLookupTarget, detectBrandChatActions, detectUniversalIntent, resolveLookupFollowUp, detectChatApp, namedBrandTarget, isChatQuestion, isContextualEdit, isProjectHistoryCommand, isBareNewBrandCommand, explicitNewBrandBrief } from '@/lib/chat/universal-intent';

describe('universal chat actions', () => {
  it('opens a logo studio without interpreting an editing instruction as a new logo', () => {
    expect(detectUniversalIntent('Quero criar um logo para minha loja')).toEqual({ kind: 'logo' });
    expect(detectUniversalIntent('Edite o logo no meu site')).toEqual({ kind: 'other' });
  });
  it('routes domain and INPI separately and asks when missing target', () => {
    expect(detectUniversalIntent('Logo')).toEqual({ kind: 'logo' });
    expect(detectUniversalIntent('Domínio')).toEqual({ kind: 'domain' });
    expect(detectUniversalIntent('INPI')).toEqual({ kind: 'inpi' });
    expect(detectUniversalIntent('Verifique se o domínio minhaempresa.com.br está disponível')).toEqual({ kind: 'domain', target: 'minhaempresa.com.br' });
    expect(detectUniversalIntent('Consultar INPI da marca Aurora')).toEqual({ kind: 'inpi', target: 'Aurora' });
    expect(detectUniversalIntent('Consultar INPI')).toEqual({ kind: 'inpi', target: undefined });
    expect(resolveLookupFollowUp('Aurora', 'inpi')).toEqual({ kind: 'inpi', target: 'Aurora' });
  });
  it('keeps the generic album separate from a Christmas album', () => {
    expect(detectUniversalIntent('Quero um álbum')).toEqual({ kind: 'album', subject: undefined, christmas: false });
    expect(detectUniversalIntent('Quero criar álbum de Natal')).toEqual({ kind: 'album', subject: undefined, christmas: true });
    expect(detectUniversalIntent('Quero um álbum de bebê')).toEqual({ kind: 'album', subject: 'bebe', christmas: false });
    expect(detectUniversalIntent('Crie um álbum de casal')).toEqual({ kind: 'album', subject: 'familia', christmas: false });
    expect(detectUniversalIntent('Quero um álbum de pet de Natal')).toEqual({ kind: 'album', subject: 'pet', christmas: true });
  });
  it('lets explicit research leave a specialized studio and avoids routing instructional questions', () => {
    expect(detectUniversalIntent('Pesquise concorrentes na internet')).toEqual({ kind: 'web' });
    expect(detectUniversalIntent('Analise https://example.com')).toEqual({ kind: 'web' });
    expect(detectUniversalIntent('Como consultar o INPI?')).toEqual({ kind: 'other' });
    expect(resolveLookupFollowUp('Quero criar um álbum de Natal', 'domain')).toEqual({ kind: 'album', subject: undefined, christmas: true });
  });
});

describe('brand commands in natural language', () => {
  it('combines both lookups with typo tolerance and active brand context', () => {
    const intent = detectUniversalIntent('analisa essa marca se tem domibio, inpi enfim');
    expect(intent).toEqual({ kind: 'both', target: undefined });
    expect(activeLookupTarget({ kind: 'both' }, 'Cedral')).toBe('Cedral');
    expect(activeLookupTarget({ kind: 'both', target: 'Outra' }, 'Cedral')).toBe('Outra');
    expect(detectUniversalIntent('Analise a marca Cedral, veja domínio, INPI e concorrentes')).toEqual({ kind: 'both', target: 'Cedral' });
    expect(resolveLookupFollowUp('Cedral', { kind: 'both', domainTarget: 'cedral.com.br' })).toEqual({ kind: 'both', target: 'Cedral', domainTarget: 'cedral.com.br' });
  });
  it('keeps domain and trademark targets distinct', () => {
    expect(detectUniversalIntent('Confira a marca Cedral, INPI e o domínio cedral.com.br')).toEqual({ kind: 'both', target: 'Cedral', domainTarget: 'cedral.com.br' });
    expect(detectUniversalIntent('Consulte domínio cedral.com.br e INPI')).toEqual({ kind: 'both', target: undefined, domainTarget: 'cedral.com.br' });
  });
  it('recognizes creative commands, including multi-step plans, without turning a site edit into a logo request', () => {
    expect(detectBrandChatActions('crie uma infleuncer')).toEqual(['influencer']);
    expect(detectBrandChatActions('Crie um vídeo UGC')).toEqual(['influencer']);
    expect(detectBrandChatActions('UGC')).toEqual(['influencer']);
    expect(detectBrandChatActions('Como criar UGC?')).toEqual([]);
    expect(detectBrandChatActions('Crie um logo, uma influencer e um site premium')).toEqual(['logo', 'influencer', 'website']);
    expect(detectBrandChatActions('Edite o logo no meu site')).toEqual(['edit_website']);
    expect(detectBrandChatActions('Faça 15 postagens')).toEqual(['posts']);
    expect(detectBrandChatActions('Crie uma campanha de janeiro')).toEqual(['monthly']);
    expect(detectBrandChatActions('Analise a marca Cedral, veja domínio, INPI e concorrentes')).toEqual(['research']);
    expect(detectBrandChatActions('Como criar uma influencer?')).toEqual([]);
    expect(detectBrandChatActions('Não crie uma influencer')).toEqual([]);
  });
});


describe('safe conversational routing', () => {
  it('keeps prices and instructional questions out of paid editors', () => {
    expect(detectBrandChatActions('Quanto custa criar um site?')).toEqual([]);
    expect(isChatQuestion('Quanto custa criar um site?')).toBe(true);
    expect(detectBrandChatActions('Qual o valor para criar um logo?')).toEqual([]);
  });
  it('distinguishes a new brand command from an actual business brief', () => {
    for (const command of ['Crie uma nova marca', 'Nova marca', 'Quero criar uma marca do zero', 'Crie uma marca para mim']) {
      expect(isBareNewBrandCommand(command)).toBe(true);
      expect(detectBrandChatActions(command)).toContain('new_brand');
    }
    expect(isBareNewBrandCommand('Crie uma marca para restaurante japonês')).toBe(false);
    expect(explicitNewBrandBrief('Crie uma nova marca chamada Kaori para restaurante japonês')).toEqual({ name: 'Kaori', segment: 'restaurante japonês' });
    expect(explicitNewBrandBrief('Crie uma nova marca para restaurante japonês')).toBeNull();
  });
  it('recognizes business brief and numbered naming requests', () => {
    expect(detectBrandChatActions('Quero abrir um restaurante de sushi')).toContain('new_brand');
    expect(detectBrandChatActions('Quero abrir um restaurante árabe')).toContain('new_brand');
    expect(detectBrandChatActions('Me dê 8 nomes para uma hamburgueria')).toEqual(['names']);
  });
  it('prevents an app or editing command becoming a lookup target', () => {
    expect(detectChatApp('Conecte meu Gmail')).toBe('gmail');
    expect(detectChatApp('Confira meus e-mails')).toBe('gmail');
    expect(detectChatApp('Conecte meu Google Drive')).toBe('drive');
    expect(detectChatApp('Faça um agendamento no Google Calendar')).toBe('calendar');
    expect(resolveLookupFollowUp('Conectar meu Gmail', 'both')).toEqual({ kind: 'other' });
    expect(resolveLookupFollowUp('Troque a cor para verde', 'both')).toEqual({ kind: 'other' });
    expect(isContextualEdit('Deixe o site mais minimalista')).toBe(true);
    expect(isProjectHistoryCommand('Retome a marca criada ontem')).toBe(true);
    expect(resolveLookupFollowUp('Hana Sushi', 'inpi')).toEqual({ kind: 'inpi', target: 'Hana Sushi' });
  });
  it('uses the named project, honors positive clauses after negation and retains album routing', () => {
    expect(namedBrandTarget('Crie um logo para marca Hana Sushi')).toBe('Hana Sushi');
    expect(namedBrandTarget('Crie uma marca completa chamada Hana Sushi e consulte seu INPI')).toBe('Hana Sushi');
    expect(detectUniversalIntent('Não crie um logo, só consulte o domínio hana.com.br')).toEqual({ kind: 'domain', target: 'hana.com.br' });
    expect(detectBrandChatActions('Não crie um logo, só consulte o domínio hana.com.br')).toEqual([]);
    expect(detectUniversalIntent('Crie um álbum de 15 postagens de Natal para meu cachorro').kind).toBe('album');
  });
});

describe('chat as a natural-language creation launcher', () => {
  it.each(['Faz uma marca para meu restaurante árabe', 'Quero fazer uma marca de sushi', 'Crie minha marca para um SaaS', 'Cria uma marca de roupas'])('routes informal brand briefs: %s', text => {
    expect(detectBrandChatActions(text)).toContain('new_brand');
    expect(isBareNewBrandCommand(text)).toBe(false);
  });
  it.each(['Faz uma marca nova', 'Crie minha marca inteira', 'Quero fazer a minha marca completa'])('recognizes a bare brand request: %s', text => {
    expect(isBareNewBrandCommand(text)).toBe(true);
    expect(detectBrandChatActions(text)).toEqual(['new_brand']);
  });
  it('does not confuse a feature of the desired site with a connected Google app', () => {
    expect(detectChatApp('Quero criar um site para clínica com agenda')).toBeUndefined();
    expect(detectBrandChatActions('Quero criar um site para clínica com agenda')).toEqual(['website']);
    expect(detectChatApp('Quero criar um logo para uma empresa de e-mails')).toBeUndefined();
    expect(detectBrandChatActions('Quero criar um logo para uma empresa de e-mails')).toEqual(['logo']);
    expect(detectChatApp('Conecte meu Gmail para criar um site')).toBe('gmail');
    expect(detectChatApp('Confira meus e-mails')).toBe('gmail');
  });
  it('recognizes informal single-tool requests without doing anything negated', () => {
    expect(detectBrandChatActions('Faz um site para uma escola')).toEqual(['website']);
    expect(detectBrandChatActions('Faz um logo para restaurante árabe')).toEqual(['logo']);
    expect(detectBrandChatActions('Não faz um logo')).toEqual([]);
    expect(detectBrandChatActions('Não crie um logo, só faz 15 postagens')).toEqual(['posts']);
  });
});
