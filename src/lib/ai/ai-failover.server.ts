import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  generateChatCompletion,
  generateImage,
} from '@lovable.dev/ai-gateway';
import { createServiceClient, env } from '@/lib/backend/clients.server';

export type ImageAspectRatio = '9:16' | '4:5' | '1:1' | '16:9';

export interface BackupAICredentials {
  googleGeminiKey: string | null;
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
}

export type FailoverImageResult =
  | { ok: true; imageDataUrl: string; provider: string; model: string }
  | { ok: false; code: 'payment_required' | 'rate_limited' | 'error'; error: string };

export type FailoverChatResult =
  | { ok: true; text: string; provider: string; model: string; tokensUsed: number }
  | { ok: false; code: 'payment_required' | 'rate_limited' | 'error'; error: string };

/** Short-lived cooldown tracker so exhausted providers (402/429) are skipped in 0ms on subsequent calls. */
const providerCooldownUntil = new Map<string, number>();

export function markProviderExhausted(providerId: string, reason: 'payment_required' | 'rate_limited'): void {
  const ttlMs = reason === 'payment_required' ? 10 * 60 * 1000 : 45 * 1000;
  providerCooldownUntil.set(providerId, Date.now() + ttlMs);
}

export function isProviderInCooldown(providerId: string): boolean {
  const until = providerCooldownUntil.get(providerId);
  if (!until) return false;
  if (Date.now() >= until) {
    providerCooldownUntil.delete(providerId);
    return false;
  }
  return true;
}

export function resetProviderCooldowns(): void {
  providerCooldownUntil.clear();
}

let cachedCreds: { expiresAt: number; value: BackupAICredentials } | null = null;

/** Loads backup AI credentials (server env Secrets first, Admin api_keys_config second, cached 45s). */
export async function loadBackupAICredentials(): Promise<BackupAICredentials> {
  if (cachedCreds && Date.now() < cachedCreds.expiresAt) {
    return cachedCreds.value;
  }

  const creds: BackupAICredentials = {
    googleGeminiKey:
      env('GEMINI_API_KEY')?.trim() ||
      env('GOOGLE_AI_STUDIO_API_KEY')?.trim() ||
      env('GOOGLE_AI_API_KEY')?.trim() ||
      null,
    openaiKey: env('OPENAI_API_KEY')?.trim() || null,
    openrouterKey: env('OPENROUTER_API_KEY')?.trim() || null,
    openrouterModel: env('OPENROUTER_MODEL')?.trim() || 'google/gemini-2.5-flash',
    deepseekKey: env('DEEPSEEK_API_KEY')?.trim() || null,
    deepseekModel: env('DEEPSEEK_MODEL')?.trim() || 'deepseek-chat',
    groqKey: env('GROQ_API_KEY')?.trim() || null,
    groqModel: env('GROQ_MODEL')?.trim() || 'llama-3.3-70b-versatile',
    higgsfieldKey: env('HIGGSFIELD_API_KEY')?.trim() || null,
    higgsfieldSecret: env('HIGGSFIELD_API_SECRET')?.trim() || null,
    higgsfieldModel: 'seedance-2.5',
    higgsfieldBaseUrl: 'https://platform.higgsfield.ai',
  };

  try {
    const admin = createServiceClient();
    const { data } = await admin
      .from('api_keys_config')
      .select('id, config_data')
      .in('id', ['google_gemini', 'openai', 'openrouter', 'deepseek', 'groq', 'higgsfield_video']);

    for (const row of data ?? []) {
      const cfg = (row.config_data ?? {}) as Record<string, unknown>;
      const key = typeof cfg.api_key === 'string' ? cfg.api_key.trim() : '';
      if (!key) continue;

      if (row.id === 'google_gemini' && !creds.googleGeminiKey) {
        creds.googleGeminiKey = key;
      } else if (row.id === 'openai' && !creds.openaiKey) {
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
      }
    }
  } catch {
    // Non-blocking: env vars still work if DB config cannot be read
  }

  cachedCreds = { expiresAt: Date.now() + 45_000, value: creds };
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
  const now = Date.now();
  for (const id of prefixList) {
    const until = providerCooldownUntil.get(id);
    // Only clear short 429 cooldowns (<= 60s), never 10-minute 402 payment cooldowns
    if (until && until - now <= 60_000) {
      providerCooldownUntil.delete(id);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Generates an image using cascading sequential failover + automatic 429 backoff retry:
 * 1. Lovable AI Gateway (primary)
 * 2. Google Gemini Direct API (GEMINI_API_KEY / GOOGLE_AI_STUDIO_API_KEY / Admin)
 * 3. OpenRouter Image API (OPENROUTER_API_KEY / Admin)
 * 4. OpenAI GPT Image API (OPENAI_API_KEY / Admin)
 */
export async function generateImageWithFailover(input: {
  prompt: string;
  referenceImageDataUrls?: string[];
  aspectRatio?: ImageAspectRatio;
}): Promise<FailoverImageResult> {
  let result = await generateImagePassOnce(input);
  for (let attempt = 0; attempt < 2 && !result.ok && result.code === 'rate_limited'; attempt++) {
    await sleep(computeBackoffDelayMs(attempt, 1100));
    clearShortRateLimitCooldowns(['lovable_image', 'google_gemini_image', 'openrouter_image', 'openai_image']);
    result = await generateImagePassOnce(input);
  }
  return result;
}

async function generateImagePassOnce(input: {
  prompt: string;
  referenceImageDataUrls?: string[];
  aspectRatio?: ImageAspectRatio;
}): Promise<FailoverImageResult> {
  const aspectRatio: ImageAspectRatio = input.aspectRatio ?? '4:5';
  const refs = (input.referenceImageDataUrls ?? []).filter((u) => u.startsWith('data:image/'));
  const creds = await loadBackupAICredentials();

  let sawPaymentRequired = false;
  let sawRateLimit = false;
  let lastError = '';

  const hasAnyBackup = Boolean(creds.googleGeminiKey || creds.openrouterKey || creds.openaiKey);

  // ── 1. Lovable AI Gateway (Primary) ──
  const skipLovable = isProviderInCooldown('lovable_image') && hasAnyBackup;
  if (!skipLovable) {
    const lovableModels = [
      'google/gemini-3-pro-image',
      'google/gemini-3.1-flash-lite-image',
      'google/gemini-2.5-flash-image',
    ] as const;

    const userContent: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = [
      { type: 'text', text: input.prompt },
      ...refs.map((url) => ({ type: 'image_url' as const, image_url: { url } })),
    ];

    for (const model of lovableModels) {
      try {
        const res =
          model === 'google/gemini-2.5-flash-image'
            ? await generateImage({
                model,
                messages: [{ role: 'user', content: userContent }],
                modalities: ['image', 'text'],
                image_config: { aspect_ratio: aspectRatio },
              })
            : await generateImage({
                model,
                messages: [{ role: 'user', content: userContent }],
                modalities: ['image', 'text'],
                image_config: { aspect_ratio: aspectRatio, image_size: '1K' },
              });

        const first = res.data?.[0];
        const imageDataUrl = first?.b64_json ? `data:image/png;base64,${first.b64_json}` : first?.url;
        if (imageDataUrl) {
          return { ok: true, imageDataUrl, provider: 'lovable', model };
        }
        lastError = `${model}: sem imagem retornada`;
      } catch (error) {
        if (error instanceof PaymentRequiredError) {
          sawPaymentRequired = true;
          markProviderExhausted('lovable_image', 'payment_required');
          console.warn('[ai-failover:image] Lovable AI Gateway 402 — switching to backup providers');
          break;
        }
        if (error instanceof RateLimitError) {
          sawRateLimit = true;
          markProviderExhausted('lovable_image', 'rate_limited');
          console.warn('[ai-failover:image] Lovable AI Gateway 429 — switching to backup providers');
          break;
        }
        if (error instanceof GatewayError) {
          console.error('[ai-failover:image] lovable error', model, error.code, error.httpStatus);
          lastError = error.message;
        } else {
          lastError = error instanceof Error ? error.message : 'erro inesperado';
        }
      }
    }
  } else {
    sawPaymentRequired = true;
  }

  // ── 2. Google Gemini Direct API (Backup #1 — supports native multi-image + aspectRatio) ──
  if (creds.googleGeminiKey && !isProviderInCooldown('google_gemini_image')) {
    const geminiImageModels = ['gemini-2.5-flash-image', 'gemini-3-pro-image-preview'] as const;
    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [
      { text: input.prompt },
    ];
    for (const refUrl of refs) {
      const parsed = parseDataUrl(refUrl);
      if (parsed) {
        parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
      }
    }

    for (const model of geminiImageModels) {
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(creds.googleGeminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig: {
                responseModalities: ['IMAGE', 'TEXT'],
                imageConfig: { aspectRatio },
              },
            }),
            signal: AbortSignal.timeout(45_000),
          },
        );

        if (isQuotaStatus(resp.status)) {
          if (resp.status === 429) sawRateLimit = true;
          else sawPaymentRequired = true;
          markProviderExhausted('google_gemini_image', resp.status === 429 ? 'rate_limited' : 'payment_required');
          console.warn(`[ai-failover:image] Google Gemini Direct HTTP ${resp.status} — trying next provider`);
          break;
        }

        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => '');
          lastError = `Google Gemini (${resp.status}): ${errTxt.slice(0, 140)}`;
          continue;
        }

        const json = (await resp.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{ inlineData?: { mimeType?: string; data?: string }; inline_data?: { mime_type?: string; data?: string } }>;
            };
          }>;
        };
        const outParts = json.candidates?.[0]?.content?.parts ?? [];
        for (const p of outParts) {
          const inline = p.inlineData ?? (p.inline_data ? { mimeType: p.inline_data.mime_type, data: p.inline_data.data } : undefined);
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
        lastError = `Google Gemini ${model}: sem imagem na resposta`;
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'erro Google Gemini Direct';
      }
    }
  }

  // ── 3. OpenRouter Image API (Backup #2) ──
  if (creds.openrouterKey && !isProviderInCooldown('openrouter_image')) {
    try {
      const orContent: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = [
        { type: 'text', text: input.prompt },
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
        if (resp.status === 429) sawRateLimit = true;
        else sawPaymentRequired = true;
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
        lastError = `OpenRouter (${resp.status})`;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'erro OpenRouter';
    }
  }

  // ── 4. OpenAI GPT Image API (Backup #3) ──
  if (creds.openaiKey && !isProviderInCooldown('openai_image')) {
    const size = aspectRatio === '1:1' ? '1024x1024' : aspectRatio === '16:9' ? '1536x1024' : '1024x1536';
    try {
      let resp: Response;
      if (refs.length > 0) {
        const form = new FormData();
        form.append('model', 'gpt-image-1');
        form.append('prompt', input.prompt.slice(0, 3800));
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
            prompt: input.prompt.slice(0, 3800),
            size,
          }),
          signal: AbortSignal.timeout(55_000),
        });
      }

      if (isQuotaStatus(resp.status)) {
        if (resp.status === 429) sawRateLimit = true;
        else sawPaymentRequired = true;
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
        lastError = `OpenAI Image (${resp.status}): ${errTxt.slice(0, 140)}`;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'erro OpenAI Image';
    }
  }

  if (sawPaymentRequired) {
    return {
      ok: false,
      code: 'payment_required',
      error: hasAnyBackup
        ? 'Todos os provedores de imagem configurados (Lovable e chaves reserva) atingiram o limite de créditos. Recarregue o saldo no Lovable ou adicione uma chave ativa em Admin → Integrações.'
        : 'Os créditos de IA do Lovable AI Gateway acabaram e nenhuma chave reserva (Google Gemini, OpenRouter ou OpenAI) está ativa no servidor. Recarregue o saldo no Lovable ou salve uma chave reserva em Admin → Integrações.',
    };
  }
  if (sawRateLimit) {
    return {
      ok: false,
      code: 'rate_limited',
      error: 'Muitas imagens ao mesmo tempo. Aguarde alguns segundos e tente novamente.',
    };
  }
  return {
    ok: false,
    code: 'error',
    error: `Não foi possível gerar esta imagem agora (${lastError || 'tente novamente'}).`,
  };
}

/**
 * Generates text/chat/JSON using cascading sequential failover + automatic 429 backoff retry:
 * 1. Lovable AI Gateway (primary)
 * 2. Google Gemini Direct API
 * 3. OpenAI
 * 4. OpenRouter
 * 5. DeepSeek
 * 6. Groq
 */
export async function generateChatWithFailover(input: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
}): Promise<FailoverChatResult> {
  let result = await generateChatPassOnce(input);
  for (let attempt = 0; attempt < 2 && !result.ok && result.code === 'rate_limited'; attempt++) {
    await sleep(computeBackoffDelayMs(attempt, 950));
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
  return result;
}

async function generateChatPassOnce(input: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
}): Promise<FailoverChatResult> {
  const creds = await loadBackupAICredentials();
  const hasAnyBackup = Boolean(
    creds.googleGeminiKey || creds.openaiKey || creds.openrouterKey || creds.deepseekKey || creds.groqKey,
  );

  let sawPaymentRequired = false;
  let sawRateLimit = false;
  let lastError = '';

  // ── 1. Lovable AI Gateway (Primary) ──
  if (!(isProviderInCooldown('lovable_chat') && hasAnyBackup)) {
    const models = ['google/gemini-3-flash-preview', 'google/gemini-2.5-flash'] as const;
    for (const model of models) {
      try {
        const res = await generateChatCompletion({
          model,
          messages: input.messages,
          ...(typeof input.temperature === 'number' ? { temperature: input.temperature } : {}),
          ...(typeof input.maxTokens === 'number' && input.maxTokens > 0 ? { max_tokens: input.maxTokens } : {}),
          ...(input.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        });
        const text = extractChatText(res.choices?.[0]?.message?.content);
        if (text) {
          const tokensUsed = Number((res as { usage?: { total_tokens?: number } }).usage?.total_tokens ?? 0);
          return { ok: true, text, provider: 'lovable', model, tokensUsed };
        }
      } catch (error) {
        if (error instanceof PaymentRequiredError) {
          sawPaymentRequired = true;
          markProviderExhausted('lovable_chat', 'payment_required');
          console.warn('[ai-failover:chat] Lovable 402 — failing over to next provider');
          break;
        }
        if (error instanceof RateLimitError) {
          sawRateLimit = true;
          markProviderExhausted('lovable_chat', 'rate_limited');
          console.warn('[ai-failover:chat] Lovable 429 — failing over to next provider');
          break;
        }
        lastError = error instanceof Error ? error.message : 'erro Lovable Gateway';
      }
    }
  } else {
    sawPaymentRequired = true;
  }

  // ── 2. Google Gemini Direct API ──
  if (creds.googleGeminiKey && !isProviderInCooldown('google_gemini_chat')) {
    const systemText = input.messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n')
      .trim();
    const contents = input.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    for (const model of ['gemini-2.5-flash', 'gemini-2.0-flash'] as const) {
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
            signal: AbortSignal.timeout(30_000),
          },
        );
        if (isQuotaStatus(resp.status)) {
          if (resp.status === 429) sawRateLimit = true;
          else sawPaymentRequired = true;
          markProviderExhausted('google_gemini_chat', resp.status === 429 ? 'rate_limited' : 'payment_required');
          break;
        }
        if (!resp.ok) {
          lastError = `Google Gemini (${resp.status})`;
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
        lastError = err instanceof Error ? err.message : 'erro Google Gemini';
      }
    }
  }

  // ── 3..6 OpenAI-Compatible Sequential Failover (OpenAI → OpenRouter → DeepSeek → Groq) ──
  const openAiCompatiblePool: Array<{ id: string; baseUrl: string; apiKey: string; model: string }> = [];
  if (creds.openaiKey) {
    openAiCompatiblePool.push({
      id: 'openai_chat',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: creds.openaiKey,
      model: 'gpt-4o-mini',
    });
  }
  if (creds.openrouterKey) {
    openAiCompatiblePool.push({
      id: 'openrouter_chat',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: creds.openrouterKey,
      model: creds.openrouterModel,
    });
  }
  if (creds.deepseekKey) {
    openAiCompatiblePool.push({
      id: 'deepseek_chat',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: creds.deepseekKey,
      model: creds.deepseekModel,
    });
  }
  if (creds.groqKey) {
    openAiCompatiblePool.push({
      id: 'groq_chat',
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: creds.groqKey,
      model: creds.groqModel,
    });
  }

  for (const prov of openAiCompatiblePool) {
    if (isProviderInCooldown(prov.id)) continue;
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
        signal: AbortSignal.timeout(30_000),
      });

      if (isQuotaStatus(resp.status)) {
        if (resp.status === 429) sawRateLimit = true;
        else sawPaymentRequired = true;
        markProviderExhausted(prov.id, resp.status === 429 ? 'rate_limited' : 'payment_required');
        console.warn(`[ai-failover:chat] ${prov.id} HTTP ${resp.status} — trying next provider`);
        continue;
      }

      if (!resp.ok) {
        lastError = `${prov.id} (${resp.status})`;
        continue;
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
      lastError = err instanceof Error ? err.message : `erro ${prov.id}`;
    }
  }

  if (sawPaymentRequired) {
    return {
      ok: false,
      code: 'payment_required',
      error: hasAnyBackup
        ? 'Todos os provedores de IA configurados atingiram o limite de créditos. Recarregue o saldo no Lovable ou adicione uma chave reserva em Admin → Integrações.'
        : 'Os créditos de IA do Lovable AI Gateway acabaram e nenhuma chave reserva (Google Gemini, OpenAI, OpenRouter, DeepSeek ou Groq) está ativa no servidor. Recarregue no Lovable ou salve uma chave reserva em Admin → Integrações.',
    };
  }
  if (sawRateLimit) {
    return {
      ok: false,
      code: 'rate_limited',
      error: 'Muitas solicitações ao mesmo tempo. Aguarde alguns segundos e tente novamente.',
    };
  }
  return {
    ok: false,
    code: 'error',
    error: `Não foi possível concluir agora (${lastError || 'tente novamente'}).`,
  };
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
      if (!resp.ok) continue;
      const json = (await resp.json()) as { name?: string };
      if (json.name) return `gveo:${json.name}`;
    } catch {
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
