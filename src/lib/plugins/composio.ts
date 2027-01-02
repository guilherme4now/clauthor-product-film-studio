/** Curated read-only operations, never a dynamic tool catalog. */
export const COMPOSIO_APPS = ['github', 'slack', 'notion'] as const;
export type ComposioApp = typeof COMPOSIO_APPS[number];
export const COMPOSIO_CATALOG = {
  github: { label: 'GitHub', description: 'Consultar repositórios públicos da sua conta.', button: 'Ver repositórios', tool: 'GITHUB_LIST_REPOSITORIES_FOR_THE_AUTHENTICATED_USER', version: '20261228_00', args: { visibility: 'public', per_page: 5 }, configEnv: 'COMPOSIO_GITHUB_AUTH_CONFIG_ID' },
  slack: { label: 'Slack', description: 'Consultar canais públicos do workspace autorizado.', button: 'Ver canais', tool: 'SLACK_LIST_CONVERSATIONS', version: '20261211_01', args: { types: 'public_channel', limit: 5, exclude_archived: true }, configEnv: 'COMPOSIO_SLACK_AUTH_CONFIG_ID' },
  notion: { label: 'Notion', description: 'Consultar títulos de páginas compartilhadas com a integração.', button: 'Ver páginas', tool: 'NOTION_SEARCH_NOTION_PAGE', version: '20261211_00', args: { page_size: 5 }, configEnv: 'COMPOSIO_NOTION_AUTH_CONFIG_ID' },
} as const;
export type ComposioStatus = { app: ComposioApp; status: 'setup_required' | 'disconnected' | 'authorized' | 'verified'; verifiedAt?: string };
export type ComposioPreview = { items: { title: string }[]; verifiedAt: string };
export const COMPOSIO_PILOT_LIMIT = { perAccount: 10, total: 100 } as const;
