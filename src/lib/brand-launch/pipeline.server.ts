import { getNativeSitePreset, type NativeSitePresetId } from './website-presets';
import {
  NAME_OPTIONS_COUNT,
  STEP_LABELS,
  foldName,
  nextRunnableStep,
  normalizeNameOptions,
  quickNamingDirection,
  type BrandNameOption,
  type BrandRun,
  type NameRefineMode,
  type StepKey,
} from './domain';
import type { BrandRepository } from './repository';
import type { BrandNameGenerator } from './name-generator.server';
import type { BrandDnaGenerator } from './brand-dna.server';
import { aiBrandDnaGenerator } from './brand-dna.server';
import { trademarkSearchService, type TrademarkSearchService } from './trademark-service.server';
import { patchBrandDna, type BrandDNA } from './brand-dna';
import type { NameTrademarkReport } from './trademark-search';
import {
  generateVisualIdentity,
  nextSymbolStyle,
  type SymbolStyle,
  type VisualIdentity,
} from './visual-identity';
import {
  buildMockup,
  generateMockupGallery,
  type BrandMockup,
} from './mockups';
import { checkBrandDomains } from './domain-check.server';
import type { DomainCheckResult } from './domain-check';
import {
  generateWebsiteFromBrand,
  preserveLiveWebsite,
  sanitizeSiteText,
  sanitizeSubdomain,
  type WebsiteBlock,
  type WebsiteProject,
  type WebsiteTheme,
} from './website';
import {
  enhanceMockupsWithNanoBanana,
  generateNanoBananaLogoProposals,
  generateNanoBananaLogoShowcase,
} from './nano-banana-assets.server';

const now = () => new Date().toISOString();

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

/** Pairs of options that are nearly identical to each other (same brand family risk). */
export function findNearDuplicates(names: Pick<BrandNameOption, 'name'>[]): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const a = foldName(names[i].name);
      const b = foldName(names[j].name);
      if (a && b && levenshtein(a, b) <= 1) out.push([names[i].name, names[j].name]);
    }
  }
  return out;
}

type Deps = {
  repo: BrandRepository;
  generator: BrandNameGenerator;
  dnaGenerator?: BrandDnaGenerator;
  trademarkService?: TrademarkSearchService;
  domainChecker?: typeof checkBrandDomains;
};

export async function runTrademarkAnalysisForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  opts: {
    niceClasses?: number[];
    trademarkService?: TrademarkSearchService;
    /** When true (auto pipeline), caps slow per-query Infosimples lookups so initial name generation stays fast and saves balance. */
    autoPipeline?: boolean;
  } = {},
): Promise<NameTrademarkReport[]> {
  const run = await repo.getRun(userId, runId);
  if (!run) return [];
  const svc = opts.trademarkService ?? trademarkSearchService;
  const names = await repo.listNames(userId, runId);
  const reports: NameTrademarkReport[] = [];
  const briefText = [run.brief.brief, run.brief.audience, ...run.brief.style].filter(Boolean).join(' ');
  const ds = await svc.getDatasetStatusLive();

  // Infosimples queries the live INPI pePI portal (~5-12s and billed per name).
  // During automatic multi-name generation, consult the first 3 names right away and let the user
  // click the INPI status pill on any other name on demand (fast, zero timeout, zero wasted balance).
  const isInfosimples = ds.loaded && ds.source.toLowerCase().includes('infosimples');
  const maxBatch = opts.autoPipeline && isInfosimples ? 3 : names.length;
  const targetNames = names.slice(0, maxBatch);

  // Run live INPI lookups in small gentle batches (2 at a time) so APIs never hit 429 burst limits
  const BATCH_SIZE = 2;
  for (let i = 0; i < targetNames.length; i += BATCH_SIZE) {
    if (i > 0 && !process.env.VITEST) {
      await new Promise((r) => setTimeout(r, 200));
    }
    const slice = targetNames.slice(i, i + BATCH_SIZE);
    const batchReports = await Promise.all(
      slice.map((n) =>
        svc.analyzeNameLive({
          nameOptionId: n.id,
          query: n.name,
          briefText,
          niceClasses: opts.niceClasses,
        }),
      ),
    );
    for (const report of batchReports) {
      const saved = await repo.saveTrademarkReport(userId, runId, report);
      if (saved) reports.push(saved);
    }
  }

  const skippedCount = Math.max(0, names.length - targetNames.length);
  const publicSource = ds.source.replace(/\s*\(via\s+[^)]+\)/gi, '').trim() || 'INPI Brasil';
  const message = ds.loaded
    ? skippedCount > 0
      ? `${reports.length} nomes consultados em ${publicSource}; clique no selo INPI de qualquer outro nome para consultar ao vivo.`
      : `${reports.length} nomes consultados em ${publicSource} (${ds.baseVersion}).`
    : 'Consulta automática no INPI aguardando ativação da consulta oficial.';
  await repo.updateStep(userId, runId, 'trademark', {
    status: 'completed',
    message,
    finishedAt: now(),
  });
  return reports;
}

export async function generateBrandDnaForRun(
  deps: Pick<Deps, 'repo' | 'dnaGenerator'>,
  userId: string,
  runId: string,
): Promise<BrandDNA> {
  const { repo } = deps;
  const dnaGen = deps.dnaGenerator ?? aiBrandDnaGenerator;
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const names = await repo.listNames(userId, runId);
  const approvedName = names.find((n) => n.approved);
  if (!approvedName) throw new Error('Aprove um nome antes de gerar o Brand DNA.');

  const prev = await repo.getBrandDna(userId, run.projectId);
  const positioning = run.steps.find((s) => s.key === 'positioning')?.message ?? run.brief.brief;
  await repo.updateStep(userId, runId, 'dna', { status: 'processing', startedAt: now(), error: undefined });
  try {
    const { dna, model } = await dnaGen.generate({
      brief: run.brief,
      approvedName,
      positioning,
      prevVersion: prev?.version ?? 0,
    });
    const saved = await repo.saveBrandDna(userId, run.projectId, dna);
    if (!saved) throw new Error('Não foi possível salvar o Brand DNA.');
    await repo.setRunError(userId, runId, undefined, model);
    await repo.updateStep(userId, runId, 'dna', {
      status: 'completed',
      message: `Brand DNA v${saved.version} criado para ${saved.name}.`,
      finishedAt: now(),
    });
    await repo.audit(userId, 'brand.dna.generated', run.projectId, { version: saved.version, name: saved.name });
    return saved;
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Erro ao gerar Brand DNA.';
    await repo.updateStep(userId, runId, 'dna', { status: 'failed', error: message, finishedAt: now() });
    throw e;
  }
}

export async function updateBrandDnaForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  patch: Partial<BrandDNA>,
  changeSummary?: string,
): Promise<BrandDNA> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const current = await repo.getBrandDna(userId, run.projectId);
  if (!current) throw new Error('Gere o Brand DNA antes de editar.');
  const next = patchBrandDna(current, patch, changeSummary);
  const saved = await repo.saveBrandDna(userId, run.projectId, next);
  if (!saved) throw new Error('Não foi possível salvar a nova versão do Brand DNA.');
  await repo.audit(userId, 'brand.dna.updated', run.projectId, {
    version: saved.version,
    changeSummary: saved.changeSummary,
  });
  return saved;
}

export async function restoreBrandDnaVersionForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  version: number,
): Promise<BrandDNA> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const restored = await repo.restoreBrandDnaVersion(userId, run.projectId, version);
  if (!restored) throw new Error(`Versão v${version} do Brand DNA não encontrada.`);
  await repo.audit(userId, 'brand.dna.restored', run.projectId, {
    restoredFromVersion: version,
    newVersion: restored.version,
  });
  return restored;
}

export async function generateVisualIdentityForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  opts: { symbolStyle?: SymbolStyle; cycleStyle?: boolean } = {},
): Promise<VisualIdentity> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const dna = await repo.getBrandDna(userId, run.projectId);
  if (!dna) throw new Error('Gere o Brand DNA antes de criar a identidade visual.');

  const prev = await repo.getVisualIdentity(userId, run.projectId);
  const symbolStyle =
    opts.symbolStyle ?? (opts.cycleStyle && prev ? nextSymbolStyle(prev.symbolStyle) : undefined);

  await repo.updateStep(userId, runId, 'identity', { status: 'processing', startedAt: now(), error: undefined });
  try {
    const baseIdentity = generateVisualIdentity(dna, { symbolStyle, prevVersion: prev?.version ?? 0 });
    let identity: VisualIdentity = baseIdentity;

    if (!process.env.VITEST) {
      const { proposals, errors } = await generateNanoBananaLogoProposals(dna, {
        startingVersion: (prev?.logoHistory?.length ?? 0) + 1,
        userId,
      });
      if (proposals.length > 0) {
        const primary = proposals[0]!;
        const mergedHistory = [...(prev?.logoHistory ?? []), ...proposals].slice(-24);
        identity = {
          ...baseIdentity,
          aiLogoShowcaseUrl: primary.imageUrl,
          aiLogoEngine: primary.engine,
          aiLogoNotice: errors.length > 0 ? errors[0] : undefined,
          logoProposals: proposals,
          activeLogoProposalId: primary.id,
          logoHistory: mergedHistory,
        };
      } else {
        const fallback = await generateNanoBananaLogoShowcase(dna, userId);
        identity = fallback.url
          ? { ...baseIdentity, aiLogoShowcaseUrl: fallback.url, aiLogoEngine: fallback.engine }
          : { ...baseIdentity, aiLogoNotice: errors[0] || fallback.error };
      }
    }

    const saved = await repo.saveVisualIdentity(userId, run.projectId, identity);
    if (!saved) throw new Error('Não foi possível salvar a identidade visual.');
    await repo.updateStep(userId, runId, 'identity', {
      status: 'completed',
      message: saved.logoProposals?.length
        ? `Identidade visual v${saved.version} gerada (${saved.logoProposals.length} propostas de logo via ${saved.aiLogoEngine ?? 'Nano Banana'} + 6 variações SVG).`
        : saved.aiLogoShowcaseUrl
          ? `Identidade visual v${saved.version} gerada (${saved.aiLogoEngine ?? 'Nano Banana'} + 6 variações SVG).`
          : `Identidade visual v${saved.version} gerada (6 logos vetoriais SVG).`,
      finishedAt: now(),
    });
    await repo.audit(userId, 'brand.identity.generated', run.projectId, {
      version: saved.version,
      symbolStyle: saved.symbolStyle,
      nanoBanana: Boolean(saved.aiLogoShowcaseUrl),
      proposalsCount: saved.logoProposals?.length ?? 0,
      engine: saved.aiLogoEngine,
    });
    return saved;
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Erro ao gerar identidade visual.';
    await repo.updateStep(userId, runId, 'identity', { status: 'failed', error: message, finishedAt: now() });
    throw e;
  }
}

export async function generateMockupsForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  options: { regenerate?: boolean } = {},
): Promise<BrandMockup[]> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const dna = await repo.getBrandDna(userId, run.projectId);
  if (!dna) throw new Error('Gere o Brand DNA antes de criar os mockups.');
  const {loadBrandProjectMediaData}=await import('@/lib/branding/brand-project-media.server');
  const shared=await loadBrandProjectMediaData(userId,run.projectId,['logo']);
  const identity=(await repo.getVisualIdentity(userId,run.projectId)) ?? (shared.logo ? generateVisualIdentity(dna) : await generateVisualIdentityForRun(repo,userId,runId));

  await repo.updateStep(userId, runId, 'mockups', { status: 'processing', startedAt: now(), error: undefined });
  try {
    const existingMockups = await repo.listMockups(userId, run.projectId);
    const preservedBoards = existingMockups.filter((m) => Boolean(m.boardId));
    const existingPieces = options.regenerate ? [] : existingMockups.filter(m => !m.boardId);
    const baseGallery = generateMockupGallery(dna, identity).filter(m => !existingPieces.some(existing => existing.kind === m.kind));
    const gallery = process.env.VITEST || !baseGallery.length
      ? baseGallery
      : await enhanceMockupsWithNanoBanana(dna, baseGallery, {
          activeLogoUrl: shared.logo ?? identity.aiLogoShowcaseUrl,
          userId,
        });
    const resolvedGallery=gallery.map(piece=>{
      const previous=options.regenerate?existingMockups.find(m=>!m.boardId&&m.kind===piece.kind):undefined;
      if(!previous)return piece;
      // Preserve a finished image if the provider falls back to a vector preview.
      if(previous.aiImageUrl&&!piece.aiImageUrl&&!process.env.VITEST)return previous;
      return {...piece,id:previous.id,inKit:previous.inKit};
    });
    const combined = [...existingPieces, ...resolvedGallery, ...preservedBoards];
    const saved = await repo.saveMockups(userId, run.projectId, combined);
    const aiCount = saved.filter((m) => Boolean(m.aiImageUrl)).length;
    await repo.updateStep(userId, runId, 'mockups', {
      status: 'completed',
      message: aiCount > 0
        ? `${saved.length} mockups gerados (${aiCount} fotorrealistas via Nano Banana ancorados na logo).`
        : `${saved.length} mockups gerados com a identidade visual.`,
      finishedAt: now(),
    });
    await repo.audit(userId, 'brand.mockups.generated', run.projectId, { count: saved.length, aiCount });
    return saved;
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Erro ao gerar mockups.';
    await repo.updateStep(userId, runId, 'mockups', { status: 'failed', error: message, finishedAt: now() });
    throw e;
  }
}

export async function regenerateSingleMockupForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  mockupId: string,
): Promise<BrandMockup> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const dna = await repo.getBrandDna(userId, run.projectId);
  if (!dna) throw new Error('Brand DNA necessário para regenerar o mockup.');
  const { loadBrandProjectMediaData } = await import('@/lib/branding/brand-project-media.server');
  const shared = await loadBrandProjectMediaData(userId, run.projectId, ['logo']);
  const identity = (await repo.getVisualIdentity(userId, run.projectId)) ?? (shared.logo ? generateVisualIdentity(dna) : null);
  if (!identity) throw new Error('Identidade visual necessária para regenerar o mockup.');
  const list = await repo.listMockups(userId, run.projectId);
  const target = list.find((m) => m.id === mockupId);
  if (!target) throw new Error('Mockup não encontrado.');
  if (target.boardId) throw new Error('Use a opção de regerar a própria prancha para preservar o modelo.');

  const baseRegen = buildMockup(dna, identity, target.kind, {
    id: target.id,
    variant: target.variant + 1,
    inKit: target.inKit,
  });
  const enhancedList = process.env.VITEST
    ? [baseRegen]
    : await enhanceMockupsWithNanoBanana(dna, [baseRegen], {
        activeLogoUrl: shared.logo ?? identity.aiLogoShowcaseUrl,
        kinds: [target.kind],
        userId,
      });
  const regenerated = enhancedList[0] ?? baseRegen;
  if(target.aiImageUrl&&!regenerated.aiImageUrl&&!process.env.VITEST)throw new Error('A IA não concluiu a nova imagem. O mockup anterior foi preservado.');
  const saved = await repo.updateMockup(userId, run.projectId, regenerated);
  if (!saved) throw new Error('Não foi possível atualizar o mockup.');
  await repo.audit(userId, 'brand.mockup.regenerated', run.projectId, {
    mockupId: saved.id,
    kind: saved.kind,
    variant: saved.variant,
    nanoBanana: Boolean(saved.aiImageUrl),
  });
  return saved;
}

export async function toggleMockupInKitForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  mockupId: string,
  inKit: boolean,
): Promise<BrandMockup> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const list = await repo.listMockups(userId, run.projectId);
  const target = list.find((m) => m.id === mockupId);
  if (!target) throw new Error('Mockup não encontrado.');
  const saved = await repo.updateMockup(userId, run.projectId, { ...target, inKit });
  if (!saved) throw new Error('Não foi possível atualizar o kit da marca.');
  return saved;
}

export async function checkDomainsForNameOption(
  repo: BrandRepository,
  userId: string,
  runId: string,
  nameId: string,
  checker: typeof checkBrandDomains = checkBrandDomains,
): Promise<DomainCheckResult[]> {
  const names = await repo.listNames(userId, runId);
  const target = names.find((n) => n.id === nameId);
  if (!target) throw new Error('Nome não encontrado.');
  const results = await checker(target.name, target.domainSuggestions);
  const available = results.filter((r) => r.status === 'available');
  const toSave = available.length > 0 ? available : results;
  await repo.saveDomainChecks(userId, runId, nameId, toSave);
  return toSave;
}

/**
 * Checks RDAP domain availability for a list of brand name options in parallel batches,
 * keeping ONLY available (liberados) domains on each name and automatically hiding names
 * whose checked domains are all confirmed registered (when at least 1 name has a free domain).
 */
export async function checkAndFilterAvailableDomainsForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  targetNames: BrandNameOption[],
  checker: typeof checkBrandDomains = checkBrandDomains,
): Promise<{ checked: number; availableNames: number; hiddenTaken: number }> {
  const BATCH_SIZE = 5;
  const evaluated: Array<{ name: BrandNameOption; available: DomainCheckResult[]; allRegistered: boolean }> = [];

  for (let i = 0; i < targetNames.length; i += BATCH_SIZE) {
    const slice = targetNames.slice(i, i + BATCH_SIZE);
    const batch = await Promise.all(
      slice.map(async (n) => {
        const results = await checker(n.name, n.domainSuggestions);
        const available = results.filter((r) => r.status === 'available');
        const allRegistered = results.length > 0 && results.every((r) => r.status === 'registered');
        await repo.saveDomainChecks(userId, runId, n.id, available.length > 0 ? available : results);
        return { name: n, available, allRegistered };
      }),
    );
    evaluated.push(...batch);
  }

  const availableNames = evaluated.filter((e) => e.available.length > 0).length;
  let hiddenTaken = 0;
  if (availableNames > 0) {
    for (const item of evaluated) {
      if (item.available.length === 0 && item.allRegistered && !item.name.approved) {
        await repo.patchName(userId, item.name.id, { hidden: true });
        hiddenTaken++;
      }
    }
  }

  return { checked: targetNames.length, availableNames, hiddenTaken };
}

export async function generateWebsiteForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  opts: { theme?: WebsiteTheme; layoutPreset?: NativeSitePresetId; extras?: import('./website').WebsiteGenerationExtras } = {},
): Promise<WebsiteProject> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const prev = await repo.getWebsite(userId, run.projectId);
  if (prev?.importedSite) throw new Error('Este projeto é um site HTML. Abra Sites com efeitos para editar.');
  const dna = await repo.getBrandDna(userId, run.projectId);
  if (!dna) throw new Error('Gere o Brand DNA antes de montar o site.');
  const {loadBrandProjectMediaData}=await import('@/lib/branding/brand-project-media.server');
  const shared=await loadBrandProjectMediaData(userId,run.projectId,['logo','product','location']);
  const identity = (await repo.getVisualIdentity(userId, run.projectId)) ?? (shared.logo ? generateVisualIdentity(dna) : await generateVisualIdentityForRun(repo, userId, runId));
  const mockups = await repo.listMockups(userId, run.projectId);

  await repo.updateStep(userId, runId, 'website', { status: 'processing', startedAt: now(), error: undefined });
  try {
    const site = generateWebsiteFromBrand(dna, identity, mockups, {
      theme: opts.theme ?? prev?.theme,
      layoutPreset: opts.layoutPreset ?? (opts.theme && opts.theme !== prev?.theme ? undefined : prev?.layoutPreset),
      prevVersion: prev?.version ?? 0,
      subdomain: prev?.subdomain,
      customDomain: prev?.customDomain,
      extras: {
        segment: opts.extras?.segment || dna.segment || run.brief.segment || dna.category,
        location: opts.extras?.location || run.brief.region,
        services: opts.extras?.services,
        referenceSummary: opts.extras?.referenceSummary,
        desiredStructure: opts.extras?.desiredStructure,
        availableImages: shared.location || shared.product ? [shared.location ?? shared.product!] : opts.extras?.availableImages,
      },
    });
    const saved = await repo.saveWebsite(userId, run.projectId, preserveLiveWebsite(prev,{ ...site, ...(prev ? {blocks:prev.blocks,conciergeEnabled:prev.conciergeEnabled,nativeHosting:prev.nativeHosting,domainProof:prev.domainProof,officialLogoDataUrl:prev.officialLogoDataUrl,...(!shared.location&&!shared.product?{heroImageUrl:prev.heroImageUrl,heroImageCredit:prev.heroImageCredit,heroImageAlt:prev.heroImageAlt,aboutImageUrl:prev.aboutImageUrl,aboutImageAlt:prev.aboutImageAlt}:{})} : {}), ...(shared.logo ? {officialLogoDataUrl:shared.logo} : {}), ...(shared.location || shared.product ? {heroImageCredit: 'Foto fornecida pela marca', heroImageAlt: `Foto da marca ${dna.name}`} : {}), ...(shared.product && shared.location ? {aboutImageUrl:shared.product, aboutImageAlt: `Produto da marca ${dna.name}`} : {}) }));
    if (!saved) throw new Error('Não foi possível salvar o site.');
    await repo.updateStep(userId, runId, 'website', {
      status: 'completed',
      message: `Site v${saved.version} montado (${saved.blocks.filter((b) => b.enabled).length} blocos ativos).`,
      finishedAt: now(),
    });
    await repo.audit(userId, 'brand.website.generated', run.projectId, { version: saved.version, theme: saved.theme });
    return saved;
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Erro ao montar o site.';
    await repo.updateStep(userId, runId, 'website', { status: 'failed', error: message, finishedAt: now() });
    throw e;
  }
}

export async function updateWebsiteForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  patch: {
    theme?: WebsiteTheme;
    layoutPreset?: NativeSitePresetId | null;
    subdomain?: string;
    customDomain?: string;
    conciergeEnabled?: boolean;
    blocks?: WebsiteBlock[];
  },
): Promise<WebsiteProject> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const current = await repo.getWebsite(userId, run.projectId);
  if (!current) throw new Error('Gere o site antes de editar.');
  if (current.importedSite) throw new Error('Edite este modelo em Sites com efeitos.');

  const sanitizedBlocks = patch.blocks
    ? patch.blocks.map((b) => ({
        ...b,
        eyebrow: b.eyebrow !== undefined ? sanitizeSiteText(b.eyebrow, 80) : undefined,
        title: b.title !== undefined ? sanitizeSiteText(b.title, 160) : undefined,
        subtitle: b.subtitle !== undefined ? sanitizeSiteText(b.subtitle, 320) : undefined,
        ctaLabel: b.ctaLabel !== undefined ? sanitizeSiteText(b.ctaLabel, 60) : undefined,
        body: b.body !== undefined ? sanitizeSiteText(b.body, 800) : undefined,
        whatsappNumber: b.whatsappNumber !== undefined ? b.whatsappNumber.replace(/[^0-9+\-\s()]/g, '').slice(0, 24) : undefined,
        contactEmail: b.contactEmail !== undefined ? sanitizeSiteText(b.contactEmail, 120) : undefined,
        items: b.items?.slice(0, 12).map(item=>({title:sanitizeSiteText(item.title, 120),description:sanitizeSiteText(item.description, 500)})),
        faqs: b.faqs?.slice(0, 12).map(item=>({question:sanitizeSiteText(item.question, 160),answer:sanitizeSiteText(item.answer, 600)})),
      }))
    : current.blocks;

  const updated: WebsiteProject = {
    ...current,
    theme: getNativeSitePreset(patch.layoutPreset)?.theme ?? patch.theme ?? current.theme,
    layoutPreset: patch.layoutPreset === null ? undefined : patch.layoutPreset ?? (patch.theme && patch.theme !== current.theme ? undefined : current.layoutPreset),
    subdomain: patch.subdomain !== undefined ? sanitizeSubdomain(patch.subdomain) : current.subdomain,
    customDomain: patch.customDomain !== undefined ? sanitizeSiteText(patch.customDomain, 120) : current.customDomain,
    conciergeEnabled: patch.conciergeEnabled ?? current.conciergeEnabled,
    blocks: sanitizedBlocks,
    updatedAt: now(),
  };
  const saved = await repo.saveWebsite(userId, run.projectId, preserveLiveWebsite(current,updated));
  if (!saved) throw new Error('Não foi possível salvar as alterações do site.');
  return saved;
}

export async function publishWebsiteForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  opts: { subdomain?: string; customDomain?: string } = {},
  authorize: (ownerId:string,projectId:string)=>Promise<NonNullable<WebsiteProject['nativeHosting']>> =
    async (ownerId,projectId)=>(await import('./native-site-hosting.server')).authorizeNativeSitePublication(ownerId,projectId),
): Promise<WebsiteProject> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const current = await repo.getWebsite(userId, run.projectId);
  if (!current) throw new Error('Gere o site antes de publicar.');
  if (current.importedSite) throw new Error('Publique este modelo em Sites com efeitos.');

  const subdomain = opts.subdomain ? sanitizeSubdomain(opts.subdomain) : current.subdomain;
  const occupied = await repo.getPublishedWebsiteBySubdomain(subdomain);
  if (occupied && occupied.projectId !== run.projectId) throw new Error('Este endereço já está em uso. Escolha outro.');
  const nativeHosting=await authorize(userId,run.projectId);
  const {publishedRevision:_oldRevision,...draft}=current;
  const published: WebsiteProject = {
    ...draft,
    nativeHosting,
    conciergeEnabled:nativeHosting.kind==='basic'?false:current.conciergeEnabled,
    subdomain,
    customDomain: opts.customDomain !== undefined ? sanitizeSiteText(opts.customDomain, 120) : current.customDomain,
    published: true,
    publishedAt: now(),
    updatedAt: now(),
  };
  const saved = await repo.saveWebsite(userId, run.projectId, published);
  if (!saved) throw new Error('Não foi possível publicar o site.');
  const publicSite = await repo.getPublishedWebsiteBySubdomain(saved.subdomain);
  if (!publicSite || publicSite.projectId !== run.projectId) {
    throw new Error('Não foi possível confirmar o endereço público. Confira seu projeto antes de tentar novamente.');
  }
  await repo.updateStep(userId, runId, 'launch', {
    status: 'completed',
    message: `Publicado em /site/${saved.subdomain}`,
    finishedAt: now(),
  });
  await repo.audit(userId, 'brand.website.published', run.projectId, { subdomain: saved.subdomain });
  return saved;
}

async function runStep(deps: Deps, run: BrandRun, key: StepKey, namingOnly = false): Promise<void> {
  const { repo, generator } = deps;
  const u = run.userId;
  switch (key) {
    case 'understand': {
      await repo.updateStep(u, run.id, key, {
        status: 'completed',
        message: `Briefing entendido (${run.brief.locale}, mercado ${run.brief.market}).`,
        finishedAt: now(),
      });
      return;
    }
    case 'positioning': {
      if (namingOnly) {
        // Naming already receives the entire brief. A separate model call here adds
        // latency without being a prerequisite for generating useful suggestions.
        await repo.updateStep(u, run.id, key, {
          status: 'completed', message: quickNamingDirection(run.brief), finishedAt: now(),
        });
        return;
      }
      const { text, model } = await generator.positioning(run.brief);
      await repo.setRunError(u, run.id, undefined, model);
      await repo.updateStep(u, run.id, key, { status: 'completed', message: text, finishedAt: now() });
      return;
    }
    case 'names': {
      const current = await repo.getRun(u, run.id);
      const positioning = current?.steps.find((s) => s.key === 'positioning')?.message ?? run.brief.brief;
      const created = await generateNameBatch(deps, run, positioning, 'more');
      await repo.updateStep(u, run.id, key, {
        status: 'completed',
        message: `${created.length} opções geradas.`,
        finishedAt: now(),
      });
      return;
    }
    case 'differentiation': {
      const names = await repo.listNames(u, run.id);
      const dups = findNearDuplicates(names);
      await repo.updateStep(u, run.id, key, {
        status: 'completed',
        message: dups.length
          ? `${names.length} nomes comparados; ${dups.length} par(es) muito parecidos entre si.`
          : `${names.length} nomes comparados; nenhum par muito parecido.`,
        finishedAt: now(),
      });
      return;
    }
    case 'trademark': {
      await runTrademarkAnalysisForRun(repo, u, run.id, {
        trademarkService: deps.trademarkService,
        autoPipeline: true,
      });
      return;
    }
    case 'domains': {
      const names = await repo.listNames(u, run.id);
      const checker = deps.domainChecker ?? checkBrandDomains;
      const summary = await checkAndFilterAvailableDomainsForRun(repo, u, run.id, names, checker);
      await repo.updateStep(u, run.id, key, {
        status: 'completed',
        message:
          summary.availableNames > 0
            ? `${summary.availableNames} nome(s) com domínio liberado via RDAP${summary.hiddenTaken > 0 ? ` (${summary.hiddenTaken} já registrados ocultados)` : ''}.`
            : `Domínios verificados via RDAP para ${summary.checked} nomes.`,
        finishedAt: now(),
      });
      return;
    }
    case 'dna': {
      await generateBrandDnaForRun(deps, u, run.id);
      return;
    }
    case 'identity': {
      await generateVisualIdentityForRun(repo, u, run.id);
      return;
    }
    case 'mockups': {
      await generateMockupsForRun(repo, u, run.id);
      return;
    }
    case 'website': {
      await generateWebsiteForRun(repo, u, run.id);
      return;
    }
    case 'launch': {
      await repo.updateStep(u, run.id, key, {
        status: 'completed',
        message: 'Marca pronta para revisão final e publicação.',
        finishedAt: now(),
      });
      return;
    }
    default:
      throw new Error(`Etapa "${STEP_LABELS[key]}" ainda não está disponível.`);
  }
}

export async function generateNameBatch(
  deps: Deps,
  run: BrandRun,
  positioning: string,
  mode: NameRefineMode,
  focus?: string,
): Promise<BrandNameOption[]> {
  const { repo, generator } = deps;
  const existing = await repo.listNames(run.userId, run.id);
  const exclude = existing.map((n) => n.name);
  const targetCount = run.brief.suggestionCount ?? NAME_OPTIONS_COUNT;
  const { raw, model } = await generator.names({
    brief: run.brief,
    positioning,
    mode,
    focus,
    exclude,
    count: targetCount,
  });
  const normalized = normalizeNameOptions(raw, {
    count: targetCount,
    exclude,
    forbiddenWords: run.brief.forbiddenWords ?? [],
  });
  if (normalized.length === 0) {
    throw new Error('A IA não retornou nomes utilizáveis. Tente gerar novamente.');
  }
  await repo.setRunError(run.userId, run.id, undefined, model);
  return repo.addNames(run.userId, run.id, normalized);
}

/**
 * Runs every runnable step in order, persisting status after each one.
 * Safe to call again after a failure: completed steps are never repeated and the
 * failed step is retried — the progress already saved is never lost.
 */
export async function executeBrandRun(deps: Deps, userId: string, runId: string, opts: { namingOnly?: boolean } = {}): Promise<BrandRun | null> {
  const { repo } = deps;
  let run = await repo.getRun(userId, runId);
  if (!run) return null;
  // Already executing — unless it looks abandoned (server restarted mid-step): then take over.
  const STALE_MS = 3 * 60 * 1000;
  const busyStep = run.steps.find((s) => s.status === 'processing');
  if (busyStep && Date.now() - Date.parse(busyStep.startedAt ?? '') < STALE_MS) return run;
  if (busyStep) await repo.updateStep(userId, runId, busyStep.key, { status: 'pending' });
  run = (await repo.getRun(userId, runId)) ?? run;

  for (let guard = 0; guard < 20; guard++) {
    const project = await repo.getProject(userId, run.projectId);
    const hasApprovedName = project?.approvedNameId != null;
    const step = nextRunnableStep(run.steps, hasApprovedName, opts.namingOnly);
    if (!step) break;
    const started = await repo.updateStep(userId, runId, step.key, {
      status: 'processing',
      startedAt: now(),
      error: undefined,
    });
    if (!started) return null;
    try {
      await runStep(deps, started, step.key, opts.namingOnly);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Erro inesperado.';
      await repo.updateStep(userId, runId, step.key, { status: 'failed', error: message, finishedAt: now() });
      await repo.setRunError(userId, runId, message);
      await repo.audit(userId, 'brand.run.failed', runId, { step: step.key });
      return repo.getRun(userId, runId);
    }
    run = (await repo.getRun(userId, runId)) ?? run;
  }
  await repo.audit(userId, opts.namingOnly ? 'brand.naming.prepared' : 'brand.run.completed', runId);
  return repo.getRun(userId, runId);
}
