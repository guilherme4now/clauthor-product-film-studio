import { z } from 'zod';

/**
 * Brand Launch — pure domain module (no I/O, fully testable).
 * Server code, UI and the future public API all share these contracts.
 */

export const TRADEMARK_DISCLAIMER =
  'Análise preliminar baseada nos dados consultados. Esta análise não substitui a avaliação de um profissional especializado em propriedade industrial.';

export const CREATIVE_AVAILABILITY_DISCLAIMER =
  'Sugestão criativa gerada por IA. Não afirma disponibilidade de domínio, razão social ou registro de marca sem consulta oficial específica.';

export const NAME_OPTIONS_COUNT = 18;
/** The conversational flow starts with a manageable set. Advanced projects keep their configured count. */
export const QUICK_NAME_OPTIONS_COUNT = 10;

/** Initial creative direction is grounded in the submitted brief, not a second AI request.
 * The full strategy is generated later, after the customer chooses a name.
 */
export function quickNamingDirection(brief: BrandBrief): string {
  if (brief.positioning) return brief.positioning;
  return [
    brief.specialty || brief.segment || brief.brief,
    brief.differential && `Diferencial: ${brief.differential}`,
    brief.audience && `Público: ${brief.audience}`,
    brief.style.length && `Estilo: ${brief.style.join(', ')}`,
  ].filter(Boolean).join(' · ').slice(0, 300);
}

/* ───────────── Brief ───────────── */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .optional()
    .transform((v) => (v ? v : undefined));

const stringList = (maxItems: number, maxLen: number) =>
  z.array(z.string().trim().min(1).max(maxLen)).max(maxItems).default([]);

export const brandBriefSchema = z.object({
  brief: z
    .string()
    .trim()
    .min(10, 'Conte um pouco mais sobre o negócio (mínimo 10 caracteres).')
    .max(1200, 'Use no máximo 1200 caracteres na descrição.'),
  segment: optionalText(120),
  specialty: optionalText(120),
  differential: optionalText(400),
  audience: optionalText(300),
  region: optionalText(200),
  positioning: optionalText(240),
  style: stringList(8, 40),
  desiredPersonality: stringList(8, 40),
  requiredWords: stringList(10, 40),
  forbiddenWords: stringList(15, 40),
  priceRange: optionalText(80),
  locale: z.enum(['pt-BR', 'en-US', 'es-ES']).default('pt-BR'),
  market: z.enum(['BR', 'US', 'LATAM', 'EU', 'GLOBAL']).default('BR'),
  suggestionCount: z.coerce.number().int().min(4).max(24).default(NAME_OPTIONS_COUNT),
  checkTrademark: z.boolean().default(true),
  checkDomains: z.boolean().default(true),
  generateIdentity: z.boolean().default(true),
  generateMockups: z.boolean().default(true),
  generateWebsite: z.boolean().default(true),
});
export type BrandBrief = z.infer<typeof brandBriefSchema>;
export type BrandBriefInput = z.input<typeof brandBriefSchema>;

/* ───────────── Pipeline steps ───────────── */

export const STEP_STATUSES = ['pending', 'processing', 'completed', 'failed', 'skipped'] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];

export const STEP_KEYS = [
  'understand',
  'positioning',
  'names',
  'differentiation',
  'trademark',
  'domains',
  'dna',
  'identity',
  'mockups',
  'website',
  'launch',
] as const;
export type StepKey = (typeof STEP_KEYS)[number];

export const STEP_LABELS: Record<StepKey, string> = {
  understand: 'Entendendo o negócio',
  positioning: 'Definindo posicionamento',
  names: 'Gerando nomes de marca',
  differentiation: 'Avaliando diferenciação',
  trademark: 'Consultando dados de marcas do INPI',
  domains: 'Verificando domínios',
  dna: 'Criando o DNA da marca',
  identity: 'Gerando identidade visual',
  mockups: 'Criando mockups',
  website: 'Montando o site',
  launch: 'Preparando o lançamento',
};

/** Which implementation phase delivers each step. Steps of later phases are never faked. */
export const STEP_PHASE: Record<StepKey, number> = {
  understand: 1,
  positioning: 1,
  names: 1,
  differentiation: 1,
  trademark: 2,
  domains: 5,
  dna: 2,
  identity: 3,
  mockups: 4,
  website: 5,
  launch: 5,
};

/** Highest phase implemented in this build. Raise as phases ship. */
export const IMPLEMENTED_PHASE = 5;

export const STEPS_REQUIRING_APPROVED_NAME = new Set<StepKey>(['dna', 'identity', 'mockups', 'website', 'launch']);

export type BrandStep = {
  key: StepKey;
  status: StepStatus;
  message?: string;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
};

/** Step skipped before running: unchecked in the form, or not yet delivered. */
export function initialSteps(brief: BrandBrief): BrandStep[] {
  const optedOut: Partial<Record<StepKey, boolean>> = {
    trademark: !brief.checkTrademark,
    domains: !brief.checkDomains,
    identity: !brief.generateIdentity,
    mockups: !brief.generateMockups,
    website: !brief.generateWebsite,
  };
  return STEP_KEYS.map((key) => {
    if (optedOut[key]) return { key, status: 'skipped', message: 'Desmarcado no briefing.' };
    if (STEP_PHASE[key] > IMPLEMENTED_PHASE) {
      return { key, status: 'skipped', message: 'Ainda não configurado nesta versão do módulo.' };
    }
    return { key, status: 'pending' };
  });
}

export type RunStatus = 'queued' | 'running' | 'awaiting_approval' | 'completed' | 'failed';

export function deriveRunStatus(steps: BrandStep[], hasApprovedName: boolean): RunStatus {
  if (steps.some((s) => s.status === 'failed')) return 'failed';
  if (steps.some((s) => s.status === 'processing')) return 'running';
  const runnable = steps.filter(
    (s) => s.status === 'pending' && (hasApprovedName || !STEPS_REQUIRING_APPROVED_NAME.has(s.key)),
  );
  if (runnable.length === 0) return hasApprovedName ? 'completed' : 'awaiting_approval';
  const started = steps.some((s) => s.status === 'completed');
  return started ? 'running' : 'queued';
}

/** Next step to run: the first failed (retry) or pending one allowed by approval state. */
export function nextRunnableStep(steps: BrandStep[], hasApprovedName = false, namingOnly = false): BrandStep | undefined {
  const allowed = (s: BrandStep) => namingOnly ? ['understand', 'positioning', 'names', 'differentiation'].includes(s.key) : hasApprovedName || !STEPS_REQUIRING_APPROVED_NAME.has(s.key);
  return (
    steps.find((s) => s.status === 'failed' && allowed(s)) ??
    steps.find((s) => s.status === 'pending' && allowed(s))
  );
}

/* ───────────── Name options ───────────── */

export type NameRefineMode =
  | 'more'
  | 'sophisticated'
  | 'shorter'
  | 'portuguese'
  | 'international'
  | 'positioning';

export const REFINE_LABELS: Record<NameRefineMode, string> = {
  more: 'Novas opções',
  sophisticated: 'Mais sofisticados',
  shorter: 'Mais curtos',
  portuguese: 'Em português',
  international: 'Internacionais',
  positioning: 'Com posicionamento…',
};

export const refineRequestSchema = z.object({
  mode: z.enum(['more', 'sophisticated', 'shorter', 'portuguese', 'international', 'positioning']),
  positioning: z.string().trim().max(200).optional(),
});
export type RefineRequest = z.infer<typeof refineRequestSchema>;

export type PronunciationEase = 'alta' | 'media' | 'complexa';
export type GenericRiskLevel = 'baixo' | 'medio' | 'alto';

export type BrandNameOption = {
  id: string;
  runId: string;
  name: string;
  meaning?: string;
  rationale: string;
  pronunciation: string;
  pronunciationEase?: PronunciationEase;
  genericRisk?: GenericRiskLevel;
  spellingVariations?: string[];
  sloganSuggestions?: string[];
  availabilityStatus?: 'creative_suggestion_only' | 'verified_external';
  concept: string;
  personality: string[];
  scores: { differentiation: number; memorability: number; segmentFit: number };
  linguisticRisks: string[];
  domainSuggestions: string[];
  /** Live RDAP domain availability checks (Registro.br / Verisign). */
  domainChecks?: Array<{
    domain: string;
    status: 'available' | 'registered' | 'unknown';
    source: string;
    checkedAt: string;
    detail?: string;
  }>;
  /** Filled by the Trademark Search Service (Phase 2). */
  trademark: null | {
    baseLoaded: boolean;
    level: TrademarkRisk | null;
    matchCount: number;
    searchedAt: string;
    source: string;
    baseVersion: string;
  };
  favorite: boolean;
  hidden: boolean;
  approved: boolean;
  batch: number;
  createdAt: string;
};

export type TrademarkRisk = 'low' | 'attention' | 'high' | 'not_recommended';

const clampScore = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
};

const str = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';

const strList = (v: unknown, maxItems: number, maxLen: number): string[] =>
  Array.isArray(v) ? v.map((x) => str(x, maxLen)).filter(Boolean).slice(0, maxItems) : [];

function normalizePronunciationEase(raw: unknown, name: string): PronunciationEase {
  if (typeof raw === 'string') {
    const low = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (low.includes('alt') || low.includes('facil') || low === 'easy' || low === 'high') return 'alta';
    if (low.includes('comp') || low.includes('dific') || low === 'hard' || low === 'low') return 'complexa';
    if (low.includes('med') || low.includes('moder')) return 'media';
  }
  const letters = name.replace(/[^a-zA-ZÀ-ÿ]/g, '');
  if (letters.length <= 8 && !/[bcdfghjklmnpqrstvwxyz]{4,}/i.test(letters)) return 'alta';
  if (letters.length <= 14) return 'media';
  return 'complexa';
}

function normalizeGenericRisk(raw: unknown, differentiationScore: number, name: string): GenericRiskLevel {
  if (typeof raw === 'string') {
    const low = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (low.includes('baix') || low === 'low') return 'baixo';
    if (low.includes('alt') || low === 'high') return 'alto';
    if (low.includes('med') || low === 'medium') return 'medio';
  }
  const genericTerms = /\b(brasil|center|express|prime|pro|master|top|super|mega|plus|store|shop|group|studio)\b/i;
  if (differentiationScore >= 78 && !genericTerms.test(name)) return 'baixo';
  if (differentiationScore < 50 || (genericTerms.test(name) && differentiationScore < 70)) return 'alto';
  return 'medio';
}

function deriveSpellingVariations(name: string): string[] {
  const clean = name.trim();
  if (!clean) return [];
  const compact = clean.replace(/\s+/g, '');
  const upper = clean.toUpperCase();
  const variants = new Set<string>();
  if (clean.includes(' ')) {
    variants.add(compact);
    variants.add(clean.replace(/\s+/g, ' · '));
  } else {
    variants.add(upper);
    variants.add(`${clean} Co.`);
  }
  variants.delete(clean);
  return [...variants].slice(0, 3);
}

function deriveSloganSuggestions(name: string, concept: string): string[] {
  if (concept && concept.length >= 8) {
    return [
      `${name} — ${concept.replace(/\.$/, '')}.`,
      `A assinatura ${name} em cada detalhe.`,
    ];
  }
  return [
    `${name}. Identidade pensada para permanecer.`,
    `Experiência ${name}, do primeiro olhar ao resultado.`,
  ];
}

function matchesForbiddenWord(name: string, forbidden: string[]): boolean {
  if (forbidden.length === 0) return false;
  const folded = foldName(name);
  const words = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  for (const term of forbidden) {
    const clean = term
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (!clean) continue;
    if (words.includes(clean) || folded.includes(foldName(clean))) {
      return true;
    }
  }
  return false;
}

export type RawNameOption = Omit<
  BrandNameOption,
  'id' | 'runId' | 'trademark' | 'favorite' | 'hidden' | 'approved' | 'batch' | 'createdAt'
>;

/** Sanitises model output: dedupes, drops names already used or with forbidden words, caps at `count`. */
export function normalizeNameOptions(
  raw: unknown,
  opts: { count?: number; exclude?: string[]; forbiddenWords?: string[] } = {},
): RawNameOption[] {
  const count = opts.count ?? NAME_OPTIONS_COUNT;
  const forbiddenWords = opts.forbiddenWords ?? [];
  const root = raw && typeof raw === 'object' ? (raw as { names?: unknown }) : {};
  const list = Array.isArray(root.names) ? root.names : Array.isArray(raw) ? raw : [];
  const seen = new Set((opts.exclude ?? []).map(foldName));
  const out: RawNameOption[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const name = str(r.name, 40);
    if (name.length < 2) continue;
    if (matchesForbiddenWord(name, forbiddenWords)) continue;
    const key = foldName(name);
    if (seen.has(key)) continue;
    seen.add(key);
    const scores = (r.scores && typeof r.scores === 'object' ? r.scores : r) as Record<string, unknown>;
    const differentiation = clampScore(scores.differentiation);
    const memorability = clampScore(scores.memorability);
    const segmentFit = clampScore(scores.segmentFit);
    const concept = str(r.concept, 300);
    const meaning = str(r.meaning, 300) || concept;
    const rawVariations = strList(r.spellingVariations, 4, 40).filter((v) => v.trim() !== name.trim());
    const rawSlogans = strList(r.sloganSuggestions, 3, 120);
    out.push({
      name,
      meaning,
      rationale: str(r.rationale, 400),
      pronunciation: str(r.pronunciation, 60) || name,
      pronunciationEase: normalizePronunciationEase(r.pronunciationEase, name),
      genericRisk: normalizeGenericRisk(r.genericRisk, differentiation, name),
      spellingVariations: rawVariations.length > 0 ? rawVariations : deriveSpellingVariations(name),
      sloganSuggestions: rawSlogans.length > 0 ? rawSlogans : deriveSloganSuggestions(name, concept),
      availabilityStatus: 'creative_suggestion_only',
      concept,
      personality: strList(r.personality, 5, 30),
      scores: {
        differentiation,
        memorability,
        segmentFit,
      },
      linguisticRisks: strList(r.linguisticRisks, 4, 160),
      domainSuggestions: strList(r.domainSuggestions, 4, 60).map((d) => d.toLowerCase().replace(/\s+/g, '')),
    });
    if (out.length >= count) break;
  }
  return out;
}

/** Accent/case/plural-insensitive key, used for dedupe (and later by trademark matching). */
export function foldName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/s$/, '');
}

export function overallScore(s: BrandNameOption['scores']): number {
  return Math.round((s.differentiation + s.memorability + s.segmentFit) / 3);
}

/* ───────────── Run / project records ───────────── */

export type BrandRun = {
  id: string;
  projectId: string;
  userId: string;
  status: RunStatus;
  steps: BrandStep[];
  currentStep: StepKey | null;
  brief: BrandBrief;
  error?: string;
  model?: string;
  createdAt: string;
  updatedAt: string;
};

export type BrandProject = {
  id: string;
  userId: string;
  title: string;
  approvedNameId: string | null;
  createdAt: string;
  updatedAt: string;
};

export function projectTitleFromBrief(brief: string): string {
  const clean = brief.replace(/\s+/g, ' ').trim();
  return clean.length <= 60 ? clean : `${clean.slice(0, 57).trimEnd()}…`;
}
