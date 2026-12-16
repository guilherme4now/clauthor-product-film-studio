/**
 * Decoupled Image Provider Adapter Layer (Seção 13).
 *
 * Keeps Clauthor independent of any single image generation model.
 * Adapters NEVER fake integrations: when server credentials are missing,
 * they explicitly report `not_configured` and never expose secrets to clients or logs.
 */

export type ImageProviderCapability =
  | 'generate'
  | 'edit'
  | 'variations'
  | 'reference_image'
  | 'high_resolution'
  | 'text_rendering';

export type ImageAspectRatioOption = '1:1' | '4:5' | '9:16' | '16:9';

export type GenerateImageInput = {
  prompt: string;
  negativePrompt?: string;
  aspectRatio?: ImageAspectRatioOption;
  referenceImageDataUrls?: string[];
  referenceImageLabels?: string[];
  styleHint?: string;
  model?: string;
  outputKind?: 'logo' | 'social_post' | 'mockup' | 'graphic_material' | 'exploration';
};

export type EditImageInput = {
  baseImageDataUrl: string;
  instruction: string;
  aspectRatio?: ImageAspectRatioOption;
  referenceImageDataUrls?: string[];
  model?: string;
};

export type VariationInput = {
  baseImageDataUrl?: string;
  prompt: string;
  count: number;
  aspectRatio?: ImageAspectRatioOption;
  referenceImageDataUrls?: string[];
  model?: string;
};

export type GenerateImageResult =
  | {
      ok: true;
      providerId: string;
      providerName: string;
      model: string;
      imageDataUrl: string;
      estimatedCostUsd: number;
      vectorReconstructionRecommended?: boolean;
      notice?: string;
    }
  | {
      ok: false;
      providerId: string;
      providerName: string;
      code: 'not_configured' | 'rate_limited' | 'payment_required' | 'unsupported' | 'provider_error';
      error: string;
    };

export type HealthCheckResult = {
  providerId: string;
  providerName: string;
  status: 'ready' | 'not_configured' | 'error' | 'cooldown';
  configured: boolean;
  experimental?: boolean;
  defaultModel: string;
  capabilities: ImageProviderCapability[];
  estimatedUnitCostUsd: number;
  message: string;
};

export interface ImageProvider {
  id: string;
  name: string;
  capabilities: ImageProviderCapability[];
  generate(input: GenerateImageInput): Promise<GenerateImageResult>;
  edit(input: EditImageInput): Promise<GenerateImageResult>;
  createVariations(input: VariationInput): Promise<GenerateImageResult[]>;
  healthCheck(): Promise<HealthCheckResult>;
}
