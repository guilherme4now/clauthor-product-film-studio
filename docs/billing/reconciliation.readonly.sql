-- Read-only audit. Replace the email placeholder with the customer being audited.
-- Run only in the correct Clauthor project, not another workspace. No balance changes.
begin read only;
with target as (select id from auth.users where lower(email)=lower('CLIENT_EMAIL'))
select p.id,p.tokens_limit,p.tokens_used,p.tokens_reserved,
 greatest(0,p.tokens_limit-p.tokens_used-p.tokens_reserved) as available_tokens,
 floor(greatest(0,p.tokens_limit-p.tokens_used-p.tokens_reserved)/50000.0) as available_photos,p.credits as video_credits,p.subscription_status
from public.company_profiles p join target on target.id=p.id;
with target as (select id from auth.users where lower(email)=lower('CLIENT_EMAIL'))
select event,detail,created_at from public.subscription_events where profile_id in (select id from target) order by created_at desc limit 100;
with target as (select id from auth.users where lower(email)=lower('CLIENT_EMAIL'))
select event_type,metadata,created_at from public.audit_logs where user_id in (select id from target)
and event_type in ('mercadopago_pix_album_paid','mp_token_purchase','mp_credit_purchase','studio_photo_generated','studio_photo_refunded','billing_reservation_reconciliation') order by created_at desc limit 100;
-- These reports require the new schema; run after staging deployment.
-- select * from public.billing_credit_operations where profile_id=(select id from auth.users where lower(email)=lower('CLIENT_EMAIL'));
-- select id,kind,reserved_tokens,state,created_at,updated_at from public.billing_ai_reservations where profile_id=(select id from auth.users where lower(email)=lower('CLIENT_EMAIL')) order by created_at desc;
-- Payment records can include fiscal data; display only the audit fields, never the entire JSON.
-- select external_id, record->>'status' as status, record->>'amountBrl' as amount_brl,record->>'paidAt' as paid_at from public.billing_payment_records where provider='mercadopago' and external_id='PAYMENT_ID';
rollback;
