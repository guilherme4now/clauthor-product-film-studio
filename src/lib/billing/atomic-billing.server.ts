import { isPaymentAfterCutover } from './payment-integrity';
import { createServiceClient } from '@/lib/backend/clients.server';

export type BillingDelta = {
  userId: string; actorId?: string; event: string; detail: string;
  tokens?: number; credits?: number; plan?: string; provider?: string; customer?: string;
  activate?: boolean; subscription?: string; eventAt?: number; status?: string; confirmedPaidAt?: string;
};
export async function applyBillingDelta(input: BillingDelta) {
  if (['mp_token_purchase','mp_credit_purchase','mp_plan_pix','mp_plan_subscription','mp_addon_purchase','mercadopago_pix_album_paid'].includes(input.event)) {
    // Do not replay charges predating the controlled rollout, including historical
    // approvals that lack a durable credit record. Do not infer a cutover date.
    if (!/^mp:\d+$/.test(input.detail) || !isPaymentAfterCutover(input.confirmedPaidAt, process.env.BILLING_CREDIT_CUTOVER_AT)) {
      throw new Error('payment_requires_manual_reconciliation');
    }
  }
  const tokens = input.tokens ?? 0, credits = input.credits ?? 0;
  if (!Number.isSafeInteger(tokens) || tokens < 0 || !Number.isSafeInteger(credits) || (credits < 0 && !['admin_video_credits_adjusted','album_video_credit_debit','ad_video_credit_debit'].includes(input.event))) throw new Error('Invalid billing delta');
  const { data, error } = await createServiceClient().rpc('billing_apply_delta', {
    p_user: input.userId, p_actor: input.actorId ?? input.userId, p_event: input.event, p_detail: input.detail,
    p_tokens: tokens, p_credits: credits, ...(input.plan ? {p_plan:input.plan}:{}),
    ...(input.provider ? {p_provider:input.provider}:{}), ...(input.customer ? {p_customer:input.customer}:{}),
    p_activate: input.activate ?? false, ...(input.subscription ? {p_subscription:input.subscription}:{}),
    p_event_at:input.eventAt ?? 0, ...(input.status ? {p_status:input.status}:{}),
  });
  if (error || !data) throw new Error('Atomic billing operation failed: ' + (error?.message ?? 'empty response'));
  return data as unknown as {duplicate:boolean;verified?:boolean;ignored?:boolean;tokensLimit:number;credits:number};
}

