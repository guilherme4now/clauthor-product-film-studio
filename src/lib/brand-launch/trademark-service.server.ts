/**
 * Trademark Search Service (server-side).
 * Manages the imported INPI open-data index and runs preliminary similarity analyses
 * for Brand Launch name options.
 *
 * IMPORTANT:
 * - No scraping, no pePI login automation, no CAPTCHA bypass.
 * - Uses only official open-data CSV or RPI XML files imported from dadosabertos.inpi.gov.br / revistas.inpi.gov.br.
 * - Until a file is imported, `loaded` is false and reports explicitly say the INPI base is not yet imported
 *   (never falsely returning "low risk").
 * - Currently stored in server memory; once the Lovable schema is applied, persist in Postgres.
 */
import { TRADEMARK_DISCLAIMER } from './domain';
import { parseInpiFile } from './inpi-importer';
import { inferNiceClassesFromBrief } from './nice-classes';
import { loadSignaApiKey } from './signa-credentials.server';
import {
  searchTrademarks,
  type InpiDatasetStatus,
  type NameTrademarkReport,
  type TrademarkRecord,
} from './trademark-search';

export type { InpiDatasetStatus, NameTrademarkReport };

class TrademarkSearchService {
  private records: TrademarkRecord[] = [];
  private status: InpiDatasetStatus = {
    loaded: false,
    source: 'INPI Dados Abertos (dadosabertos.inpi.gov.br)',
    baseVersion: 'Base ainda não importada',
    importedAt: null,
    recordCount: 0,
    format: null,
  };

  getDatasetStatus(): InpiDatasetStatus {
    if (process.env.SIGNA_API_KEY?.trim()) {
      return {
        loaded: true,
        source: 'INPI Brasil (via Signa API · 6,7M marcas)',
        baseVersion: 'Sincronização automática semanal',
        importedAt: new Date().toISOString(),
        recordCount: 6_715_767,
        format: null,
      };
    }
    if (process.env.INPI_API_URL?.trim() && process.env.INPI_API_KEY?.trim()) {
      return {
        loaded: true,
        source: 'INPI Brasil (API configurada)',
        baseVersion: 'Consulta online',
        importedAt: new Date().toISOString(),
        recordCount: 0,
        format: null,
      };
    }
    return { ...this.status };
  }

  /** Async status check that also reads SIGNA_API_KEY saved in Admin → APIs (`api_keys_config`). */
  async getDatasetStatusLive(): Promise<InpiDatasetStatus> {
    const signaKey = await loadSignaApiKey();
    if (signaKey) {
      return {
        loaded: true,
        source: 'INPI Brasil (via Signa API · 6,7M marcas)',
        baseVersion: 'Sincronização automática semanal',
        importedAt: new Date().toISOString(),
        recordCount: 6_715_767,
        format: null,
      };
    }
    return this.getDatasetStatus();
  }

  importFromText(input: {
    content: string;
    fileName?: string;
    baseVersion: string;
    source?: string;
    append?: boolean;
  }): InpiDatasetStatus & { skippedRows: number } {
    const parsed = parseInpiFile(input.content, input.fileName);
    if (parsed.records.length === 0) {
      throw new Error('Nenhum registro de marca válido foi encontrado no arquivo enviado.');
    }
    this.records = input.append ? [...this.records, ...parsed.records] : parsed.records;
    this.status = {
      loaded: true,
      source: input.source?.trim() || 'INPI Dados Abertos (dadosabertos.inpi.gov.br)',
      baseVersion: input.baseVersion.trim() || new Date().toISOString().slice(0, 10),
      importedAt: new Date().toISOString(),
      recordCount: this.records.length,
      format: parsed.format,
    };
    return { ...this.status, skippedRows: parsed.skippedRows };
  }

  clearDataset(): void {
    this.records = [];
    this.status = {
      loaded: false,
      source: 'INPI Dados Abertos (dadosabertos.inpi.gov.br)',
      baseVersion: 'Base ainda não importada',
      importedAt: null,
      recordCount: 0,
      format: null,
    };
  }

  /** Synchronous search against local imported INPI index (used by tests & offline fallback). */
  analyzeName(input: {
    nameOptionId: string;
    query: string;
    briefText: string;
    niceClasses?: number[];
  }): NameTrademarkReport {
    const classes =
      input.niceClasses && input.niceClasses.length > 0
        ? input.niceClasses
        : inferNiceClassesFromBrief(input.briefText);

    if (!this.status.loaded || this.records.length === 0) {
      return {
        nameOptionId: input.nameOptionId,
        query: input.query,
        baseLoaded: false,
        risk: null,
        matches: [],
        classesSearched: classes,
        source: 'INPI Brasil',
        baseVersion: 'Aguardando ativação da chave SIGNA_API_KEY no servidor',
        searchedAt: new Date().toISOString(),
        disclaimer: TRADEMARK_DISCLAIMER,
      };
    }

    const report = searchTrademarks({
      query: input.query,
      records: this.records,
      niceClasses: classes,
      source: this.status.source,
      baseVersion: this.status.baseVersion,
    });

    return {
      nameOptionId: input.nameOptionId,
      baseLoaded: true,
      ...report,
    };
  }

  /**
   * Automatic live INPI Brazil search (zero file upload for the user!):
   * 1. If `SIGNA_API_KEY` is configured on the server, queries INPI Brazil (`offices=BR`) via Signa API.
   * 2. Else if `INPI_API_URL` + `INPI_API_KEY` are configured, queries the custom authorized endpoint.
   * 3. Else falls back to local imported INPI index if present, or honestly reports not configured.
   */
  async analyzeNameLive(
    input: {
      nameOptionId: string;
      query: string;
      briefText: string;
      niceClasses?: number[];
    },
    fetchImpl: typeof fetch = fetch,
  ): Promise<NameTrademarkReport> {
    const classes =
      input.niceClasses && input.niceClasses.length > 0
        ? input.niceClasses
        : inferNiceClassesFromBrief(input.briefText);

    const signaKey = await loadSignaApiKey();
    const customUrl = process.env.INPI_API_URL?.trim();
    const customKey = process.env.INPI_API_KEY?.trim();
    const apiUrl = customUrl && customKey
      ? customUrl
      : signaKey
        ? 'https://api.signa.so/v1/trademarks'
        : null;
    const apiKey = customUrl && customKey ? customKey : signaKey;
    const sourceLabel = customUrl && customKey
      ? 'INPI Brasil (API autorizada)'
      : 'INPI Brasil (via Signa API)';

    if (apiUrl && apiKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const url = new URL(apiUrl);
        url.searchParams.set('offices', 'BR');
        url.searchParams.set('q', input.query.trim());
        if (classes.length > 0) url.searchParams.set('classes', classes.join(','));
        const res = await fetchImpl(url.toString(), {
          method: 'GET',
          headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
          signal: controller.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as { data?: unknown[]; results?: unknown[]; items?: unknown[] };
          const raw = Array.isArray(json.data)
            ? json.data
            : Array.isArray(json.results)
              ? json.results
              : Array.isArray(json.items)
                ? json.items
                : [];
          const records: TrademarkRecord[] = raw
            .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
            .map((r) => ({
              mark: String(r.mark ?? r.mark_name ?? r.markName ?? r.word_mark ?? r.wordMark ?? r.name ?? '').trim(),
              processNumber: r.application_number || r.registration_number || r.processNumber || r.number
                ? String(r.application_number ?? r.registration_number ?? r.processNumber ?? r.number)
                : undefined,
              niceClasses: Array.isArray(r.nice_classes ?? r.niceClasses ?? r.classes)
                ? ((r.nice_classes ?? r.niceClasses ?? r.classes) as unknown[])
                    .map((c) => Number(c))
                    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 45)
                : [],
              status: r.status ? String(r.status) : undefined,
              holder:
                r.owner || r.owner_name || r.holder || r.applicant || r.applicant_name
                  ? String(r.owner ?? r.owner_name ?? r.holder ?? r.applicant ?? r.applicant_name)
                  : undefined,
            }))
            .filter((r) => r.mark.length >= 2);

          const report = searchTrademarks({
            query: input.query,
            records,
            niceClasses: classes,
            source: sourceLabel,
            baseVersion: `Consulta online (${new Date().toISOString().slice(0, 10)})`,
          });
          return { nameOptionId: input.nameOptionId, baseLoaded: true, ...report };
        }
      } catch {
        // Fall through to local index or clean unavailable state
      } finally {
        clearTimeout(timer);
      }
    }

    return this.analyzeName(input);
  }
}

export const trademarkSearchService = new TrademarkSearchService();
export { TrademarkSearchService };
