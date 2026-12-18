import type { ConfirmedPayment } from './confirmed-revenue';

export function isConfirmedPayment(row: ConfirmedPayment, now = Date.now()): boolean {
  const paidAt = Date.parse(row.paidAt ?? '');
  return row.status === 'approved' && row.providerConfirmed === true &&
    Number.isFinite(paidAt) && paidAt <= now &&
    Number.isFinite(row.amountBrl) && row.amountBrl > 0;
}

export function isStripeCustomer(provider: unknown, customer: unknown): customer is string {
  return provider === 'stripe' && typeof customer === 'string' && /^cus_[A-Za-z0-9]+$/.test(customer);
}

export type MpSubscription = {
  status?: string;
  next_payment_date?: string;
  auto_recurring?: { transaction_amount?: number; currency_id?: string; frequency?: number; frequency_type?: string };
  payment_method_id?: string;
};

export function subscriptionSummary(pre: MpSubscription) {
  const recurring = pre.auto_recurring;
  const active = pre.status === 'authorized';
  const date = Date.parse(pre.next_payment_date ?? '');
  return {
    status: pre.status === 'authorized' || pre.status === 'pending' || pre.status === 'paused' || pre.status === 'cancelled' ? pre.status : 'unknown' as const,
    date: active && Number.isFinite(date) ? new Date(date).toISOString() : null,
    amountCents: active && recurring?.currency_id === 'BRL' ? cents(recurring.transaction_amount) : null,
    interval: recurring?.frequency_type === 'months' && recurring.frequency === 12 ? 'year' as const :
      recurring?.frequency_type === 'months' && recurring.frequency === 1 ? 'month' as const : null,
    method: typeof pre.payment_method_id === 'string' && /^[a-z0-9_-]{1,40}$/i.test(pre.payment_method_id) ? pre.payment_method_id : null,
  };
}
function cents(n: unknown): number | null {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export type MpFinancePayment = {
  id?: number | string; status?: string; currency_id?: string; date_created?: string;
  transaction_amount?: number; transaction_amount_refunded?: number;
  transaction_details?: { net_received_amount?: number };
  fee_details?: { amount?: number }[];
  money_release_date?: string; money_release_status?: string;
};

export function reconcileMpPayments(rows: readonly MpFinancePayment[], ledger: readonly (ConfirmedPayment & { createdAt?: string })[], complete: boolean, begin: string, end: string) {
  const known = new Map(ledger.filter(p => p.provider === 'mercadopago' && /^\d+$/.test(p.externalId)).map(p => [p.externalId, p]));
  const seen = new Set<string>();
  let unmatched = 0, netCents = 0, feeCents = 0, refundCents = 0, grossCents = 0, approved = 0;
  let netMissing = 0, feeMissing = 0, refundMissing = 0;
  const details = [];
  for (const p of rows) {
    const id = String(p.id ?? '');
    if (!/^\d+$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    const local = known.get(id);
    if (!local) { unmatched++; continue; }
    const amount = cents(p.transaction_amount);
    const refund = cents(p.transaction_amount_refunded);
    const net = cents(p.transaction_details?.net_received_amount);
    const fees = Array.isArray(p.fee_details) && p.fee_details.every(f => cents(f.amount) !== null)
      ? p.fee_details.reduce((total, f) => total + cents(f.amount)!, 0) : null;
    const status = p.status === 'authorized' ? 'pending' : p.status === 'charged_back' ? 'refunded' : p.status === 'in_mediation' ? 'in_process' : p.status;
    const confirmed = p.status === 'approved' && p.currency_id === 'BRL' && amount !== null && amount > 0 && refund === 0;
    const difference = status !== local.status || p.currency_id !== 'BRL' || amount === null || amount !== cents(local.amountBrl) ||
      (p.status === 'approved' && (!confirmed || !isConfirmedPayment(local)));
    if (confirmed) {
      approved++; grossCents += amount!;
      if (net === null) netMissing++; else netCents += net;
      if (fees === null) feeMissing++; else feeCents += fees;
    }
    if (p.currency_id === 'BRL') { if (refund === null) refundMissing++; else refundCents += refund; }
    details.push({ id, status: p.status ?? 'unknown', difference, netCents: p.currency_id === 'BRL' ? net : null,
      feeCents: p.currency_id === 'BRL' ? fees : null, refundCents: p.currency_id === 'BRL' ? refund : null,
      releaseDate: Number.isFinite(Date.parse(p.money_release_date ?? '')) ? p.money_release_date! : null,
      releaseStatus: ['released', 'pending'].includes(p.money_release_status ?? '') ? p.money_release_status! : null });
  }
  return { complete, begin, end, unmatched, approved, grossCents, netCents, feeCents, refundCents, netMissing, feeMissing, refundMissing, details,
    missing: ledger.filter(p => p.provider === 'mercadopago' && p.createdAt && Date.parse(p.createdAt) >= Date.parse(begin) && Date.parse(p.createdAt) <= Date.parse(end) && !seen.has(p.externalId)).map(p => p.externalId) };
}
