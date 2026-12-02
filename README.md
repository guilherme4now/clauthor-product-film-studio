# ClauThor

Plataforma de criação e gestão com times de agentes de IA construída com **TanStack Start + React + Vite + Supabase + Lovable AI Gateway**.

**Live app**: https://clauthor-product-film-studio.lovable.app  
**Lovable editor**: https://lovable.dev/projects/0a528196-5f93-4c02-ab33-f41744519b93

---

## Principais Funcionalidades

### 1. Vídeo Publicitário (`/space?view=ad-video`)
Criação cinematográfica de anúncios em vídeo orientada por chat e alimentada pela Biblioteca de Conhecimento:
- **8 Agentes Especializados** (`src/lib/ad-studio/types.ts` + `src/lib/ad-studio/ad-creative-service.server.ts`):
  1. Agente de Análise do Produto (com suporte a visão computacional para fotos enviadas)
  2. Agente de Público e Estratégia
  3. Agente de Direção Criativa
  4. Agente de Roteiro
  5. Agente de Storyboard
  6. Agente de Vídeo (prompts técnicos com preservação estrita do produto original)
  7. Agente de Áudio (locução, voz, trilha, SFX e mixagem)
  8. Agente de Controle de Qualidade (valida palavras proibidas, termos obrigatórios, fidelidade, CTA e legibilidade)
- **15 Presets Iniciais + Presets Personalizados**, incluindo o preset de referência **“Cinemático Neon Azul — Alta Energia”** (vertical 9:16, ~10s, câmera FPV, rastro de luz azul neon, contraste com luzes quentes, glow, lens flare, partículas, transições contínuas e trilha eletrônica).
- **8 Formatos com Área Segura Visual** (Reels, Stories, TikTok, Feed 4:5, Feed 1:1, YouTube 16:9, Shorts e Formato Personalizado) e durações de `6s`, `10s`, `15s` e `30s`.
- **Briefing + Storyboard editável antes da geração** com as 5 ações: `Editar briefing`, `Gerar outra ideia`, `Criar variação`, `Aprovar e gerar vídeo` e `Salvar como rascunho`, além de histórico de versões.
- **Geração real de vídeo (Google Veo 3.1) e locução real (Gemini TTS)** via servidor — nunca simula conclusão quando o provedor falha ou está indisponível.

### 2. Biblioteca de Conhecimento (`/space?view=library`)
Base inteligente com **RAG híbrido (semântico + lexical)** que alimenta automaticamente todos os agentes do ClauThor:
- **19 Categorias padrão + categorias personalizadas** (Produtos, Serviços, Marca, Identidade Visual, Campanhas, Anúncios de Referência, Roteiros, Públicos e Personas, Ofertas e Preços, FAQ e Suporte, Processos Internos, Documentos Comerciais, Jurídico e Compliance, Redes Sociais, Vídeos, Imagens, Áudios, Links e Páginas, Concorrentes e Mercado).
- **4 Modos de Ingestão**: Upload com drag & drop, importação segura de URL (com proteção SSRF), colar texto e formulário guiado.
- **Processamento Inteligente**: OCR de imagens via Gemini Vision, transcrição de áudio/vídeo via Gemini Transcribe, resumo, extração de entidades/tags, chunking automático e embeddings semânticos (`google/gemini-embedding-001`).
- **Gestão Estruturada de Produtos (18 campos)** com atalho 1-clique para abrir o **Vídeo Publicitário** e **Marcas (17 campos)** com paleta visual, tom de voz, palavras proibidas e CTA padrão.
- **Anti-alucinação & Auditoria**: exibe sempre **“Fontes utilizadas nesta resposta”**, detecta lacunas, conflitos (ex.: preços divergentes) e documentos desatualizados/duplicados, e responde explicitamente `“Não encontrei essa informação na sua biblioteca.”` quando o dado não existe.
- **Permissões granulares** (`private`, `team`, `brand`, `project`, `agents`), ranking “Conhecimento mais utilizado pelo ClauThor” e logs na tabela `audit_logs`.

### 3. Outros Módulos Preservados
- **Chat Unificado & Times de IA** (`run-squad.server.ts` agora consulta automaticamente a Biblioteca de Conhecimento e cita fontes)
- **Reels Studio 9:16 & Dualidade V2**
- **Pacote de Natal & Álbum de Produto no Chat** (exportação Reels, Stories e Feed)
- **Influencer IA com Veo**
- **Painel Admin completo com KPIs e Auditoria**

---

## Arquitetura de Provedores de IA (`src/lib/ai/providers.server.ts`)

Todas as integrações ficam isoladas no servidor por interfaces desacopladas (`TextAIProvider`, `VisionAIProvider`, `EmbeddingProvider`, `VideoGenerationProvider`, `SpeechProvider`, `MusicProvider`, `StorageProvider`). Nenhuma chave de API vai para o navegador.

| Capacidade | Modelo / Implementação | Status |
|---|---|---|
| Texto / Orquestração | `google/gemini-3.8-flash` (Lovable AI Gateway) | Ativo com `LOVABLE_API_KEY` |
| Visão / OCR | `google/gemini-2.5-flash` (Lovable AI Gateway) | Ativo com `LOVABLE_API_KEY` |
| Embeddings (RAG) | `google/gemini-embedding-001` (Lovable AI Gateway) | Ativo com `LOVABLE_API_KEY` |
| Geração de Vídeo | `google/veo-3.1-fast` (Lovable AI Gateway) | Ativo com `LOVABLE_API_KEY` (4s/6s/8s por clipe, 9:16 ou 16:9) |
| Locução TTS & Transcrição | `google/gemini-2.5-flash-tts` / `google/gemini-3.5-transcribe` | Ativo com `LOVABLE_API_KEY` |
| Música Generativa | `MusicProvider` (adaptador explícito) | Não habilitado no gateway (retorna status honesto; direção musical vai no briefing) |
| Armazenamento Privado | Supabase Storage bucket `squad-attachments` (`${userId}/...`) | Ativo com `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` |

> **Nota sobre Schema de Banco (Lovable)**: Por regra de sincronização com o Lovable, este repositório não altera `supabase/migrations/` manualmente. A Biblioteca de Conhecimento e o Vídeo Publicitário persistem com isolamento estrito por usuário no Storage privado do Supabase + logs na tabela existente `audit_logs`. Caso deseje evoluir para tabelas SQL + `pgvector` nativas pelo editor do Lovable, use o blueprint em [`docs/optional-knowledge-pgvector-schema.sql`](./docs/optional-knowledge-pgvector-schema.sql).

---

## Variáveis de Ambiente

Configure no Lovable (Secrets) ou no `.env` local (nunca faça commit de segredos):

```bash
# Supabase
SUPABASE_URL=https://<seu-projeto>.supabase.co
SUPABASE_PUBLISHABLE_KEY=<anon-or-publishable-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>

# Gateway de IA (Google Gemini, Vision, Embeddings, TTS, Transcribe e Veo 3.1)
LOVABLE_API_KEY=<lovable-ai-gateway-key>
```

---

## Desenvolvimento Local e Testes

```sh
git clone <this-repository-url>
cd clauthor-product-film-studio
bun install
bun run dev
```

Verificações de qualidade:

```sh
./node_modules/.bin/tsc --noEmit
bun run test
bun run build
```

## Fluxo GitHub ↔ Lovable

- Commits enviados para a branch `main` sincronizam automaticamente com o editor do Lovable.
- Evite `force push`, `rebase` ou `amend` em commits já publicados.
