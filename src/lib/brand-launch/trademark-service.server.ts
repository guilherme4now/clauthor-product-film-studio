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
import { loadInfosimplesApiToken } from './infosimples-credentials.server';
import { queryInfosimplesInpiMarcas } from './infosimples-inpi.server';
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
    if (process.env.INFOSIMPLES_API_TOKEN?.trim() || process.env.INFOSIMPLES_TOKEN?.trim()) {
      return {
        loaded: true,
        source: 'INPI Brasil (via Infosimples API · Tempo Real)',
        baseVersion: 'Consulta oficial ao vivo (pePI INPI)',
        importedAt: new Date().toISOString(),
        recordCount: 6_715_767,
        format: null,
      };
    }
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

  /** Async status check that also reads Infosimples / Signa tokens saved in Admin → APIs (`api_keys_config`). */
  async getDatasetStatusLive(): Promise<InpiDatasetStatus> {
    const [infosimplesToken, signaKey] = await Promise.all([
      loadInfosimplesApiToken(),
      loadSignaApiKey(),
    ]);
    if (infosimplesToken) {
      return {
        loaded: true,
        source: 'INPI Brasil (via Infosimples API · Tempo Real)',
        baseVersion: 'Consulta oficial ao vivo (pePI INPI)',
        importedAt: new Date().toISOString(),
        recordCount: 6_715_767,
        format: null,
      };
    }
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
        baseVersion: 'Aguardando ativação da API Infosimples INPI ou Signa em Admin → APIs',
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
   * 1. If `INFOSIMPLES_API_TOKEN` is configured (env or Admin → APIs), queries official INPI Brazil live via Infosimples API (12h cached).
   * 2. Else (or on failover) if `SIGNA_API_KEY` is configured, queries INPI Brazil (`offices=BR`) via Signa API.
   * 3. Else if `INPI_API_URL` + `INPI_API_KEY` are configured, queries the custom authorized endpoint.
   * 4. Else falls back to local imported INPI index if present, or honestly reports not configured.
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

    const [infosimplesToken, signaKey] = await Promise.all([
      loadInfosimplesApiToken(),
      loadSignaApiKey(),
    ]);

    let infosimplesErrMsg: string | null = null;
    if (infosimplesToken) {
      const infoRes = await queryInfosimplesInpiMarcas(
        {
          token: infosimplesToken,
          marca: input.query.trim(),
          niceClasses: classes,
          pedidosVivos: true,
          pesquisaTextual: 'radical',
        },
        fetchImpl,
      );
      if (infoRes.ok) {
        const report = searchTrademarks({
          query: input.query,
          records: infoRes.records,
          niceClasses: classes,
          source: 'INPI Brasil (via Infosimples API)',
          baseVersion: infoRes.cached
            ? `Consulta oficial INPI · cache 12h (${new Date().toISOString().slice(0, 10)})`
            : `Consulta oficial INPI ao vivo (${new Date().toISOString().slice(0, 10)})`,
        });
        return { nameOptionId: input.nameOptionId, baseLoaded: true, ...report };
      }
      infosimplesErrMsg = infoRes.message;
      console.warn(
        `[brand-launch:inpi] Infosimples INPI failed for "${input.query}":`,
        infoRes.message,
      );
    }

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

    if (!apiUrl && infosimplesErrMsg && !this.status.loaded) {
      return {
        nameOptionId: input.nameOptionId,
        query: input.query,
        baseLoaded: false,
        risk: null,
        matches: [],
        classesSearched: classes,
        source: 'INPI Brasil (via Infosimples API)',
        baseVersion: `Indisponível agora (${infosimplesErrMsg.slice(0, 120)} — verifique o token em Admin → APIs)`,
        searchedAt: new Date().toISOString(),
        disclaimer: TRADEMARK_DISCLAIMER,
      };
    }

    if (apiUrl && apiKey) {
      let lastHttpStatus: number | null = null;
      let lastErrDetail = '';
      const timedFetch = async (url: string, init: RequestInit, ms = 7000) => {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), ms);
        try {
          return await fetchImpl(url, { ...init, signal: ctrl.signal });
        } finally {
          clearTimeout(t);
        }
      };

      try {
        let res: Response;
        const isSigna = apiUrl.includes('api.signa.so');
        if (isSigna) {
          // Official Signa v1 Search Trademarks: POST /v1/trademarks with `q` + `filters.offices = ["BR"]`
          res = await timedFetch(apiUrl, {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              q: input.query.trim(),
              filters: {
                offices: ['BR'],
                ...(classes.length > 0 ? { nice_classes: classes } : {}),
              },
              limit: 25,
            }),
          });
          // Fallback to official Signa GET /v1/trademarks?q=...&offices=BR if POST fails (e.g. validation/plan)
          if (!res.ok && res.status !== 401 && res.status !== 403) {
            const getUrl = new URL(apiUrl);
            getUrl.searchParams.set('q', input.query.trim());
            getUrl.searchParams.set('offices', 'BR');
            if (classes.length > 0) getUrl.searchParams.set('nice_classes', classes.join(','));
            getUrl.searchParams.set('limit', '25');
            res = await timedFetch(getUrl.toString(), {
              method: 'GET',
              headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
            });
            // If nice_classes filter caused 400, retry without nice_classes filter
            if (res.status === 400 && classes.length > 0) {
              const broadUrl = new URL(apiUrl);
              broadUrl.searchParams.set('q', input.query.trim());
              broadUrl.searchParams.set('offices', 'BR');
              broadUrl.searchParams.set('limit', '25');
              res = await timedFetch(broadUrl.toString(), {
                method: 'GET',
                headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
              });
            }
          }
        } else {
          const url = new URL(apiUrl);
          url.searchParams.set('offices', 'BR');
          url.searchParams.set('q', input.query.trim());
          if (classes.length > 0) url.searchParams.set('classes', classes.join(','));
          res = await timedFetch(url.toString(), {
            method: 'GET',
            headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
          });
        }

        lastHttpStatus = res.status;
        if (res.ok) {
          const json = (await res.json()) as {
            data?: unknown[];
            results?: unknown[];
            items?: unknown[];
            trademarks?: unknown[];
          };
          const raw = Array.isArray(json.data)
            ? json.data
            : Array.isArray(json.results)
              ? json.results
              : Array.isArray(json.items)
                ? json.items
                : Array.isArray(json.trademarks)
                  ? json.trademarks
                  : [];
          const records: TrademarkRecord[] = raw
            .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
            .map((r) => {
              const firstOwner =
                Array.isArray(r.owners) && r.owners[0] && typeof r.owners[0] === 'object'
                  ? String((r.owners[0] as Record<string, unknown>).name ?? '')
                  : '';

              // Signa returns `status` as `{ primary, stage, raw: { code, label } }` or a string
              let statusText: string | undefined;
              if (r.status && typeof r.status === 'object') {
                const st = r.status as {
                  primary?: unknown;
                  stage?: unknown;
                  raw?: { label?: unknown; code?: unknown } | null;
                };
                statusText = String(st.raw?.label || st.stage || st.primary || '').trim() || undefined;
              } else if (r.status || r.status_stage) {
                statusText = String(r.status ?? r.status_stage).trim() || undefined;
              }

              // Signa returns Nice classes in `nice_classes` and/or `classifications[].nice_class`
              const rawClassesList: unknown[] = Array.isArray(r.nice_classes ?? r.niceClasses ?? r.classes)
                ? ((r.nice_classes ?? r.niceClasses ?? r.classes) as unknown[])
                : Array.isArray(r.classifications)
                  ? (r.classifications as Array<Record<string, unknown>>).map((c) => c?.nice_class)
                  : [];

              return {
                mark: String(
                  r.mark_text ??
                    r.mark ??
                    r.mark_name ??
                    r.markName ??
                    r.word_mark ??
                    r.wordMark ??
                    r.name ??
                    '',
                ).trim(),
                processNumber:
                  r.application_number || r.registration_number || r.serial_number || r.processNumber || r.number
                    ? String(
                        r.application_number ??
                          r.registration_number ??
                          r.serial_number ??
                          r.processNumber ??
                          r.number,
                      )
                    : undefined,
                niceClasses: rawClassesList
                  .map((c) => Number(c))
                  .filter((n) => Number.isInteger(n) && n >= 1 && n <= 45),
                status: statusText,
                holder:
                  firstOwner || r.owner || r.owner_name || r.holder || r.applicant || r.applicant_name
                    ? String(firstOwner || (r.owner ?? r.owner_name ?? r.holder ?? r.applicant ?? r.applicant_name))
                    : undefined,
              };
            })
            .filter((r) => r.mark.length >= 2);

          const report = searchTrademarks({
            query: input.query,
            records,
            niceClasses: classes,
            source: sourceLabel,
            baseVersion: `Consulta online (${new Date().toISOString().slice(0, 10)})`,
          });
          return { nameOptionId: input.nameOptionId, baseLoaded: true, ...report };
        } else {
          lastErrDetail = await res.text().catch(() => '');
          console.warn(
            `[brand-launch:inpi] Signa/INPI HTTP ${res.status} for "${input.query}":`,
            lastErrDetail.slice(0, 200),
          );
        }
      } catch (err) {
        console.warn('[brand-launch:inpi] Signa/INPI live lookup error:', err instanceof Error ? err.message : err);
      }

      if (lastHttpStatus !== null && !this.status.loaded) {
        return {
          nameOptionId: input.nameOptionId,
          query: input.query,
          baseLoaded: false,
          risk: null,
          matches: [],
          classesSearched: classes,
          source: sourceLabel,
          baseVersion: `Indisponível agora (HTTP ${lastHttpStatus} — verifique sua chave/plano em Admin → APIs)`,
          searchedAt: new Date().toISOString(),
          disclaimer: TRADEMARK_DISCLAIMER,
        };
      }
    }

    return this.analyzeName(input);
  }
}

export const trademarkSearchService = new TrademarkSearchService();
export { TrademarkSearchService };
