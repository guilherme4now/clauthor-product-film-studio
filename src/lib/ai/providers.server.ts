import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  downloadVideo,
  generateChatCompletion,
  generateEmbeddings,
  generateSpeech,
  generateVideo,
  getVideo,
  transcribeAudio,
  type VeoInlineMedia,
} from '@lovable.dev/ai-gateway';
import { createServiceClient } from '@/lib/backend/clients.server';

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
  uploadBinary(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  downloadBinary(path: string): Promise<{ bytes: Uint8Array; contentType: string } | null>;
  removeFiles(paths: string[]): Promise<void>;
  createSignedUrl(path: string, expiresInSeconds?: number): Promise<string | null>;
}

const TEXT_MODEL = 'google/gemini-3.8-flash';
const VISION_MODEL = 'google/gemini-2.5-flash';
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

function extractJsonBlock(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) return raw.slice(firstBrace, lastBrace + 1);
  return raw.trim();
}

export const textAIProvider: TextAIProvider = {
  async generateText({ systemPrompt, userPrompt, maxTokens = 2400, temperature = 0.4 }) {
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
      const content = response.choices?.[0]?.message?.content;
      const text = typeof content === 'string' ? content.trim() : '';
      if (!text) return { ok: false, error: 'A IA não retornou resposta para esta etapa.' };
      return { ok: true, text };
    } catch (error) {
      return { ok: false, error: formatGatewayError(error, 'Erro ao consultar o provedor de texto') };
    }
  },

  async generateJson<T>(input: {
    systemPrompt: string;
    userPrompt: string;
    maxTokens?: number;
    temperature?: number;
  }) {
    const { systemPrompt, userPrompt, maxTokens = 3200, temperature = 0.35 } = input;
    const res = await this.generateText({
      systemPrompt: `${systemPrompt}\n\nIMPORTANTE: Responda EXCLUSIVAMENTE com um JSON válido, sem markdown extra e sem texto fora do objeto JSON.`,
      userPrompt,
      maxTokens,
      temperature,
    });
    if (!res.ok) return res;
    try {
      const parsed = JSON.parse(extractJsonBlock(res.text)) as T;
      return { ok: true as const, data: parsed, rawText: res.text };
    } catch {
      return { ok: false as const, error: 'A IA retornou uma estrutura inválida. Tente gerar novamente.' };
    }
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
          'Gateway de vídeo (LOVABLE_API_KEY / Veo 3.1) ainda não configurado neste ambiente. O briefing, roteiro, storyboard e prompts técnicos já foram salvos e estão prontos.',
      };
    }
    try {
      const job = await generateVideo({
        model: VIDEO_MODEL,
        instances: [
          request.productImage
            ? { prompt: request.prompt.slice(0, 3500), image: request.productImage }
            : { prompt: request.prompt.slice(0, 3500) },
        ],
        parameters: {
          aspectRatio: request.aspectRatio,
          durationSeconds: request.durationSeconds,
          resolution: '1080p',
          personGeneration: 'allow_adult',
          sampleCount: 1,
          generateAudio: true,
          enhancePrompt: true,
          negativePrompt:
            request.negativePrompt ||
            'distorted product logo, altered packaging, misspelled brand label, watermarks, low quality, deformed hands, jitter',
        },
      });
      if (!job.id) {
        return { ok: false, code: 'provider_error', error: 'O provedor Veo 3.1 não retornou identificador do trabalho.' };
      }
      return { ok: true, jobId: job.id, provider: 'Lovable AI Gateway · Google Veo 3.1', model: VIDEO_MODEL };
    } catch (error) {
      if (error instanceof RateLimitError) {
        return { ok: false, code: 'rate_limit', error: formatGatewayError(error, 'Limite de vídeo') };
      }
      if (error instanceof PaymentRequiredError) {
        return { ok: false, code: 'payment_required', error: formatGatewayError(error, 'Créditos de vídeo') };
      }
      return {
        ok: false,
        code: 'provider_error',
        error: formatGatewayError(error, 'Não foi possível iniciar a geração real de vídeo no Veo 3.1'),
      };
    }
  },

  async pollVideo(jobId) {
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
      return {
        status: 'failed',
        jobId,
        error: formatGatewayError(error, 'Erro ao consultar o status real da geração de vídeo'),
      };
    }
  },

  async downloadCompletedVideo(jobId) {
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
    text: { ready: hasGatewayKey, provider: 'Lovable AI Gateway · Google Gemini', model: TEXT_MODEL },
    vision: { ready: hasGatewayKey, provider: 'Lovable AI Gateway · Gemini Vision & OCR', model: VISION_MODEL },
    embeddings: { ready: hasGatewayKey, provider: 'Lovable AI Gateway · Gemini Embedding', model: EMBEDDING_MODEL },
    video: {
      ready: hasGatewayKey,
      provider: 'Lovable AI Gateway · Google Veo 3.1',
      model: VIDEO_MODEL,
      note: hasGatewayKey
        ? 'Pronto para gerar vídeos reais via Google Veo 3.1 (9:16 e 16:9, até 8s por cena com áudio nativo).'
        : 'Configure LOVABLE_API_KEY no servidor para habilitar renderização real de vídeo no Veo 3.1.',
    },
    speech: { ready: hasGatewayKey, provider: 'Lovable AI Gateway · Gemini TTS', model: SPEECH_MODEL },
    music: musicProvider.getStatus(),
    storage: { ready: Boolean(process.env.SUPABASE_URL), bucket: STORAGE_BUCKET },
    googleAiStudioKeyConfigured: hasGoogleKey,
  };
}
