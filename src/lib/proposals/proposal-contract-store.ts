/**
 * CLauthor Native Proposta & Contrato Store (MVP / Local Persistence).
 *
 * Structured to stay compatible with the `manifesto-modulo.json` blueprint
 * (`proposals`, `contracts`, `contract_signatories`, `signature_evidence`)
 * so when the full Supabase schema is added via Lovable, records map 1:1.
 */

export type ProposalStatus =
  | 'Rascunho'
  | 'Aguardando aprovação'
  | 'Enviada'
  | 'Aceita'
  | 'Assinada pelo cliente'
  | 'Em revisão'
  | 'Recusada'
  | 'Convertida em contrato';

export type ContractStatus = 'Rascunho' | 'Aguardando assinatura' | 'Assinado';

export interface ContractClause {
  id: string;
  title: string;
  body: string;
}

export interface ContractSignatory {
  id: string;
  name: string;
  role: 'Contratada' | 'Contratante';
  email: string;
  signedAt?: string;
  signatureDataUrl?: string;
}

export interface ContractRecord {
  id: string;
  title: string;
  status: ContractStatus;
  version: number;
  clauses: ContractClause[];
  signatories: ContractSignatory[];
  documentHash?: string;
  finalizedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalAuditEvent {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  detail: string;
}

export type ProposalVisualTemplateId = 'modern' | 'executive' | 'creative' | 'tech' | 'luxury';
export type ProposalContentPresetId = 'corporativa-premium' | 'rapida';

export const VISUAL_PROPOSAL_TEMPLATES: Array<{
  id: ProposalVisualTemplateId;
  name: string;
  preview: string;
  gradient: string;
}> = [
  {
    id: 'modern',
    name: 'Moderno Minimalista',
    preview: 'Design clean com contraste obsidiana',
    gradient: 'linear-gradient(135deg, #18181b 0%, #e5484d 100%)',
  },
  {
    id: 'executive',
    name: 'Executivo Premium',
    preview: 'Sofisticado e corporativo',
    gradient: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)',
  },
  {
    id: 'creative',
    name: 'Criativo Vibrante',
    preview: 'Cores vibrantes e modernas',
    gradient: 'linear-gradient(135deg, #7c3aed 0%, #06b6d4 100%)',
  },
  {
    id: 'tech',
    name: 'Tech Startup',
    preview: 'Visual SaaS escuro com destaque ciano',
    gradient: 'linear-gradient(135deg, #0f172a 0%, #22d3ee 100%)',
  },
  {
    id: 'luxury',
    name: 'Luxo & Sofisticação',
    preview: 'Marfim editorial com ouro champanhe',
    gradient: 'linear-gradient(135deg, #1c1917 0%, #d4af37 100%)',
  },
];

export const CONTENT_PROPOSAL_PRESETS: Array<{
  id: ProposalContentPresetId;
  name: string;
  description: string;
  showTimeline: boolean;
  showDifferentials: boolean;
  showFaq: boolean;
}> = [
  {
    id: 'corporativa-premium',
    name: 'Proposta Corporativa Premium',
    description: 'Completa: escopo, entregáveis, diferenciais, cronograma e FAQ',
    showTimeline: true,
    showDifferentials: true,
    showFaq: true,
  },
  {
    id: 'rapida',
    name: 'Proposta Rápida',
    description: 'Direto ao ponto: escopo, entregáveis, valor e aceite em 1 tela',
    showTimeline: false,
    showDifferentials: true,
    showFaq: false,
  },
];

export type ProposalDocumentMode = 'proposal_and_contract' | 'contract_only';

export interface ProposalRecord {
  id: string;
  shareToken?: string;
  documentMode?: ProposalDocumentMode;
  generatedByAI: boolean;
  showWatermark?: boolean;
  templateId?: ProposalVisualTemplateId;
  contentPreset?: ProposalContentPresetId;
  issuerName?: string;
  issuerDocument?: string;
  issuerEmail?: string;
  issuerWhatsApp?: string;
  issuerPixKey?: string;
  issuerPaymentLink?: string;
  title: string;
  clientName: string;
  clientCompany: string;
  clientEmail: string;
  scopeSummary: string;
  deliverables: string[];
  investmentLabel: string;
  paymentTerms: string;
  timeline: string;
  validityDays: number;
  differentials: string[];
  status: ProposalStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
  signedAt?: string;
  clientSignature?: ClientSignatureProof;
  auditTrail: ProposalAuditEvent[];
  contract?: ContractRecord;
}

export interface ProposalIssuerProfile {
  issuerName: string;
  issuerDocument: string;
  issuerEmail: string;
  issuerWhatsApp: string;
  issuerPixKey: string;
  issuerPaymentLink?: string;
}

export interface ClientSignatureProof {
  signerName: string;
  signerDocument: string;
  signerEmail: string;
  signatureDataUrl: string;
  rubrica?: string;
  signedHash: string;
  signedAt: string;
  userAgent: string;
}

const ISSUER_STORAGE_KEY = 'clauthor_proposal_issuer_v1';
const CLIENT_PROOF_PREFIX = 'clauthor_proposal_signed_proof_v1:';

export function loadIssuerProfile(): ProposalIssuerProfile {
  if (typeof window === 'undefined') {
    return {
      issuerName: '',
      issuerDocument: '',
      issuerEmail: '',
      issuerWhatsApp: '',
      issuerPixKey: '',
      issuerPaymentLink: '',
    };
  }
  try {
    const raw = window.localStorage.getItem(ISSUER_STORAGE_KEY);
    if (!raw) {
      return {
        issuerName: '',
        issuerDocument: '',
        issuerEmail: '',
        issuerWhatsApp: '',
        issuerPixKey: '',
        issuerPaymentLink: '',
      };
    }
    const parsed = JSON.parse(raw) as Partial<ProposalIssuerProfile>;
    return {
      issuerName: parsed.issuerName ?? '',
      issuerDocument: parsed.issuerDocument ?? '',
      issuerEmail: parsed.issuerEmail ?? '',
      issuerWhatsApp: parsed.issuerWhatsApp ?? '',
      issuerPixKey: parsed.issuerPixKey ?? '',
      issuerPaymentLink: parsed.issuerPaymentLink ?? '',
    };
  } catch {
    return {
      issuerName: '',
      issuerDocument: '',
      issuerEmail: '',
      issuerWhatsApp: '',
      issuerPixKey: '',
      issuerPaymentLink: '',
    };
  }
}

export function saveIssuerProfile(profile: ProposalIssuerProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ISSUER_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

export function saveClientSignatureProof(tokenKey: string, proof: ClientSignatureProof): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `${CLIENT_PROOF_PREFIX}${tokenKey.slice(0, 64)}`;
    window.localStorage.setItem(key, JSON.stringify(proof));
  } catch {
    // ignore quota errors
  }
}

export function loadClientSignatureProof(tokenKey: string): ClientSignatureProof | null {
  if (typeof window === 'undefined') return null;
  try {
    const key = `${CLIENT_PROOF_PREFIX}${tokenKey.slice(0, 64)}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as ClientSignatureProof;
  } catch {
    return null;
  }
}

export function normalizeWhatsAppDigits(raw?: string): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

export function encodeProposalShareToken(proposal: ProposalRecord): string {
  const compact: Record<string, unknown> = {
    id: proposal.id,
    tp: proposal.templateId ?? 'modern',
    cp: proposal.contentPreset ?? 'corporativa-premium',
    t: proposal.title,
    cn: proposal.clientName,
    cc: proposal.clientCompany,
    ce: proposal.clientEmail,
    s: proposal.scopeSummary,
    d: proposal.deliverables.slice(0, 8),
    inv: proposal.investmentLabel,
    pt: proposal.paymentTerms,
    tl: proposal.timeline,
    vd: proposal.validityDays,
    df: proposal.differentials.slice(0, 5),
    v: proposal.version,
  };
  if (proposal.issuerName) compact.in = proposal.issuerName;
  if (proposal.issuerDocument) compact.id_doc = proposal.issuerDocument;
  if (proposal.issuerEmail) compact.ie = proposal.issuerEmail;
  if (proposal.issuerWhatsApp) compact.iw = normalizeWhatsAppDigits(proposal.issuerWhatsApp);
  if (proposal.issuerPixKey) compact.px = proposal.issuerPixKey.trim();
  if (proposal.issuerPaymentLink) compact.pl = proposal.issuerPaymentLink.trim();
  if (proposal.documentMode === 'contract_only') compact.dm = 'c';
  if (proposal.showWatermark) compact.wm = 1;
  if (proposal.contract?.clauses && proposal.contract.clauses.length > 0) {
    compact.cl = proposal.contract.clauses.slice(0, 8).map((c) => [c.title, c.body]);
  }
  try {
    const json = JSON.stringify(compact);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return proposal.id;
  }
}

export function decodeProposalShareToken(token: string): ProposalRecord | null {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const c = JSON.parse(json) as Record<string, unknown>;
    if (typeof c.t !== 'string' || !c.t.trim()) return null;
    const now = new Date().toISOString();
    const customClauses: ContractClause[] | undefined = Array.isArray(c.cl)
      ? c.cl
          .filter((item): item is [string, string] => Array.isArray(item) && item.length >= 2)
          .map((item, idx) => ({
            id: `cl-shared-${idx + 1}`,
            title: String(item[0]),
            body: String(item[1]),
          }))
      : undefined;

    const record: ProposalRecord = {
      id: typeof c.id === 'string' ? c.id : `shared-${Date.now().toString(36)}`,
      documentMode: c.dm === 'c' ? 'contract_only' : 'proposal_and_contract',
      generatedByAI: false,
      showWatermark: c.wm === 1 || c.wm === true,
      templateId: (typeof c.tp === 'string' ? c.tp : 'modern') as ProposalVisualTemplateId,
      contentPreset: (typeof c.cp === 'string' ? c.cp : 'corporativa-premium') as ProposalContentPresetId,
      issuerName: typeof c.in === 'string' ? c.in : undefined,
      issuerDocument: typeof c.id_doc === 'string' ? c.id_doc : undefined,
      issuerEmail: typeof c.ie === 'string' ? c.ie : undefined,
      issuerWhatsApp: typeof c.iw === 'string' ? c.iw : undefined,
      issuerPixKey: typeof c.px === 'string' ? c.px : undefined,
      issuerPaymentLink: typeof c.pl === 'string' ? c.pl : undefined,
      title: c.t,
      clientName: typeof c.cn === 'string' ? c.cn : 'Cliente',
      clientCompany: typeof c.cc === 'string' ? c.cc : '',
      clientEmail: typeof c.ce === 'string' ? c.ce : '',
      scopeSummary: typeof c.s === 'string' ? c.s : '',
      deliverables: Array.isArray(c.d) ? c.d.map(String) : [],
      investmentLabel: typeof c.inv === 'string' ? c.inv : '',
      paymentTerms: typeof c.pt === 'string' ? c.pt : '',
      timeline: typeof c.tl === 'string' ? c.tl : '',
      validityDays: typeof c.vd === 'number' ? c.vd : 7,
      differentials: Array.isArray(c.df) ? c.df.map(String) : [],
      status: 'Enviada',
      version: typeof c.v === 'number' ? c.v : 1,
      createdAt: now,
      updatedAt: now,
      auditTrail: [
        {
          id: 'ev-shared-open',
          timestamp: now,
          action: 'Link público visualizado',
          actor: 'Cliente',
          detail: 'Documento aberto via link compartilhável.',
        },
      ],
    };

    if (customClauses && customClauses.length > 0) {
      record.contract = {
        id: `ctr-shared-${record.id}`,
        title: `Contrato de Prestação de Serviços — ${record.title}`,
        status: 'Aguardando assinatura',
        version: record.version,
        clauses: customClauses,
        signatories: [],
        createdAt: now,
        updatedAt: now,
      };
    }

    return record;
  } catch {
    return null;
  }
}

export function buildProposalPublicLink(proposal: ProposalRecord, origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const token = proposal.shareToken?.trim() || encodeProposalShareToken(proposal);
  const query = proposal.documentMode === 'contract_only' ? '?modo=contrato' : '';
  return `${cleanOrigin}/p/${token}${query}`;
}

export function buildProposalWhatsAppUrl(proposal: ProposalRecord, publicLink: string): string {
  const greeting = proposal.clientName ? `Olá ${proposal.clientName}!` : 'Olá!';
  const issuerLine = proposal.issuerName ? ` por ${proposal.issuerName}` : '';
  const isContractOnly = proposal.documentMode === 'contract_only';
  const text = isContractOnly
    ? [
        `${greeting} Segue o contrato "${proposal.title}" (${proposal.investmentLabel}) preparado${issuerLine} para ${proposal.clientCompany || 'você'}:`,
        '',
        publicLink,
        '',
        'Você pode revisar as cláusulas e assinar eletronicamente direto pelo celular.',
      ].join('\n')
    : [
        `${greeting} Segue a proposta comercial "${proposal.title}" (${proposal.investmentLabel}) preparada${issuerLine} para ${proposal.clientCompany || 'você'}:`,
        '',
        publicLink,
        '',
        'Você pode revisar todos os detalhes, aceitar e assinar o contrato direto pelo celular.',
      ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppConfirmationUrl(
  proposal: ProposalRecord,
  proof: Pick<ClientSignatureProof, 'signerName' | 'signerDocument' | 'signedHash' | 'signedAt'>,
): string {
  const digits = normalizeWhatsAppDigits(proposal.issuerWhatsApp);
  const when = new Date(proof.signedAt).toLocaleString('pt-BR');
  const text = [
    `Olá${proposal.issuerName ? ` equipe ${proposal.issuerName}` : ''}! Acabei de aceitar e assinar "${proposal.title}" (${proposal.investmentLabel}).`,
    `Signatário: ${proof.signerName} (CPF/CNPJ: ${proof.signerDocument})`,
    `Data/Hora: ${when}`,
    `Protocolo SHA-256: ${proof.signedHash.slice(0, 24)}`,
  ].join('\n');
  return digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppRevisionUrl(
  proposal: ProposalRecord,
  kind: 'revision' | 'decline',
  message: string,
  clientName?: string,
): string {
  const digits = normalizeWhatsAppDigits(proposal.issuerWhatsApp);
  const who = clientName?.trim() || proposal.clientName || 'Cliente';
  const header =
    kind === 'revision'
      ? `Olá${proposal.issuerName ? ` equipe ${proposal.issuerName}` : ''}! Sou ${who} e gostaria de pedir um ajuste na proposta "${proposal.title}" (${proposal.investmentLabel}) [Status: Em revisão]:`
      : `Olá${proposal.issuerName ? ` equipe ${proposal.issuerName}` : ''}! Sou ${who}. Sobre a proposta "${proposal.title}" (${proposal.investmentLabel}), não vou seguir agora:`;
  const text = [header, '', message.trim() || 'Podemos conversar sobre os detalhes?'].join('\n');
  return digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildEmailRevisionMailtoUrl(
  proposal: ProposalRecord,
  kind: 'revision' | 'decline',
  message: string,
  clientName?: string,
): string {
  const to = proposal.issuerEmail?.trim() || '';
  const who = clientName?.trim() || proposal.clientName || 'Cliente';
  const subject = encodeURIComponent(
    kind === 'revision'
      ? `[Em revisão] Pedido de ajuste — ${proposal.title}`
      : `Retorno sobre a proposta — ${proposal.title}`,
  );
  const body = encodeURIComponent(
    [
      `Olá${proposal.issuerName ? ` ${proposal.issuerName}` : ''},`,
      '',
      kind === 'revision'
        ? `Sou ${who} e gostaria de solicitar um ajuste na proposta "${proposal.title}" (${proposal.investmentLabel}):`
        : `Sou ${who}. No momento não vou seguir com a proposta "${proposal.title}" (${proposal.investmentLabel}):`,
      '',
      message.trim() || 'Podemos alinhar os detalhes?',
    ].join('\n'),
  );
  return `mailto:${to}?subject=${subject}&body=${body}`;
}

const STORAGE_KEY = 'clauthor_proposals_v1';

export async function computeDocumentSha256(content: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(content);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Safe deterministic fallback if Web Crypto is unavailable
  let acc = 0;
  for (let i = 0; i < content.length; i++) {
    acc = (acc * 31 + content.charCodeAt(i)) >>> 0;
  }
  return `fallback-${acc.toString(16).padStart(8, '0')}`;
}

export function buildDefaultClauses(proposal: ProposalRecord): ContractClause[] {
  return [
    {
      id: 'cl-1',
      title: 'Cláusula 1 — Objeto',
      body: `O presente contrato tem como objeto a execução de "${proposal.title}" para ${proposal.clientCompany || proposal.clientName}, compreendendo: ${proposal.scopeSummary}.`,
    },
    {
      id: 'cl-2',
      title: 'Cláusula 2 — Entregáveis e Escopo',
      body: `Estão incluídos no escopo contratado os seguintes entregáveis:\n${proposal.deliverables.map((d, i) => `${i + 1}. ${d}`).join('\n')}.`,
    },
    {
      id: 'cl-3',
      title: 'Cláusula 3 — Investimento e Forma de Pagamento',
      body: `Pela execução dos serviços descritos, a CONTRATANTE pagará o valor de ${proposal.investmentLabel}, nas seguintes condições: ${proposal.paymentTerms}.`,
    },
    {
      id: 'cl-4',
      title: 'Cláusula 4 — Prazo e Aprovações',
      body: `O prazo estimado de execução é de ${proposal.timeline}. Toda entrega externa ou sensível dependerá de aprovação expressa da CONTRATANTE.`,
    },
    {
      id: 'cl-5',
      title: 'Cláusula 5 — Confidencialidade e Propriedade Intelectual',
      body: `As partes comprometem-se a manter sigilo sobre dados comerciais, estratégicos e credenciais compartilhadas durante a execução. Após quitação integral, os entregáveis finais pertencem à CONTRATANTE.`,
    },
    {
      id: 'cl-6',
      title: 'Cláusula 6 — Rescisão e Foro',
      body: `Qualquer parte poderá rescindir mediante aviso prévio de 15 dias, respeitando as entregas já concluídas. Fica eleito o foro da comarca da CONTRATADA para dirimir eventuais controvérsias.`,
    },
  ];
}

export function createSeedProposal(): ProposalRecord {
  const now = new Date().toISOString();
  return {
    id: 'prop-demo-clauthor',
    generatedByAI: false,
    title: 'Operação de Conteúdo e Captação via WhatsApp (30 dias)',
    clientName: 'Marina Oliveira',
    clientCompany: 'Clínica Exemplo',
    clientEmail: 'contato@clinicaexemplo.com.br',
    scopeSummary:
      'Estruturação de calendário editorial de 30 dias, roteiros de Reels, pacote de criativos e fluxo de qualificação de leads no WhatsApp com aprovação humana antes de cada publicação.',
    deliverables: [
      'Calendário editorial de 30 dias (Feed, Reels e Stories)',
      '12 roteiros de Reels + 18 legendas prontas com CTA para WhatsApp',
      'Playbook de atendimento e recuperação de orçamentos parados',
      'Fila de aprovação humana + relatório de entregas',
    ],
    investmentLabel: 'R$ 2.500,00',
    paymentTerms: '50% no aceite (Pix) + 50% em 15 dias',
    timeline: '30 dias corridos (primeira entrega em 48h)',
    validityDays: 7,
    differentials: [
      'Aprovação humana obrigatória antes de qualquer publicação ou envio',
      'Histórico auditável de versões e fontes utilizadas',
      'Foco direto em geração de conversas comerciais no WhatsApp',
    ],
    status: 'Aguardando aprovação',
    version: 1,
    createdAt: now,
    updatedAt: now,
    auditTrail: [
      {
        id: 'ev-1',
        timestamp: now,
        action: 'Proposta criada',
        actor: 'CLauthor Propostas',
        detail: 'Versão inicial v1 estruturada e pronta para revisão ou envio.',
      },
    ],
  };
}

function readAll(): ProposalRecord[] {
  if (typeof window === 'undefined') return [createSeedProposal()];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = [createSeedProposal()];
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as ProposalRecord[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seeded = [createSeedProposal()];
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return parsed;
  } catch {
    return [createSeedProposal()];
  }
}

function writeAll(items: ProposalRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export function listProposals(): ProposalRecord[] {
  return readAll().sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export function saveProposal(proposal: ProposalRecord): ProposalRecord {
  const all = readAll();
  const next = { ...proposal, updatedAt: new Date().toISOString() };
  const idx = all.findIndex((p) => p.id === next.id);
  if (idx >= 0) all[idx] = next;
  else all.unshift(next);
  writeAll(all);
  return next;
}

export function deleteProposal(id: string): ProposalRecord[] {
  const next = readAll().filter((p) => p.id !== id);
  writeAll(next);
  return next;
}

export function convertProposalToContract(
  proposal: ProposalRecord,
  customClauses?: ContractClause[],
): ProposalRecord {
  const now = new Date().toISOString();
  const contract: ContractRecord = {
    id: `ctr-${Date.now().toString(36)}`,
    title: `Contrato de Prestação de Serviços — ${proposal.title}`,
    status: 'Aguardando assinatura',
    version: 1,
    clauses: customClauses && customClauses.length > 0 ? customClauses : buildDefaultClauses(proposal),
    signatories: [
      {
        id: 'sig-contratante',
        name: proposal.clientName || 'Representante da Contratante',
        role: 'Contratante',
        email: proposal.clientEmail || 'cliente@empresa.com.br',
      },
      {
        id: 'sig-contratada',
        name: proposal.issuerName?.trim() || 'Responsável pela Contratada',
        role: 'Contratada',
        email: proposal.issuerEmail?.trim() || 'comercial@empresa.com.br',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  return saveProposal({
    ...proposal,
    status: 'Convertida em contrato',
    contract,
    auditTrail: [
      {
        id: `ev-${Date.now()}`,
        timestamp: now,
        action: 'Proposta aceita e convertida em contrato',
        actor: 'Aprovação Humana',
        detail: `Contrato ${contract.id} gerado com ${contract.clauses.length} cláusulas.`,
      },
      ...proposal.auditTrail,
    ],
  });
}

export async function signContractAsSignatory(
  proposal: ProposalRecord,
  signatoryId: string,
  signatureDataUrl: string,
): Promise<ProposalRecord> {
  if (!proposal.contract) return proposal;
  const now = new Date().toISOString();

  const updatedSignatories = proposal.contract.signatories.map((sig) =>
    sig.id === signatoryId
      ? { ...sig, signedAt: now, signatureDataUrl }
      : sig,
  );

  const allSigned = updatedSignatories.every((s) => Boolean(s.signedAt));
  const canonicalPayload = JSON.stringify({
    contractId: proposal.contract.id,
    title: proposal.contract.title,
    version: proposal.contract.version,
    clauses: proposal.contract.clauses,
    signatories: updatedSignatories.map((s) => ({
      name: s.name,
      role: s.role,
      email: s.email,
      signedAt: s.signedAt ?? null,
    })),
  });
  const documentHash = await computeDocumentSha256(canonicalPayload);
  const signer = updatedSignatories.find((s) => s.id === signatoryId);

  const updatedContract: ContractRecord = {
    ...proposal.contract,
    signatories: updatedSignatories,
    status: allSigned ? 'Assinado' : 'Aguardando assinatura',
    documentHash,
    finalizedAt: allSigned ? now : proposal.contract.finalizedAt,
    updatedAt: now,
  };

  return saveProposal({
    ...proposal,
    contract: updatedContract,
    auditTrail: [
      {
        id: `ev-${Date.now()}`,
        timestamp: now,
        action: `Assinatura registrada (${signer?.role ?? 'Signatário'})`,
        actor: signer?.name ?? 'Signatário',
        detail: `Hash SHA-256 atualizado: ${documentHash.slice(0, 16)}…`,
      },
      ...proposal.auditTrail,
    ],
  });
}
