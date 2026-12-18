import { createServiceClient } from '@/lib/backend/clients.server';

export type BillingDelta = {
  userId: string; actorId?: string; event: string; detail: string;
  tokens?: number; credits?: number; plan?: string; provider?: string; customer?: string;
  activate?: boolean; subscription?: string; eventAt?: number; status?: string;
};
export async function applyBillingDelta(input: BillingDelta) {
  const tokens = input.tokens ?? 0, credits = input.credits ?? 0;
  if (!Number.isSafeInteger(tokens) || tokens < 0 || !Number.isSafeInteger(credits) || (credits < 0 && !['admin_video_credits_adjusted','album_video_credit_debit'].includes(input.event))) throw new Error('Invalid billing delta');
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
