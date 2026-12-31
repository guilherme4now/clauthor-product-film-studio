/**
 * Native CLauthor CRM Kanban & Mini-ERP Financial Store (server-only).
 * - Auto-detects Supabase Postgres tables (`public.crm_leads`, `public.erp_transactions`) every 60s:
 *     - Once Lovable applies `docs/brand-launch/schema.proposal.sql`, 100% of leads & transactions
 *       persist permanently in Postgres with owner-scoped RLS.
 *     - Until applied (or in unit tests without Supabase), transparently falls back to memory.
 * - Cross-module automation: moving a CRM deal to `'fechado'` with value > 0 automatically
 *   creates a matching revenue entry in the Mini-ERP Financial ledger.
 */
import crypto from 'node:crypto';
import { createServiceClient, env } from '@/lib/backend/clients.server';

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

let dbProbe: { ready: boolean; expiresAt: number } | null = null;

async function isSuiteDbReady(): Promise<boolean> {
  if (process.env.VITEST) return false;
  if (!(env('SUPABASE_URL') || env('VITE_SUPABASE_URL')) || !env('SUPABASE_SERVICE_ROLE_KEY')) {
    return false;
  }
  if (dbProbe && Date.now() < dbProbe.expiresAt) return dbProbe.ready;
  try {
    const admin = createServiceClient();
    const { error } = await admin.from('crm_leads').select('id').limit(1);
    const ready = !error;
    dbProbe = { ready, expiresAt: Date.now() + 60_000 };
    return ready;
  } catch {
    dbProbe = { ready: false, expiresAt: Date.now() + 60_000 };
    return false;
  }
}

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

function mapLeadRow(r: Record<string, unknown>): CrmLead {
  return {
    id: String(r.id),
    ownerUserId: String(r.user_id),
    brandName: String(r.brand_name ?? 'Minha Marca'),
    subdomain: r.subdomain ? String(r.subdomain) : undefined,
    name: String(r.name ?? ''),
    contact: String(r.contact ?? ''),
    message: String(r.message ?? ''),
    stage: (r.stage as CrmStage) ?? 'novo',
    estimatedValue: Number(r.estimated_value ?? 0) || 0,
    source: (r.source as CrmLead['source']) ?? 'manual',
    erpSynced: Boolean(r.erp_synced),
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
  };
}

function mapTxRow(r: Record<string, unknown>): ErpTransaction {
  return {
    id: String(r.id),
    ownerUserId: String(r.user_id),
    kind: r.kind === 'despesa' ? 'despesa' : 'receita',
    title: String(r.title ?? ''),
    category: String(r.category ?? 'Vendas'),
    amount: Number(r.amount ?? 0) || 0,
    status: r.status === 'pendente' ? 'pendente' : 'pago',
    brandName: r.brand_name ? String(r.brand_name) : undefined,
    leadId: r.lead_id ? String(r.lead_id) : undefined,
    date: String(r.tx_date ?? new Date().toISOString().slice(0, 10)).slice(0, 10),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function buildSnapshot(leads: CrmLead[], transactions: ErpTransaction[]) {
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

export async function getBusinessSuiteSnapshot(userId: string) {
  if (await isSuiteDbReady()) {
    const admin = createServiceClient();
    const [{ data: leadRows }, { data: txRows }] = await Promise.all([
      admin.from('crm_leads').select('*').eq('user_id', userId).order('updated_at', { ascending: false }).limit(200),
      admin.from('erp_transactions').select('*').eq('user_id', userId).order('tx_date', { ascending: false }).limit(200),
    ]);
    return buildSnapshot(
      (leadRows ?? []).map((r) => mapLeadRow(r as Record<string, unknown>)),
      (txRows ?? []).map((r) => mapTxRow(r as Record<string, unknown>)),
    );
  }
  const leads = [...userLeads(userId)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const transactions = [...userTxs(userId)].sort((a, b) => b.date.localeCompare(a.date));
  return buildSnapshot(leads, transactions);
}

export async function createCrmLead(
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
  options: {requireDurable?:boolean} = {},
): Promise<CrmLead> {
  const now = new Date().toISOString();
  const value = Math.max(0, Number(input.estimatedValue ?? 0) || 0);
  if (await isSuiteDbReady()) {
    const admin = createServiceClient();
    const { data, error } = await admin
      .from('crm_leads')
      .insert({
        user_id: userId,
        brand_name: input.brandName.trim() || 'Minha Marca',
        subdomain: input.subdomain?.trim() || null,
        name: input.name.trim(),
        contact: input.contact.trim(),
        message: (input.message ?? '').trim(),
        stage: 'novo',
        estimated_value: value,
        source: input.source ?? 'manual',
        erp_synced: false,
      })
      .select('*')
      .single();
    if (!error && data) return mapLeadRow(data as Record<string, unknown>);
  }

  if(options.requireDurable)throw new Error('CRM temporariamente indisponível.');
  const lead: CrmLead = {
    id: crypto.randomUUID(),
    ownerUserId: userId,
    brandName: input.brandName.trim() || 'Minha Marca',
    subdomain: input.subdomain?.trim() || undefined,
    name: input.name.trim(),
    contact: input.contact.trim(),
    message: (input.message ?? '').trim(),
    stage: 'novo',
    estimatedValue: value,
    source: input.source ?? 'manual',
    createdAt: now,
    updatedAt: now,
  };
  userLeads(userId).unshift(lead);
  return lead;
}

export async function updateCrmLead(
  userId: string,
  leadId: string,
  patch: { stage?: CrmStage; estimatedValue?: number; message?: string },
): Promise<{ lead: CrmLead | null; createdErpTx?: ErpTransaction }> {
  if (await isSuiteDbReady()) {
    const admin = createServiceClient();
    const { data: existing } = await admin
      .from('crm_leads')
      .select('*')
      .eq('id', leadId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!existing) return { lead: null };
    const prev = mapLeadRow(existing as Record<string, unknown>);
    const nextStage = patch.stage ?? prev.stage;
    const nextValue =
      patch.estimatedValue !== undefined ? Math.max(0, Number(patch.estimatedValue) || 0) : prev.estimatedValue;
    const nextMessage = patch.message !== undefined ? patch.message.trim() : prev.message;

    let createdErpTx: ErpTransaction | undefined;
    let erpSynced = Boolean(prev.erpSynced);
    if (nextStage === 'fechado' && !erpSynced && nextValue > 0) {
      createdErpTx = await createErpTransaction(userId, {
        kind: 'receita',
        title: `Venda fechada · ${prev.name}`,
        category: 'Vendas CRM',
        amount: nextValue,
        status: 'pendente',
        brandName: prev.brandName,
        leadId: prev.id,
      });
      erpSynced = true;
    }

    const { data: updated } = await admin
      .from('crm_leads')
      .update({
        stage: nextStage,
        estimated_value: nextValue,
        message: nextMessage,
        erp_synced: erpSynced,
        updated_at: new Date().toISOString(),
      })
      .eq('id', leadId)
      .eq('user_id', userId)
      .select('*')
      .single();

    return {
      lead: updated ? mapLeadRow(updated as Record<string, unknown>) : null,
      createdErpTx,
    };
  }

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
  if (next.stage === 'fechado' && !next.erpSynced && next.estimatedValue > 0) {
    createdErpTx = await createErpTransaction(userId, {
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

export async function deleteCrmLead(userId: string, leadId: string): Promise<boolean> {
  if (await isSuiteDbReady()) {
    const admin = createServiceClient();
    const { error } = await admin.from('crm_leads').delete().eq('id', leadId).eq('user_id', userId);
    return !error;
  }
  const list = userLeads(userId);
  const idx = list.findIndex((l) => l.id === leadId);
  if (idx < 0) return false;
  list.splice(idx, 1);
  return true;
}

export async function createErpTransaction(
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
): Promise<ErpTransaction> {
  const now = new Date().toISOString();
  const amount = Math.max(0, Number(input.amount) || 0);
  const txDate = input.date?.slice(0, 10) || now.slice(0, 10);
  const category = (input.category ?? (input.kind === 'receita' ? 'Vendas' : 'Operacional')).trim();

  if (await isSuiteDbReady()) {
    const admin = createServiceClient();
    const { data, error } = await admin
      .from('erp_transactions')
      .insert({
        user_id: userId,
        kind: input.kind,
        title: input.title.trim(),
        category,
        amount,
        status: input.status ?? 'pago',
        brand_name: input.brandName?.trim() || null,
        lead_id: input.leadId || null,
        tx_date: txDate,
      })
      .select('*')
      .single();
    if (!error && data) return mapTxRow(data as Record<string, unknown>);
  }

  const tx: ErpTransaction = {
    id: crypto.randomUUID(),
    ownerUserId: userId,
    kind: input.kind,
    title: input.title.trim(),
    category,
    amount,
    status: input.status ?? 'pago',
    brandName: input.brandName?.trim() || undefined,
    leadId: input.leadId,
    date: txDate,
    createdAt: now,
  };
  userTxs(userId).unshift(tx);
  return tx;
}

export async function toggleErpTransactionStatus(userId: string, txId: string): Promise<ErpTransaction | null> {
  if (await isSuiteDbReady()) {
    const admin = createServiceClient();
    const { data: existing } = await admin
      .from('erp_transactions')
      .select('*')
      .eq('id', txId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!existing) return null;
    const nextStatus = existing.status === 'pago' ? 'pendente' : 'pago';
    const { data: updated } = await admin
      .from('erp_transactions')
      .update({ status: nextStatus })
      .eq('id', txId)
      .eq('user_id', userId)
      .select('*')
      .single();
    return updated ? mapTxRow(updated as Record<string, unknown>) : null;
  }

  const list = userTxs(userId);
  const tx = list.find((t) => t.id === txId);
  if (!tx) return null;
  tx.status = tx.status === 'pago' ? 'pendente' : 'pago';
  return tx;
}

export async function deleteErpTransaction(userId: string, txId: string): Promise<boolean> {
  if (await isSuiteDbReady()) {
    const admin = createServiceClient();
    const { error } = await admin.from('erp_transactions').delete().eq('id', txId).eq('user_id', userId);
    return !error;
  }
  const list = userTxs(userId);
  const idx = list.findIndex((t) => t.id === txId);
  if (idx < 0) return false;
  list.splice(idx, 1);
  return true;
}
