-- Deployment prerequisite: apply in the target Clauthor database BEFORE deploying this branch.
-- Run the entire script in ONE transaction managed by the migration runner.
-- This is an unapplied schema proposal for Lovable; no existing balances are changed.
create table if not exists public.billing_payment_records (
  provider text not null, external_id text not null, record jsonb not null,
  primary key (provider, external_id)
);
alter table public.billing_payment_records enable row level security;
revoke all on public.billing_payment_records from public, anon, authenticated;
grant select, insert, update on public.billing_payment_records to service_role;

create table if not exists public.billing_checkout_intents (
  id uuid primary key, request_key text unique not null, profile_id uuid not null,
  grant_data jsonb not null, created_at timestamptz not null default now()
);
alter table public.billing_checkout_intents enable row level security;
revoke all on public.billing_checkout_intents from public, anon, authenticated;
grant select, insert on public.billing_checkout_intents to service_role;

create table if not exists public.billing_subscription_bindings (
  profile_id uuid primary key references public.company_profiles(id) on delete cascade,
  subscription_id text not null unique, event_at bigint not null
);
alter table public.billing_subscription_bindings enable row level security;
revoke all on public.billing_subscription_bindings from public, anon, authenticated;
grant select, insert, update on public.billing_subscription_bindings to service_role;

-- Durable credit-operation journal: successful new grants have an atomic proof distinct from legacy events.
create table if not exists public.billing_credit_operations (
  event text not null, detail text not null, profile_id uuid not null,
  tokens_delta bigint not null, video_delta integer not null,
  created_at timestamptz not null default now(), primary key (event, detail)
);
alter table public.billing_credit_operations enable row level security;
revoke all on public.billing_credit_operations from public, anon, authenticated;
grant select, insert on public.billing_credit_operations to service_role;

create or replace function public.billing_apply_delta(
  p_user uuid, p_actor uuid, p_event text, p_detail text,
  p_tokens bigint default 0, p_credits integer default 0,
  p_plan text default null, p_provider text default null, p_customer text default null,
  p_activate boolean default false,
  p_subscription text default null, p_event_at bigint default 0,
  p_status text default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare r public.company_profiles%rowtype;
binding public.billing_subscription_bindings%rowtype;
allow_status boolean := true;
prior_owner uuid;
prior_event text;
receipt jsonb;
verified boolean := false;
begin
  if p_event is null or p_event not in ('stripe_token_purchase','stripe_video_credits_purchase','stripe_plan_upgrade','stripe_plan_renewal','mp_token_purchase','mp_credit_purchase','mp_plan_pix','mp_plan_subscription','mp_addon_purchase','mercadopago_pix_album_paid','admin_token_grant','admin_video_credits_adjusted','stripe_subscription_state','mp_subscription_state','album_video_credit_debit','album_video_start_refund') or p_detail is null or length(p_detail) = 0 then
    raise exception 'invalid_billing_event';
  end if;
  if p_user is null or p_actor is null or p_tokens is null or p_credits is null or p_tokens < 0 or (p_credits < 0 and p_event not in ('admin_video_credits_adjusted','album_video_credit_debit')) then raise exception 'invalid_delta'; end if;
  if p_event in ('mp_token_purchase','mp_credit_purchase','mp_plan_pix','mp_plan_subscription','mp_addon_purchase','mercadopago_pix_album_paid') and p_detail !~ '^mp:[0-9]+$' then
    raise exception 'invalid_mp_payment_identity';
  end if;
  -- Serialize provider IDs across users/product types, not just within a profile.
  -- mp:<id> is shared by one-off token, video, plan and album purchases.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    case when p_detail like 'mp:%' or p_detail like 'mp-sub-pay:%' then p_detail else p_event || ':' || p_detail end, 0));
  select profile_id,event into prior_owner,prior_event from public.subscription_events
    where detail=p_detail and (event=p_event or (p_detail like 'mp:%' and event in ('mp_token_purchase','mp_credit_purchase','mp_plan_pix','mp_plan_subscription','mp_addon_purchase','mercadopago_pix_album_paid')))
    limit 1;
  if found and (prior_owner is distinct from p_user or prior_event is distinct from p_event) then raise exception 'billing_payment_identity_conflict'; end if;
  if p_event in ('mp_token_purchase','mp_credit_purchase','mp_plan_pix','mp_plan_subscription','mp_addon_purchase','mercadopago_pix_album_paid') then
    select record into receipt from public.billing_payment_records where provider='mercadopago' and external_id=substring(p_detail from 4);
    if not found or receipt->>'userId' is distinct from p_user::text or receipt->>'status' is distinct from 'approved' or receipt->>'providerConfirmed' is distinct from 'true' or nullif(receipt->>'paidAt','') is null then
      raise exception 'billing_receipt_not_confirmed';
    end if;
  end if;
  -- Every credit writer uses the same profile row lock. Event and balance commit or roll back together.
  select * into r from public.company_profiles where id = p_user for update;
  if not found then raise exception 'billing_profile_not_found'; end if;
  if exists (select 1 from public.subscription_events where event = p_event and detail = p_detail and profile_id = p_user) then
    if exists(select 1 from public.billing_credit_operations where event=p_event and detail=p_detail and (profile_id is distinct from p_user or tokens_delta is distinct from p_tokens or video_delta is distinct from p_credits)) then raise exception 'billing_grant_payload_conflict'; end if;
    select exists(select 1 from public.billing_credit_operations where event=p_event and detail=p_detail and profile_id=p_user)
      or exists(select 1 from public.audit_logs where user_id=p_user and event_type=p_event and metadata->>'referenceId'=p_detail) into verified;
    return jsonb_build_object('duplicate',true,'verified',verified,'tokensLimit',r.tokens_limit,'credits',r.credits);
  end if;
  if p_subscription is not null then
    select * into binding from public.billing_subscription_bindings where profile_id = p_user;
    if found then
      -- A renewal or cancellation of an older subscription must not replace the current subscription.
      allow_status := (binding.subscription_id = p_subscription or p_event in ('stripe_plan_upgrade','mp_plan_subscription'))
        and p_event_at >= binding.event_at;
    else
      -- Existing Stripe customers may be bound by their first verified event.
      allow_status := p_event in ('stripe_plan_upgrade','mp_plan_subscription') or (r.payment_provider = 'stripe' and r.payment_customer_id = p_customer);
    end if;
    if allow_status then
      insert into public.billing_subscription_bindings(profile_id,subscription_id,event_at)
        values (p_user,p_subscription,p_event_at)
        on conflict (profile_id) do update set subscription_id=excluded.subscription_id,event_at=excluded.event_at;
    end if;
  end if;
  -- An independently paid period must not replace a recurring subscription.
  if p_event = 'mp_plan_pix' and (coalesce(r.payment_provider,'') in ('mercadopago_subscription','stripe') or exists(select 1 from public.billing_subscription_bindings where profile_id=p_user)) then
    allow_status := false;
  end if;
  if p_event = 'mp_subscription_state' then
    allow_status := coalesce(r.payment_customer_id = p_customer,false) and coalesce(r.payment_provider = 'mercadopago_subscription',false) and p_event_at >= extract(epoch from r.cycle_started_at)::bigint;
  end if;
  if p_event in ('stripe_subscription_state','mp_subscription_state') and not allow_status then
    return jsonb_build_object('duplicate',false,'ignored',true,'tokensLimit',r.tokens_limit,'credits',r.credits);
  end if;
  if p_credits < 0 and coalesce(r.credits,0)+p_credits < 0 then raise exception 'insufficient_video_credits'; end if;
  if p_event='album_video_start_refund' and not exists(select 1 from public.billing_credit_operations where event='album_video_credit_debit' and detail=p_detail and profile_id=p_user and video_delta=-p_credits) then raise exception 'video_debit_not_found'; end if;
  if p_event='album_video_start_refund' and exists(select 1 from public.video_generations where id::text=p_detail and user_id=p_user and (provider_operation is not null or status='completed')) then raise exception 'video_refund_requires_job_reconciliation'; end if;
  update public.company_profiles set
    tokens_limit = case when p_tokens > 0 then coalesce(tokens_limit,0)+p_tokens else tokens_limit end,
    credits = greatest(0,coalesce(credits,0)+p_credits),
    plan = case when allow_status then coalesce(p_plan,plan) else plan end,
    payment_provider = case when allow_status then coalesce(p_provider,payment_provider) else payment_provider end,
    payment_customer_id = case when allow_status then coalesce(p_customer,payment_customer_id) else payment_customer_id end,
    subscription_status = case when allow_status then coalesce(p_status,case when p_activate then 'active' else subscription_status end) else subscription_status end,
    cycle_started_at = case when allow_status and p_plan is not null and p_activate then now() else cycle_started_at end
  where id = p_user returning * into r;
  if p_event='album_video_start_refund' then
    update public.video_generations set status='failed',updated_at=now()
      where id::text=p_detail and user_id=p_user and campaign_id is null and provider_operation is null and status='processing';
  end if;
  insert into public.subscription_events(profile_id,actor_id,event,detail) values(p_user,p_actor,p_event,p_detail);
  insert into public.billing_credit_operations(event,detail,profile_id,tokens_delta,video_delta) values(p_event,p_detail,p_user,p_tokens,p_credits);
  return jsonb_build_object('duplicate',false,'verified',true,'tokensLimit',r.tokens_limit,'credits',r.credits);
end $$;
revoke all on function public.billing_apply_delta(uuid,uuid,text,text,bigint,integer,text,text,text,boolean,text,bigint,text) from public, anon, authenticated;
grant execute on function public.billing_apply_delta(uuid,uuid,text,text,bigint,integer,text,text,text,boolean,text,bigint,text) to service_role;

-- A row-level merge, rather than overwriting a shared JSON file for every payment.
create or replace function public.billing_upsert_payment(p_provider text,p_external_id text,p_record jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare merged jsonb;
previous jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(case when p_provider='mercadopago' then 'mp:'||p_external_id else p_provider || ':' || p_external_id end, 0));
  select record into previous from public.billing_payment_records where provider=p_provider and external_id=p_external_id;
  if found then
    if previous->>'userId' is distinct from p_record->>'userId' then raise exception 'billing_payment_owner_conflict'; end if;
    -- Late copies of a pending event cannot undo a payment or refund already confirmed.
    if (previous->>'status'='approved' and p_record->>'status' in ('pending','in_process','rejected','cancelled'))
      or (previous->>'status'='refunded' and p_record->>'status' <> 'refunded') then
      return previous;
    end if;
  end if;
  insert into public.billing_payment_records(provider,external_id,record) values(p_provider,p_external_id,p_record)
  on conflict(provider,external_id) do update set record =
    public.billing_payment_records.record || jsonb_strip_nulls(excluded.record) ||
    jsonb_build_object('id',public.billing_payment_records.record->'id','createdAt',public.billing_payment_records.record->'createdAt',
      'history', case when public.billing_payment_records.record->'status' = excluded.record->'status'
        then public.billing_payment_records.record->'history'
        else coalesce(public.billing_payment_records.record->'history','[]'::jsonb) || case when jsonb_typeof(excluded.record->'history')='array' and jsonb_array_length(excluded.record->'history')>0 then jsonb_build_array(excluded.record->'history'->-1) else '[]'::jsonb end end)
  returning record into merged;
  return merged;
end $$;
revoke all on function public.billing_upsert_payment(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.billing_upsert_payment(text,text,jsonb) to service_role;
-- Persistent reservation IDs make retries after a timeout safe across processes.
create table if not exists public.billing_ai_reservations (
  id uuid primary key, profile_id uuid not null references public.company_profiles(id) on delete cascade,
  kind text not null, reserved_tokens bigint not null check(reserved_tokens>0),
  actual_tokens bigint not null default 0, state text not null default 'reserved'
    check(state in ('reserved','settled','released')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- Track only the temporary allowance introduced by this reservation. Existing
-- balances and legacy reservation rows are intentionally left unchanged.
alter table public.billing_ai_reservations
  add column if not exists preview_allowance bigint not null default 0 check(preview_allowance>=0);
alter table public.billing_ai_reservations enable row level security;
revoke all on public.billing_ai_reservations from public, anon, authenticated;
grant select, insert, update on public.billing_ai_reservations to service_role;
create index if not exists billing_ai_reservations_pending_idx on public.billing_ai_reservations(profile_id,created_at) where state='reserved';

create or replace function public.billing_reserve_ai(p_user uuid,p_reservation uuid,p_kind text,p_tokens bigint)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.company_profiles%rowtype;
prior public.billing_ai_reservations%rowtype;
available bigint;
preview_allowance bigint := 0;
is_delinquent boolean;
begin
  if p_tokens is null or p_tokens<=0 or p_tokens>1000000 or p_user is null or p_reservation is null or p_kind not in ('scene_swap','album_image','editorial_visual','carousel_copy','general_chat','album_concept','reels_ai','influencer_plan','brand_launch') then raise exception 'invalid_reservation'; end if;
  select * into r from public.company_profiles where id=p_user for update;
  if not found then raise exception 'billing_profile_not_found'; end if;
  select * into prior from public.billing_ai_reservations where id=p_reservation;
  if found then
    if prior.profile_id<>p_user or prior.kind<>p_kind or prior.reserved_tokens<>p_tokens then raise exception 'reservation_identity_conflict'; end if;
    return jsonb_build_object('status',prior.state);
  end if;
  is_delinquent := coalesce(r.subscription_status,'') in ('past_due','unpaid','canceled');
  -- An independent paid token/album top-up remains usable even if a recurring plan was canceled.
  if is_delinquent and not exists(
    select 1 from public.billing_credit_operations where profile_id=p_user and event in ('mercadopago_pix_album_paid','mp_token_purchase','mp_plan_pix','mp_addon_purchase') and tokens_delta>0
  ) and not exists(
    select 1 from public.audit_logs where user_id=p_user and event_type in ('mercadopago_pix_album_paid','mp_token_purchase') and metadata ? 'referenceId'
  ) then return jsonb_build_object('status','billing_blocked'); end if;
  available := coalesce(r.tokens_limit,0)-coalesce(r.tokens_used,0)-coalesce(r.tokens_reserved,0);
  -- The free preview allowance is created under the same row lock, never by a balance read.
  if available<p_tokens and p_kind in ('scene_swap','album_image') and not is_delinquent
    and coalesce(r.tokens_used,0)<10000 and coalesce(r.tokens_limit,0)<100000 and coalesce(r.tokens_reserved,0)=0
    and coalesce(r.subscription_status,'') not in ('active','paid') then
    preview_allowance := greatest(0,coalesce(r.tokens_used,0)+p_tokens-coalesce(r.tokens_limit,0));
    update public.company_profiles set tokens_limit=coalesce(tokens_limit,0)+preview_allowance where id=p_user returning * into r;
    available:=coalesce(r.tokens_limit,0)-coalesce(r.tokens_used,0)-coalesce(r.tokens_reserved,0);
  end if;
  if available<p_tokens then
    return jsonb_build_object('status',case when coalesce(r.tokens_reserved,0)>0 then 'busy' else 'insufficient' end);
  end if;
  update public.company_profiles set tokens_reserved=coalesce(tokens_reserved,0)+p_tokens where id=p_user;
  insert into public.billing_ai_reservations(id,profile_id,kind,reserved_tokens,preview_allowance) values(p_reservation,p_user,p_kind,p_tokens,preview_allowance);
  return jsonb_build_object('status','reserved');
end $$;
revoke all on function public.billing_reserve_ai(uuid,uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.billing_reserve_ai(uuid,uuid,text,bigint) to service_role;

create or replace function public.billing_finish_ai(p_user uuid,p_reservation uuid,p_action text,p_actual bigint default 0)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.company_profiles%rowtype;
prior public.billing_ai_reservations%rowtype;
target_state text;
begin
  if p_action is null or p_action not in ('settle','release') or p_actual is null or p_actual<0 then raise exception 'invalid_reservation_finish'; end if;
  select * into r from public.company_profiles where id=p_user for update;
  if not found then raise exception 'billing_profile_not_found'; end if;
  select * into prior from public.billing_ai_reservations where id=p_reservation and profile_id=p_user;
  if not found then raise exception 'reservation_not_found'; end if;
  target_state:=case when p_action='settle' then 'settled' else 'released' end;
  if prior.state<>'reserved' then
    if prior.state <> target_state or prior.actual_tokens <> p_actual then raise exception 'reservation_finish_conflict'; end if;
    return jsonb_build_object('status',prior.state);
  end if;
  if p_actual>prior.reserved_tokens or (p_action='release' and p_actual<>0) or coalesce(r.tokens_reserved,0)<prior.reserved_tokens then raise exception 'reservation_balance_inconsistent'; end if;
  -- If a free generation fails, remove only its own temporary allowance.
  -- A purchase received while the preview was in flight must remain intact.
  if p_action='release' and coalesce(r.tokens_limit,0)<prior.preview_allowance then
    raise exception 'preview_allowance_balance_inconsistent';
  end if;
  update public.company_profiles set tokens_reserved=coalesce(tokens_reserved,0)-prior.reserved_tokens,
    tokens_limit=case when p_action='release' then coalesce(tokens_limit,0)-prior.preview_allowance else tokens_limit end,
    tokens_used=coalesce(tokens_used,0)+p_actual where id=p_user;
  update public.billing_ai_reservations set state=target_state,actual_tokens=p_actual,updated_at=now() where id=p_reservation;
  return jsonb_build_object('status',target_state);
end $$;
revoke all on function public.billing_finish_ai(uuid,uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.billing_finish_ai(uuid,uuid,text,bigint) to service_role;
-- Album-video failure and refund are one transaction. Only a persisted processing job
-- may be refunded; an old failed job without proof remains a reconciliation case.
create or replace function public.billing_fail_album_video(p_user uuid,p_job text,p_error text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.company_profiles%rowtype;
job public.video_generations%rowtype;
ref text := 'album-video:' || p_job;
cost integer;
begin
  if p_job is null or length(p_job)=0 then raise exception 'invalid_video_job'; end if;
  select * into r from public.company_profiles where id=p_user for update;
  if not found then raise exception 'billing_profile_not_found'; end if;
  select * into job from public.video_generations where user_id=p_user and provider_operation=p_job and campaign_id is null order by created_at desc limit 1 for update;
  if not found then return jsonb_build_object('status','review'); end if;
  if exists(select 1 from public.billing_credit_operations where event='album_video_credit_refund' and detail=ref and profile_id=p_user) then
    return jsonb_build_object('status','refunded');
  end if;
  if job.status<>'processing' then return jsonb_build_object('status','review'); end if;
  cost:=greatest(0,coalesce(job.credits_cost,0));
  -- Only new, persisted album attempts with matching atomic debit proof may be refunded.
  -- Legacy attempts are left untouched for manual reconciliation.
  if cost>0 and (
    not exists(select 1 from public.billing_credit_operations where event='album_video_credit_debit' and detail=job.id::text and profile_id=p_user and video_delta=-cost)
    or exists(select 1 from public.billing_credit_operations where event='album_video_start_refund' and detail=job.id::text and profile_id=p_user)
  ) then return jsonb_build_object('status','review'); end if;
  update public.video_generations set status='failed',error_message=left(p_error,1000),updated_at=now() where id=job.id;
  if cost=0 then return jsonb_build_object('status','no_charge'); end if;
  update public.company_profiles set credits=coalesce(credits,0)+cost where id=p_user;
  insert into public.subscription_events(profile_id,actor_id,event,detail) values(p_user,p_user,'album_video_credit_refund',ref);
  insert into public.billing_credit_operations(event,detail,profile_id,tokens_delta,video_delta) values('album_video_credit_refund',ref,p_user,0,cost);
  return jsonb_build_object('status','refunded');
end $$;
revoke all on function public.billing_fail_album_video(uuid,text,text) from public,anon,authenticated;
grant execute on function public.billing_fail_album_video(uuid,text,text) to service_role;

