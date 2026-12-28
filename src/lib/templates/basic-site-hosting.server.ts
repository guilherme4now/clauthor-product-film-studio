import { createServiceClient } from '@/lib/backend/clients.server';
import { BASIC_SITE_HOSTING, basicHostingPaymentState, claimBasicHostingBinding, sameBasicHostingBinding, type BasicHostingBinding, type HostingPayment } from '@/lib/billing/site-hosting-offer';

export type BasicHostingAccess = 'active' | 'purchase_required' | 'review';
/** Read immutable confirmed payment events rather than trusting the last mutable add-on row.
 * Legacy CRM purchases are never treated as this SKU; refunds and expiry are checked on every read.
 */
export async function readBasicHostingAccess(userId: string): Promise<BasicHostingAccess> {
  const client = createServiceClient();
  const { data, error } = await client.from('billing_payment_records').select('record,external_id')
    .eq('provider', 'mercadopago').eq('record->>userId', userId).eq('record->>productId', BASIC_SITE_HOSTING.id)
    .order('record->>paidAt', {ascending:false, nullsFirst:false}).limit(20);
  if (error) return 'review';
  let needsReview = false;
  for (const row of data ?? []) {
    const record = row.record as unknown as HostingPayment;
    if (record.status === 'refunded' || record.status === 'cancelled' || record.status === 'rejected') continue;
    if (record.status !== 'approved') { needsReview = true; continue; }
    if (record.externalId !== row.external_id || !/^\d+$/.test(row.external_id)) { needsReview = true; continue; }
    const grant = await client.from('subscription_events').select('id').eq('profile_id', userId)
      .eq('event', 'mp_addon_purchase').eq('detail', 'mp:'+row.external_id).maybeSingle();
    if (grant.error) { needsReview = true; continue; }
    const state = basicHostingPaymentState(userId, record, !!grant.data);
    if (state === 'active') return 'active';
    if (state === 'review') needsReview = true;
  }
  return needsReview ? 'review' : 'purchase_required';
}

const pathFor = (ownerId: string) => `system/billing/site-hosting-basic/${encodeURIComponent(ownerId)}.json`;
const bucket = () => createServiceClient().storage.from('squad-attachments');
async function readBinding(ownerId: string): Promise<BasicHostingBinding | null> {
  const { data, error } = await bucket().download(pathFor(ownerId));
  if (error) {
    const code = String((error as {statusCode?:string|number}).statusCode ?? '');
    if (code === '404' || /^object not found$/i.test(error.message)) return null;
    throw new Error('Não foi possível verificar o site vinculado. Não faça outro pagamento.');
  }
  if (!data) throw new Error('Hospedagem indisponível.');
  const value = JSON.parse(await data.text()) as BasicHostingBinding;
  if (value.ownerId !== ownerId || !value.projectId) throw new Error('Vínculo de hospedagem inválido.');
  return value;
}

/** Create-only storage key arbitrates concurrent publication across workers. One paid
 * hosting account is bound to one project; renewals keep this binding.
 */
export async function bindBasicHosting(ownerId: string, projectId: string): Promise<BasicHostingBinding> {
  if (await readBasicHostingAccess(ownerId) !== 'active') throw new Error('Hospedagem sem pagamento confirmado.');
  return claimBasicHostingBinding({ownerId,projectId}, {
    read: () => readBinding(ownerId),
    create: async (wanted) => {
      const result = await bucket().upload(pathFor(ownerId), new Blob([JSON.stringify(wanted)], {type:'application/json'}), {upsert:false,contentType:'application/json'});
      return !result.error;
    },
  });
}

export async function isBasicSiteOnline(binding: BasicHostingBinding): Promise<boolean> {
  if (!binding?.ownerId || !binding.projectId) return false;
  try {
    const [stored,access] = await Promise.all([readBinding(binding.ownerId),readBasicHostingAccess(binding.ownerId)]);
    return !!stored && sameBasicHostingBinding(stored,binding) && access === 'active';
  } catch { return false; }
}
