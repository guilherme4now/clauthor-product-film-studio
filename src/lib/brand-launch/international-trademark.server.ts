/**
 * International Trademark Search adapter (WIPO Global Brand Database / Madrid System).
 *
 * IMPORTANT FACTUAL CONSTRAINT:
 * - WIPO Global Brand Database (branddb.wipo.int) does NOT publish a free public REST search API
 *   and is protected by an AltCha proof-of-work CAPTCHA; its Terms of Use forbid automated scraping.
 * - Therefore, this adapter NEVER scrapes or bypasses CAPTCHA and NEVER returns mock records.
 * - Real programmatic queries run ONLY when an authorized server-side credential is configured:
 *   1. `WIPO_API_URL` + `WIPO_API_KEY` (custom authorized endpoint), OR
 *   2. `SIGNA_API_KEY` (official Signa trademark API covering WIPO Madrid + 14 offices).
 * - When no credential is configured, it honestly reports `status: 'requires_credentials'` and
 *   provides the direct official WIPO Global Brand Database search URL for manual lookup.
 */
import { compareMarks, type TrademarkMatch } from './trademark-search';
import { loadSignaApiKey } from './signa-credentials.server';

export type SourceAvailabilityStatus = 'ok' | 'requires_credentials' | 'unavailable';

export type InternationalTrademarkMatch = TrademarkMatch & {
  country: string;
};

export type InternationalSearchResult = {
  source: string;
  status: SourceAvailabilityStatus;
  query: string;
  matches: InternationalTrademarkMatch[];
  officialUrl: string;
  searchedAt: string;
  message?: string;
};

export function officialWipoSearchUrl(query: string): string {
  return `https://branddb.wipo.int/en/quicksearch/results?by=brandName&v=${encodeURIComponent(query.trim())}`;
}

export function officialInpiUrl(): string {
  return 'https://busca.inpi.gov.br/pePI/';
}

export async function getInternationalApiConfig(): Promise<{
  provider: 'custom' | 'signa' | null;
  url: string | null;
  apiKey: string | null;
}> {
  const customUrl = process.env.WIPO_API_URL?.trim();
  const customKey = process.env.WIPO_API_KEY?.trim();
  if (customUrl && customKey) {
    return { provider: 'custom', url: customUrl, apiKey: customKey };
  }
  const signaKey = await loadSignaApiKey();
  if (signaKey) {
    return { provider: 'signa', url: 'https://api.signa.so/v1/trademarks', apiKey: signaKey };
  }
  return { provider: null, url: null, apiKey: null };
}

function normalizeRemoteRecords(
  query: string,
  niceClasses: number[],
  rawItems: unknown[],
): InternationalTrademarkMatch[] {
  const wanted = new Set(niceClasses);
  const out: InternationalTrademarkMatch[] = [];
  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const firstOwner =
      Array.isArray(r.owners) && r.owners[0] && typeof r.owners[0] === 'object'
        ? String((r.owners[0] as Record<string, unknown>).name ?? '')
        : '';
    const mark = String(r.mark_text ?? r.mark ?? r.markName ?? r.name ?? r.word_mark ?? '').trim();
    if (!mark) continue;
    const cmp = compareMarks(query, mark) ?? {
      reason: 'textual' as const,
      similarity: 0.7,
      text: 'Retornado na busca internacional por similaridade.',
    };
    const rawClasses = Array.isArray(r.niceClasses)
      ? r.niceClasses
      : Array.isArray(r.nice_classes)
        ? r.nice_classes
        : Array.isArray(r.classifications)
          ? (r.classifications as Array<Record<string, unknown>>).map((c) => c?.nice_class)
          : [];
    const classes = rawClasses.map((c) => Number(c)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 45);
    const sameClass = wanted.size === 0 ? true : classes.some((c) => wanted.has(c));

    let statusText: string | undefined;
    if (r.status && typeof r.status === 'object') {
      const st = r.status as { primary?: unknown; stage?: unknown; raw?: { label?: unknown } | null };
      statusText = String(st.raw?.label || st.stage || st.primary || '').trim() || undefined;
    } else if (r.status) {
      statusText = String(r.status);
    }

    out.push({
      mark,
      processNumber: r.processNumber || r.registration_number || r.ir_number || r.serial_number || r.application_number
        ? String(r.processNumber ?? r.registration_number ?? r.ir_number ?? r.serial_number ?? r.application_number)
        : undefined,
      niceClasses: classes,
      status: statusText,
      holder: firstOwner || r.holder || r.owner || r.applicant
        ? String(firstOwner || (r.holder ?? r.owner ?? r.applicant))
        : undefined,
      country: String(r.country ?? r.jurisdiction ?? r.office_code ?? r.office ?? 'WIPO/Madrid'),
      reason: cmp.reason,
      reasonText: cmp.text,
      similarity: cmp.similarity,
      sameClass,
    });
  }
  return out.sort((a, b) => Number(b.sameClass) - Number(a.sameClass) || b.similarity - a.similarity).slice(0, 25);
}

export async function searchInternationalTrademarks(
  input: {
    query: string;
    niceClasses: number[];
    configOverride?: Awaited<ReturnType<typeof getInternationalApiConfig>>;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<InternationalSearchResult> {
  const searchedAt = new Date().toISOString();
  const officialUrl = officialWipoSearchUrl(input.query);
  const cfg = input.configOverride ?? (await getInternationalApiConfig());

  if (!cfg.provider || !cfg.url || !cfg.apiKey) {
    return {
      source: 'WIPO Global Brand Database',
      status: 'requires_credentials',
      query: input.query,
      matches: [],
      officialUrl,
      searchedAt,
      message:
        'A WIPO não oferece API pública aberta sem autenticação (branddb.wipo.int usa proteção AltCha CAPTCHA). Configure SIGNA_API_KEY ou WIPO_API_URL + WIPO_API_KEY nos segredos do servidor, ou consulte diretamente no link oficial da WIPO.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const url = new URL(cfg.url);
    url.searchParams.set('q', input.query.trim());
    if (input.niceClasses.length > 0) {
      url.searchParams.set(cfg.provider === 'signa' ? 'nice_classes' : 'classes', input.niceClasses.join(','));
    }
    if (cfg.provider === 'signa') {
      url.searchParams.set('limit', '25');
    }
    let res = await fetchImpl(url.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      signal: controller.signal,
    });
    if (!res.ok && cfg.provider === 'signa' && (res.status === 400 || res.status === 404 || res.status === 405)) {
      res = await fetchImpl(cfg.url, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          q: input.query.trim(),
          ...(input.niceClasses.length > 0 ? { filters: { nice_classes: input.niceClasses } } : {}),
          limit: 25,
        }),
        signal: controller.signal,
      });
    }
    if (!res.ok) {
      return {
        source: cfg.provider === 'signa' ? 'WIPO / Madrid (via Signa API)' : 'WIPO Global Brand Database (API)',
        status: 'unavailable',
        query: input.query,
        matches: [],
        officialUrl,
        searchedAt,
        message: `A fonte internacional não respondeu corretamente (HTTP ${res.status}).`,
      };
    }
    const payload = (await res.json()) as { results?: unknown[]; data?: unknown[]; items?: unknown[] };
    const rawItems = Array.isArray(payload.results)
      ? payload.results
      : Array.isArray(payload.data)
        ? payload.data
        : Array.isArray(payload.items)
          ? payload.items
          : [];
    const matches = normalizeRemoteRecords(input.query, input.niceClasses, rawItems);
    return {
      source: cfg.provider === 'signa' ? 'WIPO / Madrid (via Signa API)' : 'WIPO Global Brand Database (API)',
      status: 'ok',
      query: input.query,
      matches,
      officialUrl,
      searchedAt,
    };
  } catch {
    return {
      source: cfg.provider === 'signa' ? 'WIPO / Madrid (via Signa API)' : 'WIPO Global Brand Database (API)',
      status: 'unavailable',
      query: input.query,
      matches: [],
      officialUrl,
      searchedAt,
      message: 'Não foi possível conectar à API internacional no momento (timeout ou indisponibilidade).',
    };
  } finally {
    clearTimeout(timer);
  }
}
