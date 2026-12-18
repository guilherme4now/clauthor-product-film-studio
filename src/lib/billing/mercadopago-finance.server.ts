import { mpFetch, resolveMpAccessToken } from './mp-store.server';
import { resolveMpCheckoutReference } from './mp-checkout-intent.server';
import { listPaymentLedgerRecords } from './payments-ledger.server';
import { reconcileMpPayments, subscriptionSummary, type MpFinancePayment, type MpSubscription } from './mercadopago-finance';

export async function readMpSubscription(userId: string, provider?: string | null, customer?: string | null) {
  if (provider !== 'mercadopago_subscription' || !customer || !/^mp-sub:[A-Za-z0-9]+$/.test(customer)) return null;
  const id = customer.slice(7);
  const token = await resolveMpAccessToken();
  if (!token) throw new Error('Mercado Pago indisponível');
  const result = await mpFetch<MpSubscription & { id?: string; external_reference?: string }>(token, 'preapproval/' + encodeURIComponent(id));
  if (!result.ok || result.json.id !== id) throw new Error('Assinatura indisponível');
  const owner = await resolveMpCheckoutReference(result.json.external_reference);
  if (!owner || owner.userId !== userId || owner.grant?.kind !== 'plan' || (!owner.legacy && owner.method !== 'subscription')) throw new Error('Assinatura não identificada');
  return subscriptionSummary(result.json);
}

export async function readMpReconciliation() {
  const token = await resolveMpAccessToken();
  if (!token) throw new Error('Mercado Pago não configurado');
  const ledger = await listPaymentLedgerRecords();
  const end = new Date().toISOString();
  const begin = new Date(Date.parse(end) - 30 * 86400000).toISOString();
  const rows: MpFinancePayment[] = [];
  let complete = false;
  for (let offset = 0; offset < 250; offset += 50) {
    const query = new URLSearchParams({ sort: 'date_created', criteria: 'desc', range: 'date_created', begin_date: begin, end_date: end, limit: '50', offset: String(offset) });
    type Page = { results?: MpFinancePayment[]; paging?: { total?: number } };
    const result = await mpFetch<Page | Page[]>(token, 'v1/payments/search?' + query);
    const page = Array.isArray(result.json) ? result.json[0] : result.json;
    if (!result.ok || !Array.isArray(page?.results)) throw new Error('Consulta de pagamentos indisponível');
    rows.push(...page.results);
    if (typeof page.paging?.total === 'number' && rows.length >= page.paging.total) { complete = true; break; }
    if (page.results.length < 50) break;
  }
  return reconcileMpPayments(rows, ledger, complete, begin, end);
}
