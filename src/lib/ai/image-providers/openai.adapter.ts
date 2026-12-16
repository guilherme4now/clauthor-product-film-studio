import { env } from '@/lib/backend/clients.server';
import { loadBackupAICredentials } from '@/lib/ai/ai-failover.server';
import type {
  EditImageInput,
  GenerateImageInput,
  GenerateImageResult,
  HealthCheckResult,
  ImageProvider,
  VariationInput,
} from './types';

const DEFAULT_MODEL = 'gpt-image-1';
const ESTIMATED_UNIT_COST_USD = 0.06;

async function resolveOpenAiKey(): Promise<string | null> {
  const fromEnv = env('OPENAI_API_KEY')?.trim();
  if (fromEnv) return fromEnv;
  const creds = await loadBackupAICredentials().catch(() => null);
  return creds?.openaiKey?.trim() || null;
}

function mapAspectToOpenAiSize(aspect?: GenerateImageInput['aspectRatio']): string {
  if (aspect === '9:16' || aspect === '4:5') return '1024x1536';
  if (aspect === '16:9') return '1536x1024';
  return '1024x1024';
}

export const openaiImageProvider: ImageProvider = {
  id: 'openai-images',
  name: 'OpenAI Images',
  capabilities: ['generate', 'variations', 'high_resolution', 'text_rendering'],

  async generate(input: GenerateImageInput): Promise<GenerateImageResult> {
    const apiKey = await resolveOpenAiKey();
    if (!apiKey) {
      return {
        ok: false,
        providerId: this.id,
        providerName: this.name,
        code: 'not_configured',
        error: 'OpenAI Images não configurado: adicione OPENAI_API_KEY nas secrets do servidor ou no Admin → APIs.',
      };
    }

    const model = input.model || DEFAULT_MODEL;
    try {
      const response = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          prompt: input.prompt.slice(0, 4000),
          size: mapAspectToOpenAiSize(input.aspectRatio),
          n: 1,
        }),
        signal: AbortSignal.timeout(45_000),
      });

      if (response.status === 429) {
        return {
          ok: false,
          providerId: this.id,
          providerName: this.name,
          code: 'rate_limited',
          error: 'Limite de requisições atingido no provedor OpenAI Images.',
        };
      }

      if (!response.ok) {
        return {
          ok: false,
          providerId: this.id,
          providerName: this.name,
          code: 'provider_error',
          error: `OpenAI Images retornou HTTP ${response.status}.`,
        };
      }

      const payload = (await response.json()) as {
        data?: Array<{ b64_json?: string; url?: string }>;
      };
      const first = payload.data?.[0];
      const imageDataUrl = first?.b64_json
        ? `data:image/png;base64,${first.b64_json}`
        : first?.url || '';

      if (!imageDataUrl) {
        return {
          ok: false,
          providerId: this.id,
          providerName: this.name,
          code: 'provider_error',
          error: 'OpenAI Images não retornou dados de imagem.',
        };
      }

      return {
        ok: true,
        providerId: this.id,
        providerName: this.name,
        model,
        imageDataUrl,
        estimatedCostUsd: ESTIMATED_UNIT_COST_USD,
        vectorReconstructionRecommended: input.outputKind === 'logo',
      };
    } catch (err) {
      return {
        ok: false,
        providerId: this.id,
        providerName: this.name,
        code: 'provider_error',
        error: err instanceof Error ? err.message : 'Erro ao conectar com OpenAI Images.',
      };
    }
  },

  async edit(input: EditImageInput): Promise<GenerateImageResult> {
    const apiKey = await resolveOpenAiKey();
    if (!apiKey) {
      return {
        ok: false,
        providerId: this.id,
        providerName: this.name,
        code: 'not_configured',
        error: 'OpenAI Images não configurado no servidor.',
      };
    }
    return this.generate({
      prompt: `Adaptação solicitada sobre referência anterior: ${input.instruction}`,
      aspectRatio: input.aspectRatio,
      model: input.model,
    });
  },

  async createVariations(input: VariationInput): Promise<GenerateImageResult[]> {
    const count = Math.max(1, Math.min(6, Math.round(input.count)));
    const out: GenerateImageResult[] = [];
    for (let i = 0; i < count; i++) {
      const res = await this.generate({
        prompt: `${input.prompt} (variação criativa #${i + 1})`,
        aspectRatio: input.aspectRatio,
        model: input.model,
      });
      out.push(res);
      if (!res.ok && res.code === 'not_configured') break;
    }
    return out;
  },

  async healthCheck(): Promise<HealthCheckResult> {
    const configured = Boolean(await resolveOpenAiKey());
    return {
      providerId: this.id,
      providerName: this.name,
      status: configured ? 'ready' : 'not_configured',
      configured,
      defaultModel: DEFAULT_MODEL,
      capabilities: [...this.capabilities],
      estimatedUnitCostUsd: ESTIMATED_UNIT_COST_USD,
      message: configured
        ? 'Configurado via OPENAI_API_KEY no servidor.'
        : 'Não configurado: adicione OPENAI_API_KEY nas secrets do servidor.',
    };
  },
};
