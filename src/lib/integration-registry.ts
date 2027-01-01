export type IntegrationCategory =
  | 'payment'
  | 'messaging'
  | 'email'
  | 'documents'
  | 'social'
  | 'crm'
  | 'ai'
  | 'analytics'
  | 'storage'
  | 'webhooks'
  | 'reputation';

export type IntegrationStatus =
  | 'not_configured'
  | 'configured'
  | 'connected'
  | 'error'
  | 'incomplete'
  | 'syncing'
  | 'disconnected';

export type FieldType = 'text' | 'password' | 'select' | 'url' | 'textarea';

export interface ConfigField {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder?: string;
  options?: Array<string | { value: string; label: string }>;
  helpText?: string;
  isSecret: boolean;
  docsUrl?: string;
}

export interface IntegrationDef {
  id: string;
  name: string;
  category: IntegrationCategory;
  description: string;
  icon: string;
  docsUrl?: string;
  fields: ConfigField[];
  envVars: string[];
  edgeFunction?: string;
  implemented: boolean;
  notes?: string;
}

export const CATEGORY_LABELS: Record<IntegrationCategory, string> = {
  payment: 'Pagamentos',
  messaging: 'Mensageria',
  email: 'E-mail',
  documents: 'Documentos',
  social: 'Social',
  crm: 'CRM',
  ai: 'Inteligência artificial',
  analytics: 'Analytics',
  storage: 'Armazenamento',
  webhooks: 'Webhooks',
  reputation: 'Reputação',
};

export const STATUS_LABELS: Record<IntegrationStatus, string> = {
  not_configured: 'Não configurada',
  configured: 'Configurada',
  connected: 'Conectada',
  error: 'Erro de conexão',
  incomplete: 'Configuração incompleta',
  syncing: 'Sincronizando',
  disconnected: 'Desconectada',
};

export const integrationRegistry: IntegrationDef[] = [
  {
    id: 'tavily', name: 'Tavily — pesquisa e leitura web', category: 'ai', description: 'Pesquisa e extração básica de páginas públicas, integrada ao chat geral.',
    icon: 'search', docsUrl: 'https://app.tavily.com/',
    fields: [{ key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true }],
    envVars: ['TAVILY_API_KEY'], edgeFunction: 'manage-integration', implemented: true,
    notes: 'Opcional; use Secrets do Lovable ou configure aqui. O teste de conexão faz uma chamada real, sujeita ao limite do provedor.',
  },
  {
    id: 'firecrawl', name: 'Firecrawl — extração de páginas', category: 'ai', description: 'Leitura de páginas públicas em Markdown para pesquisas detalhadas. Chave própria opcional.',
    icon: 'search', docsUrl: 'https://www.firecrawl.dev/app/api-keys',
    fields: [{ key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true }],
    envVars: ['FIRECRAWL_API_KEY'], edgeFunction: 'manage-integration', implemented: true,
    notes: 'Opcional; use Secrets do Lovable ou configure aqui. O teste de conexão faz uma chamada real, sujeita ao limite do provedor.',
  },
  {
    id: 'serper', name: 'Serper — pesquisa web de reserva', category: 'ai', description: 'Pesquisa de reserva caso Tavily não retorne resultados.',
    icon: 'search', docsUrl: 'https://serper.dev/',
    fields: [{ key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true }],
    envVars: ['SERPER_API_KEY'], edgeFunction: 'manage-integration', implemented: true,
    notes: 'Opcional; use Secrets do Lovable ou configure aqui. O teste de conexão faz uma chamada real, sujeita ao limite do provedor.',
  },
  {
    id: 'google_gemini',
    name: 'Google AI Studio (Gemini — Fotos, Chat & Vídeos)',
    category: 'ai',
    description:
      'Conecte sua chave do Google AI Studio (aistudio.google.com) para usar chat/roteiros e fotos em alta definição como motor PRINCIPAL — economizando os créditos do motor padrão ClauThor.',
    icon: 'aperture',
    docsUrl: 'https://aistudio.google.com/apikey',
    fields: [
      {
        key: 'api_key',
        label: 'API Key do Google AI Studio',
        type: 'password',
        required: true,
        isSecret: true,
        placeholder: 'AIza...',
        helpText:
          'Crie em aistudio.google.com/apikey. Texto/Chat/Roteiros rodam grátis; para fotos e vídeos via API própria, ative o faturamento (Billing) na sua conta AI Studio.',
      },
      {
        key: 'routing_mode',
        label: 'Modo de Prioridade',
        type: 'select',
        required: false,
        isSecret: false,
        options: [
          {
            value: 'primary',
            label: 'Google AI Studio como PRINCIPAL (economiza créditos do motor padrão)',
          },
          {
            value: 'backup',
            label: 'Motor ClauThor Padrão primeiro e Google AI Studio como reserva',
          },
        ],
        helpText:
          'No modo PRINCIPAL, fotos de álbuns, chat, propostas, Reels e vídeos vão primeiro para o Google AI Studio; o Motor ClauThor Padrão entra apenas como rede de segurança automática.',
      },
      {
        key: 'image_model',
        label: 'Modelo de Fotos (Nano Banana)',
        type: 'select',
        required: false,
        isSecret: false,
        options: [
          {
            value: 'auto',
            label: 'Automático (Nano Banana 2.1 → 2 Lite → Gemini 2.5 Flash Image → Pro)',
          },
          {
            value: 'gemini-nano-banana-2.1',
            label: 'Nano Banana 2.1 — Melhor custo-benefício (~US$ 0,033/foto)',
          },
          {
            value: 'gemini-3.1-flash-lite-image',
            label: 'Nano Banana 2 Lite — Ultra rápido (~US$ 0,033/foto)',
          },
          {
            value: 'gemini-2.5-flash-image',
            label: 'Gemini 2.5 Flash Image — Estável (~US$ 0,039/foto)',
          },
          {
            value: 'gemini-3-pro-image-preview',
            label: 'Nano Banana Pro — Qualidade máxima',
          },
        ],
        helpText: 'Modelo usado para gerar as fotos dos Álbuns de Natal, Pets e Estúdio.',
      },
      {
        key: 'text_model',
        label: 'Modelo de Chat & Roteiros (Tier Grátis)',
        type: 'select',
        required: false,
        isSecret: false,
        options: [
          {
            value: 'auto',
            label: 'Automático (Gemini 2.5 Flash → 2.5 Flash-Lite → 3 Flash Preview)',
          },
          {
            value: 'gemini-2.5-flash',
            label: 'Gemini 2.5 Flash (Tier Grátis + melhor equilíbrio)',
          },
          {
            value: 'gemini-2.5-flash-lite',
            label: 'Gemini 2.5 Flash-Lite (Tier Grátis + maior cota)',
          },
          {
            value: 'gemini-3-flash-preview',
            label: 'Gemini 3 Flash Preview (Tier Grátis + mais inteligente)',
          },
        ],
        helpText: 'Chat geral, times de agentes, Reels, propostas e WhatsApp.',
      },
      {
        key: 'monthly_image_limit',
        label: 'Limite de Fotos para Alerta de Upgrade',
        type: 'text',
        required: false,
        isSecret: false,
        placeholder: '500',
        helpText:
          'Define a meta de fotos para o medidor do Admin avisar quando chegar em 75% e 90% do limite (padrão: 500 fotos).',
      },
    ],
    envVars: ['GEMINI_API_KEY', 'GOOGLE_AI_STUDIO_API_KEY'],
    edgeFunction: 'run-squad',
    implemented: true,
    notes:
      'Ao salvar sua API Key do Google AI Studio em modo PRINCIPAL, o app passa a usar sua chave diretamente para fotos, chat, roteiros e vídeos — com failover automático para Groq/OpenRouter/Motor Padrão se houver pico.',
  },
  {
    id: 'higgsfield_video',
    name: 'Higgsfield AI (Seedance / Kling)',
    category: 'ai',
    description: 'Motor de vídeo cinematográfico com suporte a Seedance, Kling e Genjutsu para UGC e Product Film.',
    icon: 'video',
    docsUrl: 'https://platform.higgsfield.ai',
    fields: [
      { key: 'api_key', label: 'API Key (Key ID)', type: 'password', required: true, isSecret: true, placeholder: 'hf_key_...', helpText: 'Chave principal gerada em platform.higgsfield.ai.' },
      { key: 'api_secret', label: 'API Secret', type: 'password', required: false, isSecret: true, placeholder: 'hf_sec_...', helpText: 'Opcional caso sua conta use apenas Key única; necessária para formato Key:Secret.' },
      {
        key: 'default_model',
        label: 'Modelo Padrão',
        type: 'select',
        required: true,
        isSecret: false,
        options: [
          { value: 'seedance-2.5', label: 'Seedance 2.5 (Realismo + Lip-Sync / Vlog)' },
          { value: 'kling-2.5', label: 'Kling 2.5 (Movimento Cinematográfico)' },
          { value: 'genjutsu', label: 'Higgsfield Genjutsu (Ultra Realista)' },
          { value: 'veo-fallback', label: 'Manter Motor de Vídeo ClauThor como padrão' },
        ],
        helpText: 'Modelo usado automaticamente pelo Estúdio UGC quando a chave estiver ativa.',
      },
      { key: 'api_base_url', label: 'API Base URL', type: 'url', required: false, isSecret: false, placeholder: 'https://platform.higgsfield.ai', helpText: 'Opcional. Padrão: https://platform.higgsfield.ai' },
    ],
    envVars: ['HIGGSFIELD_API_KEY', 'HIGGSFIELD_API_SECRET'],
    edgeFunction: 'generate-influencer-video',
    implemented: true,
    notes: 'Usado como motor principal ou como reserva automática de vídeo caso o gateway principal atinja o limite.',
  },
  {
    id: 'signa_trademarks',
    name: 'Signa API (INPI Brasil + WIPO Marcas)',
    category: 'ai',
    description:
      'Consulta automática às 6,7 milhões de marcas do INPI Brasil e 16,2 milhões da WIPO Internacional no módulo Criar Marca (Brand Launch).',
    icon: 'shield',
    docsUrl: 'https://app.signa.so',
    fields: [
      {
        key: 'api_key',
        label: 'Signa API Key',
        type: 'password',
        required: true,
        isSecret: true,
        placeholder: 'Cole sua chave gerada em app.signa.so',
        helpText: 'Salva com segurança no backend (api_keys_config). Nunca é exposta no navegador.',
      },
    ],
    envVars: ['SIGNA_API_KEY'],
    edgeFunction: 'brand-launch',
    implemented: true,
    notes:
      'Ao salvar sua chave aqui no Admin, a busca automática de marcas no INPI Brasil e na WIPO Internacional passa a funcionar em 1 clique para todos os usuários.',
  },
  {
    id: 'infosimples_inpi',
    name: 'Infosimples API (INPI / Marcas Brasil)',
    category: 'ai',
    description:
      'Consulta oficial em tempo real no portal do INPI Brasil (busca.inpi.gov.br/pePI) via API JSON da Infosimples, com cache automático de 12h para economizar saldo.',
    icon: 'shield',
    docsUrl: 'https://infosimples.com/consultas/inpi-marcas/',
    fields: [
      {
        key: 'api_token',
        label: 'Token da API Infosimples',
        type: 'password',
        required: true,
        isSecret: true,
        placeholder: 'Cole seu token gerado na Área do Cliente Infosimples',
        helpText:
          'Salvo com segurança no backend (api_keys_config). Também aceita secret INFOSIMPLES_API_TOKEN. Nunca é exposto no navegador.',
      },
    ],
    envVars: ['INFOSIMPLES_API_TOKEN'],
    edgeFunction: 'brand-launch',
    implemented: true,
    notes:
      'Consulta direta no INPI Brasil (retorna até 100 processos por pesquisa, classe NCL, situação e titular). Quando ativo, tem prioridade automática na busca INPI do módulo Criar Marca (com fallback automático para Signa API se configurada).',
  },
  {
    id: 'litellm',
    name: 'LiteLLM Proxy (BerriAI · Gateway SaaS 100+ IAs)',
    category: 'ai',
    description: 'Roteador open-source líder para SaaS: junta 100+ IAs (Gemini, OpenAI, Claude, Groq, DeepSeek, OpenRouter) atrás de 1 URL com rotação, fallback e controle de custos.',
    icon: 'zap',
    docsUrl: 'https://github.com/BerriAI/litellm',
    fields: [
      { key: 'base_url', label: 'URL do LiteLLM Proxy (ex.: https://llm.seudominio.com/v1)', type: 'url', required: true, isSecret: false, placeholder: 'https://seu-litellm.up.railway.app/v1' },
      { key: 'api_key', label: 'Master / Virtual API Key', type: 'password', required: true, isSecret: true, placeholder: 'sk-...' },
      { key: 'model', label: 'Alias do Modelo / Grupo no LiteLLM', type: 'text', required: false, isSecret: false, placeholder: 'clauthor-auto' },
      {
        key: 'routing_mode',
        label: 'Prioridade no CLauthor',
        type: 'select',
        required: false,
        isSecret: false,
        options: [
          { value: 'primary', label: 'Principal (todas as chamadas passam pelo LiteLLM primeiro)' },
          { value: 'backup', label: 'Reserva (acionado no failover automático)' },
        ],
      },
    ],
    envVars: ['LITELLM_BASE_URL', 'LITELLM_API_KEY', 'LITELLM_MODEL'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Melhor arquitetura para SaaS em escala: 1 URL controla limites, custos e rotação automática de 100+ modelos sem precisar alterar o CLauthor. Veja docs/ai-gateway/litellm.config.yaml.',
  },
  {
    id: 'openai',
    name: 'OpenAI (Failover Texto + Imagens)',
    category: 'ai',
    description: 'Provedor reserva automático (GPT-4o mini + GPT Image) acionado se o gateway principal e Gemini ficarem sem saldo.',
    icon: 'aperture',
    docsUrl: 'https://platform.openai.com/api-keys',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: 'sk-...', helpText: 'Usada automaticamente na fila de failover para chat, propostas e imagens.' },
    ],
    envVars: ['OPENAI_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Entra automaticamente na sequência de failover (Motor Padrão → Google Gemini → OpenAI → OpenRouter → DeepSeek → Groq).',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter (Multi-IA + Modelos Grátis & Imagens)',
    category: 'ai',
    description: 'Roteador multi-IA com modelos gratuitos (:free) para texto e acesso econômico a Gemini Image / Flux quando precisar de reserva.',
    icon: 'aperture',
    docsUrl: 'https://openrouter.ai/keys',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: 'sk-or-v1-...' },
      { key: 'model', label: 'Modelo padrão (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'openrouter/free' },
    ],
    envVars: ['OPENROUTER_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Deixe em branco ou use "openrouter/free" para rotacionar automaticamente entre +20 modelos gratuitos (Gemma, Llama, Nemotron, Qwen).',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek (Failover Chat & Propostas)',
    category: 'ai',
    description: 'Provedor reserva econômico para manter o chat, propostas e apresentações ativos sem parar.',
    icon: 'aperture',
    docsUrl: 'https://platform.deepseek.com/api_keys',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: 'sk-...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'deepseek-chat' },
    ],
    envVars: ['DEEPSEEK_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Acionado automaticamente na cascata de failover de texto.',
  },
  {
    id: 'groq',
    name: 'Groq (Tier Grátis Ultra-Rápido)',
    category: 'ai',
    description: 'Inferência Llama 3.3 ultra-rápida com plano GRATUITO generoso para chat, agentes e roteiros.',
    icon: 'zap',
    docsUrl: 'https://console.groq.com/keys',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: 'gsk_...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'llama-3.3-70b-versatile' },
    ],
    envVars: ['GROQ_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Ótimo complemento gratuito ao Google AI Studio: entra automaticamente se o Gemini atingir limite por minuto.',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude (Failover Premium)',
    category: 'ai',
    description: 'Modelos Claude (Sonnet / Haiku) com escrita estratégica de altíssimo nível para marcas, DNA, sites e chat.',
    icon: 'aperture',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: 'sk-ant-...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'claude-sonnet-4-20250514' },
    ],
    envVars: ['ANTHROPIC_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Entra automaticamente na fila global de failover caso o provedor anterior fique sem créditos.',
  },
  {
    id: 'xai',
    name: 'xAI Grok (Failover Texto)',
    category: 'ai',
    description: 'Modelos Grok da xAI rápidos e criativos para geração de nomes, posicionamento, roteiros e chat.',
    icon: 'aperture',
    docsUrl: 'https://console.x.ai/',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: 'xai-...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'grok-3-mini' },
    ],
    envVars: ['XAI_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Compatível OpenAI — entra automaticamente no failover.',
  },
  {
    id: 'mistral',
    name: 'Mistral AI (Failover Texto)',
    category: 'ai',
    description: 'Modelos europeus Mistral (Small / Large) com excelente domínio de português e JSON estruturado.',
    icon: 'aperture',
    docsUrl: 'https://console.mistral.ai/api-keys/',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: '...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'mistral-small-latest' },
    ],
    envVars: ['MISTRAL_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Entra automaticamente na fila de failover.',
  },
  {
    id: 'cerebras',
    name: 'Cerebras (Tier Grátis Ultra-Rápido)',
    category: 'ai',
    description: 'Inferência Llama 3.3 em velocidade extrema com plano gratuito generoso para manter o chat sempre ativo.',
    icon: 'zap',
    docsUrl: 'https://cloud.cerebras.ai/',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: 'csk-...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'llama-3.3-70b' },
    ],
    envVars: ['CEREBRAS_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Excelente opção gratuita de failover junto com Groq e Google Gemini.',
  },
  {
    id: 'sambanova',
    name: 'SambaNova Cloud (Tier Grátis Llama 3.3)',
    category: 'ai',
    description: 'Inferência rápida de modelos open-source (Llama 3.3 / DeepSeek / Qwen) com cota gratuita.',
    icon: 'zap',
    docsUrl: 'https://cloud.sambanova.ai/apis',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: '...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'Meta-Llama-3.3-70B-Instruct' },
    ],
    envVars: ['SAMBANOVA_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Entra automaticamente na cascata de failover.',
  },
  {
    id: 'perplexity',
    name: 'Perplexity AI (Sonar)',
    category: 'ai',
    description: 'Modelos Sonar com inteligência de pesquisa em tempo real para posicionamento, mercado e chat.',
    icon: 'aperture',
    docsUrl: 'https://www.perplexity.ai/settings/api',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: 'pplx-...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'sonar' },
    ],
    envVars: ['PERPLEXITY_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Entra automaticamente na fila global de failover.',
  },
  {
    id: 'together',
    name: 'Together AI (Modelos Open-Source)',
    category: 'ai',
    description: 'Acesso econômico a Llama 3.3, Qwen, DeepSeek e Mixtral em infraestrutura escalável.',
    icon: 'aperture',
    docsUrl: 'https://api.together.xyz/settings/api-keys',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: '...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'meta-llama/Llama-3.3-70B-Instruct-Turbo' },
    ],
    envVars: ['TOGETHER_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Entra automaticamente na fila global de failover.',
  },
  {
    id: 'fireworks',
    name: 'Fireworks AI (Inferência Rápida)',
    category: 'ai',
    description: 'Baixa latência para Llama 3.3, DeepSeek e Qwen com suporte nativo a JSON estruturado.',
    icon: 'zap',
    docsUrl: 'https://fireworks.ai/account/api-keys',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: 'fw_...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'accounts/fireworks/models/llama-v3p3-70b-instruct' },
    ],
    envVars: ['FIREWORKS_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Entra automaticamente na fila global de failover.',
  },
  {
    id: 'cohere',
    name: 'Cohere (Command A)',
    category: 'ai',
    description: 'Modelos corporativos Command A da Cohere otimizados para copywriting, negócios e multilinguismo.',
    icon: 'aperture',
    docsUrl: 'https://dashboard.cohere.com/api-keys',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: '...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'command-a-03-2025' },
    ],
    envVars: ['COHERE_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Usa endpoint compatível OpenAI da Cohere.',
  },
  {
    id: 'huggingface',
    name: 'Hugging Face (Inference Router)',
    category: 'ai',
    description: 'Conecte centenas de modelos abertos (Llama, Qwen, Mistral) usando seu token do Hugging Face.',
    icon: 'aperture',
    docsUrl: 'https://huggingface.co/settings/tokens',
    fields: [
      { key: 'api_key', label: 'HF Token', type: 'password', required: true, isSecret: true, placeholder: 'hf_...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'meta-llama/Llama-3.3-70B-Instruct' },
    ],
    envVars: ['HUGGINGFACE_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Usa o Hugging Face Inference Router (OpenAI-compatible).',
  },
  {
    id: 'qwen',
    name: 'Alibaba Qwen (DashScope)',
    category: 'ai',
    description: 'Modelos Qwen Plus / Max com excelente custo-benefício para geração de texto e marcas.',
    icon: 'aperture',
    docsUrl: 'https://dashscope.console.aliyun.com/',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: 'sk-...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'qwen-plus' },
    ],
    envVars: ['QWEN_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Endpoint internacional compatível OpenAI da Alibaba Cloud.',
  },
  {
    id: 'moonshot',
    name: 'Moonshot AI (Kimi)',
    category: 'ai',
    description: 'Modelos Kimi da Moonshot AI com grande janela de contexto para estratégia e redação.',
    icon: 'aperture',
    docsUrl: 'https://platform.moonshot.ai/console/api-keys',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: 'sk-...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'moonshot-v1-8k' },
    ],
    envVars: ['MOONSHOT_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Entra automaticamente na fila global de failover.',
  },
  {
    id: 'zhipu',
    name: 'Zhipu AI (GLM)',
    category: 'ai',
    description: 'Modelos GLM-4 Flash / Plus com tier econômico e alta velocidade.',
    icon: 'aperture',
    docsUrl: 'https://open.bigmodel.cn/',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: '...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'glm-4-flash' },
    ],
    envVars: ['ZHIPU_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Entra automaticamente na fila global de failover.',
  },
  {
    id: 'pollinations',
    name: 'Pollinations.ai (Open-Source Multi-IA Grátis)',
    category: 'ai',
    description: 'Plataforma open-source (github.com/pollinations/pollinations) com endpoint único compatível OpenAI. Já atua como rede de segurança gratuita no final da fila.',
    icon: 'zap',
    docsUrl: 'https://enter.pollinations.ai',
    fields: [
      { key: 'api_key', label: 'API Key (opcional — sk_...)', type: 'password', required: false, isSecret: true, placeholder: 'sk_...' },
      { key: 'model', label: 'Modelo (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'openai' },
    ],
    envVars: ['POLLINATIONS_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Funciona como último fallback comunitário gratuito automaticamente e ganha limites maiores se você salvar uma chave sk_...',
  },
  {
    id: 'custom_openai_ai',
    name: 'Qualquer IA Compatível OpenAI (Custom / Ollama / LiteLLM)',
    category: 'ai',
    description: 'Plugue qualquer outra IA do mundo (LiteLLM, vLLM, Ollama público, Azure, AWS Bedrock proxy, etc.) via URL + Key + Modelo.',
    icon: 'plug',
    docsUrl: 'https://docs.litellm.ai/',
    fields: [
      { key: 'base_url', label: 'Base URL (terminando em /v1)', type: 'url', required: true, isSecret: false, placeholder: 'https://sua-ia.exemplo.com/v1' },
      { key: 'api_key', label: 'API Key / Bearer Token', type: 'password', required: true, isSecret: true, placeholder: 'sk-...' },
      { key: 'model', label: 'Nome do Modelo', type: 'text', required: true, isSecret: false, placeholder: 'llama-3.3-70b' },
    ],
    envVars: ['CUSTOM_AI_BASE_URL', 'CUSTOM_AI_API_KEY', 'CUSTOM_AI_MODEL'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Permite adicionar qualquer provedor OpenAI-compatible do planeta sem precisar alterar código.',
  },
  {
    id: 'stripe',
    name: 'Stripe',
    category: 'payment',
    description: 'Gateway de pagamentos internacionais com suporte a assinaturas e cartões.',
    icon: 'credit-card',
    docsUrl: 'https://dashboard.stripe.com/apikeys',
    fields: [
      { key: 'publishable_key', label: 'Publishable Key', type: 'text', required: true, isSecret: false, placeholder: 'pk_live_...' },
      { key: 'secret_key', label: 'Secret Key', type: 'password', required: true, isSecret: true, placeholder: 'sk_live_...' },
      { key: 'webhook_secret', label: 'Webhook Secret', type: 'password', required: false, isSecret: true, placeholder: 'whsec_...' },
      { key: 'environment', label: 'Ambiente', type: 'select', required: true, isSecret: false, options: ['test', 'production'] },
      { key: 'currency', label: 'Moeda padrão', type: 'text', required: false, isSecret: false, placeholder: 'BRL' },
    ],
    envVars: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
    implemented: true,
    notes: 'Checkout de tokens, créditos de vídeo e upgrades de times já integrados. Configure a Secret Key e o Webhook Secret.',
  },
  {
    id: 'asaas',
    name: 'Asaas',
    category: 'payment',
    description: 'Gateway de pagamentos nacional com boletos, PIX e cartões.',
    icon: 'zap',
    docsUrl: 'https://docs.asaas.com/docs/credenciais-de-acesso',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, isSecret: true, placeholder: '$aa...' },
      { key: 'environment', label: 'Ambiente', type: 'select', required: true, isSecret: false, options: ['sandbox', 'production'] },
      { key: 'webhook_url', label: 'URL de Webhook', type: 'url', required: false, isSecret: false, placeholder: 'https://...' },
    ],
    envVars: ['ASAAS_API_KEY'],
    implemented: false,
    notes: 'Estrutura preparada. Requer credenciais do Asaas.',
  },
  {
    id: 'mercado_pago',
    name: 'Mercado Pago · Pix Automático',
    category: 'payment',
    description: 'Recebimento via Pix instantâneo (0,99%) com QR Code, Copia e Cola e liberação automática via webhook.',
    icon: 'credit-card',
    docsUrl: 'https://www.mercadopago.com.br/developers/panel/credentials',
    fields: [
      { key: 'access_token', label: 'Access Token de Produção', type: 'password', required: true, isSecret: true, placeholder: 'APP_USR-...', helpText: 'Use o Access Token das Credenciais de Produção (APP_USR-...) para receber Pix real.' },
      { key: 'public_key', label: 'Public Key (opcional)', type: 'text', required: false, isSecret: false, placeholder: 'APP_USR-...' },
      { key: 'environment', label: 'Ambiente', type: 'select', required: true, isSecret: false, options: ['production', 'sandbox'], helpText: 'Escolha production para receber pagamentos reais no lançamento.' },
    ],
    envVars: ['MERCADO_PAGO_ACCESS_TOKEN'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Conectado ao Checkout Pix do Estúdio e webhook automático /api/public/mercadopago/webhook.',
  },
  {
    id: 'evolution_whatsapp',
    name: 'Evolution API · WhatsApp',
    category: 'messaging',
    description: 'Conecta uma instância do WhatsApp pela Evolution API para receber eventos e preparar ações dos agentes.',
    icon: 'message-square',
    docsUrl: 'https://docs.evolutionfoundation.com.br/en/evolution-api/set-webhook',
    fields: [
      { key: 'api_url', label: 'EVOLUTION_API_URL', type: 'url', required: true, placeholder: 'https://evolution-clauthor.g8prospect.com', helpText: 'URL base do servidor Evolution API, sem / no final.', isSecret: false },
      { key: 'api_key', label: 'EVOLUTION_API_KEY', type: 'password', required: true, placeholder: 'Global API Key da Evolution', helpText: 'Global API Key do servidor Evolution. Fica restrita ao backend.', isSecret: true },
      { key: 'instance', label: 'EVOLUTION_INSTANCE (deixe vazio no SaaS)', type: 'text', required: false, placeholder: 'Deixe vazio (cada cliente cria a própria instância)', helpText: 'Deixe vazio no modo SaaS. Só preencha se quiser testar uma instância fixa já existente no servidor.', isSecret: false },
      { key: 'webhook_url', label: 'EVOLUTION_WEBHOOK_URL (opcional)', type: 'url', required: false, placeholder: 'Deixe vazio (gerado automaticamente via EVOLUTION_WEBHOOK_SECRET)', helpText: 'Opcional: se preencher manualmente, use ?token=SEU_SEGREDO (nunca ?secret= vazio).', isSecret: false },
    ],
    envVars: ['EVOLUTION_API_URL', 'EVOLUTION_INSTANCE', 'EVOLUTION_API_KEY', 'EVOLUTION_WEBHOOK_URL'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'O teste consulta o estado da instância e configura os eventos MESSAGES_UPSERT e CONNECTION_UPDATE no webhook informado.',
  },
  {
    id: 'postiz',
    name: 'Postiz · Agendamento & MCP Social',
    category: 'social',
    description: 'Publique e agende posts direto do Estúdio para Instagram, TikTok, LinkedIn, YouTube, X, Threads e Pinterest (Cloud ou Docker Open-Source + MCP oficial).',
    icon: 'share-2',
    docsUrl: 'https://docs.postiz.com/public-api',
    fields: [
      {
        key: 'api_url',
        label: 'URL da API do Postiz',
        type: 'url',
        required: false,
        isSecret: false,
        placeholder: 'https://api.postiz.com/public/v1',
        helpText: 'Padrão: https://api.postiz.com/public/v1 (Postiz Cloud). Para Docker Open-Source, use https://seu-dominio/api/public/v1.',
      },
      {
        key: 'api_key',
        label: 'POSTIZ_API_KEY',
        type: 'password',
        required: true,
        isSecret: true,
        placeholder: 'Cole sua API Key do Postiz (Settings → Developers)',
        helpText: 'Chave secreta obtida em Postiz → Settings → Public API. Fica protegida exclusivamente no servidor.',
      },
    ],
    envVars: ['POSTIZ_API_KEY', 'POSTIZ_API_URL'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Compatível com Postiz Cloud, instância Docker self-hosted gratuita e o MCP Server oficial do Postiz.',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Business',
    category: 'messaging',
    description: 'Envio e recebimento de mensagens via WhatsApp Business Cloud API.',
    icon: 'message-square',
    docsUrl: 'https://developers.facebook.com/docs/whatsapp/cloud-api/get-started',
    fields: [
      { key: 'access_token', label: 'Access Token', type: 'password', required: true, isSecret: true },
      { key: 'phone_number_id', label: 'Phone Number ID', type: 'text', required: true, isSecret: false },
      { key: 'business_account_id', label: 'Business Account ID', type: 'text', required: true, isSecret: false },
      { key: 'webhook_verify_token', label: 'Webhook Verify Token', type: 'text', required: true, isSecret: false },
      { key: 'sender_number', label: 'Número remetente', type: 'text', required: false, isSecret: false, placeholder: '+55...' },
      { key: 'environment', label: 'Ambiente', type: 'select', required: true, isSecret: false, options: ['test', 'production'] },
    ],
    envVars: ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    implemented: false,
    notes: 'Estrutura preparada. Requer credenciais da Meta for Developers.',
  },
  {
    id: 'smtp',
    name: 'SMTP / E-mail',
    category: 'email',
    description: 'Servidor SMTP para envio de e-mails transacionais e notificações.',
    icon: 'mail',
    docsUrl: 'https://stackoverflow.com/questions/44711/how-does-email-work',
    fields: [
      { key: 'host', label: 'SMTP Host', type: 'text', required: true, isSecret: false, placeholder: 'smtp.gmail.com' },
      { key: 'port', label: 'SMTP Port', type: 'text', required: true, isSecret: false, placeholder: '587' },
      { key: 'username', label: 'SMTP Username', type: 'text', required: true, isSecret: false },
      { key: 'password', label: 'SMTP Password', type: 'password', required: true, isSecret: true },
      { key: 'encryption', label: 'Criptografia', type: 'select', required: false, isSecret: false, options: ['none', 'TLS', 'SSL'] },
      { key: 'sender_name', label: 'Nome do remetente', type: 'text', required: true, isSecret: false, placeholder: 'Clauthor' },
      { key: 'sender_email', label: 'E-mail do remetente', type: 'text', required: true, isSecret: false, placeholder: 'noreply@clauthor.com' },
      { key: 'reply_to', label: 'Reply-to', type: 'text', required: false, isSecret: false },
    ],
    envVars: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD'],
    implemented: false,
    notes: 'Estrutura preparada. Requer servidor SMTP configurado.',
  },
  {
    id: 'notion',
    name: 'Notion',
    category: 'documents',
    description: 'Integração com bases e documentos do Notion.',
    icon: 'file-text',
    docsUrl: 'https://www.notion.so/help/integrations',
    fields: [
      { key: 'integration_token', label: 'Integration Token', type: 'password', required: true, isSecret: true, placeholder: 'secret_...' },
      { key: 'workspace', label: 'Workspace', type: 'text', required: false, isSecret: false },
      { key: 'database_id', label: 'Database ID', type: 'text', required: false, isSecret: false, helpText: 'ID da base de destino no Notion.' },
    ],
    envVars: ['NOTION_INTEGRATION_TOKEN'],
    implemented: false,
    notes: 'Estrutura preparada. Requer integration token do Notion.',
  },
  {
    id: 'reclame_aqui',
    name: 'Reclame Aqui',
    category: 'reputation',
    description: 'Monitoramento de reclamações e reputação no Reclame Aqui.',
    icon: 'shield-check',
    docsUrl: 'https://www.reclameaqui.com.br/',
    fields: [
      { key: 'client_id', label: 'Client ID', type: 'text', required: true, isSecret: false },
      { key: 'client_secret', label: 'Client Secret', type: 'password', required: true, isSecret: true },
      { key: 'api_key', label: 'API Key', type: 'password', required: false, isSecret: true },
      { key: 'environment', label: 'Ambiente', type: 'select', required: true, isSecret: false, options: ['sandbox', 'production'] },
    ],
    envVars: ['RECLAME_AQUI_CLIENT_ID', 'RECLAME_AQUI_CLIENT_SECRET'],
    implemented: false,
    notes: 'Depende de credenciais e documentação oficial do Reclame Aqui. Verifique se há API oficial disponível.',
  },
  {
    id: 'google_analytics',
    name: 'Google Analytics',
    category: 'analytics',
    description: 'Rastreamento de métricas e comportamento de usuários.',
    icon: 'bar-chart-3',
    docsUrl: 'https://analytics.google.com/',
    fields: [
      { key: 'measurement_id', label: 'Measurement ID', type: 'text', required: true, isSecret: false, placeholder: 'G-XXXXXXX' },
      { key: 'api_secret', label: 'API Secret', type: 'password', required: false, isSecret: true },
    ],
    envVars: ['GA_MEASUREMENT_ID'],
    implemented: false,
    notes: 'Estrutura preparada. Requer Measurement ID do Google Analytics 4.',
  },
  {
    id: 'webhooks',
    name: 'Webhooks',
    category: 'webhooks',
    description: 'Gerencie webhooks para eventos da plataforma.',
    icon: 'plug',
    docsUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Webhooks',
    fields: [
      { key: 'endpoint_url', label: 'URL do Webhook', type: 'url', required: true, isSecret: false, placeholder: 'https://...' },
      { key: 'secret', label: 'Secret', type: 'password', required: true, isSecret: true, helpText: 'Usado para assinar e validar o webhook.' },
      { key: 'events', label: 'Eventos assinados', type: 'textarea', required: false, isSecret: false, placeholder: 'user.created, payment.completed' },
    ],
    envVars: [],
    implemented: false,
    notes: 'Configure URLs de webhook para receber eventos da plataforma.',
  },
  {
    id: 'twenty_crm',
    name: 'Twenty CRM · Funil de Vendas (#1 GitHub · 58k estrelas)',
    category: 'crm',
    description: 'CRM open-source moderno (React/PostgreSQL) com funil Kanban, objetos customizados e MCP. Recebe leads automaticamente dos sites criados no Brand Launch.',
    icon: 'users',
    docsUrl: 'https://github.com/twentyhq/twenty',
    fields: [
      { key: 'base_url', label: 'URL do Twenty CRM', type: 'url', required: true, isSecret: false, placeholder: 'https://crm.suaempresa.com.br', helpText: 'URL base da sua instância Twenty (Cloud ou self-hosted), sem / no final.' },
      { key: 'api_key', label: 'TWENTY_API_KEY', type: 'password', required: true, isSecret: true, placeholder: 'Cole a API Key gerada em Settings → Developers → API Keys' },
    ],
    envVars: ['TWENTY_CRM_URL', 'TWENTY_CRM_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Conectado ao Ecosystem Hub: leads dos sites publicados em /site/:slug entram direto em People/Opportunities no Twenty.',
  },
  {
    id: 'erpnext',
    name: 'ERPNext · ERP Completo (40k estrelas)',
    category: 'crm',
    description: 'ERP 100% open-source (Financeiro, Estoque, Compras, Faturamento e Leads) conectado via API REST ao CLauthor.',
    icon: 'layers',
    docsUrl: 'https://github.com/frappe/erpnext',
    fields: [
      { key: 'base_url', label: 'URL do ERPNext', type: 'url', required: true, isSecret: false, placeholder: 'https://erp.suaempresa.com.br' },
      { key: 'api_key', label: 'ERPNEXT_API_KEY', type: 'password', required: true, isSecret: true, placeholder: 'API Key do usuário de integração no Frappe/ERPNext' },
      { key: 'api_secret', label: 'ERPNEXT_API_SECRET', type: 'password', required: true, isSecret: true, placeholder: 'API Secret gerado no ERPNext' },
    ],
    envVars: ['ERPNEXT_URL', 'ERPNEXT_API_KEY', 'ERPNEXT_API_SECRET'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Recebe novos leads e pedidos do CLauthor automaticamente em /api/resource/Lead.',
  },
  {
    id: 'odoo_erp',
    name: 'Odoo Community · ERP Modular (55k estrelas)',
    category: 'crm',
    description: 'Suite ERP modular open-source com localização fiscal Brasil (OCA l10n-brazil).',
    icon: 'layers',
    docsUrl: 'https://github.com/odoo/odoo',
    fields: [
      { key: 'base_url', label: 'URL do Odoo', type: 'url', required: true, isSecret: false, placeholder: 'https://odoo.suaempresa.com.br' },
      { key: 'database', label: 'Nome do Banco (DB)', type: 'text', required: true, isSecret: false, placeholder: 'clauthor_prod' },
      { key: 'api_key', label: 'ODOO_API_KEY', type: 'password', required: true, isSecret: true, placeholder: 'Chave API gerada nas preferências do usuário Odoo' },
    ],
    envVars: ['ODOO_URL', 'ODOO_DB', 'ODOO_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Pronto para sincronização de clientes, vendas e faturamento via JSON-RPC/REST.',
  },
  {
    id: 'chatwoot',
    name: 'Chatwoot · Inbox Omnichannel (37k estrelas)',
    category: 'messaging',
    description: 'Central de atendimento omnichannel (WhatsApp Evolution, Instagram, Site e E-mail) integrada aos leads do Brand Launch.',
    icon: 'message-square',
    docsUrl: 'https://github.com/chatwoot/chatwoot',
    fields: [
      { key: 'base_url', label: 'URL do Chatwoot', type: 'url', required: true, isSecret: false, placeholder: 'https://chat.suaempresa.com.br' },
      { key: 'account_id', label: 'Account ID', type: 'text', required: true, isSecret: false, placeholder: '1' },
      { key: 'api_key', label: 'API Access Token', type: 'password', required: true, isSecret: true, placeholder: 'Token em Profile Settings → Access Token' },
    ],
    envVars: ['CHATWOOT_URL', 'CHATWOOT_ACCOUNT_ID', 'CHATWOOT_API_TOKEN'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Cria contatos automaticamente no Chatwoot quando um visitante preenche o formulário do site da marca.',
  },
  {
    id: 'activepieces_hub',
    name: 'Activepieces · Hub Conector SaaS (MIT · 20k+ estrelas)',
    category: 'webhooks',
    description: 'Hub open-source feito para embutir em SaaS: conecta 280+ apps (CRM, ERP, WhatsApp, E-mail, Planilhas, Pagamentos) em um único lugar, sem precisar de n8n.',
    icon: 'zap',
    docsUrl: 'https://github.com/activepieces/activepieces',
    fields: [
      { key: 'webhook_url', label: 'Webhook / Flow URL do Activepieces', type: 'url', required: true, isSecret: false, placeholder: 'https://hub.suaempresa.com.br/api/v1/webhooks/...' },
      { key: 'api_key', label: 'ACTIVEPIECES_API_KEY (opcional)', type: 'password', required: false, isSecret: true, placeholder: 'Chave secreta enviada em Authorization / X-CLauthor-Secret' },
    ],
    envVars: ['ACTIVEPIECES_WEBHOOK_URL', 'ACTIVEPIECES_API_KEY'],
    edgeFunction: 'manage-integration',
    implemented: true,
    notes: 'Licença MIT amigável para SaaS comercial. Recebe eventos do CLauthor (leads, marcas, propostas) e conecta tudo automaticamente.',
  },
];

export function getIntegrationById(id: string): IntegrationDef | undefined {
  return integrationRegistry.find((i) => i.id === id);
}

export function getIntegrationsByCategory(category: IntegrationCategory): IntegrationDef[] {
  return integrationRegistry.filter((i) => i.category === category);
}

export function maskSecret(value: string): string {
  if (value.length <= 4) return '••••';
  return '••••' + value.slice(-4);
}
