-- Deployment prerequisite: apply in the target Clauthor database BEFORE deploying this branch.
-- This is a reviewed deployment script, not an applied migration. No existing balances are changed.
begin;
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
begin
  if p_event not in ('stripe_token_purchase','stripe_video_credits_purchase','stripe_plan_upgrade','stripe_plan_renewal','mp_token_purchase','mp_credit_purchase','mp_plan_pix','mp_plan_subscription','mp_addon_purchase','mercadopago_pix_album_paid','admin_token_grant','admin_video_credits_adjusted','stripe_subscription_state','mp_subscription_state') or p_detail is null or length(p_detail) = 0 then
    raise exception 'invalid_billing_event';
  end if;
  if p_tokens < 0 or (p_credits < 0 and p_event <> 'admin_video_credits_adjusted') then raise exception 'invalid_delta'; end if;
  -- Every credit writer uses the same profile row lock. Event and balance commit or roll back together.
  select * into r from public.company_profiles where id = p_user for update;
  if not found then raise exception 'billing_profile_not_found'; end if;
  if exists (select 1 from public.subscription_events where event = p_event and detail = p_detail and profile_id = p_user) then
    return jsonb_build_object('duplicate',true,'tokensLimit',r.tokens_limit,'credits',r.credits);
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
  if p_event = 'mp_subscription_state' then
    allow_status := coalesce(r.payment_customer_id = p_customer,false) and coalesce(r.payment_provider = 'mercadopago_subscription',false) and p_event_at >= extract(epoch from r.cycle_started_at)::bigint;
  end if;
  if p_event in ('stripe_subscription_state','mp_subscription_state') and not allow_status then
    return jsonb_build_object('duplicate',false,'ignored',true,'tokensLimit',r.tokens_limit,'credits',r.credits);
  end if;
  update public.company_profiles set
    tokens_limit = case when p_tokens > 0 then greatest(coalesce(tokens_limit,0),coalesce(tokens_used,0)+coalesce(tokens_reserved,0))+p_tokens else tokens_limit end,
    credits = greatest(0,coalesce(credits,0)+p_credits),
    plan = case when allow_status then coalesce(p_plan,plan) else plan end,
    payment_provider = case when allow_status then coalesce(p_provider,payment_provider) else payment_provider end,
    payment_customer_id = case when allow_status then coalesce(p_customer,payment_customer_id) else payment_customer_id end,
    subscription_status = case when allow_status then coalesce(p_status,case when p_activate then 'active' else subscription_status end) else subscription_status end,
    cycle_started_at = case when allow_status and p_plan is not null and p_activate then now() else cycle_started_at end
  where id = p_user returning * into r;
  insert into public.subscription_events(profile_id,actor_id,event,detail) values(p_user,p_actor,p_event,p_detail);
  return jsonb_build_object('duplicate',false,'tokensLimit',r.tokens_limit,'credits',r.credits);
end $$;
revoke all on function public.billing_apply_delta(uuid,uuid,text,text,bigint,integer,text,text,text,boolean,text,bigint,text) from public, anon, authenticated;
grant execute on function public.billing_apply_delta(uuid,uuid,text,text,bigint,integer,text,text,text,boolean,text,bigint,text) to service_role;

-- A row-level merge, rather than overwriting a shared JSON file for every payment.
create or replace function public.billing_upsert_payment(p_provider text,p_external_id text,p_record jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare merged jsonb;
begin
  insert into public.billing_payment_records(provider,external_id,record) values(p_provider,p_external_id,p_record)
  on conflict(provider,external_id) do update set record =
    public.billing_payment_records.record || jsonb_strip_nulls(excluded.record) ||
    jsonb_build_object('id',public.billing_payment_records.record->'id','createdAt',public.billing_payment_records.record->'createdAt',
      'history', case when public.billing_payment_records.record->'status' = excluded.record->'status'
        then public.billing_payment_records.record->'history'
        else coalesce(public.billing_payment_records.record->'history','[]'::jsonb) || coalesce(excluded.record->'history','[]'::jsonb) end)
  returning record into merged;
  return merged;
end $$;
revoke all on function public.billing_upsert_payment(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.billing_upsert_payment(text,text,jsonb) to service_role;
commit;
