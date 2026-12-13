import { describe, expect, it } from 'vitest';
import {
  classifyRisk,
  compareMarks,
  phoneticKey,
  searchTrademarks,
  type TrademarkRecord,
} from '@/lib/brand-launch/trademark-search';
import { parseInpiCsv, parseInpiFile, parseInpiRpiXml } from '@/lib/brand-launch/inpi-importer';
import { inferNiceClassesFromBrief } from '@/lib/brand-launch/nice-classes';
import { TrademarkSearchService } from '@/lib/brand-launch/trademark-service.server';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';

const records: TrademarkRecord[] = [
  { mark: 'AURA', processNumber: '1', niceClasses: [25], status: 'Registro em vigor', holder: 'A Ltda' },
  { mark: 'Auras', processNumber: '2', niceClasses: [3] },
  { mark: 'Kasa Bela', processNumber: '3', niceClasses: [35] },
  { mark: 'Zeta Motors', processNumber: '4', niceClasses: [12] },
];

describe('trademark similarity', () => {
  it('detects exact, plural, accent and phonetic variants', () => {
    expect(compareMarks('Aura', 'AURA')?.reason).toBe('exact');
    expect(compareMarks('Aúra', 'Aura')?.reason).toBe('accent_or_plural');
    expect(compareMarks('Aura', 'Auras')?.reason).toBe('accent_or_plural');
    expect(compareMarks('Casa Bela', 'Kasa Bela')?.reason).toBe('phonetic');
    expect(phoneticKey('Pharma')).toBe(phoneticKey('Farma'));
    expect(compareMarks('Aura', 'Zeta')).toBeNull();
  });

  it('weighs the Nice class: same class is worse than another class', () => {
    const r = searchTrademarks({
      query: 'Aura',
      records,
      niceClasses: [25],
      source: 'INPI dados abertos',
      baseVersion: 'teste',
    });
    expect(r.risk).toBe('not_recommended');
    expect(r.matches[0].processNumber).toBe('1');
    const other = searchTrademarks({ query: 'Aura', records, niceClasses: [9], source: 's', baseVersion: 'v' });
    expect(other.risk).toBe('attention');
  });

  it('returns low risk with no matches and always carries source, date and disclaimer', () => {
    const r = searchTrademarks({
      query: 'Quimera',
      records,
      niceClasses: [25],
      source: 'INPI dados abertos',
      baseVersion: '2026-12',
      now: new Date('2026-12-13T00:00:00Z'),
    });
    expect(r.risk).toBe('low');
    expect(r.searchedAt).toBe('2026-12-13T00:00:00.000Z');
    expect(r.baseVersion).toBe('2026-12');
    expect(r.disclaimer).toMatch(/não substitui/);
    expect(classifyRisk([])).toBe('low');
  });
});

describe('INPI open-data importer & service', () => {
  it('parses semicolon CSV exported from INPI open data', () => {
    const csv = [
      'numero_processo;nome_marca;classe_nice;situacao;titular',
      '912345678;AURA FIT;NCL(12) 25;Registro em vigor;Aura Confecções Ltda',
      '912345679;KASA BELA;35, 42;Aguardando exame;Kasa Holding SA',
    ].join('\n');
    const parsed = parseInpiCsv(csv);
    expect(parsed.records).toHaveLength(2);
    expect(parsed.records[0]).toEqual({
      mark: 'AURA FIT',
      processNumber: '912345678',
      niceClasses: [25],
      status: 'Registro em vigor',
      holder: 'Aura Confecções Ltda',
    });
    expect(parsed.records[1].niceClasses).toEqual([35, 42]);
  });

  it('parses official RPI XML format', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<revista numero="2867">
  <processo numero="930000111">
    <despachos><despacho codigo="IPAS158" nome="Registro de marca em vigor"/></despachos>
    <titulares><titular nome-razao-social="Lumina Moda Ltda"/></titulares>
    <marca apresentacao="Mista"><nome>LUMINA</nome></marca>
    <lista-classe-nice><classe-nice codigo="25"/></lista-classe-nice>
  </processo>
</revista>`;
    const parsed = parseInpiFile(xml, 'RM2867.xml');
    expect(parsed.format).toBe('rpi_xml');
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0]).toMatchObject({
      mark: 'LUMINA',
      processNumber: '930000111',
      niceClasses: [25],
      holder: 'Lumina Moda Ltda',
      status: 'Registro de marca em vigor',
    });
    expect(parseInpiRpiXml(xml).records).toHaveLength(1);
  });

  it('never fakes low risk when no INPI base is loaded, and classifies once imported', () => {
    const svc = new TrademarkSearchService();
    const empty = svc.analyzeName({
      nameOptionId: 'n1',
      query: 'Lumina',
      briefText: 'Marca de roupas fitness femininas',
    });
    expect(empty.baseLoaded).toBe(false);
    expect(empty.risk).toBeNull();
    expect(empty.classesSearched).toContain(25);

    svc.importFromText({
      content: 'processo;marca;classe;situacao;titular\n9001;Lumina;25;Em vigor;Empresa X',
      fileName: 'inpi.csv',
      baseVersion: '2026-12-13',
    });
    const after = svc.analyzeName({
      nameOptionId: 'n1',
      query: 'Lumina',
      briefText: 'Marca de roupas fitness femininas',
    });
    expect(after.baseLoaded).toBe(true);
    expect(after.risk).toBe('not_recommended');
    expect(after.baseVersion).toBe('2026-12-13');
    expect(after.matches).toHaveLength(1);
  });

  it('infers Nice classes from business brief', () => {
    expect(inferNiceClassesFromBrief('Marca de roupas fitness femininas')).toEqual([25, 35]);
    expect(inferNiceClassesFromBrief('Plataforma SaaS de inteligência artificial')).toEqual([9, 42]);
    expect(inferNiceClassesFromBrief('Negócio genérico sem palavra-chave')).toEqual([35]);
  });

  it('normalizes Brand DNA with safe palette defaults and strips markup', () => {
    const dna = normalizeBrandDNA(
      {
        name: '<b>Veloce</b>',
        category: 'Moda Fitness',
        archetype: 'Herói',
        colorPalette: [
          { name: 'Preto', hex: '#111111', role: 'primary' },
          { name: 'Coral', hex: '#e5484d', role: 'accent' },
          { name: 'Inválida', hex: 'red', role: 'secondary' },
        ],
        typography: { headings: 'Syne', body: 'Inter', notes: 'Contraste alto' },
      },
      { name: 'Veloce', brief: 'Roupas fitness' },
    );
    expect(dna).not.toBeNull();
    expect(dna?.name).not.toContain('<');
    expect(dna?.colorPalette).toHaveLength(2);
    expect(dna?.colorPalette[1].hex).toBe('#E5484D');
    expect(dna?.version).toBe(1);
  });
});
