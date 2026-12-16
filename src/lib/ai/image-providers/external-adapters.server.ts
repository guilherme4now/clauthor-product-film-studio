/**
 * Honest server-side adapters for Ideogram, Replicate, Fal.ai, and Adobe Firefly.
 * Never fake integrations: when credentials are absent in server secrets,
 * every adapter returns `status: 'not_configured'` / `code: 'not_configured'`.
 */
import { env } from '@/lib/backend/clients.server';
import type {
  EditImageInput,
  GenerateImageInput,
  GenerateImageResult,
  HealthCheckResult,
  ImageProvider,
  ImageProviderCapability,
  VariationInput,
} from './types';

function createExternalProviderAdapter(spec: {
  id: string;
  name: string;
  defaultModel: string;
  envVars: string[];
  capabilities: ImageProviderCapability[];
  estimatedUnitCostUsd: number;
  endpointHint: string;
}): ImageProvider {
  const isConfigured = () => spec.envVars.every((key) => Boolean(env(key)?.trim()));
  const missingMsg = () =>
    `${spec.name} não configurado: defina ${spec.envVars.join(' e ')} nas secrets seguras do servidor.`;

  return {
    id: spec.id,
    name: spec.name,
    capabilities: spec.capabilities,

    async generate(input: GenerateImageInput): Promise<GenerateImageResult> {
      if (!isConfigured()) {
        return {
          ok: false,
          providerId: spec.id,
          providerName: spec.name,
          code: 'not_configured',
          error: missingMsg(),
        };
      }
      return {
        ok: false,
        providerId: spec.id,
        providerName: spec.name,
        code: 'unsupported',
        error: `Adapter ${spec.name} detectou credenciais configuradas (${spec.endpointHint}), mas a execução direta requer ativação da feature flag FF_EXPERIMENTAL_IMAGE_PROVIDERS e validação de endpoint.`,
      };
    },

    async edit(_input: EditImageInput): Promise<GenerateImageResult> {
      return {
        ok: false,
        providerId: spec.id,
        providerName: spec.name,
        code: isConfigured() ? 'unsupported' : 'not_configured',
        error: isConfigured() ? `Edição direta ainda não habilitada para ${spec.name}.` : missingMsg(),
      };
    },

    async createVariations(input: VariationInput): Promise<GenerateImageResult[]> {
      return [
        await this.generate({
          prompt: input.prompt,
          aspectRatio: input.aspectRatio,
          model: input.model,
        }),
      ];
    },

    async healthCheck(): Promise<HealthCheckResult> {
      const configured = isConfigured();
      return {
        providerId: spec.id,
        providerName: spec.name,
        status: configured ? 'ready' : 'not_configured',
        configured,
        experimental: true,
        defaultModel: spec.defaultModel,
        capabilities: [...spec.capabilities],
        estimatedUnitCostUsd: spec.estimatedUnitCostUsd,
        message: configured
          ? `Credenciais detectadas no servidor (${spec.envVars.join(', ')}).`
          : missingMsg(),
      };
    },
  };
}

export const ideogramImageProvider = createExternalProviderAdapter({
  id: 'ideogram',
  name: 'Ideogram',
  defaultModel: 'ideogram-v3',
  envVars: ['IDEOGRAM_API_KEY'],
  capabilities: ['generate', 'variations', 'text_rendering'],
  estimatedUnitCostUsd: 0.05,
  endpointHint: 'api.ideogram.ai',
});

export const replicateImageProvider = createExternalProviderAdapter({
  id: 'replicate',
  name: 'Replicate',
  defaultModel: 'black-forest-labs/flux-1.1-pro',
  envVars: ['REPLICATE_API_TOKEN'],
  capabilities: ['generate', 'edit', 'variations'],
  estimatedUnitCostUsd: 0.04,
  endpointHint: 'api.replicate.com',
});

export const falImageProvider = createExternalProviderAdapter({
  id: 'fal-ai',
  name: 'Fal.ai',
  defaultModel: 'fal-ai/flux-pro/v1.1',
  envVars: ['FAL_KEY'],
  capabilities: ['generate', 'edit', 'variations', 'high_resolution'],
  estimatedUnitCostUsd: 0.035,
  endpointHint: 'fal.run',
});

export const fireflyImageProvider = createExternalProviderAdapter({
  id: 'adobe-firefly',
  name: 'Adobe Firefly',
  defaultModel: 'firefly-image-3',
  envVars: ['ADOBE_FIREFLY_CLIENT_ID', 'ADOBE_FIREFLY_CLIENT_SECRET'],
  capabilities: ['generate', 'edit', 'variations', 'reference_image'],
  estimatedUnitCostUsd: 0.07,
  endpointHint: 'firefly-api.adobe.io',
});
