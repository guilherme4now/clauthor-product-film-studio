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
    return { ...this.status };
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
        source: this.status.source,
        baseVersion: this.status.baseVersion,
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
}

export const trademarkSearchService = new TrademarkSearchService();
export { TrademarkSearchService };
