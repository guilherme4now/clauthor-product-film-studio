import {
  generateImageWithFailover,
  isProviderInCooldown,
  loadBackupAICredentials,
  type ImageAspectRatio,
} from '@/lib/ai/ai-failover.server';
import type {
  EditImageInput,
  GenerateImageInput,
  GenerateImageResult,
  HealthCheckResult,
  ImageProvider,
  VariationInput,
} from './types';

const DEFAULT_MODEL = 'gemini-3-pro-image';
const ESTIMATED_UNIT_COST_USD = 0.04;

const LOGO_VECTOR_NOTICE =
  'Imagem gerada por IA (raster). Para uso profissional de logo em impressão ou grandes formatos, recomenda-se reconstrução vetorial (SVG/AI).';

export const nanoBananaImageProvider: ImageProvider = {
  id: 'nano-banana',
  name: 'Nano Banana / Gemini (Google)',
  capabilities: ['generate', 'edit', 'variations', 'reference_image', 'high_resolution'],

  async generate(input: GenerateImageInput): Promise<GenerateImageResult> {
    const aspect: ImageAspectRatio = input.aspectRatio ?? '1:1';
    const fullPrompt = input.negativePrompt
      ? `${input.prompt}\n\nSTRICT NEGATIVE: ${input.negativePrompt}`
      : input.prompt;

    const res = await generateImageWithFailover({
      prompt: fullPrompt,
      aspectRatio: aspect,
      referenceImageDataUrls: input.referenceImageDataUrls,
      referenceImageLabels: input.referenceImageLabels,
      strictGoogleNanoBanana: true,
    });

    if (!res.ok) {
      return {
        ok: false,
        providerId: this.id,
        providerName: this.name,
        code:
          res.code === 'rate_limited'
            ? 'rate_limited'
            : res.code === 'payment_required'
              ? 'payment_required'
              : 'provider_error',
        error: res.error,
      };
    }

    const isLogo = input.outputKind === 'logo';
    return {
      ok: true,
      providerId: this.id,
      providerName: this.name,
      model: res.model,
      imageDataUrl: res.imageDataUrl,
      estimatedCostUsd: ESTIMATED_UNIT_COST_USD,
      vectorReconstructionRecommended: isLogo,
      notice: isLogo ? LOGO_VECTOR_NOTICE : undefined,
    };
  },

  async edit(input: EditImageInput): Promise<GenerateImageResult> {
    const refs = [input.baseImageDataUrl, ...(input.referenceImageDataUrls ?? [])].filter(Boolean);
    return this.generate({
      prompt: `Edite preservando a essência visual da imagem base conforme a instrução: ${input.instruction}`,
      aspectRatio: input.aspectRatio ?? '1:1',
      referenceImageDataUrls: refs,
      referenceImageLabels: ['Imagem base para edição'],
      model: input.model,
    });
  },

  async createVariations(input: VariationInput): Promise<GenerateImageResult[]> {
    const count = Math.max(1, Math.min(8, Math.round(input.count)));
    const results: GenerateImageResult[] = [];
    for (let i = 0; i < count; i++) {
      const variationPrompt = `${input.prompt}\nDireção de variação #${i + 1}: explore composição ou silhueta distinta mantendo coerência com o briefing.`;
      const refs = input.baseImageDataUrl
        ? [input.baseImageDataUrl, ...(input.referenceImageDataUrls ?? [])]
        : input.referenceImageDataUrls;
      const item = await this.generate({
        prompt: variationPrompt,
        aspectRatio: input.aspectRatio ?? '1:1',
        referenceImageDataUrls: refs,
        model: input.model,
      });
      results.push(item);
    }
    return results;
  },

  async healthCheck(): Promise<HealthCheckResult> {
    const creds = await loadBackupAICredentials().catch(() => null);
    const hasGoogle = Boolean(creds?.googleGeminiKey?.trim());
    const hasLovable = Boolean(process.env.LOVABLE_API_KEY?.trim());
    const configured = hasGoogle || hasLovable;
    const inCooldown = isProviderInCooldown('google_gemini_direct') && !hasLovable;

    return {
      providerId: this.id,
      providerName: this.name,
      status: !configured ? 'not_configured' : inCooldown ? 'cooldown' : 'ready',
      configured,
      defaultModel: creds?.googleGeminiImageModel && creds.googleGeminiImageModel !== 'auto'
        ? creds.googleGeminiImageModel
        : DEFAULT_MODEL,
      capabilities: [...this.capabilities],
      estimatedUnitCostUsd: ESTIMATED_UNIT_COST_USD,
      message: !configured
        ? 'Não configurado: defina LOVABLE_API_KEY ou GOOGLE_AI_STUDIO_API_KEY no servidor.'
        : inCooldown
          ? 'Temporariamente em cooldown por limite de requisições.'
          : hasGoogle
            ? 'Configurado via Google AI Studio (Nano Banana) + Lovable AI Gateway.'
            : 'Configurado via Lovable AI Gateway (Gemini Image).',
    };
  },
};
