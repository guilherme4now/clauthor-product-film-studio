-- Brand Launch — proposta de schema para ser aplicado pelo Lovable.
-- NÃO colocar em supabase/migrations nem drizzle/ à mão (regra do AGENTS.md).
-- Todas as tabelas: RLS ligado, acesso somente ao dono (user_id = auth.uid()).
-- Fase 1 usa: brand_projects, brand_runs, brand_name_options, audit_logs.
-- As demais já ficam definidas para as fases seguintes.

create table public.brand_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) <= 120),
  approved_name_id uuid,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.brand_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.brand_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued'
    check (status in ('queued','running','awaiting_approval','completed','failed')),
  current_step text,
  brief jsonb not null,
  steps jsonb not null default '[]'::jsonb,   -- [{key,status,message,error,startedAt,finishedAt}]
  error text,
  model text,
  cost_tokens integer not null default 0,
  trademark_base_version text,                 -- versão da base INPI consultada (Fase 2)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.brand_name_options (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.brand_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  rationale text, pronunciation text, concept text,
  personality text[] not null default '{}',
  score_differentiation smallint check (score_differentiation between 0 and 100),
  score_memorability smallint check (score_memorability between 0 and 100),
  score_segment_fit smallint check (score_segment_fit between 0 and 100),
  linguistic_risks text[] not null default '{}',
  domain_suggestions text[] not null default '{}',
  favorite boolean not null default false,
  hidden boolean not null default false,
  approved boolean not null default false,
  batch integer not null default 1,
  created_at timestamptz not null default now()
);
create unique index brand_name_one_approved_per_run on public.brand_name_options(run_id) where approved;

create table public.trademark_searches (
  id uuid primary key default gen_random_uuid(),
  name_option_id uuid not null references public.brand_name_options(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  risk text check (risk in ('low','attention','high','not_recommended')),
  source text not null,                         -- ex.: INPI dados abertos
  base_version text,                            -- data/versão do arquivo importado
  searched_at timestamptz not null default now(),
  report jsonb not null default '{}'::jsonb
);

create table public.trademark_matches (
  id uuid primary key default gen_random_uuid(),
  search_id uuid not null references public.trademark_searches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  similar_name text not null, process_number text, nice_class text,
  status text, holder text, reason text
);

create table public.brand_dna (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.brand_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  dna jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

create table public.brand_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.brand_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('logo','palette','typography','mockup','export','other')),
  storage_path text, payload jsonb,
  in_kit boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.website_projects (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.brand_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  subdomain text unique check (subdomain ~ '^[a-z0-9-]{3,40}$'),
  custom_domain text unique,
  published_at timestamptz,
  blocks jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.brand_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  key_hash text not null unique,                -- só o hash; a chave aparece uma vez
  key_prefix text not null,
  rate_limit_per_min integer not null default 30,
  last_used_at timestamptz, revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.brand_webhooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null check (url ~ '^https://'),
  events text[] not null,
  secret_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.brand_audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event text not null, entity_id uuid, meta jsonb,
  created_at timestamptz not null default now()
);

-- RLS: dono lê/escreve o que é seu. (Mockups/WebsitePage/GenerationJob ficam em
-- brand_assets.payload, website_projects.blocks e brand_runs.steps.)
do $$
declare t text;
begin
  foreach t in array array['brand_projects','brand_runs','brand_name_options','trademark_searches',
    'trademark_matches','brand_dna','brand_assets','website_projects','brand_api_keys','brand_webhooks']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s_owner" on public.%1$I for all to authenticated
      using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

alter table public.brand_audit_logs enable row level security;
create policy "brand_audit_owner_read" on public.brand_audit_logs for select to authenticated using (user_id = auth.uid());
-- inserts de auditoria feitos apenas pelo servidor (service role).

create index on public.brand_runs(user_id, created_at desc);
create index on public.brand_name_options(run_id);

-- ============================================================================
-- CLauthor Connected Ecosystem: CRM Kanban, Mini-ERP Financeiro & Add-on Plans
-- ============================================================================
create table if not exists public.crm_leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  brand_name text not null default 'Minha Marca',
  subdomain text,
  name text not null,
  contact text not null,
  message text not null default '',
  stage text not null default 'novo' check (stage in ('novo','contato','proposta','fechado','perdido')),
  estimated_value numeric(12,2) not null default 0,
  source text not null default 'manual' check (source in ('site','whatsapp','manual')),
  erp_synced boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.erp_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('receita','despesa')),
  title text not null,
  category text not null default 'Vendas',
  amount numeric(12,2) not null default 0,
  status text not null default 'pago' check (status in ('pago','pendente')),
  brand_name text,
  lead_id uuid references public.crm_leads(id) on delete set null,
  tx_date date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.user_addons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  addon_id text not null check (addon_id in ('crm-funnel','prospecting-wa','erp-finance','ecosystem-combo')),
  status text not null default 'active' check (status in ('active','canceled','expired')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, addon_id)
);

alter table public.crm_leads enable row level security;
create policy "crm_leads_owner" on public.crm_leads for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.erp_transactions enable row level security;
create policy "erp_transactions_owner" on public.erp_transactions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.user_addons enable row level security;
create policy "user_addons_owner_read" on public.user_addons for select to authenticated
  using (user_id = auth.uid());

create index if not exists idx_crm_leads_user_updated on public.crm_leads(user_id, updated_at desc);
create index if not exists idx_erp_transactions_user_date on public.erp_transactions(user_id, tx_date desc);
create index if not exists idx_user_addons_user on public.user_addons(user_id);

