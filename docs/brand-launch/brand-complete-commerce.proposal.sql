-- PROPOSTA DE SCHEMA PARA LOVABLE. NÃO EXECUTAR EM PRODUÇÃO.
-- Homologação isolada do SKU brand-complete-v1. Não modifica tabelas/saldos existentes.
-- Todos os RPCs são exclusivos do servidor (service_role). O backend valida o
-- proprietário/projeto/nome no BrandRepository e obtém o recibo direto do provedor.
create table if not exists public.brand_complete_orders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  project_id uuid not null,
  name_id uuid not null,
  offer_id text not null default 'brand-complete-v1' check (offer_id = 'brand-complete-v1'),
  amount_cents integer not null default 8990 check (amount_cents = 8990),
  art_count integer not null default 15 check (art_count = 15),
  status text not null default 'awaiting_payment' check (status in ('awaiting_payment','paid','revoked','review')),
  checkout_method text check (checkout_method is null or checkout_method in ('pix','checkout')),
  checkout_request_id uuid unique,
  checkout_provider_ref text unique check (checkout_provider_ref is null or length(checkout_provider_ref) between 1 and 160),
  checkout_state text not null default 'none' check (checkout_state in ('none','creating','created')),
  payment_id text unique check (payment_id is null or payment_id ~ '^[0-9]+$'),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  unique (owner_id, project_id),
  check ((checkout_state='none' and checkout_request_id is null and checkout_method is null and checkout_provider_ref is null)
    or (checkout_state='creating' and checkout_request_id is not null and checkout_method is not null and checkout_provider_ref is null)
    or (checkout_state='created' and checkout_request_id is not null and checkout_method is not null and checkout_provider_ref is not null)),
  check (status <> 'paid' or (payment_id is not null and approved_at is not null))
);
create table if not exists public.brand_complete_art_slots (
  order_id uuid not null references public.brand_complete_orders(id),
  position integer not null check (position between 1 and 15),
  state text not null default 'pending' check (state in ('pending','reserved','ready')),
  brief_digest text check (brief_digest is null or brief_digest ~ '^[a-f0-9]{64}$'),
  attempt_id uuid,
  asset_id text unique check (asset_id is null or length(asset_id) between 1 and 160),
  primary key (order_id, position),
  check ((state = 'pending' and attempt_id is null and asset_id is null) or
         (state = 'reserved' and attempt_id is not null and brief_digest is not null and asset_id is null) or
         (state = 'ready' and attempt_id is not null and brief_digest is not null and asset_id is not null))
);
create table if not exists public.brand_complete_art_attempts (
  id uuid primary key,
  order_id uuid not null,
  position integer not null,
  brief_digest text not null check (brief_digest ~ '^[a-f0-9]{64}$'),
  state text not null default 'reserved' check (state in ('reserved','failed','ready')),
  asset_id text,
  created_at timestamptz not null default now(),
  foreign key (order_id,position) references public.brand_complete_art_slots(order_id,position),
  check ((state = 'ready' and asset_id is not null) or (state <> 'ready' and asset_id is null))
);
alter table public.brand_complete_orders enable row level security;
alter table public.brand_complete_art_slots enable row level security;
alter table public.brand_complete_art_attempts enable row level security;
revoke all on public.brand_complete_orders, public.brand_complete_art_slots, public.brand_complete_art_attempts from public, anon, authenticated;
grant select, insert, update on public.brand_complete_orders, public.brand_complete_art_slots, public.brand_complete_art_attempts to service_role;

-- Idempotent order creation: one purchase candidate per owner/project, never a
-- generic balance. A renamed project requires explicit review, not a second order.
create or replace function public.brand_complete_create_order(p_owner uuid,p_project uuid,p_name uuid)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare o public.brand_complete_orders%rowtype;
begin
  if p_owner is null or p_project is null or p_name is null then raise exception 'invalid_brand_scope'; end if;
  insert into public.brand_complete_orders(owner_id,project_id,name_id)
  values(p_owner,p_project,p_name) on conflict(owner_id,project_id) do nothing;
  select * into strict o from public.brand_complete_orders where owner_id=p_owner and project_id=p_project for update;
  if o.name_id <> p_name then raise exception 'brand_order_scope_conflict'; end if;
  return to_jsonb(o);
end $$;

-- Only the first caller obtains permission to contact the provider. Ambiguous
-- network errors retain the same checkout identity for reconciliation; never
-- create another payment automatically or switch methods on the same order.
create or replace function public.brand_complete_begin_checkout(p_owner uuid,p_order uuid,p_method text,p_request uuid)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare o public.brand_complete_orders%rowtype;
begin
  if coalesce(p_method,'') not in ('pix','checkout') or p_request is null then raise exception 'invalid_brand_checkout'; end if;
  select * into o from public.brand_complete_orders where id=p_order and owner_id=p_owner for update;
  if not found then raise exception 'brand_order_not_found'; end if;
  if o.status <> 'awaiting_payment' then
    return jsonb_build_object('action','review','order',to_jsonb(o));
  end if;
  if o.checkout_state <> 'none' then
    return jsonb_build_object('action',case when o.checkout_state='created' then 'resume' else 'in_flight' end,'order',to_jsonb(o));
  end if;
  if o.payment_id is not null then raise exception 'brand_checkout_conflict'; end if;
  update public.brand_complete_orders set checkout_method=p_method,checkout_request_id=p_request,checkout_state='creating' where id=o.id returning * into o;
  return jsonb_build_object('action','start','order',to_jsonb(o));
end $$;

-- Persist provider response identity even if the browser has disconnected.
-- Pix id is the payment id; Checkout Pro preference id is distinct.
create or replace function public.brand_complete_attach_checkout(p_owner uuid,p_order uuid,p_request uuid,p_provider_ref text)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare o public.brand_complete_orders%rowtype;
begin
  if coalesce(length(p_provider_ref),0) not between 1 and 160 then raise exception 'invalid_brand_checkout'; end if;
  select * into o from public.brand_complete_orders where id=p_order and owner_id=p_owner for update;
  if not found or o.checkout_request_id is distinct from p_request or o.checkout_state='none' then raise exception 'brand_checkout_conflict'; end if;
  if o.checkout_method='pix' and (p_provider_ref !~ '^[0-9]+$' or (o.payment_id is not null and o.payment_id <> p_provider_ref)) then raise exception 'brand_checkout_conflict'; end if;
  if o.checkout_provider_ref is not null and o.checkout_provider_ref <> p_provider_ref then raise exception 'brand_checkout_conflict'; end if;
  update public.brand_complete_orders set checkout_state='created', checkout_provider_ref=p_provider_ref,
    payment_id=case when checkout_method='pix' then p_provider_ref else payment_id end where id=o.id returning * into o;
  return to_jsonb(o);
end $$;

-- Only pass a receipt retrieved by the trusted server from Mercado Pago.
-- A unique payment identifier and row lock make retries and webhook/return races safe.
-- Revoked/review states never silently reopen; manual reconciliation is required.
create or replace function public.brand_complete_apply_receipt(p_owner uuid,p_order uuid,p_receipt jsonb)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  o public.brand_complete_orders%rowtype;
  pid text := p_receipt->>'id'; ps text := p_receipt->>'status';
  refunded numeric;
begin
  select * into o from public.brand_complete_orders where id=p_order and owner_id=p_owner for update;
  if not found then raise exception 'brand_order_not_found'; end if;
  if o.checkout_state='none' then raise exception 'brand_checkout_required'; end if;
  if o.checkout_method='pix' and p_receipt->>'payment_method_id' is distinct from 'pix' then raise exception 'brand_receipt_mismatch'; end if;
  if o.checkout_method='checkout' and p_receipt->>'payment_type_id' is distinct from 'credit_card' then raise exception 'brand_receipt_mismatch'; end if;
  if coalesce(pid,'') !~ '^[0-9]+$' or
     p_receipt->>'external_reference' is distinct from o.offer_id || '|' || o.id::text or
     p_receipt->>'currency_id' is distinct from 'BRL' or
     jsonb_typeof(p_receipt->'transaction_amount') is distinct from 'number' or
     (p_receipt->>'transaction_amount')::numeric <> o.amount_cents::numeric / 100 or
     not (coalesce(p_receipt->>'payment_method_id','') = 'pix' or coalesce(p_receipt->>'payment_type_id','') = 'credit_card')
  then raise exception 'brand_receipt_mismatch'; end if;
  if p_receipt ? 'transaction_amount_refunded' and jsonb_typeof(p_receipt->'transaction_amount_refunded') is distinct from 'number'
    then raise exception 'brand_receipt_mismatch'; end if;
  refunded := coalesce((p_receipt->>'transaction_amount_refunded')::numeric,0);
  if refunded < 0 then raise exception 'brand_receipt_mismatch'; end if;
  if coalesce(ps,'') not in ('pending','in_process','authorized','approved','rejected','cancelled','refunded','charged_back')
    then raise exception 'brand_receipt_status_unknown'; end if;
  if o.payment_id is not null and o.payment_id <> pid then raise exception 'brand_payment_identity_conflict'; end if;
  -- A pending receipt binds the order, but never grants art positions.
  update public.brand_complete_orders set payment_id=pid where id=o.id;
  if refunded > 0 or ps in ('refunded','charged_back','cancelled') then
    update public.brand_complete_orders set status='revoked' where id=o.id;
  elsif ps='rejected' and o.status='awaiting_payment' then
    update public.brand_complete_orders set status='review' where id=o.id;
  elsif ps='approved' and o.status='awaiting_payment' then
    update public.brand_complete_orders set status='paid',approved_at=now() where id=o.id;
    insert into public.brand_complete_art_slots(order_id,position)
      select o.id,n from generate_series(1,o.art_count) as n on conflict(order_id,position) do nothing;
  end if;
  select * into o from public.brand_complete_orders where id=o.id;
  return to_jsonb(o);
end $$;

-- Freeze each position's briefing digest before generation. A repeated attempt
-- returns in_flight/failed/ready, never start. A stuck reservation must be
-- reconciled by the worker; never automatically retry an uncertain provider call.
create or replace function public.brand_complete_reserve_art(p_owner uuid,p_order uuid,p_position integer,p_attempt uuid,p_digest text)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  o public.brand_complete_orders%rowtype;
  s public.brand_complete_art_slots%rowtype;
  a public.brand_complete_art_attempts%rowtype;
begin
  if p_position is null or p_position not between 1 and 15 or p_attempt is null or coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
    then raise exception 'invalid_brand_art_request'; end if;
  select * into o from public.brand_complete_orders where id=p_order and owner_id=p_owner for update;
  if not found or o.status <> 'paid' then raise exception 'brand_entitlement_required'; end if;
  select * into strict s from public.brand_complete_art_slots where order_id=o.id and position=p_position for update;
  if s.brief_digest is not null and s.brief_digest <> p_digest then raise exception 'brand_brief_conflict'; end if;
  select * into a from public.brand_complete_art_attempts where id=p_attempt;
  if found then
    if a.order_id <> o.id or a.position <> p_position or a.brief_digest <> p_digest then raise exception 'brand_attempt_conflict'; end if;
    return jsonb_build_object('action',case when a.state='reserved' then 'in_flight' else a.state end,'asset_id',a.asset_id);
  end if;
  if s.state = 'ready' then return jsonb_build_object('action','ready','asset_id',s.asset_id); end if;
  if s.state = 'reserved' then return jsonb_build_object('action','in_flight'); end if;
  insert into public.brand_complete_art_attempts(id,order_id,position,brief_digest) values(p_attempt,o.id,p_position,p_digest);
  update public.brand_complete_art_slots set state='reserved',attempt_id=p_attempt,brief_digest=p_digest
    where order_id=o.id and position=p_position;
  return jsonb_build_object('action','start','attempt_id',p_attempt);
end $$;

-- p_asset is an existing PRIVATE asset id verified by the trusted generation
-- worker for this owner/project/attempt. Passing NULL records a confirmed failure.
-- Only the exact reserved attempt may finish; an abandoned/stale attempt cannot
-- overwrite the next attempt, and a duplicate completion cannot spend another slot.
create or replace function public.brand_complete_finish_art(p_owner uuid,p_order uuid,p_attempt uuid,p_asset text)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  o public.brand_complete_orders%rowtype;
  s public.brand_complete_art_slots%rowtype;
  a public.brand_complete_art_attempts%rowtype;
begin
  select * into o from public.brand_complete_orders where id=p_order and owner_id=p_owner for update;
  if not found or o.status <> 'paid' then raise exception 'brand_entitlement_required'; end if;
  select * into a from public.brand_complete_art_attempts where id=p_attempt and order_id=o.id for update;
  if not found then raise exception 'brand_attempt_not_found'; end if;
  if p_asset is not null and (length(trim(p_asset))=0 or length(p_asset)>160) then raise exception 'invalid_brand_asset'; end if;
  if a.state <> 'reserved' then
    if a.asset_id is distinct from p_asset then raise exception 'brand_attempt_conflict'; end if;
    return jsonb_build_object('action',a.state,'asset_id',a.asset_id);
  end if;
  select * into strict s from public.brand_complete_art_slots where order_id=o.id and position=a.position for update;
  if s.state <> 'reserved' or s.attempt_id is distinct from p_attempt then raise exception 'brand_attempt_conflict'; end if;
  if p_asset is null then
    update public.brand_complete_art_attempts set state='failed' where id=a.id;
    update public.brand_complete_art_slots set state='pending',attempt_id=null where order_id=o.id and position=a.position;
    return jsonb_build_object('action','failed');
  end if;
  update public.brand_complete_art_slots set state='ready',asset_id=p_asset where order_id=o.id and position=a.position;
  update public.brand_complete_art_attempts set state='ready',asset_id=p_asset where id=a.id;
  return jsonb_build_object('action','ready','asset_id',p_asset);
end $$;

-- Returns the 15 unique asset identifiers only for a complete paid order.
-- Backend must independently check the private asset ownership and sign URLs.
create or replace function public.brand_complete_delivery(p_owner uuid,p_order uuid)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare o public.brand_complete_orders%rowtype; n integer; assets jsonb;
begin
  select * into o from public.brand_complete_orders where id=p_order and owner_id=p_owner for share;
  if not found then raise exception 'brand_order_not_found'; end if;
  select count(*)::integer,coalesce(jsonb_agg(jsonb_build_object('position',position,'asset_id',asset_id) order by position),'[]'::jsonb)
    into n,assets from public.brand_complete_art_slots where order_id=o.id and state='ready';
  return jsonb_build_object('status',o.status,'ready_count',n,'complete',o.status='paid' and n=o.art_count,
    'assets',case when o.status='paid' and n=o.art_count then assets else '[]'::jsonb end);
end $$;

revoke all on function public.brand_complete_create_order(uuid,uuid,uuid),
 public.brand_complete_begin_checkout(uuid,uuid,text,uuid),
 public.brand_complete_attach_checkout(uuid,uuid,uuid,text),
 public.brand_complete_apply_receipt(uuid,uuid,jsonb),
 public.brand_complete_reserve_art(uuid,uuid,integer,uuid,text),
 public.brand_complete_finish_art(uuid,uuid,uuid,text),
 public.brand_complete_delivery(uuid,uuid) from public, anon, authenticated;
grant execute on function public.brand_complete_create_order(uuid,uuid,uuid),
 public.brand_complete_begin_checkout(uuid,uuid,text,uuid),
 public.brand_complete_attach_checkout(uuid,uuid,uuid,text),
 public.brand_complete_apply_receipt(uuid,uuid,jsonb),
 public.brand_complete_reserve_art(uuid,uuid,integer,uuid,text),
 public.brand_complete_finish_art(uuid,uuid,uuid,text),
 public.brand_complete_delivery(uuid,uuid) to service_role;
