import { createServiceClient } from '@/lib/backend/clients.server';
import type { Json } from '@/integrations/supabase/types';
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
  providerConfirmed?: boolean;
  paidAt?: string;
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

const EMPTY_LEDGER: PaymentsLedgerStore = { version: 1, records: [] };

export function normalizeMercadoPagoStatus(rawStatus?: string | null): NormalizedPaymentStatus {
  const clean = String(rawStatus ?? '').trim().toLowerCase();
  if (clean === 'approved') return 'approved';
  if (clean === 'authorized') return 'pending';
  if (clean === 'in_process' || clean === 'in_mediation') return 'in_process';
  if (clean === 'rejected') return 'rejected';
  if (clean === 'cancelled' || clean === 'canceled') return 'cancelled';
  if (clean === 'refunded' || clean === 'charged_back') return 'refunded';
  return 'pending';
}

/** Legacy storage is read-only after deployment. New records are durable, isolated DB rows. */
export async function listPaymentLedgerRecords(): Promise<PaymentLedgerRecord[]> {
  const rows: PaymentLedgerRecord[] = [];
  const admin = createServiceClient();
  for (let offset = 0;; offset += 500) {
    const { data, error } = await admin.from('billing_payment_records').select('record').order('provider').order('external_id').range(offset, offset + 499);
    if (error) {
      const missing = ['42P01', 'PGRST205'].includes(error.code ?? '');
      throw new Error(missing ? 'billing_ledger_missing' : 'billing_ledger_read_failed');
    }
    for (const row of data ?? []) rows.push(row.record as unknown as PaymentLedgerRecord);
    if ((data?.length ?? 0) < 500) break;
  }
  const legacy = await storageProvider.readJson<PaymentsLedgerStore>(LEDGER_PATH, EMPTY_LEDGER).catch(() => EMPTY_LEDGER);
  const byId = new Map((Array.isArray(legacy.records) ? legacy.records : []).map(r => [r.provider + ':' + r.externalId, r]));
  for (const row of rows) byId.set(row.provider + ':' + row.externalId, row);
  return [...byId.values()].sort((a,b) => b.createdAt.localeCompare(a.createdAt));
}
export async function upsertPaymentLedgerRecord(
  input: Omit<PaymentLedgerRecord, 'id' | 'createdAt' | 'updatedAt' | 'history'> & { historyDetail?: string },
): Promise<PaymentLedgerRecord | null> {
  const now = new Date().toISOString();
  // Keep the same ID/fiscal metadata if this is a historical payment being updated.
  const legacy = await storageProvider.readJson<PaymentsLedgerStore>(LEDGER_PATH, EMPTY_LEDGER);
  const existing = (Array.isArray(legacy.records) ? legacy.records : []).find(r => r.provider === input.provider && r.externalId === input.externalId);
  const record: PaymentLedgerRecord = {
    ...existing, ...input, id: existing?.id ?? crypto.randomUUID(), createdAt: existing?.createdAt ?? now, updatedAt: now,
    nfseStatus: input.nfseStatus ?? existing?.nfseStatus ?? (input.fiscal ? 'pending_issuer_config' : 'not_requested'),
    history: [...(existing?.history ?? []), { status: input.status, detail: input.historyDetail || 'Atualização do provedor', at: now }],
  };
  const { data,error } = await createServiceClient().rpc('billing_upsert_payment', { p_provider:input.provider, p_external_id:input.externalId, p_record:record as unknown as Json });
  if (error || !data) throw new Error('Não foi possível registrar o pagamento no histórico.');
  return data as unknown as PaymentLedgerRecord;
}

// Admin-only read path. Never grants credits, changes a payment or replays old records.
// If the database is unavailable, a readable legacy archive may be shown as a
// clearly marked partial history, not a replacement for the financial ledger.
export async function readAdminPaymentLedger(): Promise<{ records: PaymentLedgerRecord[]; complete: boolean; message: string | null }> {
  try { return { records: await listPaymentLedgerRecords(), complete: true, message: null }; }
  catch (error) {
    const missing = error instanceof Error && error.message === 'billing_ledger_missing';
    const message = missing
      ? 'Tabela financeira billing_payment_records não encontrada. Verifique a implantação da migração atomic-billing no Lovable.'
      : 'Não foi possível consultar a tabela financeira. Verifique a conexão e as permissões do servidor.';
    console.error('[admin-finance]', missing ? 'ledger_schema_missing' : 'ledger_read_failed');
    try {
      const { data, error: storageError } = await createServiceClient().storage.from('squad-attachments').download(LEDGER_PATH);
      if (storageError || !data) return { records: [], complete: false, message };
      const legacy = JSON.parse(await data.text()) as Partial<PaymentsLedgerStore>;
      const records = Array.isArray(legacy.records) ? legacy.records.filter(row => row && typeof row.externalId === 'string' && typeof row.createdAt === 'string') : [];
      return { records, complete: false, message };
    } catch { return { records: [], complete: false, message }; }
  }
}
