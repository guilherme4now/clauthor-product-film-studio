# Connector Hub — Plugins e Conectores (Estilo Claude Code / MCP)

Implementado em:
- Contrato e catálogo: `src/lib/plugins/connector-hub.ts`
- Serviço e guardrails de servidor: `src/lib/plugins/connector-hub.server.ts`
- Server functions autenticadas: `src/lib/plugins/connector-hub.functions.ts`
- Interface do usuário: `src/components/connectors/connector-hub-panel.tsx` (disponível na aba **Conectores** do projeto de Branding e na aba **APIs & Integrações** do Admin)

## 1. Contrato `ClauthorPlugin`

```ts
export interface ClauthorPlugin {
  id: string;
  name: string;
  provider: string;
  category: 'ai' | 'storage' | 'design' | 'social' | 'research' | 'export';
  authType: 'oauth' | 'api_key' | 'none';
  permissions: string[];
  actions: PluginAction[];
  status: 'available' | 'configured' | 'disabled' | 'error';
}
```

## 2. Os 10 Plugins Prioritários

1. `nano-banana-gemini` (`ai`, `api_key`)
2. `google-drive` (`storage`, `oauth`)
3. `figma` (`design`, `oauth`)
4. `github` (`export`, `oauth`)
5. `clauthor-storage` (`storage`, `none`)
6. `cloudinary-s3` (`storage`, `api_key`)
7. `meta-instagram` (`social`, `oauth`)
8. `whatsapp` (`social`, `api_key`)
9. `google-fonts` (`design`, `none`)
10. `icons-assets-banks` (`research`, `api_key`)

## 3. Segurança, Permissões e Aprovação Humana

Toda chamada passa por `evaluatePluginActionGuard`:
- Bloqueia se o plugin estiver `disabled` ou não `configured`.
- Verifica permissão granular (`action.permissionRequired` ∈ `grantedPermissions`).
- Aplica limite diário (`usageToday < dailyLimit`).
- **Aprovação humana obrigatória**: ações com `sensitive: true` ou `requiresHumanApproval: true` (como `meta-instagram:publish_social_post`, `whatsapp:send_material_to_client`, `google-drive:export_brand_kit_to_client`, `github:export_design_tokens_pr`, `cloudinary-s3:sync_approved_media`) retornam `pending_approval` até receberem confirmação humana explícita (`humanApproved: true`), registrando `approvedBy` no log.
- Credenciais podem ser excluídas permanentemente via **Excluir credenciais** (`disconnectAndPurgePluginServer`).

## 4. Como Adicionar um Novo Plugin

Adicione uma nova definição em `PRIORITY_PLUGINS_CATALOG` em `src/lib/plugins/connector-hub.ts` definindo `category`, `authType`, `envVars`, `permissions`, `dailyLimit` e `actions` (marcando ações externas ou destrutivas com `sensitive: true, requiresHumanApproval: true`). A UI, testes de conexão, logs e guardrails passam a suportá-lo automaticamente sem reescrever o produto.
