# Brand Launch

Módulo novo, independente das demais soluções. Acesso: `/space?view=brand-launch` (card "Criar uma marca" na home do painel).

## Estado por camada

| Camada | Estado |
| --- | --- |
| Geração de posicionamento e nomes | **Real** (Lovable AI Gateway + failover existente, cota `brand_launch`) |
| Pipeline retomável com status por etapa | **Real** (lógica); persistência **MOCK** (memória) |
| Persistência | **MOCK em memória** (`repository.ts`). Perde dados ao reiniciar. Trocar por adaptador Supabase após o schema |
| Pesquisa INPI, domínios, DNA | Fase 2 — não configurado (etapas aparecem como `skipped`) |
| Identidade, mockups, site, API pública, webhooks | Fases 3–6 — não configurado |
| Cobrança/créditos | Usa a cota de IA existente; sem cobrança nova |

## Como ativar a persistência (você não precisa escrever SQL)

Envie ao Lovable esta mensagem:

> Aplique o schema do arquivo `docs/brand-launch/schema.proposal.sql` (tabelas `brand_*`, `trademark_*`, `website_projects`, com RLS por `user_id`) e regenere os tipos. Não altere tabelas existentes.

Depois disso, um adaptador Supabase implementando `BrandRepository` substitui o de memória.

## Fases

1. Banco/rotas/dashboard/projeto/nomes/aprovação — **implementada** (persistência pendente do schema)
2. INPI (importação dos dados abertos), relatório, Brand DNA
3. Identidade visual em SVG, exportação
4. Mockups determinísticos
5. Site por blocos, preview, publicação
6. API `/api/v1`, API keys, webhooks, OpenAPI
