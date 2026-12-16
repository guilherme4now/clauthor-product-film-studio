/**
 * Clauthor Connector Hub — Claude Code / MCP-style Plugin Registry & Guardrails (Seção 14).
 *
 * Pure domain contract:
 *  - Extensible `ClauthorPlugin` registry covering the 10 priority plugins
 *  - Explicit permissions & daily rate limits
 *  - Mandatory human approval gate for sensitive actions (publish, send message, change price, send to client)
 *  - Honest status derivation (never fabricates connected state without real configuration)
 */

export const PLUGIN_CATEGORIES = [
  'ai',
  'storage',
  'design',
  'social',
  'research',
  'export',
] as const;
export type PluginCategory = (typeof PLUGIN_CATEGORIES)[number];

export const PLUGIN_CATEGORY_LABELS: Record<PluginCategory, string> = {
  ai: 'IA & Geração',
  storage: 'Armazenamento',
  design: 'Design & Tipografia',
  social: 'Redes & Mensageria',
  research: 'Pesquisa & Assets',
  export: 'Exportação & Código',
};

export type PluginAuthType = 'oauth' | 'api_key' | 'none';
export type PluginStatus = 'available' | 'configured' | 'disabled' | 'error';

export interface PluginAction {
  id: string;
  name: string;
  description: string;
  permissionRequired: string;
  sensitive: boolean;
  requiresHumanApproval: boolean;
}

export interface ClauthorPlugin {
  id: string;
  name: string;
  provider: string;
  category: PluginCategory;
  authType: PluginAuthType;
  permissions: string[];
  actions: PluginAction[];
  status: PluginStatus;
  description: string;
  envVars: string[];
  dailyLimit: number;
  usageToday: number;
  hasStoredCredentials: boolean;
  lastTestedAt: string | null;
  lastTestMessage: string | null;
}

export type PluginLogEntry = {
  id: string;
  userId: string;
  pluginId: string;
  actionId: string;
  status: 'ok' | 'error' | 'pending_approval' | 'denied';
  requiresHumanApproval: boolean;
  approvedBy: string | null;
  detail: string;
  createdAt: string;
};

export const PRIORITY_PLUGINS_CATALOG: readonly Omit<
  ClauthorPlugin,
  'status' | 'usageToday' | 'hasStoredCredentials' | 'lastTestedAt' | 'lastTestMessage'
>[] = [
  {
    id: 'nano-banana-gemini',
    name: 'Nano Banana / Gemini',
    provider: 'Google AI / Lovable Gateway',
    category: 'ai',
    authType: 'api_key',
    description: 'Motor principal para exploração visual de símbolos, artes sociais e análise multimodal.',
    envVars: ['LOVABLE_API_KEY', 'GOOGLE_AI_STUDIO_API_KEY'],
    dailyLimit: 500,
    permissions: ['ai.image.generate', 'ai.vision.analyze', 'ai.text.generate'],
    actions: [
      {
        id: 'generate_image',
        name: 'Gerar imagem de referência/arte',
        description: 'Executa geração visual respeitando o cache retrieval-first.',
        permissionRequired: 'ai.image.generate',
        sensitive: false,
        requiresHumanApproval: false,
      },
      {
        id: 'analyze_reference',
        name: 'Analisar referência visual',
        description: 'Extrai atributos estruturados sem cópia literal.',
        permissionRequired: 'ai.vision.analyze',
        sensitive: false,
        requiresHumanApproval: false,
      },
    ],
  },
  {
    id: 'google-drive',
    name: 'Google Drive',
    provider: 'Google Workspace',
    category: 'storage',
    authType: 'oauth',
    description: 'Leitura controlada de pastas da marca e exportação de entregas aprovadas.',
    envVars: ['GOOGLE_DRIVE_CLIENT_ID', 'GOOGLE_DRIVE_CLIENT_SECRET'],
    dailyLimit: 200,
    permissions: ['drive.files.read', 'drive.files.export'],
    actions: [
      {
        id: 'import_brand_folder',
        name: 'Importar assets privados da marca',
        description: 'Lê arquivos selecionados pelo cliente para a biblioteca privada.',
        permissionRequired: 'drive.files.read',
        sensitive: false,
        requiresHumanApproval: false,
      },
      {
        id: 'export_brand_kit_to_client',
        name: 'Enviar Brand Kit para pasta compartilhada do cliente',
        description: 'Compartilha arquivos finais com terceiros no Google Drive.',
        permissionRequired: 'drive.files.export',
        sensitive: true,
        requiresHumanApproval: true,
      },
    ],
  },
  {
    id: 'figma',
    name: 'Figma',
    provider: 'Figma',
    category: 'design',
    authType: 'oauth',
    description: 'Exportação de tokens de cor/tipografia do Brand DNA e pranchas editáveis.',
    envVars: ['FIGMA_ACCESS_TOKEN'],
    dailyLimit: 150,
    permissions: ['figma.tokens.read', 'figma.tokens.write'],
    actions: [
      {
        id: 'export_brand_tokens',
        name: 'Exportar tokens do Brand DNA',
        description: 'Exporta cores e tipografia em formato compatível com Figma Variables.',
        permissionRequired: 'figma.tokens.write',
        sensitive: false,
        requiresHumanApproval: false,
      },
    ],
  },
  {
    id: 'github',
    name: 'GitHub',
    provider: 'GitHub',
    category: 'export',
    authType: 'oauth',
    description: 'Exportação de sites gerados, tokens CSS/JSON e documentação de marca para repositórios.',
    envVars: ['GITHUB_TOKEN'],
    dailyLimit: 100,
    permissions: ['github.repo.read', 'github.repo.write'],
    actions: [
      {
        id: 'export_design_tokens_pr',
        name: 'Abrir PR com tokens de marca e site',
        description: 'Cria commit/PR no repositório autorizado.',
        permissionRequired: 'github.repo.write',
        sensitive: true,
        requiresHumanApproval: true,
      },
    ],
  },
  {
    id: 'clauthor-storage',
    name: 'Storage Clauthor (Supabase)',
    provider: 'Clauthor Cloud Storage',
    category: 'storage',
    authType: 'none',
    description: 'Armazenamento nativo privado e CDN do Clauthor para assets, recortes e versões.',
    envVars: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
    dailyLimit: 2000,
    permissions: ['storage.private.read', 'storage.private.write'],
    actions: [
      {
        id: 'persist_asset',
        name: 'Persistir asset com controle de privacidade',
        description: 'Salva arquivos em bucket isolado com URL assinada.',
        permissionRequired: 'storage.private.write',
        sensitive: false,
        requiresHumanApproval: false,
      },
    ],
  },
  {
    id: 'cloudinary-s3',
    name: 'Cloudinary / Amazon S3',
    provider: 'Cloudinary / AWS S3',
    category: 'storage',
    authType: 'api_key',
    description: 'Armazenamento e transformação externa de mídia em alta escala.',
    envVars: ['CLOUDINARY_URL', 'AWS_S3_BUCKET'],
    dailyLimit: 1000,
    permissions: ['cdn.media.upload', 'cdn.media.transform'],
    actions: [
      {
        id: 'sync_approved_media',
        name: 'Sincronizar entregas aprovadas no CDN externo',
        description: 'Publica arquivos finais aprovados em bucket S3 ou Cloudinary.',
        permissionRequired: 'cdn.media.upload',
        sensitive: true,
        requiresHumanApproval: true,
      },
    ],
  },
  {
    id: 'meta-instagram',
    name: 'Meta / Instagram',
    provider: 'Meta Graph API / Postiz',
    category: 'social',
    authType: 'oauth',
    description: 'Agendamento e publicação de posts, carrosséis e capas de Reels aprovados.',
    envVars: ['POSTIZ_API_KEY', 'META_ACCESS_TOKEN'],
    dailyLimit: 60,
    permissions: ['social.draft.create', 'social.post.publish'],
    actions: [
      {
        id: 'create_social_draft',
        name: 'Criar rascunho de postagem',
        description: 'Prepara rascunho interno sem publicar.',
        permissionRequired: 'social.draft.create',
        sensitive: false,
        requiresHumanApproval: false,
      },
      {
        id: 'publish_social_post',
        name: 'Publicar / agendar postagem no Instagram',
        description: 'Ação pública externa — exige aprovação humana explícita.',
        permissionRequired: 'social.post.publish',
        sensitive: true,
        requiresHumanApproval: true,
      },
    ],
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Business',
    provider: 'Evolution API / WhatsApp Cloud',
    category: 'social',
    authType: 'api_key',
    description: 'Envio de aprovações, materiais finais e atendimento comercial controlado.',
    envVars: ['EVOLUTION_API_URL', 'EVOLUTION_API_KEY'],
    dailyLimit: 150,
    permissions: ['whatsapp.status.read', 'whatsapp.message.send'],
    actions: [
      {
        id: 'send_material_to_client',
        name: 'Enviar material aprovado para cliente via WhatsApp',
        description: 'Disparo externo de mensagem — exige aprovação humana explícita.',
        permissionRequired: 'whatsapp.message.send',
        sensitive: true,
        requiresHumanApproval: true,
      },
    ],
  },
  {
    id: 'google-fonts',
    name: 'Google Fonts',
    provider: 'Google Fonts',
    category: 'design',
    authType: 'none',
    description: 'Catálogo aberto de tipografias aplicadas no Brand DNA, logos SVG e sites.',
    envVars: [],
    dailyLimit: 5000,
    permissions: ['fonts.catalog.read'],
    actions: [
      {
        id: 'resolve_font_stylesheet',
        name: 'Carregar par tipográfico aprovado',
        description: 'Fornece URL segura do Google Fonts para preview e exportação.',
        permissionRequired: 'fonts.catalog.read',
        sensitive: false,
        requiresHumanApproval: false,
      },
    ],
  },
  {
    id: 'icons-assets-banks',
    name: 'Bancos de Ícones e Assets',
    provider: 'Pexels / Unsplash / Lucide',
    category: 'research',
    authType: 'api_key',
    description: 'Pesquisa de ícones licenciados e bancos fotográficos com rastreio de licença.',
    envVars: ['PEXELS_API_KEY', 'UNSPLASH_ACCESS_KEY'],
    dailyLimit: 300,
    permissions: ['assets.search.read'],
    actions: [
      {
        id: 'search_licensed_assets',
        name: 'Buscar fotos e ícones com licença registrada',
        description: 'Retorna ativos com autor e licença explícitos.',
        permissionRequired: 'assets.search.read',
        sensitive: false,
        requiresHumanApproval: false,
      },
    ],
  },
];

export type ActionGuardResult =
  | { allowed: true; action: PluginAction }
  | {
      allowed: false;
      code: 'plugin_disabled' | 'plugin_not_configured' | 'action_not_found' | 'missing_permission' | 'rate_limit_exceeded' | 'human_approval_required';
      reason: string;
    };

/**
 * Enforces permissions, enabled/configured state, daily limits, and mandatory human approval
 * for every sensitive plugin action.
 */
export function evaluatePluginActionGuard(input: {
  plugin: ClauthorPlugin;
  actionId: string;
  grantedPermissions?: readonly string[];
  humanApproved?: boolean;
}): ActionGuardResult {
  const { plugin } = input;
  if (plugin.status === 'disabled') {
    return {
      allowed: false,
      code: 'plugin_disabled',
      reason: `O conector "${plugin.name}" está desativado.`,
    };
  }
  if (plugin.status !== 'configured') {
    return {
      allowed: false,
      code: 'plugin_not_configured',
      reason: `O conector "${plugin.name}" não está configurado com credenciais válidas.`,
    };
  }
  const action = plugin.actions.find((a) => a.id === input.actionId);
  if (!action) {
    return {
      allowed: false,
      code: 'action_not_found',
      reason: `Ação "${input.actionId}" não registrada no plugin "${plugin.name}".`,
    };
  }
  const perms = input.grantedPermissions ?? plugin.permissions;
  if (!perms.includes(action.permissionRequired)) {
    return {
      allowed: false,
      code: 'missing_permission',
      reason: `Permissão obrigatória ausente: ${action.permissionRequired}.`,
    };
  }
  if (plugin.usageToday >= plugin.dailyLimit) {
    return {
      allowed: false,
      code: 'rate_limit_exceeded',
      reason: `Limite diário atingido para "${plugin.name}" (${plugin.usageToday}/${plugin.dailyLimit}).`,
    };
  }
  if ((action.sensitive || action.requiresHumanApproval) && input.humanApproved !== true) {
    return {
      allowed: false,
      code: 'human_approval_required',
      reason: `A ação sensível "${action.name}" exige aprovação humana explícita antes da execução.`,
    };
  }
  return { allowed: true, action };
}
