-- =============================================================================
-- ClauThor — Optional Native Postgres + pgvector Schema Blueprint
-- =============================================================================
-- NOTE FOR LOVABLE:
-- Do NOT move this file into supabase/migrations/ manually. Ask Lovable in the
-- editor to apply these tables + RLS policies if you later want to migrate the
-- Biblioteca de Conhecimento and Vídeo Publicitário storage from per-user
-- private Supabase Storage JSON indexes to native Postgres + pgvector tables.
-- =============================================================================

create extension if not exists vector;

create table if not exists public.knowledge_brands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  slogan text,
  segment text,
  positioning text,
  tone_of_voice text,
  personality text,
  colors jsonb not null default '[]'::jsonb,
  typography text,
  visual_style text,
  default_audience text,
  values jsonb not null default '[]'::jsonb,
  differentials jsonb not null default '[]'::jsonb,
  forbidden_words jsonb not null default '[]'::jsonb,
  default_cta text,
  links jsonb not null default '[]'::jsonb,
  logo_storage_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.knowledge_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  brand_id uuid references public.knowledge_brands(id) on delete set null,
  name text not null,
  category text,
  short_description text,
  full_description text,
  benefits jsonb not null default '[]'::jsonb,
  differentials jsonb not null default '[]'::jsonb,
  price text,
  active_offer text,
  audience text,
  objections jsonb not null default '[]'::jsonb,
  usage_instructions text,
  restrictions text,
  required_words jsonb not null default '[]'::jsonb,
  forbidden_words jsonb not null default '[]'::jsonb,
  image_paths jsonb not null default '[]'::jsonb,
  reference_links jsonb not null default '[]'::jsonb,
  campaign_history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null,
  source_type text not null,
  source_url text,
  storage_path text,
  mime_type text,
  status text not null default 'aguardando_processamento',
  error_message text,
  summary text,
  raw_text text,
  tags jsonb not null default '[]'::jsonb,
  entities jsonb not null default '[]'::jsonb,
  visibility text not null default 'private',
  brand_id uuid references public.knowledge_brands(id) on delete set null,
  product_id uuid references public.knowledge_products(id) on delete set null,
  allowed_agents jsonb not null default '[]'::jsonb,
  usage_count integer not null default 0,
  is_favorite boolean not null default false,
  is_archived boolean not null default false,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.knowledge_documents(id) on delete cascade,
  chunk_index integer not null,
  content text not null,
  embedding vector(768),
  created_at timestamptz not null default now()
);

create index if not exists idx_knowledge_chunks_doc on public.knowledge_chunks(document_id);
create index if not exists idx_knowledge_chunks_user on public.knowledge_chunks(user_id);

create table if not exists public.ad_video_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'aguardando_aprovacao',
  user_prompt text not null default '',
  preset_ids jsonb not null default '[]'::jsonb,
  product_id uuid references public.knowledge_products(id) on delete set null,
  brand_id uuid references public.knowledge_brands(id) on delete set null,
  briefing jsonb not null,
  sources_used jsonb not null default '[]'::jsonb,
  video_job jsonb not null default '{"status":"idle"}'::jsonb,
  version integer not null default 1,
  versions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (strict owner isolation)
alter table public.knowledge_brands enable row level security;
alter table public.knowledge_products enable row level security;
alter table public.knowledge_documents enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.ad_video_projects enable row level security;

create policy "owner_manage_knowledge_brands" on public.knowledge_brands
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_manage_knowledge_products" on public.knowledge_products
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_manage_knowledge_documents" on public.knowledge_documents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_manage_knowledge_chunks" on public.knowledge_chunks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "owner_manage_ad_video_projects" on public.ad_video_projects
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
