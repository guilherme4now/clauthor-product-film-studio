# Controle de Custos, Estratégia Retrieval-First e Cache de Gerações

Implementado em `src/lib/branding/generation-cache.ts`, `src/lib/branding/generation-cache.server.ts`, `src/lib/branding/generation-history.ts` e `src/lib/branding/generation-history.server.ts`.

## 1. Fluxo Retrieval-First

```text
Pedido do usuário
  → Normalizar briefing (trim, lowercase, ordenação estável)
  → Buscar referências compatíveis na biblioteca (plataforma + privado do cliente)
  → Consultar cache determinístico do mesmo usuário/tenant
     ├─ Cache hit válido? → Retorna com estado `cached` (custo USD 0,00; registra economia)
     └─ Reutilização compatível autorizada? → Retorna com estado `reused` (custo USD 0,00)
  → Somente se não houver resultado adequado (ou `forceNewGeneration: true`):
     └─ Acionar provedor de imagem (`ImageProvider`) → Estado `new_generation`
```

## 2. Chave Determinística de Cache

A função `buildGenerationCacheKey` gera um hash estável a partir de:
- `ownerUserId` (escopo multi-tenant — **jamais** cruza gerações privadas entre clientes diferentes),
- briefing normalizado,
- versão/snapshot normalizado do **Brand DNA**,
- IDs ordenados das referências usadas (filtrando `generated_result` para evitar mutação da chave),
- `provider`, `model`, `parameters`, `format` e `outputType`.

## 3. Estados de Execução

- `cached`: retornado diretamente do cache determinístico.
- `reused`: reutilizado de asset aprovado e autorizado (biblioteca da plataforma ou do próprio cliente).
- `new_generation`: nova chamada real ao provedor de IA.
- `failed`: erro de provedor ou configuração (registrado no histórico com diagnóstico).
- `pending_approval`: gerado e aguardando aprovação/rejeição humana.

## 4. Telemetria de Consumo e Economia

O resumo (`summarizeGenerationCosts`, exibido em `GenerationCostBanner`, na aba **Histórico** e na sub-aba **Custos & Provedores** do Admin) informa em linguagem simples:
- se cada resultado veio do banco (`cached`/`reused`) ou de uma nova geração (`new_generation`),
- estimativa de custo por geração, por projeto e por provedor,
- economia acumulada pelo cache/reuso (`totalEstimatedSavedUsd` e taxa de reaproveitamento).

## 5. Histórico, Aprovação, Versões e Consentimento

Cada execução grava em `GenerationHistoryRecord`: projeto, usuário, Brand DNA, referências, prompt final, modelo, provedor, parâmetros, timestamp, custo estimado, arquivos gerados, versão, feedback e decisão (`pending_approval` | `approved` | `rejected`). A restauração de versão cria uma nova entrada (`vN+1`) sem sobrescrever o passado. O consentimento para compartilhar um resultado no banco geral (`consentForPlatformLibrary`) inicia sempre **desmarcado (`false`)**.
