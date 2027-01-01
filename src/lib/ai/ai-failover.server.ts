import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  generateChatCompletion,
  generateImage,
} from '@lovable.dev/ai-gateway';
import { createServiceClient, env } from '@/lib/backend/clients.server';

export type ImageAspectRatio = '9:16' | '4:5' | '1:1' | '16:9';

export type AIProviderPriority = 'primary' | 'backup';

export interface ExtraChatProvider {
  id: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  kind: 'openai_compat' | 'anthropic';
}

export interface BackupAICredentials {
  googleGeminiKey: string | null;
  googleGeminiPriority: AIProviderPriority;
  googleGeminiImageModel: string;
  googleGeminiTextModel: string;
  openaiKey: string | null;
  openrouterKey: string | null;
  openrouterModel: string;
  deepseekKey: string | null;
  deepseekModel: string;
  groqKey: string | null;
  groqModel: string;
  higgsfieldKey: string | null;
  higgsfieldSecret: string | null;
  higgsfieldModel: string;
  higgsfieldBaseUrl: string;
  litellmUrl: string | null;
  litellmKey: string | null;
  litellmModel: string;
  litellmPriority: AIProviderPriority;
  extraChatProviders: ExtraChatProvider[];
}

export type ImageProviderSlot = 'google_gemini_direct' | 'lovable' | 'openrouter' | 'openai';
export type ChatProviderSlot = 'google_gemini_direct' | 'lovable' | 'groq' | 'openrouter' | 'deepseek' | 'openai';

export type FailoverImageResult =
  | { ok: true; imageDataUrl: string; provider: string; model: string }
  | { ok: false; code: 'payment_required' | 'rate_limited' | 'error'; error: string };

export type FailoverChatResult =
  | { ok: true; text: string; provider: string; model: string; tokensUsed: number }
  | { ok: false; code: 'payment_required' | 'rate_limited' | 'error'; error: string };

export const DEFAULT_GEMINI_IMAGE_MODELS = [
  'gemini-3-pro-image',
  'gemini-3.1-flash-image',
  'gemini-3-pro-image-preview',
  'gemini-3.1-flash-image-preview',
  'gemini-2.5-flash-image',
] as const;

export const DEFAULT_GEMINI_TEXT_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-2.0-flash',
] as const;

/** Short-lived cooldown tracker so exhausted/failing providers are skipped in 0ms on subsequent calls. */
type CooldownReason = 'payment_required' | 'rate_limited' | 'gateway_error';
const providerCooldownUntil = new Map<string, { until: number; reason: CooldownReason }>();

export function markProviderExhausted(
  providerId: string,
  reason: CooldownReason,
): void {
  const ttlMs =
    reason === 'payment_required' ? 2 * 60 * 1000 : reason === 'rate_limited' ? 25 * 1000 : 20 * 1000;
  providerCooldownUntil.set(providerId, { until: Date.now() + ttlMs, reason });
}

export function getProviderCooldownReason(providerId: string): CooldownReason | null {
  const entry = providerCooldownUntil.get(providerId);
  if (!entry) return null;
  if (Date.now() >= entry.until) {
    providerCooldownUntil.delete(providerId);
    return null;
  }
  return entry.reason;
}

export function isProviderInCooldown(providerId: string): boolean {
  return getProviderCooldownReason(providerId) !== null;
}

export function resetProviderCooldowns(): void {
  providerCooldownUntil.clear();
}

let cachedCreds: { expiresAt: number; value: BackupAICredentials } | null = null;

/** Clears cached credentials immediately after an admin saves or removes an AI key. */
export function invalidateBackupAICredentialsCache(): void {
  cachedCreds = null;
}

/** Resolves image provider cascade order based on configured Google AI Studio priority. */
export function resolveImageProviderOrder(
  creds: Pick<BackupAICredentials, 'googleGeminiKey' | 'googleGeminiPriority'>,
): ImageProviderSlot[] {
  if (creds.googleGeminiKey && creds.googleGeminiPriority === 'primary') {
    return ['google_gemini_direct', 'lovable', 'openrouter', 'openai'];
  }
  return ['lovable', 'google_gemini_direct', 'openrouter', 'openai'];
}

/** Resolves chat/text provider cascade order based on configured Google AI Studio priority. */
export function resolveChatProviderOrder(
  creds: Pick<BackupAICredentials, 'googleGeminiKey' | 'googleGeminiPriority'>,
): ChatProviderSlot[] {
  if (creds.googleGeminiKey && creds.googleGeminiPriority === 'primary') {
    // Prioritize free-tier/direct engines first; keep Lovable AI Gateway as final safety net.
    return ['google_gemini_direct', 'groq', 'openrouter', 'deepseek', 'openai', 'lovable'];
  }
  return ['lovable', 'google_gemini_direct', 'openai', 'openrouter', 'deepseek', 'groq'];
}

/** Returns true when Google AI Studio is configured and set as the primary provider. */
export async function shouldPreferGoogleAIStudio(): Promise<boolean> {
  const creds = await loadBackupAICredentials();
  return Boolean(creds.googleGeminiKey && creds.googleGeminiPriority === 'primary');
}

function buildOrderedModelList(preferred: string, defaults: readonly string[]): string[] {
  const clean = preferred.trim();
  if (!clean || clean === 'auto') return [...defaults];
  return [clean, ...defaults.filter((m) => m !== clean)];
}

const GLOBAL_EXTRA_AI_CATALOG: ReadonlyArray<{
  id: string;
  envKey: string;
  envModel: string;
  baseUrl: string;
  defaultModel: string;
  kind: 'openai_compat' | 'anthropic';
}> = [
  { id: 'cerebras', envKey: 'CEREBRAS_API_KEY', envModel: 'CEREBRAS_MODEL', baseUrl: 'https://api.cerebras.ai/v1', defaultModel: 'llama-3.3-70b', kind: 'openai_compat' },
  { id: 'sambanova', envKey: 'SAMBANOVA_API_KEY', envModel: 'SAMBANOVA_MODEL', baseUrl: 'https://api.sambanova.ai/v1', defaultModel: 'Meta-Llama-3.3-70B-Instruct', kind: 'openai_compat' },
  { id: 'anthropic', envKey: 'ANTHROPIC_API_KEY', envModel: 'ANTHROPIC_MODEL', baseUrl: 'https://api.anthropic.com/v1', defaultModel: 'claude-sonnet-4-20250514', kind: 'anthropic' },
  { id: 'xai', envKey: 'XAI_API_KEY', envModel: 'XAI_MODEL', baseUrl: 'https://api.x.ai/v1', defaultModel: 'grok-3-mini', kind: 'openai_compat' },
  { id: 'mistral', envKey: 'MISTRAL_API_KEY', envModel: 'MISTRAL_MODEL', baseUrl: 'https://api.mistral.ai/v1', defaultModel: 'mistral-small-latest', kind: 'openai_compat' },
  { id: 'together', envKey: 'TOGETHER_API_KEY', envModel: 'TOGETHER_MODEL', baseUrl: 'https://api.together.xyz/v1', defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', kind: 'openai_compat' },
  { id: 'fireworks', envKey: 'FIREWORKS_API_KEY', envModel: 'FIREWORKS_MODEL', baseUrl: 'https://api.fireworks.ai/inference/v1', defaultModel: 'accounts/fireworks/models/llama-v3p3-70b-instruct', kind: 'openai_compat' },
  { id: 'cohere', envKey: 'COHERE_API_KEY', envModel: 'COHERE_MODEL', baseUrl: 'https://api.cohere.ai/compatibility/v1', defaultModel: 'command-a-03-2025', kind: 'openai_compat' },
  { id: 'perplexity', envKey: 'PERPLEXITY_API_KEY', envModel: 'PERPLEXITY_MODEL', baseUrl: 'https://api.perplexity.ai', defaultModel: 'sonar', kind: 'openai_compat' },
  { id: 'huggingface', envKey: 'HUGGINGFACE_API_KEY', envModel: 'HUGGINGFACE_MODEL', baseUrl: 'https://router.huggingface.co/v1', defaultModel: 'meta-llama/Llama-3.3-70B-Instruct', kind: 'openai_compat' },
  { id: 'qwen', envKey: 'QWEN_API_KEY', envModel: 'QWEN_MODEL', baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', defaultModel: 'qwen-plus', kind: 'openai_compat' },
  { id: 'moonshot', envKey: 'MOONSHOT_API_KEY', envModel: 'MOONSHOT_MODEL', baseUrl: 'https://api.moonshot.ai/v1', defaultModel: 'moonshot-v1-8k', kind: 'openai_compat' },
  { id: 'zhipu', envKey: 'ZHIPU_API_KEY', envModel: 'ZHIPU_MODEL', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', defaultModel: 'glm-4-flash', kind: 'openai_compat' },
  { id: 'pollinations', envKey: 'POLLINATIONS_API_KEY', envModel: 'POLLINATIONS_MODEL', baseUrl: 'https://gen.pollinations.ai/v1', defaultModel: 'openai', kind: 'openai_compat' },
];

/** Loads AI credentials & routing preferences (server env Secrets + Admin api_keys_config, cached 45s). */
export async function loadBackupAICredentials(signal?: AbortSignal): Promise<BackupAICredentials> {
  if (cachedCreds && Date.now() < cachedCreds.expiresAt) {
    return cachedCreds.value;
  }

  const envGoogleKey =
    env('GEMINI_API_KEY')?.trim() ||
    env('GOOGLE_AI_STUDIO_API_KEY')?.trim() ||
    env('GOOGLE_AI_API_KEY')?.trim() ||
    null;

  const envPriorityRaw = env('AI_PROVIDER_PRIORITY')?.trim().toLowerCase() ?? '';
  let googleGeminiPriority: AIProviderPriority =
    envPriorityRaw === 'lovable' || envPriorityRaw === 'backup'
      ? 'backup'
      : envGoogleKey
        ? 'primary'
        : 'backup';

  const extraMap = new Map<string, ExtraChatProvider>();
  for (const spec of GLOBAL_EXTRA_AI_CATALOG) {
    const key = env(spec.envKey)?.trim();
    if (key) {
      extraMap.set(spec.id, {
        id: `${spec.id}_chat`,
        baseUrl: spec.baseUrl,
        apiKey: key,
        model: env(spec.envModel)?.trim() || spec.defaultModel,
        kind: spec.kind,
      });
    }
  }
  const envCustomUrl = env('CUSTOM_AI_BASE_URL')?.trim();
  const envCustomKey = env('CUSTOM_AI_API_KEY')?.trim();
  const envCustomModel = env('CUSTOM_AI_MODEL')?.trim();
  if (envCustomUrl && envCustomKey && envCustomModel) {
    extraMap.set('custom_openai_ai', {
      id: 'custom_openai_ai_chat',
      baseUrl: envCustomUrl.replace(/\/+$/, ''),
      apiKey: envCustomKey,
      model: envCustomModel,
      kind: 'openai_compat',
    });
  }

  const creds: BackupAICredentials = {
    googleGeminiKey: envGoogleKey,
    googleGeminiPriority,
    googleGeminiImageModel: env('GOOGLE_AI_IMAGE_MODEL')?.trim() || 'auto',
    googleGeminiTextModel: env('GOOGLE_AI_TEXT_MODEL')?.trim() || 'auto',
    openaiKey: env('OPENAI_API_KEY')?.trim() || null,
    openrouterKey: env('OPENROUTER_API_KEY')?.trim() || null,
    openrouterModel: env('OPENROUTER_MODEL')?.trim() || 'openrouter/free',
    deepseekKey: env('DEEPSEEK_API_KEY')?.trim() || null,
    deepseekModel: env('DEEPSEEK_MODEL')?.trim() || 'deepseek-chat',
    groqKey: env('GROQ_API_KEY')?.trim() || null,
    groqModel: env('GROQ_MODEL')?.trim() || 'llama-3.3-70b-versatile',
    higgsfieldKey: env('HIGGSFIELD_API_KEY')?.trim() || null,
    higgsfieldSecret: env('HIGGSFIELD_API_SECRET')?.trim() || null,
    higgsfieldModel: 'seedance-2.5',
    higgsfieldBaseUrl: 'https://platform.higgsfield.ai',
    litellmUrl: env('LITELLM_BASE_URL')?.trim().replace(/\/+$/, '') || null,
    litellmKey: env('LITELLM_API_KEY')?.trim() || null,
    litellmModel: env('LITELLM_MODEL')?.trim() || 'clauthor-auto',
    litellmPriority: env('LITELLM_PRIORITY')?.trim().toLowerCase() === 'backup' ? 'backup' : 'primary',
    extraChatProviders: [],
  };

  try {
    const admin = createServiceClient();
    const query = admin
      .from('api_keys_config')
      .select('id, config_data')
      .in('id', [
        'google_gemini',
        'litellm',
        'openai',
        'openrouter',
        'deepseek',
        'groq',
        'higgsfield_video',
        'custom_openai_ai',
        ...GLOBAL_EXTRA_AI_CATALOG.map((p) => p.id),
      ]);
    const { data } = await (signal ? query.abortSignal(signal) : query);

    const extraById = new Map(GLOBAL_EXTRA_AI_CATALOG.map((p) => [p.id, p]));

    for (const row of data ?? []) {
      const cfg = (row.config_data ?? {}) as Record<string, unknown>;
      const key = typeof cfg.api_key === 'string' ? cfg.api_key.trim() : '';

      if (row.id === 'google_gemini') {
        if (key) {
          creds.googleGeminiKey = key;
        }
        const routingMode = typeof cfg.routing_mode === 'string' ? cfg.routing_mode.trim().toLowerCase() : '';
        if (routingMode === 'backup') {
          creds.googleGeminiPriority = 'backup';
        } else if (creds.googleGeminiKey) {
          creds.googleGeminiPriority = 'primary';
        } else if (creds.googleGeminiKey && envPriorityRaw !== 'lovable' && envPriorityRaw !== 'backup') {
          // Whenever an admin explicitly saves a Google AI Studio key, default to primary unless opted into backup.
          creds.googleGeminiPriority = 'primary';
        }
        if (typeof cfg.image_model === 'string' && cfg.image_model.trim()) {
          creds.googleGeminiImageModel = cfg.image_model.trim();
        }
        if (typeof cfg.text_model === 'string' && cfg.text_model.trim()) {
          creds.googleGeminiTextModel = cfg.text_model.trim();
        }
        continue;
      }

      if (row.id === 'litellm') {
        const rawUrl = typeof cfg.base_url === 'string' ? cfg.base_url.trim().replace(/\/+$/, '') : '';
        if (rawUrl.startsWith('https://') && !creds.litellmUrl) creds.litellmUrl = rawUrl;
        if (key && !creds.litellmKey) creds.litellmKey = key;
        if (typeof cfg.model === 'string' && cfg.model.trim()) creds.litellmModel = cfg.model.trim();
        const routingMode = typeof cfg.routing_mode === 'string' ? cfg.routing_mode.trim().toLowerCase() : '';
        if (routingMode === 'backup') creds.litellmPriority = 'backup';
        else if (routingMode === 'primary') creds.litellmPriority = 'primary';
        continue;
      }

      if (!key) continue;

      if (row.id === 'openai' && !creds.openaiKey) {
        creds.openaiKey = key;
      } else if (row.id === 'openrouter' && !creds.openrouterKey) {
        creds.openrouterKey = key;
        if (typeof cfg.model === 'string' && cfg.model.trim()) creds.openrouterModel = cfg.model.trim();
      } else if (row.id === 'deepseek' && !creds.deepseekKey) {
        creds.deepseekKey = key;
        if (typeof cfg.model === 'string' && cfg.model.trim()) creds.deepseekModel = cfg.model.trim();
      } else if (row.id === 'groq' && !creds.groqKey) {
        creds.groqKey = key;
        if (typeof cfg.model === 'string' && cfg.model.trim()) creds.groqModel = cfg.model.trim();
      } else if (row.id === 'higgsfield_video' && !creds.higgsfieldKey) {
        creds.higgsfieldKey = key;
        const sec = typeof cfg.api_secret === 'string' ? cfg.api_secret.trim() : '';
        if (sec) creds.higgsfieldSecret = sec;
        const m = typeof cfg.default_model === 'string' ? cfg.default_model.trim() : '';
        if (m && m !== 'veo-fallback') creds.higgsfieldModel = m;
        const url = typeof cfg.api_base_url === 'string' ? cfg.api_base_url.trim() : '';
        if (url) creds.higgsfieldBaseUrl = url.replace(/\/+$/, '');
      } else if (row.id === 'custom_openai_ai' && !extraMap.has('custom_openai_ai')) {
        const baseUrl = typeof cfg.base_url === 'string' ? cfg.base_url.trim().replace(/\/+$/, '') : '';
        const model = typeof cfg.model === 'string' ? cfg.model.trim() : '';
        if (baseUrl.startsWith('https://') && model) {
          extraMap.set('custom_openai_ai', {
            id: 'custom_openai_ai_chat',
            baseUrl,
            apiKey: key,
            model,
            kind: 'openai_compat',
          });
        }
      } else {
        const spec = extraById.get(row.id);
        if (spec && !extraMap.has(spec.id)) {
          const model = typeof cfg.model === 'string' && cfg.model.trim() ? cfg.model.trim() : spec.defaultModel;
          extraMap.set(spec.id, {
            id: `${spec.id}_chat`,
            baseUrl: spec.baseUrl,
            apiKey: key,
            model,
            kind: spec.kind,
          });
        }
      }
    }
  } catch {
    // Non-blocking: env vars still work if DB config cannot be read
  }

  creds.extraChatProviders = Array.from(extraMap.values());
  if (!signal?.aborted) cachedCreds = { expiresAt: Date.now() + 45_000, value: creds };
  return creds;
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

function extractChatText(content: unknown): string {
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'text' in part && typeof (part as { text?: unknown }).text === 'string') {
          return (part as { text: string }).text;
        }
        return '';
      })
      .join('')
      .trim();
  }
  return '';
}

function isQuotaStatus(status: number): boolean {
  return status === 402 || status === 429 || status === 403;
}

/** Computes bounded exponential backoff with jitter to smooth out 1,000-user 429 bursts. */
export function computeBackoffDelayMs(attempt: number, baseMs = 1100): number {
  const exp = baseMs * Math.pow(2, Math.max(0, attempt));
  const capped = Math.min(exp, 4500);
  const jitter = Math.round(capped * (0.15 + Math.random() * 0.25));
  return capped + jitter;
}

function clearShortRateLimitCooldowns(prefixList: string[]): void {
  for (const id of prefixList) {
    const entry = providerCooldownUntil.get(id);
    // Only clear short 429/gateway cooldowns, never payment_required cooldowns
    if (entry && entry.reason !== 'payment_required') {
      providerCooldownUntil.delete(id);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type ProviderAttemptState = {
  sawPaymentRequired: boolean;
  sawRateLimit: boolean;
  attemptedAny?: boolean;
  sawContentBlocked?: boolean;
  lastError: string;
};

/**
 * Generates an image using dynamic priority + cascading sequential failover + automatic 429 backoff retry:
 * - When Google AI Studio is configured as primary: Google AI Studio Direct → Lovable AI Gateway → OpenRouter → OpenAI
 * - Otherwise: Lovable AI Gateway → Google AI Studio Direct → OpenRouter → OpenAI
 */
export async function generateImageWithFailover(input: {
  prompt: string;
  referenceImageDataUrls?: string[];
  referenceImageLabels?: string[];
  aspectRatio?: ImageAspectRatio;
  /** When true and Google AI Studio key is configured in Admin, uses strictly Google AI Studio (no silent downgrade to OpenAI/OpenRouter). */
  strictGoogleNanoBanana?: boolean;
  /** When true (e.g., unpaid watermarked preview), prefers fast 1K image generation to reduce free-tier COGS while keeping paid photos at 2K Pro. */
  previewFastMode?: boolean;
}): Promise<FailoverImageResult> {
  let result = await generateImagePassOnce(input);
  const isRetryable = (res: FailoverImageResult) =>
    !res.ok &&
    (res.code === 'rate_limited' ||
      (res.code === 'error' && !res.error.includes('recusou esta foto por segurança')));
  for (let attempt = 0; attempt < 3 && isRetryable(result); attempt++) {
    await sleep(computeBackoffDelayMs(attempt, 1200));
    clearShortRateLimitCooldowns(['lovable_image', 'google_gemini_image', 'openrouter_image', 'openai_image']);
    result = await generateImagePassOnce(input);
  }
  return result;
}

async function tryLovableImage(
  prompt: string,
  refs: string[],
  refLabels: string[] | undefined,
  aspectRatio: ImageAspectRatio,
  hasOtherProvider: boolean,
  state: ProviderAttemptState,
  previewFastMode = false,
): Promise<FailoverImageResult | null> {
  const cooldownReason = getProviderCooldownReason('lovable_image');
  if (cooldownReason && hasOtherProvider) {
    if (cooldownReason === 'payment_required') state.sawPaymentRequired = true;
    else if (cooldownReason === 'rate_limited') state.sawRateLimit = true;
    return null;
  }

  state.attemptedAny = true;

  const lovableModels = previewFastMode
    ? ([
        'google/gemini-3.1-flash-image',
        'google/gemini-3.1-flash-lite-image',
        'google/gemini-2.5-flash-image',
        'google/gemini-3-pro-image',
      ] as const)
    : ([
        'google/gemini-3-pro-image',
        'google/gemini-3.1-flash-image',
        'google/gemini-3.1-flash-lite-image',
        'google/gemini-2.5-flash-image',
      ] as const);

  const userContent: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = [];
  if (refLabels && refLabels.length > 0) {
    refs.forEach((url, idx) => {
      const label = refLabels[idx]?.trim();
      if (label) userContent.push({ type: 'text', text: label });
      userContent.push({ type: 'image_url', image_url: { url } });
    });
    userContent.push({ type: 'text', text: prompt });
  } else {
    userContent.push({ type: 'text', text: prompt });
    refs.forEach((url) => userContent.push({ type: 'image_url', image_url: { url } }));
  }

  let sawModelRateLimit = false;
  for (const model of lovableModels) {
    try {
      const imageSize = previewFastMode ? '1K' : '2K';
      const res =
        model === 'google/gemini-3-pro-image' || model === 'google/gemini-3.1-flash-image'
          ? await generateImage({
              model,
              messages: [{ role: 'user', content: userContent }],
              modalities: ['image', 'text'],
              image_config: { aspect_ratio: aspectRatio, image_size: imageSize },
            })
          : model === 'google/gemini-3.1-flash-lite-image'
            ? await generateImage({
                model,
                messages: [{ role: 'user', content: userContent }],
                modalities: ['image', 'text'],
                image_config: { aspect_ratio: aspectRatio, image_size: '1K' },
              })
            : await generateImage({
                model,
                messages: [{ role: 'user', content: userContent }],
                modalities: ['image', 'text'],
                image_config: { aspect_ratio: aspectRatio },
              });

      const first = res.data?.[0];
      const imageDataUrl = first?.b64_json ? `data:image/png;base64,${first.b64_json}` : first?.url;
      if (imageDataUrl) {
        return { ok: true, imageDataUrl, provider: 'lovable', model };
      }
      state.lastError = `${model}: sem imagem retornada`;
    } catch (error) {
      if (error instanceof PaymentRequiredError) {
        state.sawPaymentRequired = true;
        state.lastError = 'Motor ClauThor Padrão (402: créditos insuficientes)';
        markProviderExhausted('lovable_image', 'payment_required');
        console.warn('[ai-failover:image] Lovable AI Gateway 402 — switching provider');
        break;
      }
      if (error instanceof RateLimitError) {
        sawModelRateLimit = true;
        state.sawRateLimit = true;
        state.lastError = `${model}: limite temporário (429)`;
        console.warn(`[ai-failover:image] Lovable AI Gateway 429 on ${model} — trying lighter model`);
        continue;
      }
      if (error instanceof GatewayError) {
        console.error('[ai-failover:image] lovable error', model, error.code, error.httpStatus);
        state.lastError = error.message;
        if (/PROHIBITED|moderation|blocked by the provider|SAFETY/i.test(`${error.code ?? ''} ${error.message}`)) {
          state.sawContentBlocked = true;
          break;
        }
        const status = error.httpStatus ?? 0;
        if (hasOtherProvider && (status >= 500 || status === 0)) {
          continue;
        }
      } else {
        state.lastError = error instanceof Error ? error.message : 'erro inesperado';
      }
    }
  }
  if (sawModelRateLimit) {
    markProviderExhausted('lovable_image', 'rate_limited');
  }
  return null;
}

async function tryGoogleGeminiDirectImage(
  creds: BackupAICredentials,
  prompt: string,
  refs: string[],
  refLabels: string[] | undefined,
  aspectRatio: ImageAspectRatio,
  state: ProviderAttemptState,
): Promise<FailoverImageResult | null> {
  if (!creds.googleGeminiKey || isProviderInCooldown('google_gemini_image')) return null;

  state.attemptedAny = true;
  const geminiImageModels = buildOrderedModelList(creds.googleGeminiImageModel, DEFAULT_GEMINI_IMAGE_MODELS);
  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
  if (refLabels && refLabels.length > 0) {
    refs.forEach((refUrl, idx) => {
      const label = refLabels[idx]?.trim();
      if (label) parts.push({ text: label });
      const parsed = parseDataUrl(refUrl);
      if (parsed) {
        parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
      }
    });
    parts.push({ text: prompt });
  } else {
    parts.push({ text: prompt });
    for (const refUrl of refs) {
      const parsed = parseDataUrl(refUrl);
      if (parsed) {
        parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
      }
    }
  }

  let sawGoogleRateLimit = false;
  let sawGoogleBilling = false;
  for (const model of geminiImageModels) {
    try {
      const sendRequest = (includeImageConfig: boolean) =>
        fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(creds.googleGeminiKey!)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig: includeImageConfig
                ? {
                    responseModalities: ['IMAGE', 'TEXT'],
                    imageConfig:
                      model === 'gemini-3-pro-image-preview' || model === 'gemini-nano-banana-2.1'
                        ? { aspectRatio, imageSize: '2K' }
                        : { aspectRatio },
                  }
                : {
                    responseModalities: ['IMAGE', 'TEXT'],
                  },
            }),
            signal: AbortSignal.timeout(45_000),
          },
        );

      let resp = await sendRequest(true);

      if (resp.status === 400) {
        const errTxt = await resp.text().catch(() => '');
        if (/imageConfig|aspectRatio|imageSize/i.test(errTxt)) {
          resp = await sendRequest(false);
        } else {
          // Billing-disabled free-tier keys often return 400 with "free tier" / "billing" message for image output
          if (/free tier|billing|not enabled|paid/i.test(errTxt)) {
            sawGoogleBilling = true;
            state.sawPaymentRequired = true;
            state.lastError = `Google AI Studio exige faturamento ativo para fotos via API`;
            continue;
          }
          state.lastError = `Google AI Studio (${model} 400): ${errTxt.slice(0, 140)}`;
          continue;
        }
      }

      if (!resp.ok) {
        const httpStatus = resp.status;
        const reason = httpStatus === 403 || httpStatus === 401 ? 'permission_denied' : httpStatus === 402 ? 'payment_required' : httpStatus === 429 ? 'rate_limited' : 'provider_error';
        void import('@/lib/admin/admin-notifications.server').then(({ pushAdminNotification }) => pushAdminNotification({
          category: 'api_failure', severity: 'error', feature: 'Google AI Studio',
          message: `Google AI Studio · ${model} · HTTP ${httpStatus} · ${reason}`,
          errorCode: reason,
        })).catch(() => {});
        if (httpStatus === 403 || httpStatus === 401) {
          state.lastError = `Google AI Studio (${model} HTTP ${httpStatus}): permissão negada`;
          continue;
        }
      }
      if (isQuotaStatus(resp.status)) {
        const errTxt = await resp.text().catch(() => '');
        if (resp.status === 429) {
          sawGoogleRateLimit = true;
          state.sawRateLimit = true;
        } else {
          sawGoogleBilling = true;
          state.sawPaymentRequired = true;
        }
        state.lastError = `Google AI Studio (${model} ${resp.status}): ${errTxt.slice(0, 140)}`;
        console.warn(`[ai-failover:image] Google AI Studio ${model} HTTP ${resp.status} — trying next Gemini model`);
        continue;
      }

      if (!resp.ok) {
        const errTxt = await resp.text().catch(() => '');
        state.lastError = `Google AI Studio (${model} ${resp.status}): ${errTxt.slice(0, 140)}`;
        continue;
      }

      const json = (await resp.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
              inline_data?: { mime_type?: string; data?: string };
            }>;
          };
        }>;
      };
      const safety = json as { promptFeedback?: { blockReason?: string }; candidates?: Array<{ finishReason?: string }> };
      if (/PROHIBITED|SAFETY|BLOCK/i.test(`${safety.promptFeedback?.blockReason ?? ''} ${safety.candidates?.[0]?.finishReason ?? ''}`)) {
        state.sawContentBlocked = true;
        state.lastError = `Google AI Studio (${model}): conteúdo bloqueado pela política de segurança`;
        continue;
      }
      const outParts = json.candidates?.[0]?.content?.parts ?? [];
      for (const p of outParts) {
        const inline =
          p.inlineData ?? (p.inline_data ? { mimeType: p.inline_data.mime_type, data: p.inline_data.data } : undefined);
        if (inline?.data) {
          const mime = inline.mimeType || 'image/png';
          return {
            ok: true,
            imageDataUrl: `data:${mime};base64,${inline.data}`,
            provider: 'google_gemini_direct',
            model,
          };
        }
      }
      state.lastError = `Google AI Studio ${model}: sem imagem na resposta`;
    } catch (err) {
      state.lastError = err instanceof Error ? err.message : 'erro Google AI Studio';
    }
  }
  if (sawGoogleBilling) {
    markProviderExhausted('google_gemini_image', 'payment_required');
  } else if (sawGoogleRateLimit) {
    markProviderExhausted('google_gemini_image', 'rate_limited');
  }
  return null;
}

async function tryOpenRouterImage(
  creds: BackupAICredentials,
  prompt: string,
  refs: string[],
  aspectRatio: ImageAspectRatio,
  state: ProviderAttemptState,
): Promise<FailoverImageResult | null> {
  if (!creds.openrouterKey || isProviderInCooldown('openrouter_image')) return null;

  try {
    const orContent: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = [
      { type: 'text', text: prompt },
      ...refs.map((url) => ({ type: 'image_url' as const, image_url: { url } })),
    ];
    const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.openrouterKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash-image',
        modalities: ['image', 'text'],
        image_config: { aspect_ratio: aspectRatio },
        messages: [{ role: 'user', content: orContent }],
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (isQuotaStatus(resp.status)) {
      if (resp.status === 429) state.sawRateLimit = true;
      else state.sawPaymentRequired = true;
      markProviderExhausted('openrouter_image', resp.status === 429 ? 'rate_limited' : 'payment_required');
      console.warn(`[ai-failover:image] OpenRouter HTTP ${resp.status} — trying next provider`);
    } else if (resp.ok) {
      const json = (await resp.json()) as {
        choices?: Array<{
          message?: {
            images?: Array<{ image_url?: { url?: string }; url?: string }>;
            content?: unknown;
          };
        }>;
      };
      const msg = json.choices?.[0]?.message;
      const imgUrl = msg?.images?.[0]?.image_url?.url ?? msg?.images?.[0]?.url;
      if (imgUrl) {
        return { ok: true, imageDataUrl: imgUrl, provider: 'openrouter', model: 'google/gemini-2.5-flash-image' };
      }
    } else {
      state.lastError = `OpenRouter (${resp.status})`;
    }
  } catch (err) {
    state.lastError = err instanceof Error ? err.message : 'erro OpenRouter';
  }
  return null;
}

async function tryOpenAIImage(
  creds: BackupAICredentials,
  prompt: string,
  refs: string[],
  aspectRatio: ImageAspectRatio,
  state: ProviderAttemptState,
): Promise<FailoverImageResult | null> {
  if (!creds.openaiKey || isProviderInCooldown('openai_image')) return null;

  const size = aspectRatio === '1:1' ? '1024x1024' : aspectRatio === '16:9' ? '1536x1024' : '1024x1536';
  try {
    let resp: Response;
    if (refs.length > 0) {
      const form = new FormData();
      form.append('model', 'gpt-image-1');
      form.append('prompt', prompt.slice(0, 3800));
      form.append('size', size);
      refs.slice(0, 2).forEach((refUrl, idx) => {
        const parsed = parseDataUrl(refUrl);
        if (!parsed) return;
        const bytes = Buffer.from(parsed.base64, 'base64');
        const ext = parsed.mimeType.includes('png') ? 'png' : 'jpg';
        form.append('image[]', new Blob([bytes], { type: parsed.mimeType }), `ref-${idx}.${ext}`);
      });
      resp = await fetch('https://api.openai.com/v1/images/edits', {
        method: 'POST',
        headers: { Authorization: `Bearer ${creds.openaiKey}` },
        body: form,
        signal: AbortSignal.timeout(55_000),
      });
    } else {
      resp = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.openaiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-image-1',
          prompt: prompt.slice(0, 3800),
          size,
        }),
        signal: AbortSignal.timeout(55_000),
      });
    }

    if (isQuotaStatus(resp.status)) {
      if (resp.status === 429) state.sawRateLimit = true;
      else state.sawPaymentRequired = true;
      markProviderExhausted('openai_image', resp.status === 429 ? 'rate_limited' : 'payment_required');
      console.warn(`[ai-failover:image] OpenAI Image HTTP ${resp.status}`);
    } else if (resp.ok) {
      const json = (await resp.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
      const first = json.data?.[0];
      const outUrl = first?.b64_json ? `data:image/png;base64,${first.b64_json}` : first?.url;
      if (outUrl) {
        return { ok: true, imageDataUrl: outUrl, provider: 'openai', model: 'gpt-image-1' };
      }
    } else {
      const errTxt = await resp.text().catch(() => '');
      state.lastError = `OpenAI Image (${resp.status}): ${errTxt.slice(0, 140)}`;
    }
  } catch (err) {
    state.lastError = err instanceof Error ? err.message : 'erro OpenAI Image';
  }
  return null;
}

async function generateImagePassOnce(input: {
  prompt: string;
  referenceImageDataUrls?: string[];
  referenceImageLabels?: string[];
  aspectRatio?: ImageAspectRatio;
  strictGoogleNanoBanana?: boolean;
  previewFastMode?: boolean;
}): Promise<FailoverImageResult> {
  const aspectRatio: ImageAspectRatio = input.aspectRatio ?? '4:5';
  const refs = (input.referenceImageDataUrls ?? []).filter(
    (u) => u.startsWith('data:image/') && !u.startsWith('data:image/svg+xml'),
  );
  const refLabels = input.referenceImageLabels;
  const creds = await loadBackupAICredentials();
  const hasAnyBackup = Boolean(creds.googleGeminiKey || creds.openrouterKey || creds.openaiKey);
  const strictGoogle = Boolean(input.strictGoogleNanoBanana && creds.googleGeminiKey);
  // Keep Nano Banana strictly on Google Gemini image models (Direct -> Lovable Gateway -> OpenRouter),
  // so billing/quota/429 errors on Google AI Studio Direct automatically fail over to Lovable's Gemini models
  // instead of crashing all logo, mockup, and website hero generation.
  const order: ImageProviderSlot[] = strictGoogle
    ? ['google_gemini_direct', 'lovable', 'openrouter']
    : resolveImageProviderOrder(creds);
  const state: ProviderAttemptState = {
    sawPaymentRequired: false,
    sawRateLimit: false,
    attemptedAny: false,
    lastError: '',
  };

  if (strictGoogle) {
    // Clear stale cooldown so an explicit Nano Banana request always attempts the configured Admin model
    providerCooldownUntil.delete('google_gemini_image');
  }

  for (const slot of order) {
    let hit: FailoverImageResult | null = null;
    if (slot === 'google_gemini_direct') {
      hit = await tryGoogleGeminiDirectImage(creds, input.prompt, refs, refLabels, aspectRatio, state);
    } else if (slot === 'lovable') {
      hit = await tryLovableImage(
        input.prompt,
        refs,
        refLabels,
        aspectRatio,
        hasAnyBackup,
        state,
        Boolean(input.previewFastMode),
      );
    } else if (slot === 'openrouter') {
      hit = await tryOpenRouterImage(creds, input.prompt, refs, aspectRatio, state);
    } else if (slot === 'openai') {
      hit = await tryOpenAIImage(creds, input.prompt, refs, aspectRatio, state);
    }
    if (hit) return hit;
  }

  // Safety net: if all providers were skipped due to cooldown, give Lovable AI Gateway one clean attempt
  if (!state.attemptedAny) {
    providerCooldownUntil.delete('lovable_image');
    const lastChance = await tryLovableImage(
      input.prompt,
      refs,
      refLabels,
      aspectRatio,
      false,
      state,
      Boolean(input.previewFastMode),
    );
    if (lastChance) return lastChance;
  }

  if (state.sawContentBlocked) {
    console.error('[ai-failover:image] Blocked by provider content safety:', state.lastError);
    return {
      ok: false,
      code: 'error',
      error:
        'A IA recusou esta foto por segurança (ex.: menores de idade, nudez, marcas ou rostos famosos). Envie outra foto: um adulto, bem iluminado, de frente, com roupa comum.',
    };
  }
  if (state.sawRateLimit && !state.sawPaymentRequired) {
    return {
      ok: false,
      code: 'rate_limited',
      error: 'A geração de imagens está temporariamente ocupada. Nenhum crédito foi descontado — você pode tentar novamente esta imagem em alguns segundos.',
    };
  }
  if (state.sawPaymentRequired) {
    console.error('[ai-failover:image] All image providers hit billing/quota limit:', state.lastError || 'unknown');
    void import('@/lib/admin/admin-notifications.server')
      .then(({ pushAdminNotification }) =>
        pushAdminNotification({
          category: 'api_failure',
          severity: 'error',
          feature: 'Estúdio de Imagens',
          message: `Motores de imagem indisponíveis ou sem faturamento ativo: ${state.lastError || 'verifique Admin → Integrações'}.`,
          errorCode: 'image_provider_payment_required',
        }),
      )
      .catch(() => {});
    return {
      ok: false,
      code: 'payment_required',
      error: 'O serviço de geração de imagens está temporariamente indisponível no momento. Nenhum crédito foi consumido — sua foto continua salva para tentar novamente.',
    };
  }
  if (state.sawRateLimit) {
    return {
      ok: false,
      code: 'rate_limited',
      error: 'A geração de imagens está temporariamente ocupada. Nenhum crédito foi descontado — tente novamente em alguns segundos.',
    };
  }
  console.error('[ai-failover:image] Image generation failed:', state.lastError || 'unknown');
  return {
    ok: false,
    code: 'error',
    error: 'Não foi possível gerar esta foto agora. Tente novamente em instantes — sua foto continua salva.',
  };
}

/**
 * Generates text/chat/JSON using dynamic priority + cascading sequential failover + automatic 429 backoff retry:
 * - When Google AI Studio is primary: Google AI Studio (Free Tier) → Groq (Free Tier) → OpenRouter → DeepSeek → OpenAI → Lovable
 * - Otherwise: Lovable → Google AI Studio → OpenAI → OpenRouter → DeepSeek → Groq
 */
export async function generateChatWithFailover(input: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
  signal?: AbortSignal;
  skipPublicFallback?: boolean;
}): Promise<FailoverChatResult> {
  if (input.signal?.aborted) return chatDeadlineResult();
  let result = await generateChatPassOnce(input);
  for (let attempt = 0; attempt < 2 && !input.signal?.aborted && !result.ok && result.code === 'rate_limited'; attempt++) {
    await chatBackoff(computeBackoffDelayMs(attempt, 950), input.signal);
    if (input.signal?.aborted) return chatDeadlineResult();
    clearShortRateLimitCooldowns([
      'lovable_chat',
      'google_gemini_chat',
      'openai_chat',
      'openrouter_chat',
      'deepseek_chat',
      'groq_chat',
    ]);
    result = await generateChatPassOnce(input);
  }
  return input.signal?.aborted ? chatDeadlineResult() : result;
}

function chatDeadlineResult(): FailoverChatResult {
  return { ok: false, code: 'error', error: 'O tempo limite de resposta da IA foi atingido.' };
}

function chatBackoff(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) return sleep(ms);
  if (signal.aborted) return Promise.resolve();
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });
}

function chatAttemptSignal(signal: AbortSignal | undefined, ms: number): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function tryLovableChat(
  input: {
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    maxTokens?: number;
    temperature?: number;
    jsonMode?: boolean;
    signal?: AbortSignal;
  },
  hasOtherProvider: boolean,
  state: ProviderAttemptState,
): Promise<FailoverChatResult | null> {
  if (isProviderInCooldown('lovable_chat') && hasOtherProvider) {
    state.sawPaymentRequired = true;
    return null;
  }

  const models = ['google/gemini-3-flash-preview', 'google/gemini-3.5-flash'] as const;
  for (const model of models) {
    if (input.signal?.aborted) return null;
    try {
      const res = await generateChatCompletion({
        model,
        messages: input.messages,
        ...(typeof input.temperature === 'number' ? { temperature: input.temperature } : {}),
        ...(typeof input.maxTokens === 'number' && input.maxTokens > 0 ? { max_tokens: input.maxTokens } : {}),
        ...(input.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }, input.signal ? { signal: input.signal } : undefined);
      const text = extractChatText(res.choices?.[0]?.message?.content);
      if (text) {
        const tokensUsed = Number((res as { usage?: { total_tokens?: number } }).usage?.total_tokens ?? 0);
        return { ok: true, text, provider: 'lovable', model, tokensUsed };
      }
    } catch (error) {
      if (input.signal?.aborted) return null;
      if (error instanceof PaymentRequiredError) {
        state.sawPaymentRequired = true;
        markProviderExhausted('lovable_chat', 'payment_required');
        console.warn('[ai-failover:chat] Lovable 402 — failing over to next provider');
        break;
      }
      if (error instanceof RateLimitError) {
        state.sawRateLimit = true;
        markProviderExhausted('lovable_chat', 'rate_limited');
        console.warn('[ai-failover:chat] Lovable 429 — failing over to next provider');
        break;
      }
      if (error instanceof GatewayError && hasOtherProvider) {
        markProviderExhausted('lovable_chat', 'gateway_error');
        state.lastError = error.message;
        break;
      }
      state.lastError = error instanceof Error ? error.message : 'erro no motor principal de IA';
    }
  }
  return null;
}

async function tryGoogleGeminiDirectChat(
  creds: BackupAICredentials,
  input: {
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    maxTokens?: number;
    temperature?: number;
    jsonMode?: boolean;
    signal?: AbortSignal;
    images?: Array<{ mimeType: string; data: string }>;
  },
  state: ProviderAttemptState,
): Promise<FailoverChatResult | null> {
  if (!creds.googleGeminiKey || isProviderInCooldown('google_gemini_chat')) return null;

  const systemText = input.messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n')
    .trim();
  const contents = input.messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }] as Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>,
    }));

  if (input.images?.length) {
    contents.push({ role: 'user', parts: [{ text: 'Analise as imagens anexadas em relação ao pedido anterior.' }, ...input.images.map(image => ({ inlineData: image }))] } as typeof contents[number]);
  }
  const textModels = buildOrderedModelList(creds.googleGeminiTextModel, DEFAULT_GEMINI_TEXT_MODELS);

  for (const model of textModels) {
    if (input.signal?.aborted) return null;
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(creds.googleGeminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
            contents,
            generationConfig: {
              ...(typeof input.temperature === 'number' ? { temperature: input.temperature } : {}),
              ...(typeof input.maxTokens === 'number' && input.maxTokens > 0
                ? { maxOutputTokens: input.maxTokens }
                : {}),
              ...(input.jsonMode ? { responseMimeType: 'application/json' } : {}),
            },
          }),
          signal: chatAttemptSignal(input.signal, 30_000),
        },
      );
      if (isQuotaStatus(resp.status)) {
        if (resp.status === 429) state.sawRateLimit = true;
        else state.sawPaymentRequired = true;
        markProviderExhausted('google_gemini_chat', resp.status === 429 ? 'rate_limited' : 'payment_required');
        break;
      }
      if (!resp.ok) {
        state.lastError = `Google AI Studio (${model} ${resp.status})`;
        continue;
      }
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { totalTokenCount?: number };
      };
      const text = (json.candidates?.[0]?.content?.parts ?? [])
        .map((p) => p.text ?? '')
        .join('')
        .trim();
      if (text) {
        return {
          ok: true,
          text,
          provider: 'google_gemini_direct',
          model,
          tokensUsed: Number(json.usageMetadata?.totalTokenCount ?? 0),
        };
      }
    } catch (err) {
      state.lastError = err instanceof Error ? err.message : 'erro Google AI Studio';
    }
  }
  return null;
}

async function tryOpenAICompatibleChat(
  prov: { id: string; baseUrl: string; apiKey: string; model: string },
  input: {
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    maxTokens?: number;
    temperature?: number;
    jsonMode?: boolean;
    signal?: AbortSignal;
  },
  state: ProviderAttemptState,
): Promise<FailoverChatResult | null> {
  if (input.signal?.aborted || isProviderInCooldown(prov.id)) return null;
  try {
    const resp = await fetch(`${prov.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${prov.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: prov.model,
        messages: input.messages,
        ...(typeof input.temperature === 'number' ? { temperature: input.temperature } : {}),
        ...(typeof input.maxTokens === 'number' && input.maxTokens > 0 ? { max_tokens: input.maxTokens } : {}),
        ...(input.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: chatAttemptSignal(input.signal, 30_000),
    });

    if (isQuotaStatus(resp.status)) {
      if (resp.status === 429) state.sawRateLimit = true;
      else state.sawPaymentRequired = true;
      markProviderExhausted(prov.id, resp.status === 429 ? 'rate_limited' : 'payment_required');
      console.warn(`[ai-failover:chat] ${prov.id} HTTP ${resp.status} — trying next provider`);
      return null;
    }

    if (!resp.ok) {
      state.lastError = `${prov.id} (${resp.status})`;
      return null;
    }

    const body = (await resp.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
      usage?: { total_tokens?: number };
    };
    const text = extractChatText(body.choices?.[0]?.message?.content);
    if (text) {
      return {
        ok: true,
        text,
        provider: prov.id,
        model: prov.model,
        tokensUsed: Number(body.usage?.total_tokens ?? 0),
      };
    }
  } catch (err) {
    state.lastError = err instanceof Error ? err.message : `erro ${prov.id}`;
  }
  return null;
}

async function tryAnthropicChat(
  prov: { id: string; baseUrl: string; apiKey: string; model: string },
  input: {
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    maxTokens?: number;
    temperature?: number;
    signal?: AbortSignal;
  },
  state: ProviderAttemptState,
): Promise<FailoverChatResult | null> {
  if (input.signal?.aborted || isProviderInCooldown(prov.id)) return null;
  try {
    const systemText = input.messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n')
      .trim();
    const conversation = input.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));

    const resp = await fetch(`${prov.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'x-api-key': prov.apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: prov.model,
        max_tokens: input.maxTokens && input.maxTokens > 0 ? input.maxTokens : 2048,
        ...(systemText ? { system: systemText } : {}),
        ...(typeof input.temperature === 'number' ? { temperature: input.temperature } : {}),
        messages: conversation.length > 0 ? conversation : [{ role: 'user', content: systemText || 'Olá' }],
      }),
      signal: chatAttemptSignal(input.signal, 30_000),
    });

    if (isQuotaStatus(resp.status)) {
      if (resp.status === 429) state.sawRateLimit = true;
      else state.sawPaymentRequired = true;
      markProviderExhausted(prov.id, resp.status === 429 ? 'rate_limited' : 'payment_required');
      console.warn(`[ai-failover:chat] ${prov.id} HTTP ${resp.status} — trying next provider`);
      return null;
    }
    if (!resp.ok) {
      state.lastError = `${prov.id} (${resp.status})`;
      return null;
    }

    const body = (await resp.json()) as {
      content?: Array<{ type?: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = (body.content ?? [])
      .map((b) => (typeof b.text === 'string' ? b.text : ''))
      .join('')
      .trim();
    if (text) {
      return {
        ok: true,
        text,
        provider: prov.id,
        model: prov.model,
        tokensUsed: Number(body.usage?.input_tokens ?? 0) + Number(body.usage?.output_tokens ?? 0),
      };
    }
  } catch (err) {
    state.lastError = err instanceof Error ? err.message : `erro ${prov.id}`;
  }
  return null;
}

async function generateChatPassOnce(input: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
  signal?: AbortSignal;
  skipPublicFallback?: boolean;
}): Promise<FailoverChatResult> {
  if (input.signal?.aborted) return chatDeadlineResult();
  const creds = await loadBackupAICredentials(input.signal);
  if (input.signal?.aborted) return chatDeadlineResult();
  const hasAnyBackup = Boolean(
    creds.googleGeminiKey ||
      creds.litellmUrl && creds.litellmKey ||
      creds.openaiKey ||
      creds.openrouterKey ||
      creds.deepseekKey ||
      creds.groqKey ||
      creds.extraChatProviders.length > 0,
  );
  const order = resolveChatProviderOrder(creds);
  const state: ProviderAttemptState = {
    sawPaymentRequired: false,
    sawRateLimit: false,
    lastError: '',
  };

  if (creds.litellmUrl && creds.litellmKey && creds.litellmPriority === 'primary') {
    const hit = await tryOpenAICompatibleChat(
      { id: 'litellm_chat', baseUrl: creds.litellmUrl, apiKey: creds.litellmKey, model: creds.litellmModel },
      input,
      state,
    );
    if (hit) return hit;
  }

  for (const slot of order) {
    if (input.signal?.aborted) return chatDeadlineResult();
    let hit: FailoverChatResult | null = null;
    if (slot === 'google_gemini_direct') {
      hit = await tryGoogleGeminiDirectChat(creds, input, state);
    } else if (slot === 'lovable') {
      hit = await tryLovableChat(input, hasAnyBackup, state);
    } else if (slot === 'groq' && creds.groqKey) {
      hit = await tryOpenAICompatibleChat(
        { id: 'groq_chat', baseUrl: 'https://api.groq.com/openai/v1', apiKey: creds.groqKey, model: creds.groqModel },
        input,
        state,
      );
    } else if (slot === 'openrouter' && creds.openrouterKey) {
      hit = await tryOpenAICompatibleChat(
        {
          id: 'openrouter_chat',
          baseUrl: 'https://openrouter.ai/api/v1',
          apiKey: creds.openrouterKey,
          model: creds.openrouterModel,
        },
        input,
        state,
      );
    } else if (slot === 'deepseek' && creds.deepseekKey) {
      hit = await tryOpenAICompatibleChat(
        {
          id: 'deepseek_chat',
          baseUrl: 'https://api.deepseek.com/v1',
          apiKey: creds.deepseekKey,
          model: creds.deepseekModel,
        },
        input,
        state,
      );
    } else if (slot === 'openai' && creds.openaiKey) {
      hit = await tryOpenAICompatibleChat(
        { id: 'openai_chat', baseUrl: 'https://api.openai.com/v1', apiKey: creds.openaiKey, model: 'gpt-4o-mini' },
        input,
        state,
      );
    }
    if (hit) return hit;
  }

  if (input.signal?.aborted) return chatDeadlineResult();
  if (creds.litellmUrl && creds.litellmKey && creds.litellmPriority !== 'primary') {
    const hit = await tryOpenAICompatibleChat(
      { id: 'litellm_chat', baseUrl: creds.litellmUrl, apiKey: creds.litellmKey, model: creds.litellmModel },
      input,
      state,
    );
    if (hit) return hit;
  }

  for (const extra of creds.extraChatProviders) {
    if (input.signal?.aborted) return chatDeadlineResult();
    const hit =
      extra.kind === 'anthropic'
        ? await tryAnthropicChat(extra, input, state)
        : await tryOpenAICompatibleChat(extra, input, state);
    if (hit) return hit;
  }

  // Final open-source community safety net (Pollinations.ai — works even without an API key)
  if (input.signal?.aborted) return chatDeadlineResult();
  if (!input.skipPublicFallback && !isProviderInCooldown('pollinations_public_chat') && !creds.extraChatProviders.some((p) => p.id === 'pollinations_chat')) {
    try {
      const resp = await fetch('https://gen.pollinations.ai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'openai',
          messages: input.messages,
          ...(typeof input.temperature === 'number' ? { temperature: input.temperature } : {}),
          ...(input.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: chatAttemptSignal(input.signal, 18_000),
      });
      if (resp.ok) {
        const body = (await resp.json()) as {
          choices?: Array<{ message?: { content?: unknown } }>;
          usage?: { total_tokens?: number };
        };
        const text = extractChatText(body.choices?.[0]?.message?.content);
        if (text) {
          return {
            ok: true,
            text,
            provider: 'pollinations_public_chat',
            model: 'openai',
            tokensUsed: Number(body.usage?.total_tokens ?? 0),
          };
        }
      } else if (isQuotaStatus(resp.status)) {
        markProviderExhausted('pollinations_public_chat', resp.status === 429 ? 'rate_limited' : 'payment_required');
      }
    } catch {
      // Non-blocking: fall through to standard error response
    }
  }

  if (state.sawPaymentRequired) {
    console.error('[ai-failover:chat] All chat providers hit billing/quota limit:', state.lastError || 'unknown');
    return {
      ok: false,
      code: 'payment_required',
      error: 'Nosso assistente está temporariamente com alta demanda. Aguarde alguns instantes e tente novamente.',
    };
  }
  if (state.sawRateLimit) {
    return {
      ok: false,
      code: 'rate_limited',
      error: 'Muitas solicitações ao mesmo tempo. Aguarde alguns segundos e tente novamente.',
    };
  }
  return {
    ok: false,
    code: 'error',
    error: `Não foi possível concluir agora (${state.lastError || 'tente novamente'}).`,
  };
}

/**
 * Direct multimodal Gemini generateContent helper used by legacy Gemini-format agents
 * (WhatsApp, squads, route-request, analyze-company) when Google AI Studio is primary or during failover.
 */
export async function callDirectGoogleGeminiNative(body: Record<string, unknown>): Promise<
  | { ok: true; text: string; tokensUsed: number; model: string }
  | { ok: false; status: number; error: string }
> {
  const creds = await loadBackupAICredentials();
  if (!creds.googleGeminiKey || isProviderInCooldown('google_gemini_chat')) {
    return { ok: false, status: 503, error: 'Google AI Studio não configurado ou em cooldown.' };
  }

  const models = buildOrderedModelList(creds.googleGeminiTextModel, DEFAULT_GEMINI_TEXT_MODELS);
  let lastStatus = 502;
  let lastError = 'Google AI Studio indisponível';

  for (const model of models) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(creds.googleGeminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(30_000),
        },
      );
      if (isQuotaStatus(resp.status)) {
        markProviderExhausted('google_gemini_chat', resp.status === 429 ? 'rate_limited' : 'payment_required');
        return { ok: false, status: resp.status, error: `Google AI Studio HTTP ${resp.status}` };
      }
      if (!resp.ok) {
        lastStatus = resp.status;
        lastError = `Google AI Studio (${model} ${resp.status})`;
        continue;
      }
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { totalTokenCount?: number };
      };
      const text = (json.candidates?.[0]?.content?.parts ?? [])
        .map((p) => p.text ?? '')
        .join('')
        .trim();
      if (text) {
        return {
          ok: true,
          text,
          tokensUsed: Number(json.usageMetadata?.totalTokenCount ?? 0),
          model,
        };
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'erro Google AI Studio';
    }
  }
  return { ok: false, status: lastStatus, error: lastError };
}

/**
 * Direct Google Gemini Veo video failover (used automatically if Lovable AI Gateway returns 402/429
 * and GEMINI_API_KEY / GOOGLE_AI_STUDIO_API_KEY or Admin google_gemini is configured).
 */
export async function startDirectGoogleVeoJob(input: {
  prompt: string;
  aspectRatio: '9:16' | '16:9';
  durationSeconds: number;
  productImage?: { bytesBase64Encoded?: string; mimeType?: string } | null;
  negativePrompt?: string;
  strictSubmission?: boolean;
}): Promise<string | null> {
  const creds = await loadBackupAICredentials();
  const apiKey = creds.googleGeminiKey;
  if (!apiKey || isProviderInCooldown('google_gemini_video')) return null;

  const models = ['veo-3.1-fast-generate-preview', 'veo-2.0-generate-001'] as const;
  for (const model of models) {
    try {
      const instance: Record<string, unknown> = { prompt: input.prompt.slice(0, 3500) };
      if (input.productImage?.bytesBase64Encoded) {
        instance.image = {
          bytesBase64Encoded: input.productImage.bytesBase64Encoded,
          mimeType: input.productImage.mimeType || 'image/jpeg',
        };
      }
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:predictLongRunning?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            instances: [instance],
            parameters: {
              aspectRatio: input.aspectRatio,
              durationSeconds: input.durationSeconds,
              personGeneration: 'allow_adult',
              sampleCount: 1,
              ...(input.negativePrompt ? { negativePrompt: input.negativePrompt } : {}),
            },
          }),
          signal: AbortSignal.timeout(25_000),
        },
      );

      if (isQuotaStatus(resp.status)) {
        markProviderExhausted('google_gemini_video', resp.status === 429 ? 'rate_limited' : 'payment_required');
        return null;
      }
      if (!resp.ok) {
        if (input.strictSubmission && ![400, 401, 403, 404, 422, 429].includes(resp.status)) throw new Error('Resposta incerta do Google Veo.');
        continue;
      }
      const json = (await resp.json()) as { name?: string };
      if (json.name) return `gveo:${json.name}`;
      if (input.strictSubmission) throw new Error('Google Veo não confirmou o identificador do vídeo.');
    } catch (err) {
      if (input.strictSubmission) throw err;
      // try next model
    }
  }
  return null;
}

export async function pollDirectGoogleVeoJob(prefixedOp: string): Promise<
  | { status: 'processing' }
  | { status: 'completed'; downloadUri: string }
  | { status: 'failed'; error: string }
> {
  const creds = await loadBackupAICredentials();
  const apiKey = creds.googleGeminiKey;
  if (!apiKey) return { status: 'failed', error: 'Chave do Google Gemini indisponível para consultar o vídeo.' };

  const opName = prefixedOp.replace(/^gveo:/, '');
  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/${opName}?key=${encodeURIComponent(apiKey)}`,
    { signal: AbortSignal.timeout(15_000) },
  );
  if (!resp.ok) {
    return { status: 'failed', error: `Google Veo status HTTP ${resp.status}` };
  }
  const json = (await resp.json()) as {
    done?: boolean;
    error?: { message?: string };
    response?: {
      generateVideoResponse?: {
        generatedSamples?: Array<{ video?: { uri?: string } }>;
      };
    };
  };
  if (json.error?.message) return { status: 'failed', error: json.error.message };
  if (!json.done) return { status: 'processing' };
  const uri = json.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
  if (!uri) return { status: 'failed', error: 'Google Veo concluiu sem URL de vídeo.' };
  return { status: 'completed', downloadUri: uri };
}

export async function downloadDirectGoogleVeoVideo(downloadUri: string): Promise<{ bytes: Uint8Array; contentType: string }> {
  const creds = await loadBackupAICredentials();
  const apiKey = creds.googleGeminiKey;
  const sep = downloadUri.includes('?') ? '&' : '?';
  const url = apiKey && !downloadUri.includes('key=') ? `${downloadUri}${sep}key=${encodeURIComponent(apiKey)}` : downloadUri;
  const resp = await fetch(url, { signal: AbortSignal.timeout(45_000) });
  if (!resp.ok) throw new Error(`Falha ao baixar vídeo do Google Veo (HTTP ${resp.status})`);
  const bytes = new Uint8Array(await resp.arrayBuffer());
  return { bytes, contentType: resp.headers.get('content-type') || 'video/mp4' };
}

/** Private image analysis: use the existing Google credentials, never text-only fallback. */
export async function generateGeminiVisionChat(messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>, images: Array<{ mimeType: string; data: string }>): Promise<FailoverChatResult> {
  const creds = await loadBackupAICredentials();
  const state: ProviderAttemptState = { sawPaymentRequired: false, sawRateLimit: false, lastError: '' };
  const result = await tryGoogleGeminiDirectChat(creds, { messages, images }, state);
  return result ?? { ok: false, code: 'error', error: 'Não foi possível analisar as imagens pelo Gemini. Tente novamente.' };
}
