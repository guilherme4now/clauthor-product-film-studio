/**
 * Official INPI open-data / RPI parser (pure, no I/O).
 * Supports:
 * 1. CSV / TSV exported from dadosabertos.inpi.gov.br (auto-detects `;`, `,` or `\t` and common Portuguese column headers).
 * 2. Official RPI (Revista da Propriedade Industrial) XML for trademarks (`<processo numero="...">`).
 *
 * No scraping, no login, no CAPTCHA bypass.
 */
import type { TrademarkRecord } from './trademark-search';

export type InpiImportResult = {
  format: 'csv' | 'rpi_xml';
  records: TrademarkRecord[];
  skippedRows: number;
};

function stripBom(s: string): string {
  return s.replace(/^\uFEFF/, '');
}

function normHeader(h: string): string {
  return h
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function parseNiceClasses(raw: string | undefined): number[] {
  if (!raw) return [];
  // Strip edition tags like "NCL(12)" or "NCL(13)" so the edition number is not mistaken for a class.
  const cleaned = raw.replace(/\bNCL\s*\(\s*\d+\s*\)/gi, ' ');
  const matches = cleaned.match(/\b([1-9]|[1-3][0-9]|4[0-5])\b/g);
  if (!matches) return [];
  return [...new Set(matches.map((m) => Number(m)).filter((n) => n >= 1 && n <= 45))];
}

function splitCsvLine(line: string, sep: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function detectSeparator(headerLine: string): string {
  const counts: Array<[string, number]> = [
    [';', (headerLine.match(/;/g) ?? []).length],
    [',', (headerLine.match(/,/g) ?? []).length],
    ['\t', (headerLine.match(/\t/g) ?? []).length],
  ];
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ';';
}

const MARK_HEADERS = new Set([
  'marca',
  'nome_marca',
  'nome_da_marca',
  'sinal',
  'nome',
  'mark',
  'brand',
  'elemento_nominativo',
  'texto_marca',
]);
const PROCESS_HEADERS = new Set([
  'processo',
  'numero_processo',
  'num_processo',
  'numero',
  'process_number',
  'nr_processo',
]);
const CLASS_HEADERS = new Set([
  'classe',
  'classes',
  'classe_nice',
  'ncl',
  'nice',
  'nice_class',
  'codigo_classe',
  'classes_nice',
]);
const STATUS_HEADERS = new Set(['situacao', 'status', 'situacao_processo', 'despacho', 'situacao_atual']);
const HOLDER_HEADERS = new Set(['titular', 'requerente', 'depositante', 'holder', 'owner', 'nome_titular']);

function findColumn(headers: string[], candidates: Set<string>): number {
  const exact = headers.findIndex((h) => candidates.has(h));
  if (exact >= 0) return exact;
  return headers.findIndex((h) => [...candidates].some((c) => h.includes(c)));
}

export function parseInpiCsv(content: string, maxRecords = 100_000): InpiImportResult {
  const lines = stripBom(content)
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { format: 'csv', records: [], skippedRows: 0 };
  }

  const sep = detectSeparator(lines[0]);
  const headers = splitCsvLine(lines[0], sep).map(normHeader);
  const markIdx = findColumn(headers, MARK_HEADERS);
  if (markIdx < 0) {
    throw new Error(
      'Não foi possível identificar a coluna do nome da marca no CSV. Esperado cabeçalho como "marca", "nome_marca" ou "elemento_nominativo".',
    );
  }
  const procIdx = findColumn(headers, PROCESS_HEADERS);
  const classIdx = findColumn(headers, CLASS_HEADERS);
  const statusIdx = findColumn(headers, STATUS_HEADERS);
  const holderIdx = findColumn(headers, HOLDER_HEADERS);

  const records: TrademarkRecord[] = [];
  let skippedRows = 0;

  for (let i = 1; i < lines.length && records.length < maxRecords; i++) {
    const cols = splitCsvLine(lines[i], sep);
    const mark = (cols[markIdx] ?? '').trim();
    if (!mark || mark.length < 2) {
      skippedRows++;
      continue;
    }
    records.push({
      mark,
      processNumber: procIdx >= 0 && cols[procIdx] ? cols[procIdx] : undefined,
      niceClasses: classIdx >= 0 ? parseNiceClasses(cols[classIdx]) : [],
      status: statusIdx >= 0 && cols[statusIdx] ? cols[statusIdx] : undefined,
      holder: holderIdx >= 0 && cols[holderIdx] ? cols[holderIdx] : undefined,
    });
  }

  return { format: 'csv', records, skippedRows };
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

/**
 * Parses official INPI RPI (Revista da Propriedade Industrial) XML for trademarks.
 * Typical structure:
 * <processo numero="912345678">
 *   <despachos><despacho codigo="IPAS..." nome="..."/></despachos>
 *   <titulares><titular nome-razao-social="..."/></titulares>
 *   <marca apresentacao="Mista" natureza="..."><nome>EXEMPLO</nome></marca>
 *   <lista-classe-nice><classe-nice codigo="25">...</classe-nice></lista-classe-nice>
 * </processo>
 */
export function parseInpiRpiXml(content: string, maxRecords = 100_000): InpiImportResult {
  const clean = stripBom(content);
  const records: TrademarkRecord[] = [];
  let skippedRows = 0;

  const procRe = /<processo\b([^>]*)>([\s\S]*?)<\/processo>/gi;
  let match: RegExpExecArray | null;
  while ((match = procRe.exec(clean)) !== null && records.length < maxRecords) {
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';

    const numMatch = /\bnumero\s*=\s*"([^"]+)"/i.exec(attrs);
    const markMatch = /<marca\b[^>]*>[\s\S]*?<nome>([\s\S]*?)<\/nome>/i.exec(body);
    const mark = markMatch ? decodeXmlEntities(markMatch[1]) : '';
    if (!mark || mark.length < 2) {
      skippedRows++;
      continue;
    }

    const niceClasses: number[] = [];
    const classRe = /<classe-nice\b[^>]*\bcodigo\s*=\s*"([^"]+)"/gi;
    let cm: RegExpExecArray | null;
    while ((cm = classRe.exec(body)) !== null) {
      for (const n of parseNiceClasses(cm[1])) {
        if (!niceClasses.includes(n)) niceClasses.push(n);
      }
    }

    const holderMatch = /<titular\b[^>]*\bnome-razao-social\s*=\s*"([^"]+)"/i.exec(body);
    const statusMatch = /<despacho\b[^>]*\bnome\s*=\s*"([^"]+)"/i.exec(body);

    records.push({
      mark,
      processNumber: numMatch ? decodeXmlEntities(numMatch[1]) : undefined,
      niceClasses,
      status: statusMatch ? decodeXmlEntities(statusMatch[1]) : undefined,
      holder: holderMatch ? decodeXmlEntities(holderMatch[1]) : undefined,
    });
  }

  return { format: 'rpi_xml', records, skippedRows };
}

export function parseInpiFile(content: string, fileName?: string, maxRecords = 100_000): InpiImportResult {
  const trimmed = stripBom(content).trimStart();
  const isXml =
    (fileName && /\.xml$/i.test(fileName)) ||
    trimmed.startsWith('<?xml') ||
    trimmed.startsWith('<revista') ||
    trimmed.includes('<processo ');
  return isXml ? parseInpiRpiXml(content, maxRecords) : parseInpiCsv(content, maxRecords);
}
