# Brand Launch

Módulo novo, independente das demais soluções. Acesso: `/space?view=brand-launch` (card "Criar uma marca" na home do painel).

## Estado por camada

| Camada | Estado |
| --- | --- |
| Geração de posicionamento e nomes | **Real** (Lovable AI Gateway + failover existente, cota `brand_launch`) |
| Pipeline retomável com status por etapa | **Real** (lógica); persistência **MOCK** (memória) |
| Pesquisa preliminar INPI (`TrademarkSearchService`) | **Real** sobre arquivos oficiais importados (CSV de `dadosabertos.inpi.gov.br` ou XML da RPI). Sem scraping nem bypass de login/CAPTCHA. Enquanto nenhum arquivo for importado, exibe "Base INPI não importada" (nunca afirma baixo risco sem base). |
| Brand DNA | **Real** (Lovable AI Gateway + failover, 20 campos estruturados gerados após aprovação do nome) |
| Identidade visual | **Real** (6 versões vetoriais em SVG geradas do Brand DNA, paleta principal/secundária, tipografia, exemplos de aplicação e exportação SVG/PNG sem texto deformado por IA) |
| Persistência | **MOCK em memória** (`repository.ts` e índice INPI em memória). Perde dados ao reiniciar. Trocar por adaptador Supabase após o schema |
| Mockups, domínios, site, API pública, webhooks | Fases 4–6 — não configurado |
| Cobrança/créditos | Usa a cota de IA existente; sem cobrança nova |

## Como ativar a persistência (você não precisa escrever SQL)

Envie ao Lovable esta mensagem:

> Aplique o schema do arquivo `docs/brand-launch/schema.proposal.sql` (tabelas `brand_*`, `trademark_*`, `website_projects`, com RLS por `user_id`) e regenere os tipos. Não altere tabelas existentes.

Depois disso, um adaptador Supabase implementando `BrandRepository` substitui o de memória.

## Fases

1. Banco/rotas/dashboard/projeto/nomes/aprovação — **implementada** (persistência pendente do schema)
2. Pesquisa preliminar INPI (importação de dados abertos CSV/RPI XML), relatório de similaridade, Brand DNA — **implementada**
3. Identidade visual em SVG, paleta, tipografia, exportação SVG/PNG — **implementada**
4. Mockups determinísticos — próxima fase
5. Site por blocos, preview, publicação
6. API `/api/v1`, API keys, webhooks, OpenAPI
