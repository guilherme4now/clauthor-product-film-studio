import { getServerBrandRepository } from '@/lib/brand-launch/supabase-repository.server';
import { clauthorKnowledgeService } from '@/lib/knowledge/knowledge-service.server';
import { listBrandProjectMediaSlots } from '@/lib/branding/brand-project-media.server';
import { BRAND_PROJECT_MEDIA_LABELS } from '@/lib/branding/brand-project-media';
import { getLiveWebsite } from '@/lib/brand-launch/website';
import { readBrandHistoryMemory } from './brand-history-memory.server';
import type { GeneralChatRequest } from './general-assistant';

export type BusinessChatMemory = {
  brandContext?: GeneralChatRequest['brandContext'];
  projectContext?: string;
  knowledgeContext?: string;
  knowledgeUnavailable?: boolean;
  historicalContext?: string;
  savedNotes?: string;
  historyUnavailable?: boolean;
  knowledgeSources?: Array<{documentTitle: string; sectionLabel: string; snippet: string; relevanceScore: number; updatedAt: string}>;
};

const bounded = (value: unknown, limit = 500) =>
  typeof value === 'string' ? value.trim().slice(0, limit) : '';

/** Read authoritative context on the server. Never trust a browser's brand name,
 * guess a project from a similarly named business, or expose private storage URLs. */
export async function resolveBusinessChatMemory(userId: string, message: string, projectId?: string, options: { agentId?: string; includeHistory?: boolean; includeKnowledge?: boolean } = {}): Promise<BusinessChatMemory> {
  const memory: BusinessChatMemory = {};
  if (projectId) {
    const repo = getServerBrandRepository();
    const project = await repo.getProject(userId, projectId);
    if (!project || project.userId !== userId) throw new Error('A marca selecionada não está disponível nesta conta.');
    const [dna, slots, website, identity, mockups] = await Promise.all([
      repo.getBrandDna(userId, projectId),
      listBrandProjectMediaSlots(userId, projectId).catch(() => null),
      repo.getWebsite(userId,projectId).catch(()=>undefined),
      repo.getVisualIdentity(userId,projectId).catch(()=>undefined),
      repo.listMockups(userId,projectId).catch(()=>undefined),
    ]);
    const name = bounded(dna?.brandName || dna?.name || project.title, 120);
    const primaryColor = dna?.colorPalette.find(color => color.role === 'primary')?.hex;
    memory.brandContext = { brandName: name, primaryColor: primaryColor && /^#[0-9a-fA-F]{6}$/.test(primaryColor) ? primaryColor : undefined };
    // Deliberately include factual fields, not raw HTML, image URLs or the full project object.
    memory.projectContext = JSON.stringify({
      nome: name,
      dnaVersao: dna?.version ?? null,
      segmento: bounded(dna?.segment || dna?.category),
      especialidade: bounded(dna?.specialty),
      descricao: bounded(dna?.description, 1000),
      diferencial: bounded(dna?.differential),
      publico: bounded(dna?.audience),
      posicionamento: bounded(dna?.positioning),
      propostaDeValor: bounded(dna?.valueProposition),
      tomDeVoz: bounded(dna?.toneOfVoice),
      slogan: bounded(dna?.slogan),
      direcaoVisual: bounded(dna?.visualDirection, 1000),
      cores: dna?.colorPalette.slice(0, 10).map(c => ({ nome: bounded(c.name, 60), cor: bounded(c.hex, 20) })) ?? [],
      tipografia: dna ? { titulos: bounded(dna.typography.headings, 100), texto: bounded(dna.typography.body, 100) } : null,
      regras: dna?.usageRules.slice(0, 10).map(r => bounded(r, 200)) ?? [],
      arquivosCadastrados: slots?.map(slot => BRAND_PROJECT_MEDIA_LABELS[slot]) ?? null,
      criações: {
        identidadeVisual:identity===undefined?'indisponível':identity?'criada':'não criada',
        mockups:mockups?.length??null,
        site:website===undefined?'indisponível':!website?'não criado':website.publishedRevision?'publicado; alterações em rascunho':getLiveWebsite(website)?'publicado':'rascunho',
      },
    }).slice(0, 7000);
  }
  const historyTask = projectId && options.includeHistory !== false
    ? readBrandHistoryMemory(userId, projectId, message).then(context => {
      if (context) memory.historicalContext = context;
    }).catch(() => { memory.historyUnavailable = true; })
    : Promise.resolve();
  if (options.includeKnowledge !== false) try {
    const result = await clauthorKnowledgeService.queryKnowledge(userId, {
      query: message.slice(0, 1000),
      projectId: projectId ?? null,
      agentId: options.agentId ?? 'general-chat',
      topK: 5,
      strictScope: true,
      recordUsage: false,
      // Keep general-chat retrieval cheap; no additional embedding call here.
      useEmbeddings: false,
      includeProjectMemory: Boolean(projectId),
    });
    if (result.projectMemoryNotes?.length) memory.savedNotes = JSON.stringify(result.projectMemoryNotes);
    if (result.found) {
      memory.knowledgeContext = result.compiledContext.slice(0, 6500);
      memory.knowledgeSources = result.sources?.map(({documentTitle,sectionLabel,snippet,relevanceScore,updatedAt}) => ({documentTitle,sectionLabel,snippet,relevanceScore,updatedAt}));
    }
  } catch {
    memory.knowledgeUnavailable = true;
  }
  await historyTask;
  return memory;
}
