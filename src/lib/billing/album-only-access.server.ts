import { createServiceClient } from '@/lib/backend/clients.server';
import { isAlbumOnlyAccount } from './album-only-access';

const OTHER_PAID_EVENTS = [
  'mp_token_purchase', 'mp_credit_purchase', 'mp_plan_pix', 'mp_plan_subscription', 'mp_addon_purchase',
  'stripe_token_purchase', 'stripe_video_credits_purchase', 'stripe_plan_upgrade', 'stripe_plan_renewal',
  'stripe_tokens_pack_paid', 'stripe_plan_paid', 'admin_token_grant', 'admin_video_credits_adjusted',
];

/** Read-only capability check. Classifies durable new album grants; does not change legacy accounts or balances. */
export async function readAlbumOnlyAccess(userId: string): Promise<boolean> {
  const db = createServiceClient();
  const album = await db.from('billing_credit_operations').select('event').eq('profile_id', userId)
    .eq('event', 'mercadopago_pix_album_paid').gt('tokens_delta', 0).limit(1);
  if (album.error) throw new Error('Não foi possível verificar os direitos de acesso.');
  if (!album.data?.length) return false;
  const [other, legacyOther, profile, teams, roles] = await Promise.all([
    db.from('billing_credit_operations').select('event').eq('profile_id', userId).in('event', OTHER_PAID_EVENTS)
      .or('tokens_delta.gt.0,video_delta.gt.0').limit(1),
    db.from('subscription_events').select('event').eq('profile_id', userId).in('event', OTHER_PAID_EVENTS.filter(event => event !== 'mp_plan_subscription')).limit(1),
    db.from('company_profiles').select('payment_provider,subscription_status').eq('id', userId).maybeSingle(),
    db.from('user_squad_subscriptions').select('id').eq('user_id', userId).in('status', ['active','trialing']).limit(1),
    db.from('user_roles').select('role').eq('user_id', userId).eq('role', 'admin').limit(1),
  ]);
  if (other.error || legacyOther.error || profile.error || teams.error || roles.error || !profile.data) {
    throw new Error('Não foi possível verificar os direitos de acesso.');
  }
  return isAlbumOnlyAccount({
    hasAlbumPurchase: true,
    hasSeparateGrant: Boolean(other.data?.length || legacyOther.data?.length),
    hasActiveRecurringPlan: profile.data.payment_provider === 'stripe' &&
      ['active','paid','trialing'].includes(profile.data.subscription_status ?? ''),
    hasActiveTeam: Boolean(teams.data?.length),
    isPrivileged: Boolean(roles.data?.length),
  });
}
