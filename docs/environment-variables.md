# Variáveis de Ambiente e Feature Flags

Veja o template completo sem valores reais em `.env.example`.

## 1. Regras de Segurança

- Variáveis com prefixo `VITE_` são embutidas no bundle do navegador — **nunca** coloque chaves secretas com `VITE_`.
- `LOVABLE_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, tokens de provedores de imagem, pagamentos e conectores ficam **exclusivamente** no servidor (Lovable Secrets / variáveis de ambiente do runtime).
- Nunca registre valores de secrets em logs ou respostas de API.

## 2. Variáveis Principais

### Supabase (Obrigatórias)
- `VITE_SUPABASE_URL` / `SUPABASE_URL`: URL do projeto Supabase.
- `VITE_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_ANON_KEY`: chave pública anon/publishable.
- `SUPABASE_SERVICE_ROLE_KEY`: chave de serviço usada apenas em `*.server.ts`.

### IA & Provedores de Imagem
- `LOVABLE_API_KEY`: chave do Lovable AI Gateway (roteamento principal para Gemini / Nano Banana).
- `GOOGLE_AI_STUDIO_API_KEY` ou `GEMINI_API_KEY`: opcional, fallback direto para Gemini.
- `OPENAI_API_KEY`: opcional, ativa o adapter `openai-images`.
- `IDEOGRAM_API_KEY`, `REPLICATE_API_TOKEN`, `FAL_KEY`, `ADOBE_FIREFLY_CLIENT_ID`, `ADOBE_FIREFLY_CLIENT_SECRET`: opcionais para adapters externos futuros (sem essas chaves, os adapters reportam honestamente *não configurado*).

### Conectores Externos (Connector Hub — Todos Opcionais)
- `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`
- `FIGMA_ACCESS_TOKEN`
- `GITHUB_TOKEN`
- `CLOUDINARY_URL`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
- `POSTIZ_API_KEY`, `META_ACCESS_TOKEN`
- `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_WEBHOOK_SECRET`
- `PEXELS_API_KEY`, `UNSPLASH_ACCESS_KEY`

### Pagamentos e Serviços Legados
- `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- `INFOSIMPLES_API_TOKEN`
- `SHERLOCK_POC_URL`, `SHERLOCK_POC_TOKEN`

## 3. Feature Flags (`src/lib/feature-flags.ts`)

Cada flag aceita `"true"` ou `"false"` via `FF_<NOME>` (servidor) ou `VITE_FF_<NOME>` (cliente):

| Flag | Padrão | Finalidade |
|---|---|---|
| `FF_BRANDING_V2_NAMING` | `true` | Naming v2 estruturado com significado, pronúncia, risco genérico e slogans |
| `FF_BRAND_DNA_VERSIONING` | `true` | Brand DNA persistente com versões e restauração |
| `FF_REFERENCE_LIBRARY` | `true` | Biblioteca em 3 áreas com busca semântica e regras de licença/privacidade |
| `FF_ADMIN_REFERENCE_GRID_CROPPER` | `true` | Recorte administrativo de grades multi-post (3×3 / 3×4) e direção visual |
| `FF_RETRIEVAL_FIRST_CACHE` | `true` | Orquestrador retrieval-first, cache determinístico e telemetria de custos |
| `FF_LOGO_TWO_PHASE_WORKFLOW` | `true` | Logo em Fase A (símbolos) e Fase B (refinamento + 11 aplicações) |
| `FF_BRAND_CONSISTENCY_CHECKER` | `true` | Verificador automático de consistência da marca (11 critérios) |
| `FF_SOCIAL_MATRIX_15` | `true` | Matriz editável de 15 artes sociais, legendas e calendário |
| `FF_CONNECTOR_HUB` | `true` | Hub de plugins com permissões, limites e aprovação humana |
| `FF_EXPERIMENTAL_IMAGE_PROVIDERS` | `false` | Habilita seleção direta de adapters externos experimentais quando configurados |
