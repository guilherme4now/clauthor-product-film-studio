-- ============================================================================
-- CLauthor Branding Platform Evolution — Schema Proposal
-- ============================================================================
-- IMPORTANTE (AGENTS.md):
--   Este repositório é sincronizado com o Lovable Cloud.
--   NÃO crie nem edite arquivos manualmente em `supabase/migrations/` ou `drizzle/`.
--   Solicite ao Lovable que aplique este SQL no PostgreSQL gerenciado e regenere
--   `src/integrations/supabase/types.ts`.
--
-- Enquanto este schema não estiver aplicado, os repositórios server-side do Clauthor
-- operam com persistência híbrida (Supabase Storage privado `squad-attachments` +
-- detecção automática das tabelas Postgres, sem erro e sem perda de funcionalidade).
-- ============================================================================

-- 1. Histórico versionado de Brand DNA (além da linha ativa em public.brand_dna)
create table if not exists public.brand_dna_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  version integer not null check (version >= 1),
  dna jsonb not null,
  change_summary text,
  restored_from_version integer,
  created_at timestamptz not null default now(),
  unique (project_id, version)
);

alter table public.brand_dna_versions enable row level security;
create policy "brand_dna_versions_owner" on public.brand_dna_versions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create index if not exists idx_brand_dna_versions_project
  on public.brand_dna_versions (user_id, project_id, version desc);

-- 2. Coleções de grades multi-post cadastradas por administradores do Clauthor
create table if not exists public.brand_reference_collections (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 160),
  segment text not null,
  description text default '',
  original_storage_path text,
  original_url text,
  rows smallint not null default 3 check (rows between 1 and 12),
  cols smallint not null default 3 check (cols between 1 and 12),
  grid_config jsonb not null default '{}'::jsonb,
  visual_direction_doc text not null default '',
  visual_attributes jsonb not null default '{}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'reviewing', 'published', 'archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.brand_reference_collections enable row level security;
create policy "brand_ref_collections_admin_all" on public.brand_reference_collections
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
create policy "brand_ref_collections_read_published" on public.brand_reference_collections
  for select to authenticated
  using (status = 'published');

create index if not exists idx_brand_ref_collections_segment
  on public.brand_reference_collections (segment, status, updated_at desc);

-- 3. Biblioteca persistente em 3 áreas (platform_reference, client_private, generated_result + shared_with_consent)
create table if not exists public.brand_reference_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid,
  client_user_id uuid references auth.users(id) on delete cascade,
  collection_id uuid references public.brand_reference_collections(id) on delete set null,
  title text not null check (char_length(title) between 1 and 180),
  asset_type text not null,          -- logo, symbol, business_card, stationery, social_post, carousel, reel_cover, packaging, presentation, ad, mockup, facade, uniform, menu, email_signature, letterhead, envelope, highlight_cover, brand_manual, product_photo, team_photo
  category text not null,
  reference_roles text[] not null default '{}', -- composition, palette, typography, mockup, material, photography
  tags text[] not null default '{}',
  segment text not null default 'geral',
  style text not null default 'moderno',
  predominant_colors text[] not null default '{}',
  format text not null default '1:1',
  purpose text not null default 'branding',
  origin text not null default 'clauthor_curated',
  author text not null default 'Clauthor',
  license text not null default 'clauthor_internal',
  license_status text not null default 'inspiration_only'
    check (license_status in ('inspiration_only', 'commercial_cleared', 'client_private', 'authorized_platform', 'unknown_license')),
  usage_status text not null default 'active'
    check (usage_status in ('active', 'draft', 'archived', 'blocked')),
  prompt_used text,
  provider text,
  model text,
  version integer not null default 1,
  content_hash text not null,
  embedding float8[],
  approval_status text not null default 'pending'
    check (approval_status in ('pending', 'approved', 'rejected', 'needs_revision')),
  visibility text not null
    check (visibility in ('platform_reference', 'client_private', 'shared_with_consent', 'generated_result')),
  managed_by text not null
    check (managed_by in ('admin', 'client', 'system')),
  consent_for_platform_library boolean not null default false,
  storage_path text,
  preview_url text,
  crop_rect jsonb,
  analysis jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.brand_reference_assets enable row level security;

-- Admins gerenciam todas as referências da plataforma
create policy "brand_ref_assets_admin_all" on public.brand_reference_assets
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Clientes gerenciam apenas seus próprios assets privados ou resultados gerados
create policy "brand_ref_assets_client_own" on public.brand_reference_assets
  for all to authenticated
  using (
    client_user_id = auth.uid()
    and visibility in ('client_private', 'generated_result', 'shared_with_consent')
  )
  with check (
    client_user_id = auth.uid()
    and visibility in ('client_private', 'generated_result', 'shared_with_consent')
    and managed_by in ('client', 'system')
  );

-- Clientes podem LER referências da plataforma aprovadas e resultados compartilhados com consentimento explícito
create policy "brand_ref_assets_read_platform" on public.brand_reference_assets
  for select to authenticated
  using (
    usage_status = 'active'
    and approval_status = 'approved'
    and (
      visibility = 'platform_reference'
      or (visibility = 'shared_with_consent' and consent_for_platform_library = true)
    )
  );

create index if not exists idx_brand_ref_assets_visibility_segment
  on public.brand_reference_assets (visibility, segment, approval_status, created_at desc);
create index if not exists idx_brand_ref_assets_client
  on public.brand_reference_assets (client_user_id, project_id, created_at desc);
create index if not exists idx_brand_ref_assets_hash
  on public.brand_reference_assets (content_hash);

-- 4. Cache determinístico de gerações (retrieval-first e controle de custos)
create table if not exists public.brand_generation_cache (
  id uuid primary key default gen_random_uuid(),
  cache_key text not null unique,
  scope text not null default 'client' check (scope in ('platform', 'client')),
  owner_user_id uuid references auth.users(id) on delete cascade,
  project_id uuid,
  output_type text not null,
  format text not null default '1:1',
  provider text not null,
  model text not null,
  normalized_brief_hash text not null,
  brand_dna_version integer not null default 1,
  reference_ids text[] not null default '{}',
  params_hash text not null,
  result_asset_id uuid references public.brand_reference_assets(id) on delete set null,
  result_payload jsonb not null default '{}'::jsonb,
  estimated_cost_usd numeric(10, 5) not null default 0,
  hit_count integer not null default 0,
  last_hit_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.brand_generation_cache enable row level security;
create policy "brand_gen_cache_owner" on public.brand_generation_cache
  for all to authenticated
  using (owner_user_id = auth.uid() or (scope = 'platform' and owner_user_id is null))
  with check (owner_user_id = auth.uid());
create policy "brand_gen_cache_admin" on public.brand_generation_cache
  for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create index if not exists idx_brand_gen_cache_owner
  on public.brand_generation_cache (owner_user_id, project_id, created_at desc);

-- 5. Histórico completo de gerações, aprovações, versões e telemetria de custo
create table if not exists public.brand_generation_records (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  output_type text not null, -- logo_exploration, logo_refinement, social_post, social_caption, brand_dna, mockup
  cache_state text not null
    check (cache_state in ('cached', 'reused', 'new_generation', 'failed', 'pending_approval')),
  brand_dna_version integer not null default 1,
  brand_dna_snapshot jsonb not null default '{}'::jsonb,
  reference_ids text[] not null default '{}',
  final_prompt text not null default '',
  provider text not null default 'clauthor',
  model text not null default 'unknown',
  params jsonb not null default '{}'::jsonb,
  estimated_cost_usd numeric(10, 5) not null default 0,
  saved_cost_usd numeric(10, 5) not null default 0,
  files jsonb not null default '[]'::jsonb,
  version integer not null default 1,
  parent_version_id uuid,
  feedback text,
  approval_status text not null default 'pending'
    check (approval_status in ('pending', 'approved', 'rejected', 'needs_revision')),
  consistency_report jsonb,
  consent_for_platform_library boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.brand_generation_records enable row level security;
create policy "brand_gen_records_owner" on public.brand_generation_records
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy "brand_gen_records_admin_read" on public.brand_generation_records
  for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create index if not exists idx_brand_gen_records_project
  on public.brand_generation_records (user_id, project_id, created_at desc);

-- 6. Campanhas editáveis de 15 artes + calendário editorial
create table if not exists public.brand_social_campaigns (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  brand_dna_version integer not null default 1,
  tone_of_voice text not null default 'premium',
  reference_collection_id uuid references public.brand_reference_collections(id) on delete set null,
  visual_direction_doc text not null default '',
  items jsonb not null default '[]'::jsonb,
  calendar jsonb not null default '[]'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'generating', 'review', 'approved', 'exported')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.brand_social_campaigns enable row level security;
create policy "brand_social_campaigns_owner" on public.brand_social_campaigns
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create index if not exists idx_brand_social_campaigns_project
  on public.brand_social_campaigns (user_id, project_id, updated_at desc);

-- 7. Connector Hub: logs de execução e aprovações humanas de plugins
create table if not exists public.connector_plugin_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plugin_id text not null,
  action_id text not null,
  status text not null check (status in ('ok', 'error', 'pending_approval', 'denied')),
  requires_human_approval boolean not null default false,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  latency_ms integer,
  detail text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.connector_plugin_logs enable row level security;
create policy "connector_plugin_logs_owner" on public.connector_plugin_logs
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy "connector_plugin_logs_admin_read" on public.connector_plugin_logs
  for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create index if not exists idx_connector_plugin_logs_user
  on public.connector_plugin_logs (user_id, plugin_id, created_at desc);
