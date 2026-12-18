-- Staging only. Replace placeholder with a dedicated TEST account UUID.
-- All changes are rolled back. Do not use a real customer's profile.
begin;
do $$
declare
  u uuid:='00000000-0000-0000-0000-000000000000';
  r public.company_profiles%rowtype;
  after_row public.company_profiles%rowtype;
  operation text:='test-'||gen_random_uuid()::text;
  job uuid:=gen_random_uuid();
  job2 uuid:=gen_random_uuid();
  grant_result jsonb;
begin
  select * into r from public.company_profiles where id=u;
  if not found then raise exception 'Replace placeholder with dedicated staging test UUID'; end if;
  if r.tokens_reserved<>0 then raise exception 'Test profile must have no active reservations'; end if;
  grant_result:=public.billing_apply_delta(u,u,'admin_token_grant',operation,200000,0);
  if grant_result->>'verified'<>'true' then raise exception 'grant missing proof'; end if;
  grant_result:=public.billing_apply_delta(u,u,'admin_token_grant',operation,200000,0);
  if grant_result->>'duplicate'<>'true' then raise exception 'duplicate not recognized'; end if;
  select * into after_row from public.company_profiles where id=u;
  if after_row.tokens_limit<>r.tokens_limit+200000 then raise exception 'double grant'; end if;
  if public.billing_reserve_ai(u,job,'scene_swap',50000)->>'status'<>'reserved' then raise exception 'reserve failed'; end if;
  if public.billing_reserve_ai(u,job,'scene_swap',50000)->>'status'<>'reserved' then raise exception 'retry reserve failed'; end if;
  select * into after_row from public.company_profiles where id=u;
  if after_row.tokens_reserved<>50000 then raise exception 'duplicate reservation'; end if;
  perform public.billing_finish_ai(u,job,'release',0);
  perform public.billing_finish_ai(u,job,'release',0);
  select * into after_row from public.company_profiles where id=u;
  if after_row.tokens_reserved<>0 or after_row.tokens_used<>r.tokens_used then raise exception 'duplicate refund'; end if;
  perform public.billing_reserve_ai(u,job2,'scene_swap',50000);
  perform public.billing_finish_ai(u,job2,'settle',50000);
  perform public.billing_finish_ai(u,job2,'settle',50000);
  select * into after_row from public.company_profiles where id=u;
  if after_row.tokens_reserved<>0 or after_row.tokens_used<>r.tokens_used+50000 then raise exception 'double debit'; end if;
  raise notice 'Duplicate grant, reserve, release and settle checks passed';
end $$;
rollback;
