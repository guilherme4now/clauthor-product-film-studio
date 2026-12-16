import { isFeatureEnabled } from '@/lib/feature-flags';
import {
  falImageProvider,
  fireflyImageProvider,
  ideogramImageProvider,
  replicateImageProvider,
} from './external-adapters.server';
import { nanoBananaImageProvider } from './nano-banana.adapter';
import { openaiImageProvider } from './openai.adapter';
import type { HealthCheckResult, ImageProvider } from './types';

const ALL_IMAGE_PROVIDERS: readonly ImageProvider[] = [
  nanoBananaImageProvider,
  openaiImageProvider,
  ideogramImageProvider,
  replicateImageProvider,
  falImageProvider,
  fireflyImageProvider,
];

const PROVIDER_MAP = new Map<string, ImageProvider>(
  ALL_IMAGE_PROVIDERS.map((p) => [p.id, p]),
);

export function listImageProviders(): readonly ImageProvider[] {
  return ALL_IMAGE_PROVIDERS;
}

export function getImageProvider(id: string): ImageProvider | null {
  return PROVIDER_MAP.get(id) ?? null;
}

/**
 * Resolves the active provider for a request.
 * Defaults to Nano Banana / Gemini; experimental providers require `experimentalImageProviders` flag.
 */
export function resolveActiveImageProvider(preferredId?: string): ImageProvider {
  if (!preferredId || preferredId === 'nano-banana') {
    return nanoBananaImageProvider;
  }
  const found = PROVIDER_MAP.get(preferredId);
  if (!found) return nanoBananaImageProvider;
  if (found.id !== 'openai-images' && !isFeatureEnabled('experimentalImageProviders')) {
    return nanoBananaImageProvider;
  }
  return found;
}

export async function getImageProvidersHealth(): Promise<HealthCheckResult[]> {
  return Promise.all(ALL_IMAGE_PROVIDERS.map((p) => p.healthCheck()));
}
