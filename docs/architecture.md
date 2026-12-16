# Clauthor — Arquitetura da Plataforma de Branding e Operação Criativa

## 1. Visão Geral da Stack

O Clauthor evolui sobre a stack existente sem reescrita nem quebra de funcionalidades em produção:

- **Frontend**: React 19 + TypeScript 5.8 + Vite 8 + Tailwind CSS + TanStack Router / TanStack Start (`src/routes/`, `src/components/`).
- **Backend / Server Functions**: TanStack Start `createServerFn` (`*.functions.ts` → `*.server.ts`) + dispatcher unificado legado (`src/lib/backend/backend.functions.ts` → `dispatch.server.ts`).
- **Autenticação e Autorização**: Supabase Auth (`requireSupabaseAuth` / `src/integrations/supabase/auth-middleware.ts`). Permissões administrativas consultam exclusivamente a tabela protegida `public.user_roles` (`role = 'admin'`).
- **Banco de Dados e Storage**: Supabase Postgres + Supabase Storage privado (`storageProvider` em `src/lib/ai/providers.server.ts`, bucket privado `squad-attachments`, URLs assinadas). Proposta de schema relacional documentada em `docs/brand-launch/branding-platform-schema.proposal.sql` (migrações oficiais gerenciadas via Lovable).
- **IA & Gateway**: Lovable AI Gateway (`@lovable.dev/ai-gateway` via `LOVABLE_API_KEY` estritamente no servidor) + camada de adapters desacoplada (`src/lib/ai/image-providers/`).

## 2. Fluxo Ponta a Ponta de Branding

```text
Segmento & Briefing
  → Naming v2 (sugestões criativas estruturadas; sem prometer disponibilidade sem consulta ativa)
  → Aprovação do Nome → Brand DNA versionado (com restauração)
  → Biblioteca de Referências (3 áreas: plataforma admin, privado cliente, resultados)
  → Logo em 2 Fases (Fase A: 4-8 símbolos sem texto → Fase B: refinamento + 11 aplicações)
  → Matriz Editável de 15 Artes Sociais + Legendas + Calendário Editorial
  → Estratégia Retrieval-First + Cache Determinístico + Histórico & Aprovação
  → Verificador de Consistência da Marca (11 critérios, 0–100)
  → Exportação (CSV/JSON/SVG/Manual) & Connector Hub (plugins com aprovação humana)
```

## 3. Módulos Principais Adicionados/Evoluídos

| Domínio | Módulos Core | UI |
|---|---|---|
| **Naming & Brand DNA** | `src/lib/brand-launch/domain.ts`, `name-generator.server.ts`, `brand-dna.ts`, `brand-dna.server.ts` | `src/components/brand-launch/brand-launch-workspace.tsx`, `brand-dna-tab.tsx` |
| **Biblioteca & Grades Admin** | `src/lib/branding/reference-library.ts`, `reference-grid-splitter.ts`, `reference-analyzer.server.ts`, `reference-library.server.ts` | `src/components/admin/admin-reference-library-panel.tsx`, `reference-grid-cropper.tsx`, `client-private-assets-panel.tsx` |
| **Adapters IA, Cache & Histórico** | `src/lib/ai/image-providers/*`, `src/lib/branding/generation-cache*.ts`, `generation-history*.ts` | `generation-cost-banner.tsx`, `generation-timeline-panel.tsx` |
| **Logo 2 Fases, Consistência & 15 Artes** | `src/lib/branding/logo-workflow*.ts`, `brand-consistency-checker.ts`, `social-campaign-15*.ts` | `logo-two-phase-panel.tsx`, `social-campaign-15-studio.tsx` |
| **Connector Hub** | `src/lib/plugins/connector-hub*.ts` | `src/components/connectors/connector-hub-panel.tsx` |
| **Feature Flags** | `src/lib/feature-flags.ts` | Controla rollout gradual via `FF_*` |

## 4. Funcionalidades Preservadas

Todas as rotas e fluxos existentes foram preservados integralmente: `/space` (Workspace de Agentes), Estúdio de Álbuns (incluindo `MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE`), Reels 9:16, Campanhas de Influenciadores/Veo, Propostas Públicas (`/p/$token`), Pagamentos Mercado Pago/Stripe, WhatsApp Evolution Webhook e Painel Admin (`/admin`).
