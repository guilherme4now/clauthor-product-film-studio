import { storageProvider } from '@/lib/ai/providers.server';

export type PaymentProvider = 'mercadopago' | 'stripe';

export type NormalizedPaymentStatus =
  | 'approved'
  | 'pending'
  | 'in_process'
  | 'rejected'
  | 'cancelled'
  | 'refunded';

export type FiscalPersonType = 'pf' | 'pj';

export interface FiscalCustomerData {
  personType: FiscalPersonType;
  fullName?: string;
  cpf?: string;
  companyName?: string;
  cnpj?: string;
  municipalInscription?: string;
  stateInscription?: string;
  email: string;
  address?: string;
}

export interface PaymentHistoryEntry {
  status: NormalizedPaymentStatus;
  detail: string;
  at: string;
}

export interface PaymentLedgerRecord {
  id: string;
  provider: PaymentProvider;
  externalId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  albumId?: string;
  albumTitle?: string;
  photoCount?: number;
  videoCredits?: number;
  amountBrl: number;
  totalPaidBrl?: number;
  paymentMethod: string;
  installments: number;
  installmentAmountBrl?: number;
  status: NormalizedPaymentStatus;
  statusDetail?: string;
  fiscal?: FiscalCustomerData;
  nfseStatus?: 'not_requested' | 'pending_issuer_config' | 'processing' | 'issued' | 'error';
  nfseNumber?: string;
  nfseUrl?: string;
  createdAt: string;
  updatedAt: string;
  history: PaymentHistoryEntry[];
}

interface PaymentsLedgerStore {
  version: number;
  records: PaymentLedgerRecord[];
}

const LEDGER_PATH = 'system/billing/payments-ledger.json';
const MAX_RECORDS = 1000;

const EMPTY_LEDGER: PaymentsLedgerStore = { version: 1, records: [] };

export function normalizeMercadoPagoStatus(rawStatus?: string | null): NormalizedPaymentStatus {
  const clean = String(rawStatus ?? '').trim().toLowerCase();
  if (clean === 'approved' || clean === 'authorized') return 'approved';
  if (clean === 'in_process' || clean === 'in_mediation') return 'in_process';
  if (clean === 'rejected') return 'rejected';
  if (clean === 'cancelled' || clean === 'canceled') return 'cancelled';
  if (clean === 'refunded' || clean === 'charged_back') return 'refunded';
  return 'pending';
}

export async function listPaymentLedgerRecords(): Promise<PaymentLedgerRecord[]> {
  try {
    const store = await storageProvider.readJson<PaymentsLedgerStore>(LEDGER_PATH, EMPTY_LEDGER);
    return Array.isArray(store.records) ? store.records : [];
  } catch {
    return [];
  }
}

export async function upsertPaymentLedgerRecord(
  input: Omit<PaymentLedgerRecord, 'id' | 'createdAt' | 'updatedAt' | 'history'> & {
    historyDetail?: string;
  },
): Promise<PaymentLedgerRecord | null> {
  try {
    const store = await storageProvider.readJson<PaymentsLedgerStore>(LEDGER_PATH, EMPTY_LEDGER);
    const records = Array.isArray(store.records) ? [...store.records] : [];
    const now = new Date().toISOString();

    const idx = records.findIndex(
      (r) => r.provider === input.provider && r.externalId === input.externalId,
    );

    const historyNote = input.historyDetail || `Status atualizado para ${input.status}`;

    if (idx >= 0) {
      const existing = records[idx];
      const lastEntry = existing.history[existing.history.length - 1];
      const nextHistory =
        lastEntry && lastEntry.status === input.status && lastEntry.detail === historyNote
          ? existing.history
          : [...existing.history, { status: input.status, detail: historyNote, at: now }].slice(-20);

      const updated: PaymentLedgerRecord = {
        ...existing,
        ...input,
        id: existing.id,
        userName: input.userName || existing.userName,
        userEmail: input.userEmail || existing.userEmail,
        albumId: input.albumId || existing.albumId,
        albumTitle: input.albumTitle || existing.albumTitle,
        photoCount: input.photoCount ?? existing.photoCount,
        videoCredits: input.videoCredits ?? existing.videoCredits,
        fiscal: input.fiscal || existing.fiscal,
        nfseStatus: input.nfseStatus || existing.nfseStatus,
        createdAt: existing.createdAt,
        updatedAt: now,
        history: nextHistory,
      };
      records[idx] = updated;
      await storageProvider.writeJson(LEDGER_PATH, { version: 1, records: records.slice(0, MAX_RECORDS) });
      return updated;
    }

    const created: PaymentLedgerRecord = {
      ...input,
      id: `pay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      nfseStatus: input.fiscal ? 'pending_issuer_config' : input.nfseStatus ?? 'not_requested',
      createdAt: now,
      updatedAt: now,
      history: [{ status: input.status, detail: historyNote, at: now }],
    };

    records.unshift(created);
    await storageProvider.writeJson(LEDGER_PATH, { version: 1, records: records.slice(0, MAX_RECORDS) });
    return created;
  } catch (err) {
    console.error('[payments-ledger] upsert failed', err);
    return null;
  }
}
