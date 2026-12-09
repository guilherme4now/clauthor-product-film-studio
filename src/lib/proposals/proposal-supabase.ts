import { supabase } from '@/lib/supabase';
import type { Database, Json } from '@/integrations/supabase/types';
import {
  saveProposal,
  type ClientSignatureProof,
  type ProposalRecord,
  type ProposalStatus,
} from './proposal-contract-store';

type ProposalRow = Database['public']['Tables']['proposals']['Row'];

function generateShortShareToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `prp-${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  }
  return `prp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function hydrateProposalFromRow(row: ProposalRow): ProposalRecord {
  const rawPayload = (row.payload && typeof row.payload === 'object' ? row.payload : {}) as Partial<ProposalRecord>;
  const clientSig =
    row.client_signature && typeof row.client_signature === 'object'
      ? (row.client_signature as unknown as ClientSignatureProof)
      : rawPayload.clientSignature;

  return {
    id: row.id,
    shareToken: row.share_token,
    documentMode: rawPayload.documentMode ?? 'proposal_and_contract',
    generatedByAI: Boolean(rawPayload.generatedByAI),
    showWatermark: rawPayload.showWatermark,
    templateId: rawPayload.templateId ?? 'modern',
    contentPreset: rawPayload.contentPreset ?? 'corporativa-premium',
    issuerName: rawPayload.issuerName,
    issuerDocument: rawPayload.issuerDocument,
    issuerEmail: rawPayload.issuerEmail,
    issuerWhatsApp: rawPayload.issuerWhatsApp,
    issuerPixKey: rawPayload.issuerPixKey,
    issuerPaymentLink: rawPayload.issuerPaymentLink,
    title: row.title || rawPayload.title || 'Proposta Comercial',
    clientName: row.client_name || rawPayload.clientName || 'Cliente',
    clientCompany: row.client_company ?? rawPayload.clientCompany ?? '',
    clientEmail: row.client_email ?? rawPayload.clientEmail ?? '',
    scopeSummary: rawPayload.scopeSummary ?? '',
    deliverables: Array.isArray(rawPayload.deliverables) ? rawPayload.deliverables : [],
    investmentLabel: row.investment_label ?? rawPayload.investmentLabel ?? '',
    paymentTerms: rawPayload.paymentTerms ?? '',
    timeline: rawPayload.timeline ?? '',
    validityDays: typeof rawPayload.validityDays === 'number' ? rawPayload.validityDays : 7,
    differentials: Array.isArray(rawPayload.differentials) ? rawPayload.differentials : [],
    status: (row.status || rawPayload.status || 'Aguardando aprovação') as ProposalStatus,
    version: typeof rawPayload.version === 'number' ? rawPayload.version : 1,
    createdAt: row.created_at || rawPayload.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || rawPayload.updatedAt || new Date().toISOString(),
    signedAt: row.signed_at ?? rawPayload.signedAt,
    clientSignature: clientSig,
    auditTrail: Array.isArray(rawPayload.auditTrail) ? rawPayload.auditTrail : [],
    contract: rawPayload.contract,
  };
}

/**
 * Persists a proposal to Supabase `public.proposals` for the signed-in user.
 * Generates a clean short `share_token` once and keeps local cache updated.
 */
export async function syncProposalToSupabase(proposal: ProposalRecord): Promise<ProposalRecord> {
  try {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) return proposal;

    const shareToken = proposal.shareToken?.trim() || generateShortShareToken();
    const enriched: ProposalRecord = {
      ...proposal,
      shareToken,
    };

    const { error } = await supabase.from('proposals').upsert(
      {
        id: enriched.id,
        user_id: userId,
        share_token: shareToken,
        title: enriched.title,
        client_name: enriched.clientName,
        client_company: enriched.clientCompany || null,
        client_email: enriched.clientEmail || null,
        status: enriched.status,
        investment_label: enriched.investmentLabel || null,
        payload: enriched as unknown as NonNullable<Json>,
      },
      { onConflict: 'id' },
    );

    if (!error) {
      saveProposal(enriched);
      return enriched;
    }
    return proposal;
  } catch {
    return proposal;
  }
}

/**
 * Loads all proposals owned by the signed-in user from Supabase `public.proposals`.
 */
export async function fetchProposalsFromSupabase(): Promise<ProposalRecord[]> {
  try {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user?.id) return [];

    const { data, error } = await supabase
      .from('proposals')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error || !data) return [];
    return data.map(hydrateProposalFromRow);
  } catch {
    return [];
  }
}

/**
 * Fetches a single public proposal by its short `share_token` using the
 * SECURITY DEFINER RPC `get_proposal_by_share_token`.
 */
export async function fetchPublicProposalByToken(
  token: string,
): Promise<{ proposal: ProposalRecord; clientSignature: ClientSignatureProof | null } | null> {
  if (!token || token.length > 120) return null;
  try {
    const { data, error } = await supabase.rpc('get_proposal_by_share_token', {
      p_token: token,
    });
    if (error || !data || data.length === 0) return null;
    const row = data[0];
    const proposal = hydrateProposalFromRow(row);
    return {
      proposal,
      clientSignature: proposal.clientSignature ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Records the client's digital signature atomically in Supabase via
 * `sign_proposal_by_share_token` (locks row, updates status, appends audit trail).
 */
export async function signPublicProposalByToken(
  token: string,
  proof: ClientSignatureProof,
): Promise<ProposalRecord | null> {
  if (!token || token.length > 120) return null;
  try {
    const { data, error } = await supabase.rpc('sign_proposal_by_share_token', {
      p_token: token,
      p_signature: {
        ...proof,
        name: proof.signerName,
      } as unknown as Json,
    });
    if (error || !data || data.length === 0) return null;
    return hydrateProposalFromRow(data[0]);
  } catch {
    return null;
  }
}

export async function deleteProposalFromSupabase(id: string): Promise<void> {
  try {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user?.id) return;
    await supabase.from('proposals').delete().eq('id', id).eq('user_id', userRes.user.id);
  } catch {
    // non-blocking
  }
}
