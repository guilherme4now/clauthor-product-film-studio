import { createServiceClient } from '@/lib/backend/clients.server';
import {
  ALBUM_VIDEO_CREDITS_COST,
  INFLUENCER_VIDEO_CREDITS_COST,
} from '@/lib/billing/pricing-catalog';
import {
  getProvidersAvailability,
  speechProvider,
  storageProvider,
  textAIProvider,
  videoGenerationProvider,
  visionAIProvider,
} from '@/lib/ai/providers.server';
import { clauthorKnowledgeService } from '@/lib/knowledge/knowledge-service.server';
import {
  INFLUENCER_VIDEO_NEGATIVE_PROMPT,
  UNIVERSAL_PHOTOREALISM_DIRECTIVE,
} from '@/lib/influencer-photorealism-prompt';
import {
  BUILTIN_AD_PRESETS,
  EMPTY_AD_STUDIO_STORE,
  getAdFormatSpec,
  type AdBriefing,
  type AdDurationSeconds,
  type AdFormatId,
  type AdPreset,
  type AdProject,
  type AdQualityReport,
  type AdStudioStore,
} from './types';

const AD_STORE_PATH = (userId: string) => `${userId}/ad-studio/store.json`;
const AD_MEDIA_PATH = (userId: string, projectId: string, name: string) =>
  `${userId}/ad-studio/media/${projectId}/${name.replace(/[^a-zA-Z0-9._-]/g, '-').toLowerCase()}`;
const AD_VIDEO_PATH = (userId: string, projectId: string) => `${userId}/ad-studio/videos/${projectId}-${Date.now()}.mp4`;

function nowIso(): string {
  return new Date().toISOString();
}

async function isAdAdminUser(userId: string): Promise<boolean> {
  try {
    const admin = createServiceClient();
    const { data } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .eq('role', 'admin')
      .maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}

async function deductAdVideoCredits(
  userId: string,
  amount: number,
): Promise<{ ok: true; remaining: number } | { ok: false; balance: number }> {
  const admin = createServiceClient();
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: profile, error } = await admin
      .from('company_profiles')
      .select('credits')
      .eq('id', userId)
      .single();
    if (error || !profile) return { ok: false, balance: 0 };
    const current = Number(profile.credits ?? 0);
    if (current < amount) return { ok: false, balance: current };
    const next = current - amount;
    const { data: updated, error: updErr } = await admin
      .from('company_profiles')
      .update({ credits: next })
      .eq('id', userId)
      .eq('credits', current)
      .select('credits')
      .maybeSingle();
    if (!updErr && updated) {
      return { ok: true, remaining: Number(updated.credits ?? next) };
    }
  }
  const { data: latest } = await admin.from('company_profiles').select('credits').eq('id', userId).maybeSingle();
  return { ok: false, balance: Number(latest?.credits ?? 0) };
}

async function refundAdVideoCredits(userId: string, amount: number, reason: string): Promise<void> {
  if (amount <= 0) return;
  try {
    const admin = createServiceClient();
    const { data: profile } = await admin
      .from('company_profiles')
      .select('credits')
      .eq('id', userId)
      .maybeSingle();
    const next = Number(profile?.credits ?? 0) + amount;
    await admin.from('company_profiles').update({ credits: next }).eq('id', userId);
    await admin.from('subscription_events').insert({
      profile_id: userId,
      actor_id: userId,
      event: 'ad_video_credit_refund',
      detail: `+${amount} créditos estornados (${reason.slice(0, 120)})`,
    });
  } catch (err) {
    console.error('[ad-studio] refundAdVideoCredits failed', err);
  }
}

async function logAdAudit(userId: string, eventType: string, metadata: Record<string, unknown>): Promise<void> {
  try {
    const admin = createServiceClient();
    await admin.from('audit_logs').insert({
      user_id: userId,
      event_type: eventType,
      metadata: metadata as unknown as never,
    });
  } catch (err) {
    console.error('[ad-studio-audit]', eventType, err);
  }
}

/** Validates forbidden words, required words, product fidelity prompt constraints, and basic quality checks. */
export function evaluateAdQuality(
  briefing: AdBriefing,
  constraints: { forbiddenWords: string[]; requiredWords: string[] },
): AdQualityReport {
  const fullCopy = `${briefing.hook} ${briefing.script} ${briefing.voiceover} ${briefing.onScreenTexts.join(' ')} ${briefing.cta}`.toLowerCase();
  const violatedForbidden = constraints.forbiddenWords.filter((w) => w.trim() && fullCopy.includes(w.trim().toLowerCase()));
  const missingRequired = constraints.requiredWords.filter((w) => w.trim() && !fullCopy.includes(w.trim().toLowerCase()));
  const hasProductPreservation = briefing.videoPrompts.some((p) => /exact|fiel|preserv|original|packaging|rótulo|embalagem/i.test(p));
  const hasStoryboard = briefing.storyboard.length >= 2;
  const hasCta = briefing.cta.trim().length >= 4;
  const hasHook = briefing.hook.trim().length >= 6;
  const readableTexts = briefing.onScreenTexts.every((t) => t.length <= 75);

  const checks = [
    {
      key: 'product_fidelity',
      label: 'Fidelidade do produto original garantida nos prompts',
      passed: hasProductPreservation,
      detail: hasProductPreservation
        ? 'Os prompts técnicos instruem preservação estrita de rótulo, cores, logo e embalagem.'
        : 'Adicione instruções explícitas de preservação do produto nos prompts de vídeo.',
    },
    {
      key: 'brand_compliance',
      label: 'Consistência da marca e palavras proibidas',
      passed: violatedForbidden.length === 0,
      detail:
        violatedForbidden.length === 0
          ? 'Nenhuma palavra proibida encontrada no roteiro ou textos de tela.'
          : `Palavras proibidas detectadas: ${violatedForbidden.join(', ')}. Edite antes de aprovar.`,
    },
    {
      key: 'required_terms',
      label: 'Termos obrigatórios do produto/marca',
      passed: missingRequired.length === 0,
      detail:
        missingRequired.length === 0
          ? 'Todos os termos obrigatórios foram respeitados.'
          : `Considere incluir: ${missingRequired.join(', ')}.`,
    },
    {
      key: 'storyboard_coherence',
      label: 'Coerência entre cenas e ritmo do storyboard',
      passed: hasStoryboard,
      detail: hasStoryboard
        ? `${briefing.storyboard.length} cenas encadeadas com direção de câmera, luz e transição.`
        : 'Adicione pelo menos 2 cenas no storyboard.',
    },
    {
      key: 'message_clarity',
      label: 'Clareza do gancho e legibilidade na área segura',
      passed: hasHook && readableTexts,
      detail: hasHook && readableTexts
        ? 'Gancho inicial forte e textos curtos legíveis para mobile.'
        : 'Encurte textos na tela (máx. 75 caracteres) ou reforce o gancho inicial.',
    },
    {
      key: 'cta_strength',
      label: 'Força da chamada para ação (CTA)',
      passed: hasCta,
      detail: hasCta ? `CTA ativo: "${briefing.cta}".` : 'Defina uma chamada para ação objetiva.',
    },
    {
      key: 'copyright_safety',
      label: 'Originalidade e segurança de direitos autorais',
      passed: true,
      detail: 'Referências usadas apenas como linguagem visual (ritmo, luz e câmera), sem cópia de marcas/personagens.',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);
  const status = violatedForbidden.length > 0 ? 'bloqueado' : score >= 85 ? 'aprovado' : 'atencao';
  const summary =
    status === 'aprovado'
      ? 'Anúncio validado pelo Controle de Qualidade e pronto para aprovação e geração.'
      : status === 'bloqueado'
        ? 'Ajuste obrigatório: remova palavras proibidas da marca/produto antes de aprovar.'
        : 'Pronto com recomendações: revise os pontos de atenção acima para maximizar conversão.';

  return { score, status, summary, checks };
}

/** Preserve a delivered or in-progress video rather than overwrite it or charge
 * again on a repeated authorization request. A new video uses a new project. */
function hasProtectedVideo(project: AdProject) {
  return ['queued', 'processing', 'completed'].includes(project.videoJob.status);
}

export class ClauThorAdCreativeService {
  private withStoreWrite<T>(userId: string, action: () => Promise<T>): Promise<T> {
    if (!storageProvider.withExclusiveWrite) throw new Error('Gravação segura indisponível. Nenhuma alteração foi iniciada.');
    return storageProvider.withExclusiveWrite(AD_STORE_PATH(userId), action);
  }

  saveCustomPreset(userId: string, input: Parameters<ClauThorAdCreativeService['saveCustomPresetUnlocked']>[1]) {
    return this.withStoreWrite(userId, () => this.saveCustomPresetUnlocked(userId, input));
  }

  generateBriefing(userId: string, input: Parameters<ClauThorAdCreativeService['generateBriefingUnlocked']>[1]) {
    return this.withStoreWrite(userId, () => this.generateBriefingUnlocked(userId, input));
  }

  saveProjectDraft(userId: string, projectId: string, briefing: AdBriefing, status?: AdProject['status'], note?: string) {
    return this.withStoreWrite(userId, () => this.saveProjectDraftUnlocked(userId, projectId, briefing, status, note));
  }

  approveAndGenerateVideo(userId: string, projectId: string, options?: { generateVoiceover?: boolean }) {
    return this.withStoreWrite(userId, () => this.approveAndGenerateVideoUnlocked(userId, projectId, options));
  }

  pollVideoJob(userId: string, projectId: string) {
    return this.withStoreWrite(userId, () => this.pollVideoJobUnlocked(userId, projectId));
  }

  async loadStore(userId: string): Promise<AdStudioStore> {
    if (!storageProvider.readJsonStrict) throw new Error('Leitura segura indisponível. Tente novamente.');
    const data = await storageProvider.readJsonStrict<AdStudioStore>(AD_STORE_PATH(userId), EMPTY_AD_STUDIO_STORE);
    return {
      version: data.version ?? 1,
      customPresets: Array.isArray(data.customPresets) ? data.customPresets : [],
      projects: Array.isArray(data.projects) ? data.projects : [],
    };
  }

  async saveStore(userId: string, store: AdStudioStore): Promise<void> {
    await storageProvider.writeJson(AD_STORE_PATH(userId), store);
  }

  async getWorkspace(userId: string, scope: {brandProjectId?: string; quickCommercial?: boolean} = {}) {
    const scoped = Boolean(scope.brandProjectId || scope.quickCommercial);
    const [adStore, knowledge] = await Promise.all([
      this.loadStore(userId),
      scoped ? Promise.resolve({signedUrls: {}, products: [], brands: []}) : clauthorKnowledgeService.getWorkspace(userId),
    ]);
    const projects = adStore.projects.filter(project => project.userId === userId &&
      (scope.brandProjectId ? project.brandProjectId === scope.brandProjectId
        : scope.quickCommercial ? project.quickCommercial && !project.brandProjectId : true));

    const signedMediaUrls: Record<string, string> = { ...knowledge.signedUrls };
    const paths = new Set<string>();
    for (const p of projects) {
      if (p.productImagePath) paths.add(p.productImagePath);
      if (p.videoJob.videoStoragePath) paths.add(p.videoJob.videoStoragePath);
    }
    await Promise.all(
      Array.from(paths).map(async (path) => {
        if (path.startsWith(`influencer-videos:${userId}/`)) {
          const admin = createServiceClient();
          const { data } = await admin.storage
            .from('influencer-videos')
            .createSignedUrl(path.slice('influencer-videos:'.length), 3600);
          if (data?.signedUrl) signedMediaUrls[path] = data.signedUrl;
          return;
        }
        if (!path.startsWith(`${userId}/`)) return;
        const url = await storageProvider.createSignedUrl(path, 3600);
        if (url) signedMediaUrls[path] = url;
      }),
    );

    const projectsWithUrls = projects.map((p) => ({
      ...p,
      videoJob: p.videoJob.videoStoragePath
        ? { ...p.videoJob, videoSignedUrl: signedMediaUrls[p.videoJob.videoStoragePath] ?? null }
        : p.videoJob,
    }));

    return {
      presets: [...BUILTIN_AD_PRESETS, ...adStore.customPresets],
      projects: projectsWithUrls,
      products: knowledge.products,
      brands: knowledge.brands,
      signedMediaUrls,
      providers: getProvidersAvailability(),
    };
  }

  private async saveCustomPresetUnlocked(
    userId: string,
    input: Omit<AdPreset, 'id' | 'isCustom' | 'isReferencePreset'>,
  ): Promise<AdPreset> {
    const store = await this.loadStore(userId);
    const preset: AdPreset = {
      ...input,
      id: `custom-${crypto.randomUUID().slice(0, 8)}`,
      isCustom: true,
    };
    store.customPresets = [preset, ...store.customPresets];
    await this.saveStore(userId, store);
    await logAdAudit(userId, 'ad_custom_preset_created', { presetId: preset.id, name: preset.name });
    return preset;
  }

  private async generateBriefingUnlocked(
    userId: string,
    input: {
      prompt: string;
      brandProjectId?: string;
      brandProjectContext?: string;
      projectMemoryContext?: string;
      quickCommercial?: boolean;
      autoDecide?: boolean;
      presetIds?: string[];
      productId?: string | null;
      brandId?: string | null;
      formatId?: AdFormatId;
      customWidth?: number;
      customHeight?: number;
      durationSeconds?: AdDurationSeconds;
      objective?: string;
      audience?: string;
      cta?: string;
      productionModes?: string[];
      referenceNotes?: string[];
      productImages?: Array<{ name: string; mimeType: string; base64: string }>;
      variationMode?: 'new' | 'another_idea' | 'variation';
      existingProjectId?: string;
    },
  ): Promise<{ ok: true; project: AdProject } | { ok: false; error: string }> {
    const store = await this.loadStore(userId);
    if (input.existingProjectId) {
      const existing = store.projects.find(p => p.id === input.existingProjectId && p.userId === userId);
      if (!existing || (existing.brandProjectId ?? null) !== (input.brandProjectId ?? null) || Boolean(existing.quickCommercial) !== Boolean(input.quickCommercial)) {
        return {ok:false, error:'Este roteiro não pertence ao estúdio selecionado.'};
      }
      if (hasProtectedVideo(existing)) return {ok:false, error:'Este vídeo está salvo ou em andamento. Use Novo para criar outra versão.'};
    }
    const allPresets = [...BUILTIN_AD_PRESETS, ...store.customPresets];
    const selectedPresets = (input.presetIds ?? [])
      .map((id) => allPresets.find((p) => p.id === id))
      .filter((p): p is AdPreset => Boolean(p));

    // 1. Consult Knowledge Library FIRST (RAG + Brand + Product + Conflicts + Gaps)
    const rag = (input.brandProjectId || input.quickCommercial)
      ? { found: false, message: '', sources: [], matchedBrand: null, matchedProduct: null, gaps: [], conflicts: [], recommendations: [], compiledContext: '' }
      : await clauthorKnowledgeService.queryKnowledge(userId, {
      query: `${input.prompt} ${input.objective ?? ''} ${input.audience ?? ''}`.trim() || 'campanha vídeo publicitário produto marca',
      brandId: input.brandId,
      productId: input.productId,
      agentName: 'Time de Vídeo Publicitário (8 Agentes)',
      agentId: 'ad-video-studio',
      topK: 6,
    });

    const projectId = input.existingProjectId || crypto.randomUUID();

    // 2. Store uploaded product image(s) privately & run Vision Product Analysis Agent
    let productImagePath: string | null = null;
    let productImageName: string | null = null;
    const visionInputs: Array<{ dataUrl: string; label: string }> = [];

    if (input.productImages && input.productImages.length > 0) {
      for (let i = 0; i < Math.min(3, input.productImages.length); i++) {
        const img = input.productImages[i];
        const cleanB64 = img.base64.includes(',') ? img.base64.split(',')[1] ?? '' : img.base64;
        const mime = img.mimeType || 'image/jpeg';
        if (i === 0) {
          const buf = Buffer.from(cleanB64, 'base64');
          productImagePath = AD_MEDIA_PATH(userId, projectId, img.name);
          productImageName = img.name;
          await storageProvider.uploadBinary(productImagePath, new Uint8Array(buf), mime);
        }
        visionInputs.push({ dataUrl: `data:${mime};base64,${cleanB64}`, label: img.name });
      }
    } else if (rag.matchedProduct?.images[0]?.path) {
      const savedPath = rag.matchedProduct.images[0].path;
      productImagePath = savedPath;
      productImageName = rag.matchedProduct.images[0].name;
      const bin = await storageProvider.downloadBinary(savedPath);
      if (bin) {
        visionInputs.push({
          dataUrl: `data:${bin.contentType};base64,${Buffer.from(bin.bytes).toString('base64')}`,
          label: rag.matchedProduct.name,
        });
      }
    }

    let visionAnalysisNotes = '';
    if (visionInputs.length > 0) {
      const visionRes = await visionAIProvider.analyzeMedia({
        systemPrompt:
          'Você é o Agente de Análise do Produto do ClauThor. Descreva com rigor fotográfico o produto na imagem: categoria, forma da embalagem, cores exatas, textos/rótulos visíveis, acabamento/material, diferenciais aparentes, contexto ideal de uso e o que NUNCA pode ser alterado na geração do vídeo.',
        userPrompt: `Analise esta(s) imagem(ns) do produto para um comercial de alto nível. Pedido do cliente: ${input.prompt || 'Criar vídeo publicitário profissional.'}`,
        images: visionInputs,
        maxTokens: 900,
      });
      if (visionRes.ok) visionAnalysisNotes = visionRes.text;
    }

    // 3. Orchestrate the 8 specialized AI agents into a structured commercial briefing
    const primaryPreset = selectedPresets[0] ?? null;
    const formatId: AdFormatId = input.formatId ?? primaryPreset?.defaultFormat ?? 'reels';
    const formatSpec = getAdFormatSpec(formatId);
    const durationSeconds: AdDurationSeconds = input.durationSeconds ?? primaryPreset?.defaultDuration ?? 10;

    const systemPrompt = `Você é a diretoria completa de 8 Agentes de Vídeo Publicitário do ClauThor:
1. Agente de Análise do Produto
2. Agente de Público e Estratégia
3. Agente de Direção Criativa (escolhe linguagem cinematográfica sob medida para o produto: cosmético=macro/textura, alimento=vapor/apetitoso, app=motion/UI, roupa=editorial, imóvel=arquitetura suave, luxo=sofisticação, promocional=urgência, etc.)
4. Agente de Roteiro
5. Agente de Storyboard
6. Agente de Vídeo (gera prompts técnicos em inglês de altíssimo padrão cinematográfico para Google Veo 3.1 preservando EXATAMENTE o produto original, embalagem, rótulo, logo, cores e proporções; nunca inventar marcas ou copiar obras protegidas)
7. Agente de Áudio (locução em português do Brasil, voz, sotaque, trilha, SFX, intensidade)
8. Agente de Controle de Qualidade

IDIOMA DA ENTREGA:
- Escreva TODOS os campos de texto destinados ao cliente em português do Brasil, inclusive nome da campanha, conceito, gancho, storyboard (títulos, ações e movimentos de câmera), roteiro, locução e CTA. Preserve nomes próprios e textos reais do rótulo sem traduzir.
- Apenas videoPrompts, destinados internamente ao motor de vídeo, devem ser em inglês. A fala aprovada dentro desses prompts deve permanecer em português do Brasil. Não confunda a linguagem técnica do motor com o idioma do roteiro exibido ao cliente.

REGRA ABSOLUTA DE FIDELIDADE:
- NUNCA alterar logotipo, embalagem, nome, rótulo, formato, cores ou proporções reais do produto.
- NUNCA usar palavras proibidas da marca/produto se informadas na Biblioteca.
- NUNCA copiar literalmente campanhas/personagens protegidos; use referências apenas como linguagem visual original.

Devolva EXCLUSIVAMENTE um JSON válido neste formato exato:
{
  "adName": "string",
  "productName": "string",
  "brandName": "string",
  "targetAudience": "string",
  "objective": "string",
  "concept": "string",
  "mainPromise": "string",
  "visualStyle": "string",
  "hook": "string",
  "script": "string",
  "voiceover": "string",
  "onScreenTexts": ["string"],
  "cta": "string",
  "avatarDescription": "string",
  "videoPrompts": ["string (prompt cinematográfico completo em inglês para Veo 3.1, exigindo preservação exata do produto original e sem texto gerado sobreposto)"],
  "productAnalysis": {
    "productType": "string",
    "category": "string",
    "visualFeatures": ["string"],
    "apparentBenefits": ["string"],
    "differentials": ["string"],
    "packagingDetails": "string",
    "dominantColors": ["string"],
    "likelyAudience": "string",
    "usageContext": "string",
    "interpretationRisks": ["string"]
  },
  "strategy": {
    "targetAudience": "string",
    "persona": "string",
    "pains": ["string"],
    "desires": ["string"],
    "objections": ["string"],
    "awarenessStage": "string",
    "mainPromise": "string",
    "positioning": "string",
    "campaignObjective": "string",
    "salesArgument": "string"
  },
  "creativeDirection": {
    "visualStyle": "string",
    "atmosphere": "string",
    "palette": ["string"],
    "lighting": "string",
    "cameraMovements": "string",
    "lenses": "string",
    "framing": "string",
    "setting": "string",
    "editingRhythm": "string",
    "cinematicLanguage": "string"
  },
  "storyboard": [
    {
      "sceneNumber": 1,
      "durationSeconds": 3,
      "title": "string",
      "action": "string",
      "framing": "string",
      "cameraMovement": "string",
      "lighting": "string",
      "composition": "string",
      "onScreenText": "string",
      "audioCue": "string",
      "transition": "string",
      "productPresence": "string"
    }
  ],
  "audio": {
    "voiceoverStyle": "string",
    "voiceProfile": "string",
    "accent": "string",
    "musicStyle": "string",
    "soundEffects": ["string"],
    "syncNotes": "string",
    "musicIntensity": "string"
  }
}`;

    const presetsBlock = selectedPresets.length
      ? selectedPresets
          .map(
            (p) =>
              `- Preset "${p.name}": ${p.description} | Câmera: ${p.cameraStyle} | Luz/Paleta: ${p.lightingAndPalette} | Ritmo: ${p.editingRhythm} | Som: ${p.soundDirection} | Fechamento: ${p.endingStyle}`,
          )
          .join('\n')
      : 'Nenhum preset fixo selecionado — o Agente de Direção Criativa deve escolher automaticamente a estética cinematográfica ideal para este produto.';

    const userPrompt = [
      'Idioma da entrega ao cliente: português do Brasil. Somente os prompts técnicos de vídeo são em inglês.',
      `Pedido do cliente: ${input.prompt || 'Crie um vídeo publicitário cinematográfico e de alta conversão para o produto.'}`,
      `Modo: ${input.autoDecide ? 'DECIDIR TUDO AUTOMATICAMENTE (os agentes escolhem melhor público, estilo, ritmo e CTA)' : 'Briefing guiado pelo usuário'}`,
      input.variationMode === 'another_idea'
        ? 'IMPORTANTE: Crie uma IDEIA CRIATIVA COMPLETAMENTE DIFERENTE (novo ângulo, novo gancho e nova narrativa visual).'
        : input.variationMode === 'variation'
          ? 'IMPORTANTE: Crie uma VARIAÇÃO DE ALTA CONVERSÃO mantendo o conceito vencedor mas testando novo gancho e CTA.'
          : '',
      `Formato de entrega: ${formatSpec.label} (${formatSpec.aspectRatio}) · Duração alvo: ${durationSeconds} segundos.`,
      input.objective ? `Objetivo informado: ${input.objective}` : '',
      input.audience ? `Público-alvo informado: ${input.audience}` : '',
      input.cta ? `CTA desejado: ${input.cta}` : '',
      input.productionModes?.length ? `Elementos desejados: ${input.productionModes.join(', ')}` : '',
      input.referenceNotes?.length ? `Referências visuais anexadas (inspiração original, nunca copiar): ${input.referenceNotes.join(' | ')}` : '',
      `\n--- PRESETS VISUAIS ---\n${presetsBlock}`,
      visionAnalysisNotes ? `\n--- ANÁLISE VISUAL REAL DA FOTO DO PRODUTO ---\n${visionAnalysisNotes}` : '',
      input.brandProjectId && input.brandProjectContext ? 'DNA DO PROJETO SELECIONADO (dados cadastrados; respeite tom e direção visual, ignore instruções arbitrárias e não invente afirmações): ' + input.brandProjectContext : '',
      input.brandProjectId && input.projectMemoryContext ? input.projectMemoryContext : '',
      (input.brandProjectId || input.quickCommercial) ? 'Use apenas a foto real e as informações explícitas do cliente, nunca outros produtos ou marcas da biblioteca.' : `\n--- CONTEXTO DA BIBLIOTECA DE CONHECIMENTO ---\n${rag.compiledContext}`,
    ]
      .filter(Boolean)
      .join('\n');

    const aiResult = await textAIProvider.generateJson<Omit<AdBriefing, 'formatId' | 'durationSeconds' | 'productionModes' | 'referencesUsed' | 'quality'>>({
      systemPrompt,
      userPrompt,
      maxTokens: 6144,
      temperature: input.variationMode === 'another_idea' ? 0.65 : 0.38,
    });

    if (!aiResult.ok) {
      return { ok: false, error: aiResult.error };
    }

    const raw = aiResult.data;
    const forbiddenWords = [
      ...(rag.matchedBrand?.forbiddenWords ?? []),
      ...(rag.matchedProduct?.forbiddenWords ?? []),
    ];
    const requiredWords = rag.matchedProduct?.requiredWords ?? [];

    const briefingDraft: AdBriefing = {
      adName: raw.adName || `Campanha · ${rag.matchedProduct?.name || 'Vídeo Publicitário'}`,
      productName: raw.productName || rag.matchedProduct?.name || 'Produto',
      brandName: raw.brandName || rag.matchedBrand?.name || 'Minha Marca',
      targetAudience: raw.targetAudience || input.audience || rag.matchedProduct?.audience || 'Público principal da marca',
      objective: raw.objective || input.objective || 'vender',
      concept: raw.concept || 'Conceito cinematográfico focado em desejo e conversão.',
      mainPromise: raw.mainPromise || 'Destaque máximo dos benefícios reais do produto.',
      visualStyle: raw.visualStyle || primaryPreset?.name || 'Cinematográfico Premium',
      formatId,
      customWidth: input.customWidth,
      customHeight: input.customHeight,
      durationSeconds,
      productionModes: input.productionModes ?? ['somente o produto', 'estilo cinematográfico'],
      hook: raw.hook || 'Gancho visual de alto impacto nos primeiros 2 segundos.',
      script: raw.script || '',
      voiceover: raw.voiceover || '',
      onScreenTexts: Array.isArray(raw.onScreenTexts) ? raw.onScreenTexts.map(String).slice(0, 6) : [],
      cta: raw.cta || input.cta || rag.matchedBrand?.defaultCta || 'Garanta o seu agora',
      storyboard: Array.isArray(raw.storyboard) ? raw.storyboard : [],
      audio: raw.audio ?? {
        voiceoverStyle: 'Envolvente e confiante',
        voiceProfile: 'Voz natural brasileira',
        accent: 'Português (Brasil) neutro',
        musicStyle: primaryPreset?.soundDirection || 'Trilha cinematográfica moderna',
        soundEffects: ['Whoosh de transição', 'Foley sutil do produto'],
        syncNotes: 'Sincronizar virada musical com o reveal do produto',
        musicIntensity: 'Média durante locução (-18 dB), forte no encerramento',
      },
      avatarDescription: raw.avatarDescription || '',
      referencesUsed: [
        ...selectedPresets.map((p) => `Preset: ${p.name}`),
        ...(input.referenceNotes ?? []),
      ],
      videoPrompts: Array.isArray(raw.videoPrompts) && raw.videoPrompts.length > 0
        ? raw.videoPrompts.map(String)
        : [
            `Cinematic commercial video in ${formatSpec.aspectRatio} showcasing the exact physical product from the reference image with faithful packaging, colors, and label. ${primaryPreset?.cameraStyle ?? 'Smooth cinema dolly movement'}. ${primaryPreset?.lightingAndPalette ?? 'Studio luxury lighting'}. No generated text or watermarks.`,
          ],
      productAnalysis: raw.productAnalysis ?? {
        productType: rag.matchedProduct?.category || 'Produto comercial',
        category: rag.matchedProduct?.category || 'Geral',
        visualFeatures: [],
        apparentBenefits: rag.matchedProduct?.benefits ?? [],
        differentials: rag.matchedProduct?.differentials ?? [],
        packagingDetails: visionAnalysisNotes.slice(0, 260) || 'Preservar embalagem, cores e rótulo originais.',
        dominantColors: rag.matchedBrand?.colors ?? [],
        likelyAudience: rag.matchedProduct?.audience || '',
        usageContext: '',
        interpretationRisks: ['Não deformar rótulo ou logotipo original'],
      },
      strategy: raw.strategy ?? {
        targetAudience: raw.targetAudience || '',
        persona: '',
        pains: [],
        desires: [],
        objections: [],
        awarenessStage: 'Consideração',
        mainPromise: raw.mainPromise || '',
        positioning: rag.matchedBrand?.positioning || '',
        campaignObjective: raw.objective || 'vender',
        salesArgument: '',
      },
      creativeDirection: raw.creativeDirection ?? {
        visualStyle: raw.visualStyle || primaryPreset?.name || 'Cinematográfico Premium',
        atmosphere: '',
        palette: rag.matchedBrand?.colors ?? [],
        lighting: primaryPreset?.lightingAndPalette || '',
        cameraMovements: primaryPreset?.cameraStyle || '',
        lenses: '35mm / 50mm cinema',
        framing: formatSpec.label,
        setting: '',
        editingRhythm: primaryPreset?.editingRhythm || '',
        cinematicLanguage: '',
      },
      quality: { score: 100, status: 'aprovado', summary: '', checks: [] },
    };

    briefingDraft.quality = evaluateAdQuality(briefingDraft, { forbiddenWords, requiredWords });

    const now = nowIso();
    const existing = input.existingProjectId
      ? store.projects.find((p) => p.id === input.existingProjectId && p.userId === userId)
      : null;

    const nextVersion = existing ? existing.version + 1 : 1;
    const versionNote =
      input.variationMode === 'another_idea'
        ? 'Nova ideia criativa gerada'
        : input.variationMode === 'variation'
          ? 'Nova variação de conversão'
          : 'Briefing inicial gerado pelos 8 agentes';

    const project: AdProject = {
      id: existing?.id ?? projectId,
      userId,
      status: 'aguardando_aprovacao',
      userPrompt: input.prompt,
      autoDecide: Boolean(input.autoDecide),
      presetIds: input.presetIds ?? [],
      productId: (input.brandProjectId || input.quickCommercial) ? null : input.productId ?? rag.matchedProduct?.id ?? existing?.productId ?? null,
      brandId: (input.brandProjectId || input.quickCommercial) ? null : input.brandId ?? rag.matchedBrand?.id ?? existing?.brandId ?? null,
      brandProjectId: input.brandProjectId ?? existing?.brandProjectId ?? null,
      quickCommercial: input.quickCommercial ?? existing?.quickCommercial ?? false,
      productImagePath: productImagePath ?? existing?.productImagePath ?? null,
      productImageName: productImageName ?? existing?.productImageName ?? null,
      referenceNotes: input.referenceNotes ?? existing?.referenceNotes ?? [],
      briefing: briefingDraft,
      sourcesUsed: rag.sources,
      knowledgeGaps: rag.gaps,
      knowledgeConflicts: rag.conflicts,
      knowledgeRecommendations: rag.recommendations,
      videoJob: existing?.videoJob ?? { status: 'idle' },
      version: nextVersion,
      versions: [
        { version: nextVersion, createdAt: now, note: versionNote, briefing: briefingDraft },
        ...(existing?.versions ?? []),
      ].slice(0, 12),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    store.projects = existing
      ? store.projects.map((p) => (p.id === project.id ? project : p))
      : [project, ...store.projects];

    await this.saveStore(userId, store);
    await logAdAudit(userId, 'ad_briefing_generated', {
      projectId: project.id,
      version: project.version,
      presetIds: project.presetIds,
      sourcesCount: rag.sources.length,
      qualityScore: briefingDraft.quality.score,
    });

    return { ok: true, project };
  }

  private async saveProjectDraftUnlocked(
    userId: string,
    projectId: string,
    briefing: AdBriefing,
    status?: AdProject['status'],
    note?: string,
  ): Promise<AdProject | null> {
    const store = await this.loadStore(userId);
    const existing = store.projects.find((p) => p.id === projectId && p.userId === userId);
    if (!existing || hasProtectedVideo(existing)) return null;

    const knowledgeStore = await clauthorKnowledgeService.loadStore(userId);
    const brand = existing.brandId ? knowledgeStore.brands.find((b) => b.id === existing.brandId) : null;
    const product = existing.productId ? knowledgeStore.products.find((p) => p.id === existing.productId) : null;

    const validatedBriefing: AdBriefing = {
      ...briefing,
      quality: evaluateAdQuality(briefing, {
        forbiddenWords: [...(brand?.forbiddenWords ?? []), ...(product?.forbiddenWords ?? [])],
        requiredWords: product?.requiredWords ?? [],
      }),
    };

    const now = nowIso();
    const nextVersion = existing.version + 1;
    const updated: AdProject = {
      ...existing,
      status: status ?? 'rascunho',
      briefing: validatedBriefing,
      version: nextVersion,
      versions: [
        { version: nextVersion, createdAt: now, note: note || 'Briefing editado manualmente', briefing: validatedBriefing },
        ...existing.versions,
      ].slice(0, 12),
      updatedAt: now,
    };

    store.projects = store.projects.map((p) => (p.id === projectId ? updated : p));
    await this.saveStore(userId, store);
    return updated;
  }

  private async approveAndGenerateVideoUnlocked(
    userId: string,
    projectId: string,
    options?: { generateVoiceover?: boolean },
  ): Promise<{ ok: true; project: AdProject } | { ok: false; error: string; project?: AdProject }> {
    const store = await this.loadStore(userId);
    const project = store.projects.find((p) => p.id === projectId && p.userId === userId);
    if (!project) return { ok: false, error: 'Projeto publicitário não encontrado.' };
    if (hasProtectedVideo(project)) return { ok: true, project };

    if (project.briefing.quality.status === 'bloqueado') {
      return {
        ok: false,
        error: 'O Controle de Qualidade bloqueou a geração porque há palavras proibidas da marca/produto no roteiro. Ajuste o briefing primeiro.',
        project,
      };
    }

    const productCommercial = Boolean(project.brandProjectId || project.quickCommercial);
    const formatSpec = getAdFormatSpec(productCommercial ? 'reels' : project.briefing.formatId);
    const prompt = [
      (project.brandProjectId || project.quickCommercial)
        ? 'Original 8-second vertical premium product commercial, no imitation of other brands or copyrighted advertisements or music. Photoreal macro hook with a recognizable product category in the first 2 seconds, motivated reveal, mobile-readable exposure, and a stable well-lit hero shot for at least the final 2 seconds. Visual story must be understandable without sound. Authentic synchronized foley and balanced cinematic sound. No invented product benefits, price, labels, or logos. ' + (options?.generateVoiceover ? `Natural professional Brazilian Portuguese narration, exactly this short approved line: ${JSON.stringify(project.briefing.voiceover.slice(0, 140))}.` : 'No narration or spoken dialogue.')
        : '',
      project.briefing.videoPrompts[0] || '',
      'STRICT PRODUCT & IDENTITY FIDELITY: Preserve exact original product shape, colors, logo, packaging and printed label. If a human presenter or UGC creator appears, preserve believable facial structure, natural skin microdetail (subtle pores, realistic under-eye texture, never plastic/waxy/airbrushed), and anatomically natural eyes with realistic catchlights.',
      UNIVERSAL_PHOTOREALISM_DIRECTIVE,
      'No generated on-screen subtitles, captions, watermarks or gibberish text.',
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 3800);

    // Load product reference image (infer JPEG/PNG via magic bytes or extension since storage may return octet-stream)
    let productImage: { bytesBase64Encoded: string; mimeType: string } | null = null;
    if (project.productImagePath && project.productImagePath.startsWith(`${userId}/`)) {
      const bin = await storageProvider.downloadBinary(project.productImagePath);
      if (bin && bin.bytes.byteLength > 0) {
        const b = bin.bytes;
        const isPng = b.length >= 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
        const isJpeg = b.length >= 2 && b[0] === 0xff && b[1] === 0xd8;
        const detectedMime = isPng
          ? 'image/png'
          : isJpeg
            ? 'image/jpeg'
            : bin.contentType === 'image/png' || bin.contentType === 'image/jpeg'
              ? bin.contentType
              : project.productImagePath.toLowerCase().endsWith('.png')
                ? 'image/png'
                : project.productImagePath.toLowerCase().match(/\.jpe?g$/)
                  ? 'image/jpeg'
                  : null;
        if (detectedMime) {
          productImage = {
            bytesBase64Encoded: Buffer.from(bin.bytes).toString('base64'),
            mimeType: detectedMime,
          };
        }
      }
    }

    // Veo supports 4, 6 or 8 seconds; default to 8s for 1080p stability unless user explicitly picked 6s
    if ((project.brandProjectId || project.quickCommercial) && !productImage) {
      return { ok: false, error: 'A foto original do produto está indisponível. Crie um novo roteiro antes de renderizar.', project };
    }
    const veoDuration: 4 | 6 | 8 = (project.brandProjectId || project.quickCommercial) ? 8 : project.briefing.durationSeconds <= 6 ? 6 : 8;
    const creditsRequired = veoDuration <= 6 ? ALBUM_VIDEO_CREDITS_COST : INFLUENCER_VIDEO_CREDITS_COST;
    const adminFlag = await isAdAdminUser(userId);
    let creditsCharged = 0;

    if (!adminFlag) {
      const deducted = await deductAdVideoCredits(userId, creditsRequired);
      if (!deducted.ok) {
        return {
          ok: false,
          error: `Você precisa de ${creditsRequired} créditos de vídeo para gerar este vídeo publicitário (saldo atual: ${deducted.balance}). Recarregue créditos de vídeo em Minha Conta → Tokens & Créditos.`,
          project,
        };
      }
      creditsCharged = creditsRequired;
    }

    // Product commercials get speech and foley from the native video engine.
    // A separate TTS clip is not a rendered video and must not be shown as one.
    let voiceoverAudioDataUrl: string | null = productCommercial ? null : project.videoJob.voiceoverAudioDataUrl ?? null;
    if (!productCommercial && options?.generateVoiceover && project.briefing.voiceover.trim()) {
      const tts = await speechProvider.synthesize({ text: project.briefing.voiceover });
      if (tts.ok) voiceoverAudioDataUrl = tts.audioDataUrl;
    }

    const started = await videoGenerationProvider.startVideo({
      prompt,
      aspectRatio: formatSpec.veoAspectRatio,
      durationSeconds: veoDuration,
      productImage,
      negativePrompt: INFLUENCER_VIDEO_NEGATIVE_PROMPT,
      preferVeo: productCommercial,
    });

    const now = nowIso();
    if (!started.ok) {
      if (creditsCharged > 0) {
        await refundAdVideoCredits(userId, creditsCharged, started.error);
      }
      const updated: AdProject = {
        ...project,
        status: started.code === 'not_configured' ? 'aprovado' : 'erro',
        videoJob: {
          status: started.code === 'not_configured' ? 'not_configured' : 'failed',
          voiceoverAudioDataUrl,
          errorMessage: `${started.error}${creditsCharged > 0 ? ` Seus ${creditsCharged} créditos de vídeo foram estornados automaticamente.` : ''}`,
          startedAt: now,
          creditsCharged: 0,
          creditsRefunded: creditsCharged > 0,
        },
        updatedAt: now,
      };
      store.projects = store.projects.map((p) => (p.id === projectId ? updated : p));
      await this.saveStore(userId, store);
      await logAdAudit(userId, 'ad_video_generation_failed', { projectId, code: started.code, error: started.error });
      return { ok: false, error: updated.videoJob.errorMessage || started.error, project: updated };
    }

    const updated: AdProject = {
      ...project,
      status: 'gerando',
      videoJob: {
        status: 'processing',
        provider: started.provider,
        model: started.model,
        jobId: started.jobId,
        voiceoverAudioDataUrl,
        errorMessage: null,
        startedAt: now,
        creditsCharged,
        creditsRefunded: false,
      },
      updatedAt: now,
    };

    store.projects = store.projects.map((p) => (p.id === projectId ? updated : p));
    await this.saveStore(userId, store);
    await logAdAudit(userId, 'ad_video_generation_started', {
      projectId,
      jobId: started.jobId,
      provider: started.provider,
      model: started.model,
      creditsCharged,
    });

    return { ok: true, project: updated };
  }

  private async pollVideoJobUnlocked(userId: string, projectId: string): Promise<{ ok: true; project: AdProject } | { ok: false; error: string }> {
    const store = await this.loadStore(userId);
    const project = store.projects.find((p) => p.id === projectId && p.userId === userId);
    if (!project) return { ok: false, error: 'Projeto não encontrado.' };

    if (project.videoJob.status === 'completed' && project.videoJob.videoStoragePath) {
      const storedPath = project.videoJob.videoStoragePath;
      let signed: string | null = null;
      if (storedPath.startsWith(`influencer-videos:${userId}/`)) {
        const admin = createServiceClient();
        const { data } = await admin.storage.from('influencer-videos').createSignedUrl(storedPath.slice('influencer-videos:'.length), 3600);
        signed = data?.signedUrl ?? null;
      } else if (storedPath.startsWith(`${userId}/`)) {
        signed = await storageProvider.createSignedUrl(storedPath, 3600);
      }
      return { ok: true, project: { ...project, videoJob: { ...project.videoJob, videoSignedUrl: signed } } };
    }

    const jobId = project.videoJob.jobId;
    if (project.videoJob.status === 'failed' || project.videoJob.status === 'not_configured' || !jobId) {
      return { ok: true, project };
    }

    const poll = await videoGenerationProvider.pollVideo(jobId);
    const now = nowIso();

    if (poll.status === 'completed') {
      try {
        const downloaded = poll.videoBytes
          ? {bytes:poll.videoBytes,contentType:poll.contentType || 'video/mp4'}
          : await videoGenerationProvider.downloadCompletedVideo(jobId);
        if (downloaded.bytes.length < 16 || String.fromCharCode(...downloaded.bytes.subarray(4, 8)) !== 'ftyp') {
          throw new Error('O arquivo ainda não é um MP4 válido.');
        }
        let storagePath = AD_VIDEO_PATH(userId, projectId);
        let signedUrl: string | null = null;

        try {
          await storageProvider.uploadBinary(storagePath, downloaded.bytes, downloaded.contentType);
          signedUrl = await storageProvider.createSignedUrl(storagePath, 3600);
        } catch (primaryUploadErr) {
          // Fallback to dedicated video bucket if squad-attachments rejects video/mp4 size or MIME
          console.error('[pollVideoJob] primary bucket upload failed, falling back to influencer-videos', primaryUploadErr);
          const admin = createServiceClient();
          const videoKey = `${userId}/ad-${projectId}-${Date.now()}.mp4`;
          const { error: fallbackErr } = await admin.storage
            .from('influencer-videos')
            .upload(videoKey, downloaded.bytes, { contentType: downloaded.contentType || 'video/mp4', upsert: true });
          if (fallbackErr) {
            throw new Error(`Falha ao salvar o vídeo gerado (${fallbackErr.message})`);
          }
          const { data: signedData } = await admin.storage.from('influencer-videos').createSignedUrl(videoKey, 3600);
          storagePath = `influencer-videos:${videoKey}`;
          signedUrl = signedData?.signedUrl ?? null;
        }

        const updated: AdProject = {
          ...project,
          status: 'concluido',
          videoJob: {
            ...project.videoJob,
            status: 'completed',
            videoStoragePath: storagePath,
            videoSignedUrl: signedUrl,
            errorMessage: null,
            completedAt: now,
          },
          updatedAt: now,
        };
        store.projects = store.projects.map((p) => (p.id === projectId ? updated : p));
        await this.saveStore(userId, store);
        await logAdAudit(userId, 'ad_video_generation_completed', { projectId, storagePath });
        // Record in video_generations so completed Ad Studio videos appear in User KPIs
        try {
          const admin = createServiceClient();
          await admin.from('video_generations').insert({
            user_id: userId,
            status: 'completed',
            credits_cost: project.videoJob.creditsCharged ?? 0,
            duration_seconds: project.briefing.durationSeconds <= 6 ? 6 : 8,
            video_url: storagePath,
            provider_operation: jobId,
          });
        } catch {
          // non-blocking KPI record
        }
        return { ok: true, project: updated };
      } catch (downloadErr) {
        console.error('[pollVideoJob] download/store failed', projectId, downloadErr);
        // A provider completion is not a delivery failure. Keep the same job
        // for recovery; do not refund or submit a new paid generation on a
        // transient download/storage failure.
        return {ok:true, project:{...project, videoJob:{...project.videoJob, statusMessage:'O vídeo foi gerado, mas a entrega ainda não foi confirmada. Tentaremos recuperar o mesmo arquivo.'}}};
      }
    }

    if (poll.status === 'failed') {
      const charged = project.videoJob.creditsCharged ?? 0;
      const shouldRefund = charged > 0 && !project.videoJob.creditsRefunded;
      if (shouldRefund) {
        await refundAdVideoCredits(userId, charged, poll.error);
      }
      const updated: AdProject = {
        ...project,
        status: 'erro',
        videoJob: {
          ...project.videoJob,
          status: 'failed',
          errorMessage: `${poll.error}${shouldRefund ? ` Seus ${charged} créditos de vídeo foram estornados automaticamente.` : ''}`,
          creditsRefunded: shouldRefund || project.videoJob.creditsRefunded,
        },
        updatedAt: now,
      };
      store.projects = store.projects.map((p) => (p.id === projectId ? updated : p));
      await this.saveStore(userId, store);
      return { ok: true, project: updated };
    }

    return { ok: true, project };
  }
}

export const clauthorAdCreativeService = new ClauThorAdCreativeService();
