# Biblioteca de Referências e Resultados

Implementada em `src/lib/branding/reference-library.ts` e `src/lib/branding/reference-library.server.ts`, com gerenciamento administrativo em `/admin?tab=references` e gestão privada na aba **Referências** do projeto de Branding.

## 1. Três Áreas Distintas

| Área | `visibility` | `managedBy` | Quem gerencia | Visibilidade |
|---|---|---|---|---|
| **1. Biblioteca da Plataforma** | `platform_reference` | `admin` | Somente administradores (`user_roles = 'admin'`) | Compartilhada com todos os projetos como direção visual curada |
| **2. Biblioteca Privada do Cliente** | `client_private` | `client` | Cliente dono do projeto (opcional) | Estritamente isolada por `ownerUserId` / `clientId` |
| **3. Biblioteca de Resultados** | `generated_result` (ou `shared_with_consent`) | `system` | Sistema + aprovação/consentimento do cliente | Privada por padrão; somente entra no pool geral com opt-in explícito |

## 2. Metadados Obrigatórios de Cada Asset

Todo asset armazena: `id`, `projectId`, `clientId`, `ownerUserId`, `type`, `category`, `referenceRoles` (`composition`, `palette`, `typography`, `mockup`, `material`, `photography`), `tags`, `segment`, `style`, `dominantColors`, `format`, `aspectRatio`, `purpose`, `origin`, `author`, `license`, `usageStatus`, `promptUsed`, `provider`, `model`, `createdAt`, `version`, `contentHash`, `embedding` (vetor semântico determinístico de 32 dimensões), `approvalStatus`, `visibility`, `managedBy`, `consentForPlatformLibrary` (sempre `false` por padrão).

## 3. Catálogo Inicial da Plataforma (13 Materiais Gráficos)

A biblioteca já nasce preparada com 13 referências curadas pelo Clauthor (`STARTER_PLATFORM_REFERENCES`):
cartão de visita, papel timbrado, envelope, assinatura de e-mail, fachada, embalagem, uniforme, cardápio, apresentação, posts sociais, anúncios, capas de destaque e mockups — todas com licença `clauthor_owned` e atributos estruturados (nunca cópia direta).

## 4. Privacidade, Licença e Busca Semântica

- **Isolamento multi-tenant (`canUserAccessAsset`)**: ativos `client_private` ou `generated_result` sem consentimento jamais são retornados para outro usuário.
- **Consentimento opt-in**: `[ ] Permitir que este resultado seja usado como referência geral do Clauthor` vem **desmarcado por padrão**.
- **Licenças**: distingue `clauthor_owned`, `commercial_licensed`, `inspiration_only`, `client_private_only`, `authorized_platform_pool` e `unknown`. Nenhuma imagem de licença desconhecida ou `inspiration_only` é marcada como liberada para uso comercial direto.
- **Filtros**: segmento, estilo, cor, tipo de material, proporção, finalidade, nível de aprovação, licença, origem e busca semântica por cosseno (`semanticSearchScore`).
