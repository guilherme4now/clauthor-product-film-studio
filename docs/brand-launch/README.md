# Brand Launch

Módulo novo, independente das demais soluções. Acesso: `/space?view=brand-launch` (card "Criar uma marca" na home do painel).

## Estado por camada

| Camada | Estado |
| --- | --- |
| Geração de posicionamento e nomes | **Real** (Lovable AI Gateway + failover existente, cota `brand_launch`) |
| Pipeline retomável com status por etapa | **Real** (lógica); persistência **MOCK** (memória) |
| Pesquisa preliminar INPI (`TrademarkSearchService`) | **Real** sobre arquivos oficiais importados (CSV de `dadosabertos.inpi.gov.br` ou XML da RPI). Sem scraping nem bypass de login/CAPTCHA. Enquanto nenhum arquivo for importado, exibe "Base INPI não importada" (nunca afirma baixo risco sem base). |
| Verificação de domínios (RDAP) | **Real** via RDAP público oficial (`rdap.registro.br` para `.br`, `rdap.verisign.com` para `.com`/`.net`). Clique no nome da marca ou em "Verificar domínios" para consultar ao vivo. |
| Brand DNA | **Real** (Lovable AI Gateway + failover, 20 campos estruturados gerados após aprovação do nome) |
| Identidade visual | **Real** (6 versões vetoriais em SVG geradas do Brand DNA, paleta principal/secundária, tipografia, exemplos de aplicação e exportação SVG/PNG sem texto deformado por IA) |
| Mockups | **Real** (galeria determinística com 8 mockups vetoriais — cartão, fachada, celular, notebook, embalagem, camiseta, sacola e post de Instagram — com preview em portal, download PNG/JPG, regeneração individual, compartilhamento e kit da marca) |
| Site por blocos e Manual da marca | **Real** (10 blocos editáveis, 3 presets de design, Google Fonts, copywriting editorial IA via Lovable AI Gateway, adaptador opcional Pexels/Unsplash via `PEXELS_API_KEY` ou `UNSPLASH_ACCESS_KEY` no servidor, preview Desktop/Tablet/Celular, exportação HTML5, publicação em `<marca>.clauthor.site` e Brand Book imprimível/JSON) |
| API pública (`/api/v1`), API keys, webhooks e OpenAPI | **Real** (12 endpoints `/api/v1/*` + `/api/v1/openapi.json`, chaves SHA-256 com rate limiting por janela deslizante, webhooks com assinatura HMAC-SHA256 e abas Histórico e Configurações no painel) |
| Persistência | **MOCK em memória** (`repository.ts`, índice INPI, API keys e webhooks em memória). Perde dados ao reiniciar. Trocar por adaptador Supabase após o schema |
| Cobrança/créditos | Usa a cota de IA existente; sem cobrança nova |

## Como ativar a persistência (você não precisa escrever SQL)

Envie ao Lovable esta mensagem:

> Aplique o schema do arquivo `docs/brand-launch/schema.proposal.sql` (tabelas `brand_*`, `trademark_*`, `website_projects`, com RLS por `user_id`) e regenere os tipos. Não altere tabelas existentes.

Depois disso, um adaptador Supabase implementando `BrandRepository` substitui o de memória.

## Fases

1. Banco/rotas/dashboard/projeto/nomes/aprovação — **implementada** (persistência pendente do schema)
2. Pesquisa preliminar INPI (importação de dados abertos CSV/RPI XML), relatório de similaridade, Brand DNA — **implementada**
3. Identidade visual em SVG, paleta, tipografia, exportação SVG/PNG — **implementada**
4. Mockups determinísticos, galeria, regeneração individual e kit da marca — **implementada**
5. Verificação de domínios (RDAP), site por blocos, copywriting IA, preview responsivo, publicação e Manual da marca — **implementada**
6. API pública `/api/v1`, API keys, rate limiting, webhooks HMAC, OpenAPI 3.1, Histórico e Configurações — **implementada**
