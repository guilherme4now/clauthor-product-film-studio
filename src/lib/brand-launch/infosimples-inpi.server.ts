/**
 * Official Infosimples REST API v2 connector for INPI / Marcas:
 * https://api.infosimples.com/api/v2/consultas/inpi/marcas
 *
 * - Queries live INPI Brazil trademark records in JSON.
 * - Includes a 12-hour in-memory cache keyed by normalized brand + NCL classes
 *   so repeated queries in the same session do not consume extra Infosimples balance.
 * - Parses official Infosimples response codes (`200` ok, `612` no results found).
 */
import type { TrademarkRecord } from './trademark-search';

export const INFOSIMPLES_INPI_MARCAS_URL =
  'https://api.infosimples.com/api/v2/consultas/inpi/marcas';

export interface InfosimplesInpiResult {
  ok: true;
  records: TrademarkRecord[];
  totalProcesses: number;
  cached: boolean;
  codeMessage: string;
}

export interface InfosimplesInpiError {
  ok: false;
  httpStatus: number;
  apiCode?: number;
  message: string;
}

type CacheEntry = {
  records: TrademarkRecord[];
  totalProcesses: number;
  codeMessage: string;
  expiresAt: number;
};

const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12h
const MAX_CACHE_ENTRIES = 500;
const queryCache = new Map<string, CacheEntry>();

export function clearInfosimplesInpiCache(): void {
  queryCache.clear();
}

function cacheKeyFor(query: string, niceClasses: number[]): string {
  const norm = query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const ncl = [...new Set(niceClasses)].sort((a, b) => a - b).join(',');
  return `${norm}::${ncl}`;
}

function parseNiceClasses(raw: unknown): number[] {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= 45) {
    return [raw];
  }
  if (typeof raw === 'string') {
    // Strip Nice edition markers like "NCL(11)" or "NCL (12)" so the edition number is never misread as a class.
    const cleaned = raw.replace(/NCL\s*\(\s*\d+\s*\)/gi, ' ');
    const matches = cleaned.match(/\b(\d{1,2})\b/g) ?? [];
    const nums = matches
      .map((m) => Number(m))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 45);
    return Array.from(new Set(nums));
  }
  if (Array.isArray(raw)) {
    const all: number[] = [];
    for (const item of raw) {
      all.push(...parseNiceClasses(item));
    }
    return Array.from(new Set(all));
  }
  return [];
}

/**
 * Parses raw `data` from Infosimples `inpi/marcas` API response into normalized TrademarkRecord[].
 * Infosimples returns `data: [{ processos: [...], processos_total, total_paginas }]`
 * (or flat process rows in some versions).
 */
export function parseInfosimplesInpiPayload(payload: {
  code?: number;
  code_message?: string;
  data?: unknown;
}): { records: TrademarkRecord[]; totalProcesses: number } {
  const dataArr = Array.isArray(payload.data) ? payload.data : [];
  const rawProcesses: Record<string, unknown>[] = [];
  let totalProcesses = 0;

  for (const entry of dataArr) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    if (typeof obj.processos_total === 'number' && obj.processos_total > totalProcesses) {
      totalProcesses = obj.processos_total;
    } else if (typeof obj.processos_total === 'string') {
      const parsed = Number(obj.processos_total.replace(/\D/g, ''));
      if (Number.isFinite(parsed) && parsed > totalProcesses) totalProcesses = parsed;
    }

    if (Array.isArray(obj.processos)) {
      for (const proc of obj.processos) {
        if (proc && typeof proc === 'object') {
          rawProcesses.push(proc as Record<string, unknown>);
        }
      }
    } else if (obj.marca || obj.numero) {
      rawProcesses.push(obj);
    }
  }

  const records: TrademarkRecord[] = rawProcesses
    .map((p) => {
      const mark = String(p.marca ?? '').trim();
      const processNumber = p.numero ? String(p.numero).trim() : undefined;
      const niceClasses = parseNiceClasses(p.classe ?? p.ncl ?? p.classes);
      const status = p.situacao ? String(p.situacao).trim() : undefined;
      const holder = p.titular ? String(p.titular).trim() : undefined;
      return {
        mark,
        processNumber,
        niceClasses,
        status,
        holder,
      };
    })
    .filter((r) => r.mark.length >= 2);

  return {
    records,
    totalProcesses: Math.max(totalProcesses, records.length),
  };
}

/**
 * Queries Infosimples `inpi/marcas` REST API v2.
 * Docs: https://infosimples.com/consultas/inpi-marcas/
 */
export async function queryInfosimplesInpiMarcas(
  input: {
    token: string;
    marca: string;
    niceClasses?: number[];
    pedidosVivos?: boolean;
    pesquisaTextual?: 'exata' | 'radical';
    pagina?: number;
    bypassCache?: boolean;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<InfosimplesInpiResult | InfosimplesInpiError> {
  const cleanMarca = input.marca.trim();
  const classes = input.niceClasses ?? [];
  const key = cacheKeyFor(cleanMarca, classes);

  if (!input.bypassCache) {
    const hit = queryCache.get(key);
    if (hit && Date.now() < hit.expiresAt) {
      return {
        ok: true,
        records: hit.records,
        totalProcesses: hit.totalProcesses,
        cached: true,
        codeMessage: hit.codeMessage,
      };
    }
  }

  const body = new URLSearchParams();
  body.set('token', input.token.trim());
  body.set('marca', cleanMarca);
  body.set('pedidos_vivos', input.pedidosVivos === false ? '0' : '1');
  body.set('pesquisa_textual', input.pesquisaTextual ?? 'radical');
  body.set('timeout', '30');
  if (input.pagina && input.pagina > 1) {
    body.set('pagina', String(input.pagina));
  }
  // Infosimples accepts a single NCL class filter when narrowed to 1 class; for multiple classes
  // we query broadly across INPI and score exact vs related Nice classes locally in searchTrademarks().
  if (classes.length === 1 && classes[0] >= 1 && classes[0] <= 45) {
    body.set('ncl', String(classes[0]).padStart(2, '0'));
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 18_000);
  try {
    const res = await fetchImpl(INFOSIMPLES_INPI_MARCAS_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: body.toString(),
      signal: ctrl.signal,
    });

    const json = (await res.json().catch(() => null)) as {
      code?: number;
      code_message?: string;
      errors?: string[];
      data?: unknown;
    } | null;

    if (!res.ok || !json) {
      return {
        ok: false,
        httpStatus: res.status,
        message: `Infosimples INPI respondeu HTTP ${res.status}.`,
      };
    }

    const code = Number(json.code ?? 0);
    const codeMessage = String(json.code_message ?? '').trim();

    // Code 200 = success with data; Code 612 = query succeeded at INPI and returned zero matches ("nada consta")
    if (code === 200 || code === 612) {
      const parsed =
        code === 612 ? { records: [], totalProcesses: 0 } : parseInfosimplesInpiPayload(json);

      if (queryCache.size >= MAX_CACHE_ENTRIES) {
        const oldest = queryCache.keys().next().value;
        if (oldest) queryCache.delete(oldest);
      }
      queryCache.set(key, {
        records: parsed.records,
        totalProcesses: parsed.totalProcesses,
        codeMessage: codeMessage || 'Consulta processada com sucesso',
        expiresAt: Date.now() + CACHE_TTL_MS,
      });

      return {
        ok: true,
        records: parsed.records,
        totalProcesses: parsed.totalProcesses,
        cached: false,
        codeMessage: codeMessage || 'Consulta processada com sucesso',
      };
    }

    const errDetail =
      (Array.isArray(json.errors) && json.errors.length > 0 ? json.errors.join(' · ') : '') ||
      codeMessage ||
      `Código Infosimples ${code}`;
    return {
      ok: false,
      httpStatus: res.status,
      apiCode: code,
      message: errDetail,
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 0,
      message: err instanceof Error ? err.message : 'Timeout ao consultar Infosimples INPI.',
    };
  } finally {
    clearTimeout(timer);
  }
}
