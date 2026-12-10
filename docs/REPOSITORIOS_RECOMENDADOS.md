# Repositórios Recomendados — Guia Técnico, Variáveis de Ambiente e SQL/RLS

A área **Repositórios Recomendados** (`/repositorios`) transforma o Clauthor em um **catálogo curado, ranking explicável e ponto de avaliação humana** para projetos open-source oficiais.

> **Regra de segurança e arquitetura:** o Clauthor **nunca** clona, instala, executa ou hospeda automaticamente nenhum repositório. Toda implantação depende de revisão e aprovação humana explícita. Nenhuma ferramenta externa de automação (n8n, Zapier, Make) é utilizada.

---

## 1. Variáveis de Ambiente (Backend apenas)

Configure nos Secrets do Lovable / servidor (nunca exponha no frontend `VITE_*`):

| Variável | Obrigatória | Uso |
| --- | --- | --- |
| `GITHUB_TOKEN` | Recomendada | Personal Access Token (somente leitura pública) para aumentar o limite da GitHub REST API na sincronização diária |
| `CRON_SECRET` | Recomendada | Segredo compartilhado enviado no header `x-cron-secret` pelo agendador diário em `POST /api/catalog/repositories/sync` |
| `SUPABASE_URL` | Sim | URL do projeto Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Sim | Chave service role usada somente no servidor |

---

## 2. Endpoints REST Disponíveis

- `GET /api/catalog/repositories` — lista o catálogo com busca (`q`) e filtros (`category`, `company_size`, `deployment_type`, `risk_level`, `recommendation_type`) ordenados pelo ranking explicável.
- `GET /api/catalog/repositories/:id` — retorna a ficha completa, fontes oficiais, avaliações e detalhamento dos 10 fatores do ranking.
- `POST /api/catalog/repositories/:id/add-to-briefing` — autenticado (`Authorization: Bearer <jwt>`), registra o repositório no briefing do usuário com nome, categoria, URL, justificativa e data.
- `POST /api/catalog/repositories/:id/request-deployment-review` — autenticado (`Authorization: Bearer <jwt>`), cria uma tarefa de avaliação humana (`pending_human_review`) sem instalar nada.
- `POST /api/catalog/repositories/sync` — restrito a administradores ou header `x-cron-secret`, executa a sincronização diária na API oficial do GitHub.

---

## 3. Schema PostgreSQL + Políticas RLS (Aplicar via Lovable)

> Por política do projeto (`AGENTS.md`), alterações de schema em `supabase/migrations/` devem ser aplicadas diretamente pelo Lovable. Copie o bloco SQL abaixo e peça ao Lovable para aplicá-lo no Supabase:

```sql
-- 1. Catálogo principal de repositórios
create table if not exists public.repositories (
  id text primary key,
  name text not null,
  owner text not null,
  github_url text not null unique,
  category text not null,
  description text not null,
  recommended_for text not null,
  company_size text not null check (company_size in ('small', 'medium', 'large', 'all')),
  deployment_type text not null check (deployment_type in ('cloud', 'self_hosted', 'both', 'reference')),
  license text not null,
  risk_level text not null check (risk_level in ('low', 'medium', 'high')),
  recommendation_type text not null check (recommendation_type in ('optional_deployment', 'strong_reference', 'reference_only')),
  official_docs_url text not null,
  stars integer not null default 0,
  forks integer not null default 0,
  latest_release text not null default '',
  last_commit_at timestamptz,
  last_synced_at timestamptz,
  source_urls jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Fontes oficiais verificadas
create table if not exists public.repository_sources (
  id uuid primary key default gen_random_uuid(),
  repository_id text not null references public.repositories(id) on delete cascade,
  source_url text not null,
  source_type text not null,
  source_title text not null,
  source_excerpt text not null,
  checked_at timestamptz not null default now()
);

-- 3. Avaliações técnicas por porte de empresa
create table if not exists public.repository_evaluations (
  id uuid primary key default gen_random_uuid(),
  repository_id text not null references public.repositories(id) on delete cascade,
  company_size text not null check (company_size in ('small', 'medium', 'large', 'all')),
  fit_score integer not null check (fit_score between 0 and 100),
  recommendation text not null,
  benefits jsonb not null default '[]'::jsonb,
  risks jsonb not null default '[]'::jsonb,
  operational_requirements jsonb not null default '[]'::jsonb,
  license_notes text not null default '',
  human_review_required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Repositórios salvos no briefing do usuário
create table if not exists public.briefing_repositories (
  id uuid primary key default gen_random_uuid(),
  repository_id text not null references public.repositories(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  repository_name text not null,
  category text not null,
  github_url text not null,
  justification text not null,
  created_at timestamptz not null default now()
);

-- 5. Solicitações de avaliação humana de implantação
create table if not exists public.deployment_reviews (
  id uuid primary key default gen_random_uuid(),
  repository_id text not null references public.repositories(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  company_size text not null check (company_size in ('small', 'medium', 'large', 'all')),
  business_case text not null,
  data_sensitivity text not null check (data_sensitivity in ('low', 'medium', 'high')),
  deployment_preference text not null check (deployment_preference in ('cloud', 'self_hosted', 'both', 'reference')),
  status text not null default 'pending_human_review',
  review_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Logs internos de sincronização diária com GitHub API
create table if not exists public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null,
  synced_count integer not null default 0,
  error_count integer not null default 0,
  flagged_for_review integer not null default 0,
  errors jsonb not null default '[]'::jsonb,
  notes text
);

-- Ativar RLS em todas as tabelas
alter table public.repositories enable row level security;
alter table public.repository_sources enable row level security;
alter table public.repository_evaluations enable row level security;
alter table public.briefing_repositories enable row level security;
alter table public.deployment_reviews enable row level security;
alter table public.sync_logs enable row level security;

-- Catálogo público para leitura; escrita restrita a admins (via has_role)
create policy "Public read repositories" on public.repositories for select using (true);
create policy "Admin write repositories" on public.repositories for all using (public.has_role(auth.uid(), 'admin'));

create policy "Public read repository_sources" on public.repository_sources for select using (true);
create policy "Admin write repository_sources" on public.repository_sources for all using (public.has_role(auth.uid(), 'admin'));

create policy "Public read repository_evaluations" on public.repository_evaluations for select using (true);
create policy "Admin write repository_evaluations" on public.repository_evaluations for all using (public.has_role(auth.uid(), 'admin'));

-- Briefing e solicitações de avaliação: usuário autenticado acessa/cria os próprios registros; admin vê todos
create policy "User manage own briefing_repositories" on public.briefing_repositories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Admin read briefing_repositories" on public.briefing_repositories
  for select using (public.has_role(auth.uid(), 'admin'));

create policy "User read own deployment_reviews" on public.deployment_reviews
  for select using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));
create policy "User insert own deployment_reviews" on public.deployment_reviews
  for insert with check (auth.uid() = user_id);
create policy "Admin update deployment_reviews" on public.deployment_reviews
  for update using (public.has_role(auth.uid(), 'admin'));

-- Sync logs: somente administradores
create policy "Admin read sync_logs" on public.sync_logs
  for all using (public.has_role(auth.uid(), 'admin'));
```

---

## 4. Agendamento Diário Nativo (pg_cron / Supabase Cron)

```sql
select cron.schedule(
  'clauthor-daily-repositories-sync',
  '0 6 * * *',
  $$
  select net.http_post(
    url := 'https://SEU-DOMINIO/api/catalog/repositories/sync',
    headers := jsonb_build_object('x-cron-secret', 'SEU_CRON_SECRET')
  );
  $$
);
```

---

## 5. Comandos para Executar e Validar Localmente

```bash
bun install
bun run dev
./node_modules/.bin/tsc --noEmit
bun run test
bun run build
```
