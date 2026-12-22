-- Proposed isolated schema for Lovable to review/apply in its database editor.
-- No changes to plans, payments, photo credits or production billing.
begin;
create table if not exists public.mastra_demo_requests (
  user_id uuid not null,
  request_id uuid not null,
  thread_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  successful boolean,
  input_tokens bigint check (input_tokens >= 0),
  output_tokens bigint check (output_tokens >= 0),
  prompt_text text check (char_length(prompt_text) <= 2000),
  reply_text text check (char_length(reply_text) <= 2000),
  primary key(user_id, request_id)
);
create index if not exists mastra_demo_requests_user_created on public.mastra_demo_requests(user_id,created_at desc);
alter table public.mastra_demo_requests enable row level security;
revoke all on public.mastra_demo_requests from public,anon,authenticated;
grant select,insert,update,delete on public.mastra_demo_requests to service_role;

create or replace function public.mastra_demo_begin(p_user uuid,p_request uuid,p_thread uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_history jsonb;
begin
  if p_user is null or p_request is null then raise exception 'invalid_request'; end if;
  -- Serialize reservations per verified user, including workers on separate instances.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mastra-demo:'||p_user::text,0));
  -- Never retry a previously reserved request, and count failures/timeouts as attempts.
  if exists(select 1 from public.mastra_demo_requests where user_id=p_user and request_id=p_request)
     or exists(select 1 from public.mastra_demo_requests where user_id=p_user and finished_at is null and created_at > clock_timestamp()-interval '90 seconds')
     or (select count(*) from public.mastra_demo_requests where user_id=p_user and created_at >= (date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')) >= 10
  then return jsonb_build_object('allowed',false); end if;
  -- Context is short-lived; retain token-only accounting but reduce stored text.
  update public.mastra_demo_requests set prompt_text=null,reply_text=null
    where user_id=p_user and created_at < clock_timestamp()-interval '24 hours' and (prompt_text is not null or reply_text is not null);
  select coalesce(jsonb_agg(x.msg order by x.created_at,x.request_id,x.ord),'[]'::jsonb) into v_history
  from (
    select r.created_at,r.request_id,v.ord,v.msg
    from (select * from public.mastra_demo_requests where user_id=p_user and thread_id=p_thread and successful=true
      and prompt_text is not null and reply_text is not null and created_at >= clock_timestamp()-interval '24 hours'
      order by created_at desc,request_id desc limit 3) r
    cross join lateral (values(1,jsonb_build_object('role','user','content',r.prompt_text)),(2,jsonb_build_object('role','assistant','content',r.reply_text))) as v(ord,msg)
  ) x;
  insert into public.mastra_demo_requests(user_id,request_id,thread_id) values(p_user,p_request,p_thread);
  return jsonb_build_object('allowed',true,'history',v_history);
end;
$$;

create or replace function public.mastra_demo_finish(p_user uuid,p_request uuid,p_input bigint,p_output bigint,p_prompt text,p_reply text,p_success boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update public.mastra_demo_requests set finished_at=clock_timestamp(),successful=p_success,
    input_tokens=p_input,output_tokens=p_output,
    prompt_text=case when p_success and thread_id is not null and created_at >= clock_timestamp()-interval '24 hours' then left(p_prompt,2000) end,
    reply_text=case when p_success and thread_id is not null and created_at >= clock_timestamp()-interval '24 hours' then left(p_reply,2000) end
    where user_id=p_user and request_id=p_request and finished_at is null;
  return found;
end;
$$;
revoke all on function public.mastra_demo_begin(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.mastra_demo_finish(uuid,uuid,bigint,bigint,text,text,boolean) from public,anon,authenticated;
grant execute on function public.mastra_demo_begin(uuid,uuid,uuid) to service_role;
grant execute on function public.mastra_demo_finish(uuid,uuid,bigint,bigint,text,text,boolean) to service_role;
commit;

-- Schedule via Lovable: purge expired demo conversation text even if no new request arrives.
-- update public.mastra_demo_requests set prompt_text=null,reply_text=null where created_at < now()-interval '24 hours' and (prompt_text is not null or reply_text is not null);
-- Read-only reconciliation (null usage means unreported, never zero):
-- select user_id,count(*) attempts,count(*) filter(where input_tokens is null or output_tokens is null) unreported,
-- sum(input_tokens) input_tokens,sum(output_tokens) output_tokens from public.mastra_demo_requests group by user_id;
