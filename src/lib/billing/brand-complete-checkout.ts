import { BRAND_COMPLETE_OFFER, brandCompletePaymentReference, verifyBrandCompleteReceipt, type BrandCompleteProject } from './brand-complete-offer';
import type { MercadoPagoReceipt } from './payment-integrity';

/** Internal contract for a row returned by the proposed service-only RPCs.
 * This is not a sales endpoint; it cannot contact Mercado Pago or grant access. */
export type BrandCompleteCheckoutRow = {
  id: string; owner_id: string; project_id: string; name_id: string;
  offer_id: string; amount_cents: number; art_count: number;
  status: 'awaiting_payment' | 'paid' | 'revoked' | 'review';
  checkout_state: 'none' | 'creating' | 'created';
  checkout_method: 'pix' | 'checkout' | null;
  checkout_request_id: string | null; payment_id: string | null;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validScope(row: BrandCompleteCheckoutRow, project: BrandCompleteProject): boolean {
  return uuid.test(row.id) && uuid.test(row.owner_id) && uuid.test(row.project_id) && uuid.test(row.name_id) &&
    row.owner_id === project.ownerId && row.project_id === project.projectId && row.name_id === project.nameId &&
    row.offer_id === BRAND_COMPLETE_OFFER.id && row.amount_cents === BRAND_COMPLETE_OFFER.priceCents &&
    row.art_count === BRAND_COMPLETE_OFFER.artCount;
}

/** Only an authenticated server which just received action=start from the
 * atomic claim may build one provider request. Other callers must resume/reconcile. */
export function buildBrandCompleteCheckoutIntent(
  claim: { action: 'start' | 'resume' | 'in_flight' | 'review'; order: BrandCompleteCheckoutRow },
  project: BrandCompleteProject,
) {
  const row = claim.order;
  if (claim.action !== 'start' || !validScope(row,project) || row.status !== 'awaiting_payment' ||
      row.checkout_state !== 'creating' || row.payment_id !== null ||
      !row.checkout_request_id || !uuid.test(row.checkout_request_id) ||
      (row.checkout_method !== 'pix' && row.checkout_method !== 'checkout')) throw new Error('brand_checkout_not_claimed');
  return {
    method: row.checkout_method, idempotencyKey: row.checkout_request_id,
    externalReference: brandCompletePaymentReference(row.id),
    item: { id: BRAND_COMPLETE_OFFER.id, title: BRAND_COMPLETE_OFFER.title, quantity: 1 as const, currency_id: 'BRL' as const, unit_price: BRAND_COMPLETE_OFFER.priceCents / 100 },
    metadata: { user_id: row.owner_id, project_id: row.project_id, name_id: row.name_id, offer_id: BRAND_COMPLETE_OFFER.id },
  };
}

/** Checks an APPROVED receipt fetched by the server; the RPC then arbitrates the
 * payment id across concurrent callbacks. A provider-confirmed refund must go
 * to the receipt RPC as a revocation, rather than this approval-only predicate. */
export function verifyBrandCompleteCheckoutApproval(
  row: BrandCompleteCheckoutRow, project: BrandCompleteProject, receipt: MercadoPagoReceipt,
): boolean {
  if (!validScope(row,project) || !row.checkout_request_id || row.checkout_state === 'none' ||
      row.status === 'revoked' || row.status === 'review') return false;
  if (row.checkout_method === 'pix' ? receipt.payment_method_id !== 'pix' :
      row.checkout_method === 'checkout' ? receipt.payment_type_id !== 'credit_card' : true) return false;
  const receivedId = String(receipt.id ?? '');
  return verifyBrandCompleteReceipt({
    id:row.id,ownerId:row.owner_id,projectId:row.project_id,nameId:row.name_id,
    offerId:BRAND_COMPLETE_OFFER.id,amountCents:row.amount_cents,artCount:row.art_count,
    paymentId:row.payment_id ?? receivedId,
  },project,receipt);
}
