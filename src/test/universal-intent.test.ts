import { describe, it, expect } from 'vitest';
import { detectUniversalIntent, resolveLookupFollowUp } from '@/lib/chat/universal-intent';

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
