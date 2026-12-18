/** Server-side checks shared by the independent Mercado Pago confirmation paths. */
export type MercadoPagoReceipt = {
  id?: string | number;
  status?: string;
  currency_id?: string;
  transaction_amount?: number;
  transaction_amount_refunded?: number;
  payment_method_id?: string;
  payment_type_id?: string;
  date_approved?: string;
  external_reference?: string;
  metadata?: {
    user_id?: string;
    album_id?: string;
    offer_id?: string;
    posts_count?: number | string;
    amount_brl?: number;
  };
};

export function hasExactPaidAmount(payment: MercadoPagoReceipt, expectedBrl: number): boolean {
  const amount = payment.transaction_amount;
  const refunded = payment.transaction_amount_refunded ?? 0;
  return payment.status === 'approved' && payment.currency_id === 'BRL' &&
    typeof amount === 'number' && Number.isFinite(amount) && amount > 0 &&
    typeof expectedBrl === 'number' && Number.isFinite(expectedBrl) && expectedBrl > 0 &&
    Math.round(amount * 100) === Math.round(expectedBrl * 100) && refunded === 0;
}

export function isAllowedMercadoPagoMethod(payment: MercadoPagoReceipt): boolean {
  return payment.payment_method_id === 'pix' || payment.payment_type_id === 'credit_card';
}

/** Missing or invalid cutover must fail closed. Old receipts require manual reconciliation. */
export function isPaymentAfterCutover(paidAt: unknown, cutover: unknown): boolean {
  if (typeof paidAt !== 'string' || typeof cutover !== 'string') return false;
  // Require explicit timezone so different server instances interpret the same boundary.
  const zoned = /(?:Z|[+-]\d{2}:\d{2})$/i;
  if (!zoned.test(paidAt) || !zoned.test(cutover)) return false;
  const paid = Date.parse(paidAt), start = Date.parse(cutover);
  return Number.isFinite(paid) && Number.isFinite(start) && paid >= start;
}

export function isBillingCutoverConfigured(cutover: unknown, now = Date.now()): boolean {
  return Number.isFinite(now) && isPaymentAfterCutover(new Date(now).toISOString(), cutover);
}

export function verifiedAlbumPayment(
  payment: MercadoPagoReceipt, expected: {userId: string; albumId: string; paymentId: string; reference?: string},
): boolean {
  const m = payment.metadata;
  return /^\d+$/.test(expected.paymentId) && String(payment.id ?? '') === expected.paymentId &&
    Boolean(expected.userId && expected.albumId && m?.offer_id) &&
    m?.user_id === expected.userId && m.album_id === expected.albumId &&
    Number.isSafeInteger(Number(m.posts_count)) && Number(m.posts_count) >= 1 && Number(m.posts_count) <= 1000 &&
    typeof m.amount_brl === 'number' && hasExactPaidAmount(payment, m.amount_brl) &&
    isAllowedMercadoPagoMethod(payment) &&
    (expected.reference === undefined || payment.external_reference === expected.reference);
}

export function mercadoPagoPaymentKey(paymentId: string): string {
  if (!/^\d+$/.test(paymentId)) throw new Error('invalid_mp_payment_id');
  return `mp:${paymentId}`;
}

/** Staging callbacks must use a server-configured, non-production HTTPS origin. */
export function stagingBillingOrigin(mode: unknown, origin: unknown): string | undefined {
  if (mode !== 'staging') return undefined;
  if (typeof origin !== 'string' || !origin) throw new Error('billing_staging_origin_missing');
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
    ['clauthor.com','www.clauthor.com','clauthor-product-film-studio.lovable.app'].includes(url.hostname)) throw new Error('invalid_billing_staging_origin');
  return url.origin;
}
