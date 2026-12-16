# Provedores de IA e Camada de Adapters de Imagem

Para evitar dependência de um único modelo de imagem, o Clauthor adota uma camada de adapters desacoplada em `src/lib/ai/image-providers/`.

## 1. Interface Comum (`src/lib/ai/image-providers/types.ts`)

```ts
export interface ImageProvider {
  id: string;
  name: string;
  capabilities: ImageProviderCapability[];
  generate(input: GenerateImageInput): Promise<GenerateImageResult>;
  edit(input: EditImageInput): Promise<GenerateImageResult>;
  createVariations(input: VariationInput): Promise<GenerateImageResult[]>;
  healthCheck(): Promise<HealthCheckResult>;
}
```

## 2. Adapters Registrados (`src/lib/ai/image-providers/registry.server.ts`)

| ID | Provedor | Arquivo | Variável de Ambiente | Papel |
|---|---|---|---|---|
| `nano-banana` | Nano Banana / Gemini (Lovable AI Gateway) | `nano-banana.adapter.ts` | `LOVABLE_API_KEY` (ou `GOOGLE_AI_STUDIO_API_KEY` / `GEMINI_API_KEY`) | Motor padrão de exploração visual, logos conceituais e artes sociais |
| `openai-images` | OpenAI Images (`gpt-image-1`) | `openai.adapter.ts` | `OPENAI_API_KEY` | Geração e variação alternativa quando configurado |
| `ideogram` | Ideogram | `external-adapters.server.ts` | `IDEOGRAM_API_KEY` | Preparado para tipografia/layouts; reporta "não configurado" sem chave |
| `replicate` | Replicate | `external-adapters.server.ts` | `REPLICATE_API_TOKEN` | Preparado para modelos open-weight; reporta "não configurado" sem chave |
| `fal-ai` | Fal.ai | `external-adapters.server.ts` | `FAL_KEY` | Preparado para inferência rápida; reporta "não configurado" sem chave |
| `adobe-firefly` | Adobe Firefly | `external-adapters.server.ts` | `ADOBE_FIREFLY_CLIENT_ID` + `ADOBE_FIREFLY_CLIENT_SECRET` | Preparado para pipelines comerciais; reporta "não configurado" sem credenciais |

## 3. Diretrizes de Honestidade e Segurança

- **Zero integrações falsas**: quando não há credencial no servidor, `healthCheck()` retorna `{ ok: false, configured: false, message: 'Não configurado...' }` e `generate()` lança `ProviderNotConfiguredError`.
- **Segredos somente no servidor**: nenhuma chave API é enviada ao navegador ou gravada em logs.
- **Reconstrução em vetor para logos**: o Nano Banana/Gemini atua na exploração de símbolos; o sistema informa explicitamente (`VECTOR_RECONSTRUCTION_DISCLAIMER`) que uma imagem gerada por IA pode exigir reconstrução vetorial profissional, e aplica a tipografia separadamente em `logo-workflow.ts`.
- **Fidelidade biométrica preservada**: geradores baseados em foto de pessoa continuam aplicando `MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE` e `MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE` (`src/test/biometric-fidelity-rule.test.ts`).
