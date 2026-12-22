-- Independent per-module records prevent simultaneous edits of different modules from overwriting one another.
create table if not exists public.workspace_module_visibility (
  module_id text primary key check (module_id in ('influencer','propostas','brand-launch','reels','ad-video','creatives','crm-erp','studio')),
  is_visible boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.workspace_module_visibility enable row level security;
revoke all on public.workspace_module_visibility from anon, authenticated;
grant select, insert, update on public.workspace_module_visibility to service_role;
insert into public.workspace_module_visibility (module_id) values
 ('influencer'),('propostas'),('brand-launch'),('reels'),('ad-video'),('creatives'),('crm-erp'),('studio')
on conflict (module_id) do nothing;
