/**
 * Trademark Search Service — similarity engine (pure, no I/O).
 * Works on any record list; the data source (INPI open-data import) is a separate adapter.
 * All wording stays "preliminary": nothing here ever says a mark is free or approved.
 */
import { TRADEMARK_DISCLAIMER, type TrademarkRisk } from './domain';

export { TRADEMARK_DISCLAIMER };

export type TrademarkRecord = {
  mark: string;
  processNumber?: string;
  niceClasses: number[];
  status?: string;
  holder?: string;
};

export type MatchReason = 'exact' | 'accent_or_plural' | 'spelling' | 'phonetic' | 'textual';

export type TrademarkMatch = TrademarkRecord & {
  reason: MatchReason;
  reasonText: string;
  similarity: number; // 0..1
  sameClass: boolean;
};

export type TrademarkReport = {
  query: string;
  risk: TrademarkRisk;
  matches: TrademarkMatch[];
  classesSearched: number[];
  source: string;
  baseVersion: string;
  searchedAt: string;
  disclaimer: string;
};

export type InpiDatasetStatus = {
  loaded: boolean;
  source: string;
  baseVersion: string;
  importedAt: string | null;
  recordCount: number;
  format: 'csv' | 'rpi_xml' | null;
};

export type NameTrademarkReport = {
  nameOptionId: string;
  query: string;
  baseLoaded: boolean;
  risk: TrademarkRisk | null;
  matches: TrademarkMatch[];
  classesSearched: number[];
  source: string;
  baseVersion: string;
  searchedAt: string;
  disclaimer: string;
};

/** Lowercase, no accents, no punctuation/spaces. */
export function normalizeMark(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function singular(s: string): string {
  return s.length > 3 ? s.replace(/(oes|aes|ais|eis|s)$/, (m) => (m === 'oes' || m === 'aes' ? 'ao' : m === 'ais' ? 'al' : m === 'eis' ? 'el' : '')) : s;
}

/** Rough pt-BR phonetic key: collapses sounds that are spelled differently. */
export function phoneticKey(s: string): string {
  let k = normalizeMark(s);
  const rules: Array<[RegExp, string]> = [
    [/ph/g, 'f'],
    [/th/g, 't'],
    [/ck|qu|q|k/g, 'k'],
    [/ce|ci|ss|sc|ç|z|x/g, 's'],
    [/c/g, 'k'],
    [/ge|gi|j/g, 'j'],
    [/y/g, 'i'],
    [/w/g, 'u'],
    [/h/g, ''],
    [/(.)\1+/g, '$1'],
    [/[aeiou]/g, (m: string) => m],
  ] as Array<[RegExp, string]>;
  for (const [re, to] of rules) k = k.replace(re, to);
  return k;
}

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

const ratio = (a: string, b: string) => (a || b ? 1 - levenshtein(a, b) / Math.max(a.length, b.length) : 0);

export function compareMarks(query: string, candidate: string): { reason: MatchReason; similarity: number; text: string } | null {
  const q = normalizeMark(query);
  const c = normalizeMark(candidate);
  if (!q || !c) return null;
  if (query.trim().toLowerCase() === candidate.trim().toLowerCase()) {
    return { reason: 'exact', similarity: 1, text: 'Nome idêntico.' };
  }
  if (q === c) return { reason: 'accent_or_plural', similarity: 0.98, text: 'Mesmo nome, diferindo só por acento, espaço ou pontuação.' };
  if (singular(q) === singular(c)) return { reason: 'accent_or_plural', similarity: 0.95, text: 'Mesmo nome no singular/plural.' };
  const pq = phoneticKey(q);
  const pc = phoneticKey(c);
  if (pq === pc || singular(pq) === singular(pc)) {
    return { reason: 'phonetic', similarity: 0.9, text: 'Grafia diferente, mas pronúncia muito parecida.' };
  }
  const lev = ratio(q, c);
  if (lev >= 0.8 && Math.min(q.length, c.length) >= 4) {
    return { reason: 'spelling', similarity: lev, text: 'Variação de grafia (poucas letras de diferença).' };
  }
  const ph = ratio(pq, pc);
  if (ph >= 0.85 && Math.min(pq.length, pc.length) >= 4) {
    return { reason: 'phonetic', similarity: ph * 0.95, text: 'Sonoridade semelhante.' };
  }
  const [short, long] = q.length <= c.length ? [q, c] : [c, q];
  if (short.length >= 5 && long.includes(short)) {
    return { reason: 'textual', similarity: 0.75, text: 'Um nome contém o outro.' };
  }
  return null;
}

export function classifyRisk(matches: TrademarkMatch[]): TrademarkRisk {
  if (matches.length === 0) return 'low';
  const inClass = matches.filter((m) => m.sameClass);
  const strong = inClass.some((m) => m.similarity >= 0.95);
  if (strong) return 'not_recommended';
  if (inClass.some((m) => m.similarity >= 0.85)) return 'high';
  if (inClass.length > 0 || matches.some((m) => m.similarity >= 0.95)) return 'attention';
  return 'low';
}

export const RISK_LABEL: Record<TrademarkRisk, string> = {
  low: 'Baixo risco preliminar',
  attention: 'Atenção',
  high: 'Alto risco preliminar',
  not_recommended: 'Não recomendado',
};

export function searchTrademarks(input: {
  query: string;
  records: TrademarkRecord[];
  niceClasses: number[];
  source: string;
  baseVersion: string;
  now?: Date;
  limit?: number;
}): TrademarkReport {
  const wanted = new Set(input.niceClasses);
  const matches: TrademarkMatch[] = [];
  for (const r of input.records) {
    const cmp = compareMarks(input.query, r.mark);
    if (!cmp) continue;
    const sameClass = wanted.size === 0 ? true : r.niceClasses.some((c) => wanted.has(c));
    matches.push({ ...r, reason: cmp.reason, reasonText: cmp.text, similarity: cmp.similarity, sameClass });
  }
  matches.sort((a, b) => Number(b.sameClass) - Number(a.sameClass) || b.similarity - a.similarity);
  const top = matches.slice(0, input.limit ?? 30);
  return {
    query: input.query,
    risk: classifyRisk(top),
    matches: top,
    classesSearched: [...wanted],
    source: input.source,
    baseVersion: input.baseVersion,
    searchedAt: (input.now ?? new Date()).toISOString(),
    disclaimer: TRADEMARK_DISCLAIMER,
  };
}
