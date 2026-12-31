import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  downloadVideo,
  generateChatCompletion,
  generateEmbeddings,
  generateSpeech,
  getVideo,
  transcribeAudio,
  type VeoInlineMedia,
} from '@lovable.dev/ai-gateway';
import { createServiceClient } from '@/lib/backend/clients.server';
import {
  downloadDirectGoogleVeoVideo,
  generateChatWithFailover,
  pollDirectGoogleVeoJob,
  shouldPreferGoogleAIStudio,
  startDirectGoogleVeoJob,
} from '@/lib/ai/ai-failover.server';
import { INFLUENCER_VIDEO_NEGATIVE_PROMPT } from '@/lib/influencer-photorealism-prompt';

export type ProviderAvailability = {
  text: { ready: boolean; provider: string; model: string };
  vision: { ready: boolean; provider: string; model: string };
  embeddings: { ready: boolean; provider: string; model: string };
  video: { ready: boolean; provider: string; model: string; note: string };
  speech: { ready: boolean; provider: string; model: string };
  music: { ready: boolean; provider: string; note: string };
  storage: { ready: boolean; bucket: string };
  googleAiStudioKeyConfigured: boolean;
};

export interface TextAIProvider {
  generateJson<T>(input: {
    systemPrompt: string;
    userPrompt: string;
    maxTokens?: number;
    temperature?: number;
  }): Promise<{ ok: true; data: T; rawText: string } | { ok: false; error: string }>;
  generateText(input: {
    systemPrompt: string;
    userPrompt: string;
    maxTokens?: number;
    temperature?: number;
  }): Promise<{ ok: true; text: string } | { ok: false; error: string }>;
}

export interface VisionAIProvider {
  analyzeMedia(input: {
    systemPrompt: string;
    userPrompt: string;
    images: Array<{ dataUrl: string; label?: string }>;
    maxTokens?: number;
  }): Promise<{ ok: true; text: string } | { ok: false; error: string }>;
}

export interface EmbeddingProvider {
  embedTexts(texts: string[]): Promise<{ ok: true; vectors: number[][] } | { ok: false; error: string }>;
}

export type VideoGenerationRequest = {
  prompt: string;
  aspectRatio: '9:16' | '16:9';
  durationSeconds: 4 | 6 | 8;
  productImage?: VeoInlineMedia | null;
  negativePrompt?: string;
  preferVeo?: boolean;
};

export type VideoJobStatusResult =
  | { status: 'queued' | 'processing'; jobId: string }
  | { status: 'completed'; jobId: string; videoBytes?: Uint8Array; contentType?: string }
  | { status: 'failed'; jobId: string; error: string };

export interface VideoGenerationProvider {
  startVideo(request: VideoGenerationRequest): Promise<
    | { ok: true; jobId: string; provider: string; model: string }
    | { ok: false; code: 'not_configured' | 'rate_limit' | 'payment_required' | 'provider_error'; error: string }
  >;
  pollVideo(jobId: string): Promise<VideoJobStatusResult>;
  downloadCompletedVideo(jobId: string): Promise<{ bytes: Uint8Array; contentType: string }>;
}

export interface SpeechProvider {
  synthesize(input: { text: string; voice?: string }): Promise<
    { ok: true; audioDataUrl: string; contentType: string } | { ok: false; error: string }
  >;
  transcribe(input: { audioBase64: string; mimeType: string; fileName: string }): Promise<
    { ok: true; text: string } | { ok: false; error: string }
  >;
}

export interface MusicProvider {
  getStatus(): { ready: boolean; provider: string; note: string };
}

export interface StorageProvider {
  readJson<T>(path: string, fallback: T): Promise<T>;
  writeJson(path: string, value: unknown): Promise<void>;
  /** Strict state reads distinguish missing objects from transient failures. */
  readJsonStrict?<T>(path: string, fallback: T): Promise<T>;
  /** Cross-worker create-only lock. Never steal a lock while another writer may be active. */
  withExclusiveWrite?<T>(path: string, action: () => Promise<T>): Promise<T>;
  uploadBinary(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  downloadBinary(path: string): Promise<{ bytes: Uint8Array; contentType: string } | null>;
  removeFiles(paths: string[]): Promise<void>;
  createSignedUrl(path: string, expiresInSeconds?: number): Promise<string | null>;
}

const TEXT_MODEL = 'google/gemini-3.8-flash';
const FALLBACK_TEXT_MODEL = 'google/gemini-3.5-flash';
const VISION_MODEL = 'google/gemini-3.5-flash';
const EMBEDDING_MODEL = 'google/gemini-embedding-001';
const VIDEO_MODEL = 'google/veo-3.1-fast';
const SPEECH_MODEL = 'google/gemini-2.5-flash-tts';
const TRANSCRIBE_MODEL = 'google/gemini-3.5-transcribe';
const STORAGE_BUCKET = 'squad-attachments';

function formatGatewayError(error: unknown, fallback: string): string {
  if (error instanceof RateLimitError) return 'Limite temporário de requisições da IA atingido. Tente em alguns segundos.';
  if (error instanceof PaymentRequiredError) return 'Créditos do gateway de IA indisponíveis no servidor.';
  if (error instanceof GatewayError) return `${fallback} (${error.message.slice(0, 140)})`;
  return error instanceof Error ? error.message : fallback;
}

function extractMessageText(content: unknown): string {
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

function extractBalancedJsonObject(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() || raw.trim();
  const start = candidate.indexOf('{');
  if (start < 0) return candidate;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < candidate.length; i++) {
    const ch = candidate[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return candidate.slice(start, i + 1);
      }
    }
  }

  const lastBrace = candidate.lastIndexOf('}');
  if (lastBrace > start) return candidate.slice(start, lastBrace + 1);
  return candidate.slice(start);
}

/** Escapes unescaped literal newlines/tabs/control chars inside JSON string values and removes trailing commas. */
function repairJsonText(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
      } else if (ch === '\\') {
        out += ch;
        escaped = true;
      } else if (ch === '"') {
        out += ch;
        inString = false;
      } else if (ch === '\n') {
        out += '\\n';
      } else if (ch === '\r') {
        out += '\\r';
      } else if (ch === '\t') {
        out += '\\t';
      } else if (ch.charCodeAt(0) < 0x20) {
        out += ' ';
      } else {
        out += ch;
      }
      continue;
    }

    if (ch === '"') inString = true;
    out += ch;
  }

  // Remove trailing commas before closing } or ]
  return out.replace(/,\s*([}\]])/g, '$1');
}

export function parseLenientJson<T>(raw: string): { ok: true; data: T } | { ok: false; reason: string } {
  if (!raw || !raw.trim()) return { ok: false, reason: 'empty_response' };
  const extracted = extractBalancedJsonObject(raw);

  try {
    return { ok: true, data: JSON.parse(extracted) as T };
  } catch {
    // Attempt repair for common LLM JSON quirks (unescaped newlines, trailing commas)
  }

  try {
    const repaired = repairJsonText(extracted);
    return { ok: true, data: JSON.parse(repaired) as T };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'invalid_json' };
  }
}

export const textAIProvider: TextAIProvider = {
  async generateText({ systemPrompt, userPrompt, maxTokens = 2400, temperature = 0.4 }) {
    if (await shouldPreferGoogleAIStudio()) {
      const direct = await generateChatWithFailover({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        maxTokens,
        temperature,
      });
      if (direct.ok) return { ok: true, text: direct.text };
    }

    try {
      const response = await generateChatCompletion({
        model: TEXT_MODEL,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });
      const text = extractMessageText(response.choices?.[0]?.message?.content);
      if (!text) return { ok: false, error: 'A IA não retornou resposta para esta etapa.' };
      return { ok: true, text };
    } catch (error) {
      if (error instanceof RateLimitError || error instanceof PaymentRequiredError || error instanceof GatewayError) {
        const backup = await generateChatWithFailover({
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          maxTokens,
          temperature,
        });
        if (backup.ok) return { ok: true, text: backup.text };
        return { ok: false, error: backup.error };
      }
      return { ok: false, error: formatGatewayError(error, 'Erro ao consultar o provedor de texto') };
    }
  },

  async generateJson<T>(input: {
    systemPrompt: string;
    userPrompt: string;
    maxTokens?: number;
    temperature?: number;
  }) {
    const { systemPrompt, userPrompt, maxTokens = 5600, temperature = 0.35 } = input;
    const strictSystem = `${systemPrompt}\n\nIMPORTANTE: Responda EXCLUSIVAMENTE com um objeto JSON válido (RFC 8259), sem markdown, sem comentários e sem texto fora do JSON. Mantenha os campos concisos e objetivos.`;

    if (await shouldPreferGoogleAIStudio()) {
      const direct = await generateChatWithFailover({
        messages: [
          { role: 'system', content: strictSystem },
          { role: 'user', content: userPrompt },
        ],
        maxTokens,
        temperature: Math.min(temperature, 0.25),
        jsonMode: true,
      });
      if (direct.ok) {
        const parsedDirect = parseLenientJson<T>(direct.text);
        if (parsedDirect.ok) {
          return { ok: true as const, data: parsedDirect.data, rawText: direct.text };
        }
      }
    }

    const modelsToTry = [
      { model: TEXT_MODEL, temp: temperature },
      { model: FALLBACK_TEXT_MODEL, temp: Math.min(temperature, 0.25) },
    ] as const;

    let lastError = 'Não foi possível estruturar o roteiro agora. Tente novamente.';

    for (const attempt of modelsToTry) {
      try {
        const response = await generateChatCompletion({
          model: attempt.model,
          temperature: attempt.temp,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: strictSystem },
            { role: 'user', content: userPrompt },
          ],
        });
        const text = extractMessageText(response.choices?.[0]?.message?.content);
        const parsed = parseLenientJson<T>(text);
        if (parsed.ok) {
          return { ok: true as const, data: parsed.data, rawText: text };
        }
        console.error('[textAIProvider.generateJson] parse failed', attempt.model, parsed.reason, text.slice(0, 260));
        lastError = 'Não foi possível estruturar o roteiro nesta tentativa. Tente gerar novamente.';
      } catch (error) {
        console.error('[textAIProvider.generateJson] gateway error', attempt.model, error);
        if (error instanceof RateLimitError || error instanceof PaymentRequiredError || error instanceof GatewayError) {
          const backup = await generateChatWithFailover({
            messages: [
              { role: 'system', content: strictSystem },
              { role: 'user', content: userPrompt },
            ],
            maxTokens,
            temperature: Math.min(temperature, 0.25),
            jsonMode: true,
          });
          if (backup.ok) {
            const parsedBackup = parseLenientJson<T>(backup.text);
            if (parsedBackup.ok) {
              return { ok: true as const, data: parsedBackup.data, rawText: backup.text };
            }
          }
          return {
            ok: false as const,
            error: !backup.ok ? backup.error : formatGatewayError(error, 'Erro ao consultar o provedor de texto'),
          };
        }
        lastError = formatGatewayError(error, 'Erro ao consultar o provedor de texto');
      }
    }

    return { ok: false as const, error: lastError };
  },
};

export const visionAIProvider: VisionAIProvider = {
  async analyzeMedia({ systemPrompt, userPrompt, images, maxTokens = 2000 }) {
    try {
      const userParts: Array<
        { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
      > = [{ type: 'text', text: userPrompt }];
      for (const img of images.slice(0, 4)) {
        if (img.label) userParts.push({ type: 'text', text: `Referência visual: ${img.label}` });
        userParts.push({ type: 'image_url', image_url: { url: img.dataUrl } });
      }
      const response = await generateChatCompletion({
        model: VISION_MODEL,
        temperature: 0.25,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userParts },
        ],
      });
      const content = response.choices?.[0]?.message?.content;
      const text = typeof content === 'string' ? content.trim() : '';
      if (!text) return { ok: false, error: 'O provedor de visão não retornou análise.' };
      return { ok: true, text };
    } catch (error) {
      return { ok: false, error: formatGatewayError(error, 'Erro ao analisar mídia com IA de visão') };
    }
  },
};

export const embeddingProvider: EmbeddingProvider = {
  async embedTexts(texts) {
    if (texts.length === 0) return { ok: true, vectors: [] };
    try {
      const clipped = texts.map((t) => t.slice(0, 4000));
      const res = await generateEmbeddings({
        model: EMBEDDING_MODEL,
        input: clipped,
      });
      const vectors: number[][] = (res.data ?? []).map((item) =>
        Array.isArray(item.embedding) ? item.embedding : [],
      );
      if (vectors.length !== clipped.length) {
        return { ok: false, error: 'Quantidade de embeddings incompatível.' };
      }
      return { ok: true, vectors };
    } catch (error) {
      return { ok: false, error: formatGatewayError(error, 'Erro ao gerar embeddings semânticos') };
    }
  },
};

export const videoGenerationProvider: VideoGenerationProvider = {
  async startVideo(request) {
    if (!process.env.LOVABLE_API_KEY?.trim()) {
      return {
        ok: false,
        code: 'not_configured',
        error:
          'Motor de vídeo ainda não configurado neste ambiente. O briefing, roteiro, storyboard e direção já foram salvos e estão prontos.',
      };
    }

    const baseNegative = request.negativePrompt || INFLUENCER_VIDEO_NEGATIVE_PROMPT;

    try {
      const { submitOmniFirstVideo } = await import('@/lib/ai/omni-video.server');
      const submitted = await submitOmniFirstVideo({
        prompt: request.prompt.slice(0, 3500),
        aspectRatio: request.aspectRatio,
        durationSeconds: request.durationSeconds,
        imageBase64: request.productImage?.bytesBase64Encoded,
        imageMimeType: request.productImage?.mimeType ?? 'image/jpeg',
        negativePrompt: baseNegative,
        preferHighRes: true,
        exactDuration: true,
        preferVeo: request.preferVeo,
      });
      return {
        ok: true,
        jobId: submitted.jobId,
        provider: submitted.model.includes('veo') ? 'Clauthor Veo Cinema Engine' : 'Clauthor Omni Cinema Engine',
        model: submitted.model,
      };
    } catch (error) {
      console.error('[videoGenerationProvider.startVideo] Omni Flash chain failed', error);
      if (error instanceof RateLimitError || error instanceof PaymentRequiredError) {
        const directJobId = await startDirectGoogleVeoJob({
          prompt: request.prompt,
          aspectRatio: request.aspectRatio,
          durationSeconds: request.durationSeconds,
          productImage: request.productImage ?? null,
          negativePrompt: baseNegative,
        });
        if (directJobId) {
          return { ok: true, jobId: directJobId, provider: 'Google Direct Cinema Engine', model: 'veo-direct' };
        }
        return {
          ok: false,
          code: error instanceof RateLimitError ? 'rate_limit' : 'payment_required',
          error: formatGatewayError(error, 'Créditos de vídeo'),
        };
      }
    }

    return {
      ok: false,
      code: 'provider_error',
      error: 'Não foi possível confirmar o início do vídeo. Seu roteiro continua salvo; confira o histórico e o saldo antes de tentar novamente.',
    };
  },

  async pollVideo(jobId) {
    if (jobId.startsWith('gveo:')) {
      try {
        const res = await pollDirectGoogleVeoJob(jobId);
        if (res.status === 'processing') return { status: 'processing', jobId };
        if (res.status === 'failed') return { status: 'failed', jobId, error: res.error };
        const dl = await downloadDirectGoogleVeoVideo(res.downloadUri);
        return { status: 'completed', jobId, videoBytes: dl.bytes, contentType: dl.contentType };
      } catch (error) {
        return {
          status: 'failed',
          jobId,
          error: error instanceof Error ? error.message : 'Erro ao consultar vídeo no Google Direct.',
        };
      }
    }
    try {
      const raw = (await getVideo(jobId)) as {
        status?: 'queued' | 'in_progress' | 'completed' | 'failed';
        error?: { message?: string };
      };
      if (raw?.status === 'completed') {
        return { status: 'completed', jobId };
      }
      if (raw?.status === 'failed') {
        return { status: 'failed', jobId, error: raw.error?.message || 'A renderização de vídeo falhou no provedor.' };
      }
      return { status: raw?.status === 'in_progress' ? 'processing' : 'queued', jobId };
    } catch (error) {
      console.error('[videoGenerationProvider.pollVideo] error', jobId, error);
      return {
        status: 'failed',
        jobId,
        error: formatGatewayError(error, 'Erro ao consultar o status real da geração de vídeo'),
      };
    }
  },

  async downloadCompletedVideo(jobId) {
    if (jobId.startsWith('gveo:')) {
      const polled = await pollDirectGoogleVeoJob(jobId);
      if (polled.status !== 'completed') {
        throw new Error(polled.status === 'failed' ? polled.error : 'Vídeo ainda em processamento.');
      }
      return downloadDirectGoogleVeoVideo(polled.downloadUri);
    }
    const bin = await downloadVideo(jobId);
    const blob = await bin.blob();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { bytes, contentType: bin.contentType || 'video/mp4' };
  },
};

export const speechProvider: SpeechProvider = {
  async synthesize({ text, voice = 'Kore' }) {
    try {
      const bin = await generateSpeech({
        model: SPEECH_MODEL,
        contents: [{ role: 'user', parts: [{ text: text.slice(0, 1500) }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: voice,
              },
            },
          },
        },
      });
      const blob = await bin.blob();
      const buf = Buffer.from(await blob.arrayBuffer());
      const contentType = bin.contentType || 'audio/mpeg';
      return { ok: true, audioDataUrl: `data:${contentType};base64,${buf.toString('base64')}`, contentType };
    } catch (error) {
      return { ok: false, error: formatGatewayError(error, 'Não foi possível gerar a locução de áudio') };
    }
  },

  async transcribe({ audioBase64, mimeType, fileName }) {
    try {
      const buf = Buffer.from(audioBase64, 'base64');
      const file = new File([buf], fileName, { type: mimeType || 'audio/mpeg' });
      const res = await transcribeAudio({
        model: TRANSCRIBE_MODEL,
        file,
      });
      const text = typeof res === 'string' ? res.trim() : typeof res.text === 'string' ? res.text.trim() : '';
      if (!text) return { ok: false, error: 'Não foi possível transcrever fala audível neste arquivo.' };
      return { ok: true, text };
    } catch (error) {
      return { ok: false, error: formatGatewayError(error, 'Transcrição indisponível para este arquivo') };
    }
  },
};

export const musicProvider: MusicProvider = {
  getStatus() {
    return {
      ready: false,
      provider: 'Adapter pronto (Google Lyria / MusicLM)',
      note: 'A geração direta de trilha musical ainda não está habilitada no gateway atual; o Agente de Áudio entrega direção musical, BPM, instrumentação e cues de SFX prontos.',
    };
  },
};

export const storageProvider: StorageProvider = {
  async readJson<T>(path: string, fallback: T): Promise<T> {
    const admin = createServiceClient();
    const { data, error } = await admin.storage.from(STORAGE_BUCKET).download(path);
    if (error || !data) return fallback;
    try {
      const text = await data.text();
      return JSON.parse(text) as T;
    } catch {
      return fallback;
    }
  },

  async readJsonStrict<T>(path: string, fallback: T): Promise<T> {
    const {data,error}=await createServiceClient().storage.from(STORAGE_BUCKET).download(path);
    if (error) {
      const code=String((error as {statusCode?:string|number}).statusCode ?? '');
      if(code==='404'||/object not found/i.test(error.message)) return fallback;
      throw new Error('Não foi possível recuperar os dados. Nenhuma alteração foi gravada.');
    }
    if(!data) throw new Error('Dados temporariamente indisponíveis.');
    return JSON.parse(await data.text()) as T;
  },
  async withExclusiveWrite<T>(path:string,action:()=>Promise<T>):Promise<T>{
    const bucket=createServiceClient().storage.from(STORAGE_BUCKET);
    const lock=path+'.write-lock';
    for(let attempt=0;attempt<20;attempt++){
      const result=await bucket.upload(lock,new TextEncoder().encode(JSON.stringify({token:crypto.randomUUID(),createdAt:new Date().toISOString()})),{contentType:'application/json',upsert:false});
      if(!result.error){
        try{return await action();}
        finally {
          const released=await bucket.remove([lock]);
          if(released.error)throw new Error('Gravação não pôde ser desbloqueada. Aguarde a revisão antes de tentar novamente.');
        }
      }
      const code=String((result.error as {statusCode?:string|number}).statusCode??'');
      if(code!=='409'&&!/already exists|duplicate/i.test(result.error.message))throw new Error('Gravação segura indisponível. Nenhuma alteração foi iniciada.');
      await new Promise(resolve=>setTimeout(resolve,250));
    }
    throw new Error('Outro processo está salvando seus dados. Tente novamente mais tarde.');
  },
  async writeJson(path: string, value: unknown): Promise<void> {
    const admin = createServiceClient();
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    const { error } = await admin.storage.from(STORAGE_BUCKET).upload(path, bytes, {
      contentType: 'application/json',
      upsert: true,
    });
    if (error) throw new Error(`Falha ao salvar dados seguros (${error.message})`);
  },

  async uploadBinary(path: string, bytes: Uint8Array, contentType: string): Promise<void> {
    const admin = createServiceClient();
    const { error } = await admin.storage.from(STORAGE_BUCKET).upload(path, bytes, {
      contentType,
      upsert: true,
    });
    if (error) throw new Error(`Falha ao armazenar arquivo (${error.message})`);
  },

  async downloadBinary(path: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
    const admin = createServiceClient();
    const { data, error } = await admin.storage.from(STORAGE_BUCKET).download(path);
    if (error || !data) return null;
    const bytes = new Uint8Array(await data.arrayBuffer());
    return { bytes, contentType: data.type || 'application/octet-stream' };
  },

  async removeFiles(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    const admin = createServiceClient();
    await admin.storage.from(STORAGE_BUCKET).remove(paths);
  },

  async createSignedUrl(path: string, expiresInSeconds = 3600): Promise<string | null> {
    const admin = createServiceClient();
    const { data, error } = await admin.storage.from(STORAGE_BUCKET).createSignedUrl(path, expiresInSeconds);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  },
};

export function getProvidersAvailability(): ProviderAvailability {
  const hasGatewayKey = Boolean(process.env.LOVABLE_API_KEY?.trim());
  const hasGoogleKey = Boolean(process.env.GOOGLE_AI_STUDIO_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim());
  return {
    text: { ready: hasGatewayKey, provider: 'Clauthor AI Engine · Texto', model: TEXT_MODEL },
    vision: { ready: hasGatewayKey, provider: 'Clauthor AI Engine · Visão & OCR', model: VISION_MODEL },
    embeddings: { ready: hasGatewayKey, provider: 'Clauthor AI Engine · Memória Semântica', model: EMBEDDING_MODEL },
    video: {
      ready: hasGatewayKey,
      provider: 'Clauthor Cinema Engine',
      model: VIDEO_MODEL,
      note: hasGatewayKey
        ? 'Pronto para renderizar vídeos comerciais (9:16 e 16:9 com áudio nativo).'
        : 'Motor de renderização de vídeo aguardando ativação no servidor.',
    },
    speech: { ready: hasGatewayKey, provider: 'Clauthor AI Engine · Voz', model: SPEECH_MODEL },
    music: musicProvider.getStatus(),
    storage: { ready: Boolean(process.env.SUPABASE_URL), bucket: STORAGE_BUCKET },
    googleAiStudioKeyConfigured: hasGoogleKey,
  };
}
