/**
 * Native CLauthor CRM Kanban & Mini-ERP Financial Store (server-only).
 * - Owner-scoped per authenticated `userId`.
 * - Automatically receives real leads from published Brand Launch websites (`/api/public/site-lead`).
 * - Connected cross-module automation: moving a CRM deal to `'fechado'` with an estimated value
 *   automatically records a matching revenue entry in the Mini-ERP Financial ledger.
 */
import crypto from 'node:crypto';

export const CRM_STAGES = ['novo', 'contato', 'proposta', 'fechado', 'perdido'] as const;
export type CrmStage = (typeof CRM_STAGES)[number];

export const CRM_STAGE_LABELS: Record<CrmStage, string> = {
  novo: 'Novos Leads',
  contato: 'Em Contato',
  proposta: 'Proposta Enviada',
  fechado: 'Fechados',
  perdido: 'Perdidos',
};

export type CrmLead = {
  id: string;
  ownerUserId: string;
  brandName: string;
  subdomain?: string;
  name: string;
  contact: string;
  message: string;
  stage: CrmStage;
  estimatedValue: number;
  source: 'site' | 'whatsapp' | 'manual';
  erpSynced?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ErpTransaction = {
  id: string;
  ownerUserId: string;
  kind: 'receita' | 'despesa';
  title: string;
  category: string;
  amount: number;
  status: 'pago' | 'pendente';
  brandName?: string;
  leadId?: string;
  date: string;
  createdAt: string;
};

const leadsByUser = new Map<string, CrmLead[]>();
const txByUser = new Map<string, ErpTransaction[]>();

function userLeads(userId: string): CrmLead[] {
  let list = leadsByUser.get(userId);
  if (!list) {
    list = [];
    leadsByUser.set(userId, list);
  }
  return list;
}

function userTxs(userId: string): ErpTransaction[] {
  let list = txByUser.get(userId);
  if (!list) {
    list = [];
    txByUser.set(userId, list);
  }
  return list;
}

export function getBusinessSuiteSnapshot(userId: string) {
  const leads = [...userLeads(userId)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const transactions = [...userTxs(userId)].sort((a, b) => b.date.localeCompare(a.date));

  const pipelineValue = leads
    .filter((l) => l.stage !== 'perdido' && l.stage !== 'fechado')
    .reduce((sum, l) => sum + l.estimatedValue, 0);
  const closedValue = leads
    .filter((l) => l.stage === 'fechado')
    .reduce((sum, l) => sum + l.estimatedValue, 0);

  const paidRevenue = transactions
    .filter((t) => t.kind === 'receita' && t.status === 'pago')
    .reduce((sum, t) => sum + t.amount, 0);
  const pendingRevenue = transactions
    .filter((t) => t.kind === 'receita' && t.status === 'pendente')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpenses = transactions
    .filter((t) => t.kind === 'despesa')
    .reduce((sum, t) => sum + t.amount, 0);

  return {
    leads,
    transactions,
    kpis: {
      totalLeads: leads.length,
      openLeads: leads.filter((l) => l.stage !== 'fechado' && l.stage !== 'perdido').length,
      closedLeads: leads.filter((l) => l.stage === 'fechado').length,
      pipelineValue,
      closedValue,
      paidRevenue,
      pendingRevenue,
      totalExpenses,
      netBalance: paidRevenue - totalExpenses,
    },
  };
}

export function createCrmLead(
  userId: string,
  input: {
    brandName: string;
    subdomain?: string;
    name: string;
    contact: string;
    message?: string;
    estimatedValue?: number;
    source?: 'site' | 'whatsapp' | 'manual';
  },
): CrmLead {
  const now = new Date().toISOString();
  const lead: CrmLead = {
    id: crypto.randomUUID(),
    ownerUserId: userId,
    brandName: input.brandName.trim() || 'Minha Marca',
    subdomain: input.subdomain?.trim() || undefined,
    name: input.name.trim(),
    contact: input.contact.trim(),
    message: (input.message ?? '').trim(),
    stage: 'novo',
    estimatedValue: Math.max(0, Number(input.estimatedValue ?? 0) || 0),
    source: input.source ?? 'manual',
    createdAt: now,
    updatedAt: now,
  };
  userLeads(userId).unshift(lead);
  return lead;
}

export function updateCrmLead(
  userId: string,
  leadId: string,
  patch: { stage?: CrmStage; estimatedValue?: number; message?: string },
): { lead: CrmLead | null; createdErpTx?: ErpTransaction } {
  const list = userLeads(userId);
  const idx = list.findIndex((l) => l.id === leadId);
  if (idx < 0) return { lead: null };

  const prev = list[idx];
  const next: CrmLead = {
    ...prev,
    stage: patch.stage ?? prev.stage,
    estimatedValue:
      patch.estimatedValue !== undefined ? Math.max(0, Number(patch.estimatedValue) || 0) : prev.estimatedValue,
    message: patch.message !== undefined ? patch.message.trim() : prev.message,
    updatedAt: new Date().toISOString(),
  };

  let createdErpTx: ErpTransaction | undefined;
  // Cross-module automation: closing a deal with value > 0 logs a pending revenue in Mini-ERP once.
  if (next.stage === 'fechado' && !next.erpSynced && next.estimatedValue > 0) {
    createdErpTx = createErpTransaction(userId, {
      kind: 'receita',
      title: `Venda fechada · ${next.name}`,
      category: 'Vendas CRM',
      amount: next.estimatedValue,
      status: 'pendente',
      brandName: next.brandName,
      leadId: next.id,
    });
    next.erpSynced = true;
  }

  list[idx] = next;
  return { lead: next, createdErpTx };
}

export function deleteCrmLead(userId: string, leadId: string): boolean {
  const list = userLeads(userId);
  const idx = list.findIndex((l) => l.id === leadId);
  if (idx < 0) return false;
  list.splice(idx, 1);
  return true;
}

export function createErpTransaction(
  userId: string,
  input: {
    kind: 'receita' | 'despesa';
    title: string;
    category?: string;
    amount: number;
    status?: 'pago' | 'pendente';
    brandName?: string;
    leadId?: string;
    date?: string;
  },
): ErpTransaction {
  const now = new Date().toISOString();
  const tx: ErpTransaction = {
    id: crypto.randomUUID(),
    ownerUserId: userId,
    kind: input.kind,
    title: input.title.trim(),
    category: (input.category ?? (input.kind === 'receita' ? 'Vendas' : 'Operacional')).trim(),
    amount: Math.max(0, Number(input.amount) || 0),
    status: input.status ?? 'pago',
    brandName: input.brandName?.trim() || undefined,
    leadId: input.leadId,
    date: input.date?.slice(0, 10) || now.slice(0, 10),
    createdAt: now,
  };
  userTxs(userId).unshift(tx);
  return tx;
}

export function toggleErpTransactionStatus(userId: string, txId: string): ErpTransaction | null {
  const list = userTxs(userId);
  const tx = list.find((t) => t.id === txId);
  if (!tx) return null;
  tx.status = tx.status === 'pago' ? 'pendente' : 'pago';
  return tx;
}

export function deleteErpTransaction(userId: string, txId: string): boolean {
  const list = userTxs(userId);
  const idx = list.findIndex((t) => t.id === txId);
  if (idx < 0) return false;
  list.splice(idx, 1);
  return true;
}
