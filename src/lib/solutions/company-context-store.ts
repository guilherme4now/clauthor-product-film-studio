export interface CompanyMemory {
  companyName: string;
  businessDescription: string;
  productsAndServices: string;
  targetAudience: string;
  personas: string;
  toneOfVoice: string;
  forbiddenWords: string;
  channels: string;
  offers: string;
  prices: string;
  competitors: string;
  differentials: string;
  approvalRules: string;
  referenceFiles: string;
  visualIdentity: string;
  importantLinks: string;
  source: string;
  updatedAt: string;
}

export interface ProjectMemory {
  projectName: string;
  currentFocus: string;
  activeOffer: string;
  keyDates: string;
  notes: string;
  source: string;
  updatedAt: string;
}

export interface TemporaryExecutionContext {
  notes: string;
  pastedData: string;
  expiresNote: string;
  updatedAt: string;
}

export interface FullCompanyContext {
  company: CompanyMemory;
  project: ProjectMemory;
  temporary: TemporaryExecutionContext;
}

const CONTEXT_STORAGE_KEY = 'clauthor_company_context_v1';

export function createEmptyCompanyContext(): FullCompanyContext {
  const now = new Date().toISOString();
  return {
    company: {
      companyName: '',
      businessDescription: '',
      productsAndServices: '',
      targetAudience: '',
      personas: '',
      toneOfVoice: '',
      forbiddenWords: '',
      channels: '',
      offers: '',
      prices: '',
      competitors: '',
      differentials: '',
      approvalRules: 'Toda publicação, envio no WhatsApp, alteração de preço ou ação externa exige aprovação explícita.',
      referenceFiles: '',
      visualIdentity: '',
      importantLinks: '',
      source: 'Cadastro manual em /contexto',
      updatedAt: now,
    },
    project: {
      projectName: '',
      currentFocus: '',
      activeOffer: '',
      keyDates: '',
      notes: '',
      source: 'Memória do projeto ativo',
      updatedAt: now,
    },
    temporary: {
      notes: '',
      pastedData: '',
      expiresNote: 'Dados temporários usados apenas na próxima execução (você pode limpar a qualquer momento).',
      updatedAt: now,
    },
  };
}

export function loadCompanyContext(): FullCompanyContext {
  if (typeof window === 'undefined') return createEmptyCompanyContext();
  try {
    const raw = window.localStorage.getItem(CONTEXT_STORAGE_KEY);
    if (!raw) return createEmptyCompanyContext();
    const parsed = JSON.parse(raw) as Partial<FullCompanyContext>;
    const empty = createEmptyCompanyContext();
    return {
      company: { ...empty.company, ...(parsed.company ?? {}) },
      project: { ...empty.project, ...(parsed.project ?? {}) },
      temporary: { ...empty.temporary, ...(parsed.temporary ?? {}) },
    };
  } catch {
    return createEmptyCompanyContext();
  }
}

export function saveCompanyContext(ctx: FullCompanyContext): FullCompanyContext {
  const now = new Date().toISOString();
  const next: FullCompanyContext = {
    company: { ...ctx.company, updatedAt: now },
    project: { ...ctx.project, updatedAt: now },
    temporary: { ...ctx.temporary, updatedAt: now },
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CONTEXT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function clearTemporaryExecutionContext(): FullCompanyContext {
  const current = loadCompanyContext();
  return saveCompanyContext({
    ...current,
    temporary: {
      ...current.temporary,
      notes: '',
      pastedData: '',
    },
  });
}

export function resetCompanyContext(): FullCompanyContext {
  const fresh = createEmptyCompanyContext();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(CONTEXT_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return fresh;
}

export function summarizeCompanyContextForPrompt(ctx: FullCompanyContext): string {
  const lines: string[] = [];
  const c = ctx.company;
  if (c.companyName) lines.push(`Empresa: ${c.companyName}`);
  if (c.businessDescription) lines.push(`Negócio: ${c.businessDescription}`);
  if (c.productsAndServices) lines.push(`Produtos/Serviços: ${c.productsAndServices}`);
  if (c.targetAudience) lines.push(`Público-alvo: ${c.targetAudience}`);
  if (c.personas) lines.push(`Personas: ${c.personas}`);
  if (c.toneOfVoice) lines.push(`Tom de voz: ${c.toneOfVoice}`);
  if (c.forbiddenWords) lines.push(`Palavras proibidas: ${c.forbiddenWords}`);
  if (c.channels) lines.push(`Canais: ${c.channels}`);
  if (c.offers) lines.push(`Ofertas: ${c.offers}`);
  if (c.prices) lines.push(`Preços: ${c.prices}`);
  if (c.differentials) lines.push(`Diferenciais: ${c.differentials}`);
  if (c.competitors) lines.push(`Concorrentes: ${c.competitors}`);
  if (c.approvalRules) lines.push(`Regras de aprovação: ${c.approvalRules}`);

  const p = ctx.project;
  if (p.projectName || p.currentFocus || p.activeOffer) {
    lines.push(
      `Projeto ativo: ${[p.projectName, p.currentFocus, p.activeOffer, p.keyDates].filter(Boolean).join(' · ')}`,
    );
  }

  const t = ctx.temporary;
  if (t.notes || t.pastedData) {
    lines.push(`Dados temporários da execução: ${[t.notes, t.pastedData].filter(Boolean).join('\n')}`);
  }

  return lines.join('\n');
}
