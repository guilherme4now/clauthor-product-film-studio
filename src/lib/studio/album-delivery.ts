import { z } from 'zod';

export const deliverySceneSchema = z.object({
  id: z.string().min(1).max(180),
  title: z.string().min(1).max(200),
  src: z.string().min(1).max(2000),
  storagePath: z.string().max(400).optional(),
});
export const prepareAlbumDeliverySchema = z.object({
  sessionId: z.string().regex(/^alb_[a-zA-Z0-9_-]{1,100}$/),
  catalogAlbumId: z.string().min(1).max(160),
  scenes: z.array(deliverySceneSchema).length(15).refine(s => new Set(s.map(x => x.id)).size === 15),
  photo: z.string().regex(/^data:image\/(png|jpeg|webp);base64,/).max(8_000_000),
  title: z.string().min(1).max(200),
  category: z.enum(['produto','mulher','homem','familia','bebe','pet']),
  format: z.enum(['reels','stories','feed-4-5','feed-1-1']),
});
export type PrepareAlbumDelivery = z.infer<typeof prepareAlbumDeliverySchema>;

export async function deliveryHash(value: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('');
}

export function deliveryReferencePath(userId: string, sessionId: string, photoHash: string): string {
  return `users/${userId}/studio-albums/${sessionId}/reference-${photoHash}.png`;
}

export function validateDeliveryReceipt(payment: Record<string, unknown>, expected: {
  userId: string; sessionId: string; selectionHash: string; attemptId: string;
}): boolean {
  const m = payment['metadata'] as Record<string, unknown> | undefined;
  return /^\d+$/.test(String(payment['id'] ?? '')) && payment['status'] === 'approved' &&
    payment['currency_id'] === 'BRL' && payment['transaction_amount'] === 50 &&
    (payment['transaction_amount_refunded'] ?? 0) === 0 && payment['payment_method_id'] === 'pix' &&
    payment['external_reference'] === `album15|${expected.attemptId}` &&
    m?.['user_id'] === expected.userId && m['session_id'] === expected.sessionId &&
    m['selection_hash'] === expected.selectionHash && Number(m['posts_count']) === 15;
}