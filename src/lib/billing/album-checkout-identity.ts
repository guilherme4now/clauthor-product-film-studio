export type AlbumCheckoutContext = { albumId: string; title: string; sessionId?: string };
export type AlbumPaymentConfirmation = { albumId: string; sessionId?: string; paymentId: string };
export function validAlbumCheckoutId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$/.test(id);
}
export function matchesAlbumPayment(input: {userId: string; albumId: string}, payment: {metadata?: {user_id?: unknown; album_id?: unknown; offer_id?: unknown}; status?: string; transaction_amount?: number}): boolean {
  return validAlbumCheckoutId(input.albumId) && payment.metadata?.user_id === input.userId && payment.metadata?.album_id === input.albumId &&
    typeof payment.metadata?.offer_id === 'string' && payment.metadata.offer_id.length > 0 &&
    typeof payment.transaction_amount === 'number' && Number.isFinite(payment.transaction_amount) && payment.transaction_amount > 0;
}
export function canAutoResumeAlbumPayment(confirmation: AlbumPaymentConfirmation | undefined, current: AlbumCheckoutContext): boolean {
  return Boolean(confirmation?.paymentId && confirmation.albumId === current.albumId && confirmation.sessionId && confirmation.sessionId === current.sessionId);
}
