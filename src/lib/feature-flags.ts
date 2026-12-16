/**
 * Central feature flags for Clauthor's gradual Branding Platform rollout.
 *
 * - Safe defaults keep production stable while incomplete/experimental features stay gated.
 * - Flags can be toggled via environment variables (`VITE_FF_<KEY>` or `FF_<KEY>` with "true"/"false")
 *   or overridden in tests via `setFeatureFlagOverride`.
 */

export type FeatureFlagKey =
  | 'brandingV2Naming'
  | 'brandDnaVersioning'
  | 'referenceLibrary'
  | 'adminReferenceGridCropper'
  | 'retrievalFirstCache'
  | 'logoTwoPhaseWorkflow'
  | 'brandConsistencyChecker'
  | 'socialMatrix15'
  | 'connectorHub'
  | 'experimentalImageProviders';

export type FeatureFlagDefinition = {
  key: FeatureFlagKey;
  envName: string;
  defaultEnabled: boolean;
  description: string;
};

export const FEATURE_FLAG_DEFINITIONS: Record<FeatureFlagKey, FeatureFlagDefinition> = {
  brandingV2Naming: {
    key: 'brandingV2Naming',
    envName: 'FF_BRANDING_V2_NAMING',
    defaultEnabled: true,
    description: 'Etapa de naming enriquecida (segmento, palavras obrigatórias/proibidas, significado, risco genérico, slogans).',
  },
  brandDnaVersioning: {
    key: 'brandDnaVersioning',
    envName: 'FF_BRAND_DNA_VERSIONING',
    defaultEnabled: true,
    description: 'Brand DNA estruturado com histórico de versões e restauração.',
  },
  referenceLibrary: {
    key: 'referenceLibrary',
    envName: 'FF_REFERENCE_LIBRARY',
    defaultEnabled: true,
    description: 'Biblioteca persistente em 3 áreas (plataforma, privado do cliente, resultados) com busca semântica.',
  },
  adminReferenceGridCropper: {
    key: 'adminReferenceGridCropper',
    envName: 'FF_ADMIN_REFERENCE_GRID_CROPPER',
    defaultEnabled: true,
    description: 'Ferramenta administrativa para recortar imagens com múltiplos posts (3x3, 3x4) e gerar direção visual.',
  },
  retrievalFirstCache: {
    key: 'retrievalFirstCache',
    envName: 'FF_RETRIEVAL_FIRST_CACHE',
    defaultEnabled: true,
    description: 'Estratégia retrieval-first, cache determinístico de gerações e painel de economia de custos.',
  },
  logoTwoPhaseWorkflow: {
    key: 'logoTwoPhaseWorkflow',
    envName: 'FF_LOGO_TWO_PHASE_WORKFLOW',
    defaultEnabled: true,
    description: 'Criação de logo em Fase A (exploração de símbolo sem texto) e Fase B (refinamento + 11 aplicações).',
  },
  brandConsistencyChecker: {
    key: 'brandConsistencyChecker',
    envName: 'FF_BRAND_CONSISTENCY_CHECKER',
    defaultEnabled: true,
    description: 'Verificador automático de consistência visual e aderência ao Brand DNA.',
  },
  socialMatrix15: {
    key: 'socialMatrix15',
    envName: 'FF_SOCIAL_MATRIX_15',
    defaultEnabled: true,
    description: 'Matriz editável de 15 artes sociais com legendas completas e calendário editorial.',
  },
  connectorHub: {
    key: 'connectorHub',
    envName: 'FF_CONNECTOR_HUB',
    defaultEnabled: true,
    description: 'Hub de plugins e conectores estilo MCP com permissões e aprovação humana.',
  },
  experimentalImageProviders: {
    key: 'experimentalImageProviders',
    envName: 'FF_EXPERIMENTAL_IMAGE_PROVIDERS',
    defaultEnabled: false,
    description: 'Habilita seleção direta de adapters de imagem externos adicionais (Ideogram, Replicate, Fal.ai, Firefly) quando configurados.',
  },
};

const runtimeOverrides = new Map<FeatureFlagKey, boolean>();

function readEnvFlag(envName: string): boolean | undefined {
  const readRaw = (key: string): string | undefined => {
    if (typeof process !== 'undefined' && process.env && key in process.env) {
      return process.env[key];
    }
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    if (metaEnv && key in metaEnv) {
      return metaEnv[key];
    }
    return undefined;
  };

  const raw = readRaw(envName) ?? readRaw(`VITE_${envName}`);
  if (raw === undefined) return undefined;
  const normalized = raw.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return undefined;
}

export function isFeatureEnabled(key: FeatureFlagKey): boolean {
  if (runtimeOverrides.has(key)) {
    return runtimeOverrides.get(key)!;
  }
  const def = FEATURE_FLAG_DEFINITIONS[key];
  const fromEnv = readEnvFlag(def.envName);
  return fromEnv ?? def.defaultEnabled;
}

export function getAllFeatureFlags(): Record<FeatureFlagKey, boolean> {
  const out = {} as Record<FeatureFlagKey, boolean>;
  for (const key of Object.keys(FEATURE_FLAG_DEFINITIONS) as FeatureFlagKey[]) {
    out[key] = isFeatureEnabled(key);
  }
  return out;
}

export function setFeatureFlagOverride(key: FeatureFlagKey, value: boolean | null): void {
  if (value === null) {
    runtimeOverrides.delete(key);
  } else {
    runtimeOverrides.set(key, value);
  }
}

export function resetFeatureFlagOverrides(): void {
  runtimeOverrides.clear();
}
