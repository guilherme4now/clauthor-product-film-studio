import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSignature,
  FileText,
  History,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  PenLine,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';
import { QuickAccountModal } from '@/components/auth/quick-account-modal';
import { SignaturePad } from '@/components/proposals/signature-pad';
import { ProposalContractCrossSell } from '@/components/proposals/proposal-contract-cross-sell';
import { ProposalTemplateRenderer } from '@/components/proposals/proposal-template-renderer';
import { supabase } from '@/lib/supabase';
import {
  buildDefaultClauses,
  buildProposalPublicLink,
  buildProposalWhatsAppUrl,
  CONTENT_PROPOSAL_PRESETS,
  convertProposalToContract,
  deleteProposal,
  listProposals,
  loadIssuerProfile,
  saveIssuerProfile,
  saveProposal,
  signContractAsSignatory,
  VISUAL_PROPOSAL_TEMPLATES,
  type ContractClause,
  type ProposalContentPresetId,
  type ProposalDocumentMode,
  type ProposalRecord,
  type ProposalVisualTemplateId,
} from '@/lib/proposals/proposal-contract-store';
import { generateProposalAndContractWithAI } from '@/lib/proposals/proposal-ai.functions';
import { sendProposalInviteEmail } from '@/lib/proposals/proposal-email.functions';
import {
  deleteProposalFromSupabase,
  fetchProposalsFromSupabase,
  syncProposalToSupabase,
} from '@/lib/proposals/proposal-supabase';
import {
  loadCompanyContext,
  summarizeCompanyContextForPrompt,
} from '@/lib/solutions/company-context-store';


function normalizePaymentUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes('.')) return `https://${trimmed}`;
  return trimmed;
}

export function ProposalsWorkspace({ embedded = false }: { embedded?: boolean }) {
  const generateAI = useServerFn(generateProposalAndContractWithAI);
  const sendInviteEmail = useServerFn(sendProposalInviteEmail);
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'new' | 'detail'>('list');
  const [detailTab, setDetailTab] = useState<'proposta' | 'contrato' | 'auditoria'>('proposta');
  const [signingSignatoryId, setSigningSignatoryId] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState('');
  const [formError, setFormError] = useState('');
  const [quotaNotice, setQuotaNotice] = useState('');
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [showQuickAuth, setShowQuickAuth] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Document creation mode: Proposal + Contract OR Contract Only
  const [documentMode, setDocumentMode] = useState<ProposalDocumentMode>('proposal_and_contract');
  const [showIssuerSettings, setShowIssuerSettings] = useState(false);

  // White-label issuer fields (saved once & reused)
  const [issuerName, setIssuerName] = useState('');
  const [issuerEmail, setIssuerEmail] = useState('');
  const [issuerWhatsApp, setIssuerWhatsApp] = useState('');
  const [issuerDocument, setIssuerDocument] = useState('');
  const [issuerPixKey, setIssuerPixKey] = useState('');
  const [issuerPaymentLink, setIssuerPaymentLink] = useState('');

  // New proposal / contract form
  const [clientName, setClientName] = useState('');
  const [clientCompany, setClientCompany] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [serviceDescription, setServiceDescription] = useState('');
  const [investmentLabel, setInvestmentLabel] = useState('R$ 2.500,00');
  const [paymentTerms, setPaymentTerms] = useState('50% no aceite + 50% na entrega');
  const [timeline, setTimeline] = useState('15 dias úteis');

  const mergeAndSetProposals = (remote: ProposalRecord[]) => {
    const local = listProposals();
    const byId = new Map<string, ProposalRecord>();
    for (const item of local) byId.set(item.id, item);
    for (const item of remote) {
      byId.set(item.id, item);
      saveProposal(item);
    }
    const merged = Array.from(byId.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
    setProposals(merged);
    setActiveId((prev) => prev ?? merged[0]?.id ?? null);
  };

  useEffect(() => {
    const items = listProposals();
    setProposals(items);
    if (items.length > 0) setActiveId(items[0].id);

    const savedIssuer = loadIssuerProfile();
    const ctxCompanyName = loadCompanyContext().company.companyName?.trim() || '';
    const resolvedIssuerName = savedIssuer.issuerName || ctxCompanyName;
    setIssuerName(resolvedIssuerName);
    setIssuerEmail(savedIssuer.issuerEmail || '');
    setIssuerWhatsApp(savedIssuer.issuerWhatsApp);
    setIssuerDocument(savedIssuer.issuerDocument);
    setIssuerPixKey(savedIssuer.issuerPixKey);
    setIssuerPaymentLink(savedIssuer.issuerPaymentLink ?? '');
    // Open issuer block automatically only if nothing was saved yet
    setShowIssuerSettings(!resolvedIssuerName && !savedIssuer.issuerWhatsApp);

    let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;

    const loadCloudAndSubscribe = async () => {
      const remote = await fetchProposalsFromSupabase();
      if (remote.length > 0) {
        mergeAndSetProposals(remote);
      }
      if (!realtimeChannel) {
        realtimeChannel = supabase
          .channel('proposals-realtime-sync')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'proposals' },
            () => {
              void fetchProposalsFromSupabase().then((fresh) => {
                if (fresh.length > 0) mergeAndSetProposals(fresh);
              });
            },
          )
          .subscribe();
      }
    };

    void supabase.auth.getSession().then(({ data }) => {
      const signed = Boolean(data.session);
      setIsSignedIn(signed);
      if (data.session?.user?.email) {
        setIssuerEmail((prev) => prev.trim() || data.session!.user!.email || '');
      }
      if (signed) void loadCloudAndSubscribe();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const signed = Boolean(session);
      setIsSignedIn(signed);
      if (session?.user?.email) {
        setIssuerEmail((prev) => prev.trim() || session.user.email || '');
      }
      if (signed) void loadCloudAndSubscribe();
    });
    return () => {
      sub.subscription.unsubscribe();
      if (realtimeChannel) {
        void supabase.removeChannel(realtimeChannel);
      }
    };
  }, []);

  const activeProposal = proposals.find((p) => p.id === activeId) ?? proposals[0] ?? null;

  const refreshAndSelect = (updated: ProposalRecord) => {
    setProposals(listProposals());
    setActiveId(updated.id);
    void syncProposalToSupabase(updated).then((synced) => {
      if (synced.shareToken && synced.shareToken !== updated.shareToken) {
        setProposals(listProposals());
      }
    });
  };

  const handleDeleteProposal = (id: string) => {
    const remaining = deleteProposal(id);
    void deleteProposalFromSupabase(id);
    setProposals(remaining);
    if (activeId === id) {
      setActiveId(remaining[0]?.id ?? null);
      if (remaining.length === 0) setViewMode('list');
    }
  };

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setQuotaNotice('');

    if (!clientName.trim()) {
      setFormError('Informe o nome do cliente para gerar o documento.');
      return;
    }
    if (!serviceDescription.trim()) {
      setFormError('Descreva rapidamente o serviço ou escopo do projeto.');
      return;
    }
    const cleanClientEmail = clientEmail.trim();
    if (cleanClientEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanClientEmail)) {
      setFormError('O e-mail do cliente parece inválido. Corrija ou deixe em branco.');
      return;
    }

    const cleanIssuerName = issuerName.trim();
    const cleanIssuerEmail = issuerEmail.trim();
    const cleanIssuerWhatsApp = issuerWhatsApp.trim();
    const cleanIssuerDocument = issuerDocument.trim();
    const cleanIssuerPixKey = issuerPixKey.trim();
    const cleanIssuerPaymentLink = normalizePaymentUrl(issuerPaymentLink);
    if (cleanIssuerPaymentLink !== issuerPaymentLink) {
      setIssuerPaymentLink(cleanIssuerPaymentLink);
    }

    saveIssuerProfile({
      issuerName: cleanIssuerName,
      issuerEmail: cleanIssuerEmail,
      issuerWhatsApp: cleanIssuerWhatsApp,
      issuerDocument: cleanIssuerDocument,
      issuerPixKey: cleanIssuerPixKey,
      issuerPaymentLink: cleanIssuerPaymentLink,
    });

    const now = new Date().toISOString();
    const id = `prop-${Date.now().toString(36)}`;
    let generatedClauses: ContractClause[] | undefined;
    const isContractOnly = documentMode === 'contract_only';

    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session) {
      setAiLoading(true);
      try {
        const companyContextSummary = summarizeCompanyContextForPrompt(loadCompanyContext());
        const aiRes = await generateAI({
          data: {
            clientName,
            clientCompany,
            serviceDescription,
            investmentLabel,
            paymentTerms,
            timeline,
            companyContextSummary,
          },
        });
        if (!aiRes.ok) {
          setQuotaNotice(
            aiRes.error || 'Geramos a versão estruturada pronta para você revisar e enviar sem perder tempo.',
          );
        } else {
          generatedClauses = aiRes.data.clauses;
          const record: ProposalRecord = {
            id,
            documentMode,
            generatedByAI: true,
            showWatermark: false,
            issuerName: cleanIssuerName || undefined,
            issuerEmail: cleanIssuerEmail || undefined,
            issuerWhatsApp: cleanIssuerWhatsApp || undefined,
            issuerDocument: cleanIssuerDocument || undefined,
            issuerPixKey: cleanIssuerPixKey || undefined,
            issuerPaymentLink: cleanIssuerPaymentLink || undefined,
            title: aiRes.data.title,
            clientName: clientName.trim(),
            clientCompany: clientCompany.trim() || clientName.trim(),
            clientEmail: cleanClientEmail,
            scopeSummary: aiRes.data.scopeSummary,
            deliverables: aiRes.data.deliverables,
            investmentLabel: investmentLabel.trim() || 'A combinar',
            paymentTerms: paymentTerms.trim() || '50% no aceite + 50% na entrega',
            timeline: timeline.trim() || '15 dias úteis',
            validityDays: 7,
            differentials: aiRes.data.differentials,
            status: isContractOnly ? 'Convertida em contrato' : 'Aguardando aprovação',
            version: 1,
            createdAt: now,
            updatedAt: now,
            auditTrail: [
              {
                id: `ev-${Date.now()}`,
                timestamp: now,
                action: isContractOnly
                  ? `Contrato direto gerado com IA (${aiRes.provider})`
                  : `Proposta e minuta geradas com IA (${aiRes.provider})`,
                actor: cleanIssuerName || 'Motor CLauthor',
                detail: 'Pronto para revisão e envio ao cliente.',
              },
            ],
          };
          const saved = saveProposal(record);
          const clausesToUse =
            generatedClauses && generatedClauses.length > 0
              ? generatedClauses
              : buildDefaultClauses(saved);
          const withContractDraft = saveProposal({
            ...saved,
            contract: {
              id: `ctr-${Date.now().toString(36)}`,
              title: `Contrato de Prestação de Serviços — ${saved.title}`,
              status: isContractOnly ? 'Aguardando assinatura' : 'Rascunho',
              version: 1,
              clauses: clausesToUse,
              signatories: [
                {
                  id: 'sig-contratante',
                  name: saved.clientName,
                  role: 'Contratante',
                  email: saved.clientEmail || 'cliente@empresa.com.br',
                },
                {
                  id: 'sig-contratada',
                  name: cleanIssuerName || 'Responsável pela Contratada',
                  role: 'Contratada',
                  email: cleanIssuerEmail || 'comercial@empresa.com.br',
                },
              ],
              createdAt: now,
              updatedAt: now,
            },
          });
          refreshAndSelect(withContractDraft);
          setViewMode('detail');
          setDetailTab(isContractOnly ? 'contrato' : 'proposta');
          setAiLoading(false);
          return;
        }
      } catch {
        // graceful fallback below
      } finally {
        setAiLoading(false);
      }
    }

    // Structured fallback (signed-out demo or AI fallback)
    const fallbackBase: ProposalRecord = {
      id,
      documentMode,
      generatedByAI: false,
      showWatermark: !sessionData.session,
      issuerName: cleanIssuerName || undefined,
      issuerEmail: cleanIssuerEmail || undefined,
      issuerWhatsApp: cleanIssuerWhatsApp || undefined,
      issuerDocument: cleanIssuerDocument || undefined,
      issuerPixKey: cleanIssuerPixKey || undefined,
      issuerPaymentLink: cleanIssuerPaymentLink || undefined,
      title: serviceDescription.trim().slice(0, 80),
      clientName: clientName.trim(),
      clientCompany: clientCompany.trim() || clientName.trim(),
      clientEmail: cleanClientEmail,
      scopeSummary: serviceDescription.trim(),
      deliverables: [
        `Planejamento e execução de ${serviceDescription.trim().slice(0, 60)}`,
        'Acompanhamento de entregas com aprovação humana',
        'Pacote final exportável e documentado',
      ],
      investmentLabel: investmentLabel.trim() || 'R$ 2.500,00',
      paymentTerms: paymentTerms.trim() || '50% no aceite + 50% na entrega',
      timeline: timeline.trim() || '15 dias úteis',
      validityDays: 7,
      differentials: [
        'Aprovação explícita antes de qualquer ação externa',
        'Transparência total de escopo, prazo e investimento',
      ],
      status: isContractOnly ? 'Convertida em contrato' : 'Aguardando aprovação',
      version: 1,
      createdAt: now,
      updatedAt: now,
      auditTrail: [
        {
          id: `ev-${Date.now()}`,
          timestamp: now,
          action: isContractOnly ? 'Contrato direto criado' : 'Proposta criada (modo estruturado)',
          actor: cleanIssuerName || 'Usuário',
          detail: 'Pronto para personalização e envio.',
        },
      ],
    };

    const saved = saveProposal(fallbackBase);
    const finalRecord = isContractOnly ? convertProposalToContract(saved) : saved;
    refreshAndSelect(finalRecord);
    setViewMode('detail');
    setDetailTab(isContractOnly ? 'contrato' : 'proposta');
  };

  const handleConvertToContract = () => {
    if (!activeProposal) return;
    const existingClauses = activeProposal.contract?.clauses;
    const updated = convertProposalToContract(activeProposal, existingClauses);
    refreshAndSelect(updated);
    setDetailTab('contrato');
  };

  const handleUpdateClause = (clauseId: string, body: string) => {
    if (!activeProposal?.contract) return;
    const updated = saveProposal({
      ...activeProposal,
      contract: {
        ...activeProposal.contract,
        version: activeProposal.contract.version + 1,
        clauses: activeProposal.contract.clauses.map((c) =>
          c.id === clauseId ? { ...c, body } : c,
        ),
        updatedAt: new Date().toISOString(),
      },
    });
    refreshAndSelect(updated);
  };

  const handleExportJson = () => {
    if (!activeProposal) return;
    const blob = new Blob([JSON.stringify(activeProposal, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clauthor-proposta-${activeProposal.id}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div
      className={
        embedded
          ? 'rounded-3xl border border-white/15 bg-[#050507] p-4 text-[#F5F5F7] shadow-[0_0_48px_-18px_rgba(255,255,255,0.18)] sm:p-6'
          : 'min-h-screen bg-[#050507] text-[#F5F5F7]'
      }
    >
      {!embedded && <Navbar />}

      <main className={embedded ? 'mx-auto max-w-6xl' : 'mx-auto max-w-6xl px-5 pb-24 pt-24 sm:px-8 sm:pt-28'}>
        {/* Ultra-Minimalist 2-Color Header */}
        <header className="flex flex-wrap items-end justify-between gap-5 border-b border-white/[0.08] pb-7">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-zinc-300">
              Propostas &amp; Contratos
            </span>
            <h1 className="mt-4 font-[family-name:var(--font-sora)] text-2xl font-semibold leading-[1.08] tracking-[-0.035em] text-white sm:text-4xl">
              {embedded
                ? 'Propostas e contratos prontos para assinar'
                : 'Feche contratos no link — da proposta à assinatura SHA-256.'}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
              Envie proposta + contrato juntos ou vá direto ao contrato. O cliente assina em cursiva com rubrica, pede ajuste em 1 clique ou paga direto para você.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {viewMode !== 'list' && (
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="rounded-full border border-white/18 bg-white/[0.03] px-4 py-2.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-white/45 hover:text-white"
              >
                Todos ({proposals.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setDocumentMode('contract_only');
                setViewMode('new');
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:border-white/50 hover:bg-white/[0.1]"
            >
              <FileSignature className="h-3.5 w-3.5" /> Só contrato
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setDocumentMode('proposal_and_contract');
                setViewMode('new');
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#050507] shadow-[0_0_24px_-6px_rgba(255,255,255,0.45)] transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" /> Nova proposta
            </button>
          </div>
        </header>

        {/* Guest onboarding strip — monochrome */}
        {!isSignedIn && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/14 bg-[#09090C] px-5 py-3.5">
            <p className="text-xs text-zinc-300">
              <strong className="text-white">Modo teste:</strong> entre na sua conta para gerar textos e cláusulas sob medida com IA e salvar na nuvem em tempo real.
            </p>
            <button
              type="button"
              onClick={() => setShowQuickAuth(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#050507] hover:bg-zinc-200"
            >
              <Sparkles className="h-3.5 w-3.5" /> Entrar / Criar conta
            </button>
          </div>
        )}

        {/* Quota / info notice */}
        {quotaNotice && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/[0.04] px-5 py-3.5 text-xs text-zinc-200">
            <span>{quotaNotice}</span>
            <a
              href="/space?view=account&tab=tokens"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-[#050507] hover:bg-zinc-200"
            >
              Ver tokens
            </a>
          </div>
        )}

        {/* CREATE NEW PROPOSAL / CONTRACT — 2-Column Split-Screen with Live Preview */}
        {viewMode === 'new' && (
          <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.12fr)_minmax(320px,0.88fr)] lg:items-start">
            <form
              noValidate
              onSubmit={(e) => void handleCreateProposal(e)}
              className="rounded-[24px] border border-white/18 bg-[#09090C] p-6 shadow-[0_0_48px_-18px_rgba(255,255,255,0.2)] sm:p-7"
            >
              {/* Segmented Mode Toggle: Proposta + Contrato vs Só Contrato */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-5">
                <div>
                  <h2 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                    {documentMode === 'contract_only' ? 'Novo contrato direto' : 'Nova proposta comercial'}
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {documentMode === 'contract_only'
                      ? 'O link do cliente já abre direto nas cláusulas + assinatura com rubrica.'
                      : 'O cliente revisa a proposta, pode pedir ajuste ou aceitar e assinar o contrato.'}
                  </p>
                </div>

                <div
                  className="inline-grid grid-cols-2 gap-1 rounded-full border border-white/15 bg-[#050507] p-1"
                  role="tablist"
                  aria-label="Tipo de documento"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={documentMode === 'proposal_and_contract'}
                    onClick={() => setDocumentMode('proposal_and_contract')}
                    className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                      documentMode === 'proposal_and_contract'
                        ? 'bg-white text-[#050507]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Proposta + Contrato
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={documentMode === 'contract_only'}
                    onClick={() => setDocumentMode('contract_only')}
                    className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                      documentMode === 'contract_only'
                        ? 'bg-white text-[#050507]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Só Contrato
                  </button>
                </div>
              </div>

              {/* Collapsible Issuer Profile (never clutters repeated creation) */}
              <div className="mt-5 rounded-2xl border border-white/10 bg-[#050507]">
                <button
                  type="button"
                  onClick={() => setShowIssuerSettings((v) => !v)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <div className="min-w-0">
                    <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-400">
                      Seus dados (salvos automaticamente)
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-white">
                      {issuerName || 'Sua marca'}
                      {issuerEmail ? ` · ${issuerEmail}` : ''}
                      {issuerWhatsApp ? ` · ${issuerWhatsApp}` : ''}
                    </span>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 px-3 py-1 text-[11px] font-medium text-zinc-300">
                    {showIssuerSettings ? 'Fechar' : 'Editar'}
                    {showIssuerSettings ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </span>
                </button>

                {showIssuerSettings && (
                  <div className="grid grid-cols-1 gap-3 border-t border-white/[0.08] p-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-[11px] text-zinc-400">Sua empresa / marca</span>
                      <input
                        type="text"
                        value={issuerName}
                        onChange={(e) => setIssuerName(e.target.value)}
                        placeholder="Ex.: Studio Silva"
                        className="mt-1 w-full rounded-xl border border-white/14 bg-[#09090C] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-white/45 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-zinc-400">Seu e-mail (receber pedidos de ajuste)</span>
                      <input
                        type="text"
                        inputMode="email"
                        value={issuerEmail}
                        onChange={(e) => setIssuerEmail(e.target.value)}
                        placeholder="contato@suaempresa.com.br"
                        className="mt-1 w-full rounded-xl border border-white/14 bg-[#09090C] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-white/45 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-zinc-400">Seu WhatsApp (retorno do cliente)</span>
                      <input
                        type="tel"
                        value={issuerWhatsApp}
                        onChange={(e) => setIssuerWhatsApp(e.target.value)}
                        placeholder="(11) 99999-9999"
                        className="mt-1 w-full rounded-xl border border-white/14 bg-[#09090C] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-white/45 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-zinc-400">Seu CNPJ / CPF (opcional)</span>
                      <input
                        type="text"
                        value={issuerDocument}
                        onChange={(e) => setIssuerDocument(e.target.value)}
                        placeholder="00.000.000/0001-00"
                        className="mt-1 w-full rounded-xl border border-white/14 bg-[#09090C] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-white/45 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-zinc-400">Chave para QR Code pós-assinatura (opcional)</span>
                      <input
                        type="text"
                        value={issuerPixKey}
                        onChange={(e) => setIssuerPixKey(e.target.value)}
                        placeholder="CPF, CNPJ, e-mail ou celular"
                        className="mt-1 w-full rounded-xl border border-white/14 bg-[#09090C] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-white/45 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-zinc-400">Link de pagamento (opcional)</span>
                      <input
                        type="text"
                        value={issuerPaymentLink}
                        onChange={(e) => setIssuerPaymentLink(e.target.value)}
                        placeholder="pay.suaempresa.com.br/checkout"
                        className="mt-1 w-full rounded-xl border border-white/14 bg-[#09090C] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-white/45 focus:outline-none"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Essential 4-step clean inputs */}
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-zinc-400">
                    Nome do cliente *
                  </span>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ex.: Carlos Mendes"
                    className="mt-1.5 w-full rounded-xl border border-white/14 bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-zinc-400">
                    Empresa (opcional)
                  </span>
                  <input
                    type="text"
                    value={clientCompany}
                    onChange={(e) => setClientCompany(e.target.value)}
                    placeholder="Ex.: Mendes Odontologia"
                    className="mt-1.5 w-full rounded-xl border border-white/14 bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/50 focus:outline-none"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-zinc-400">
                    Serviço / Escopo do projeto *
                  </span>
                  <textarea
                    rows={3}
                    value={serviceDescription}
                    onChange={(e) => setServiceDescription(e.target.value)}
                    placeholder="Ex.: Gestão de conteúdo de 30 dias + 15 criativos em 2K + tráfego pago para WhatsApp"
                    className="mt-1.5 w-full rounded-xl border border-white/14 bg-[#050507] px-3.5 py-2.5 text-sm leading-relaxed text-white placeholder:text-zinc-600 focus:border-white/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-zinc-400">
                    Valor total
                  </span>
                  <input
                    type="text"
                    value={investmentLabel}
                    onChange={(e) => setInvestmentLabel(e.target.value)}
                    placeholder="R$ 2.500,00"
                    className="mt-1.5 w-full rounded-xl border border-white/14 bg-[#050507] px-3.5 py-2.5 text-sm text-white focus:border-white/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-zinc-400">
                    Prazo estimado
                  </span>
                  <input
                    type="text"
                    value={timeline}
                    onChange={(e) => setTimeline(e.target.value)}
                    placeholder="15 dias úteis"
                    className="mt-1.5 w-full rounded-xl border border-white/14 bg-[#050507] px-3.5 py-2.5 text-sm text-white focus:border-white/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-zinc-400">
                    Condições de pagamento
                  </span>
                  <input
                    type="text"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    placeholder="50% no aceite + 50% na entrega"
                    className="mt-1.5 w-full rounded-xl border border-white/14 bg-[#050507] px-3.5 py-2.5 text-sm text-white focus:border-white/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-zinc-400">
                    E-mail do cliente (opcional)
                  </span>
                  <input
                    type="text"
                    inputMode="email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="cliente@empresa.com.br"
                    className="mt-1.5 w-full rounded-xl border border-white/14 bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/50 focus:outline-none"
                  />
                </label>
              </div>

              {formError && (
                <p className="mt-4 rounded-xl border border-white/30 bg-white/[0.06] px-4 py-2.5 text-xs font-medium text-white">
                  {formError}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.08] pt-5">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className="rounded-full border border-white/15 px-4 py-2.5 text-xs font-medium text-zinc-300 hover:border-white/40 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={aiLoading}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-xs font-bold text-[#050507] shadow-[0_0_24px_-6px_rgba(255,255,255,0.45)] transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {aiLoading
                    ? documentMode === 'contract_only'
                      ? 'Gerando contrato com IA…'
                      : 'Gerando proposta e contrato…'
                    : documentMode === 'contract_only'
                      ? 'Gerar contrato pronto'
                      : 'Gerar proposta + contrato'}
                </button>
              </div>
            </form>

            {/* LIVE REAL-TIME PREVIEW CARD (Updates as you type) */}
            <aside className="rounded-[24px] border border-white/16 bg-[#09090C] p-6 shadow-[0_0_40px_-18px_rgba(255,255,255,0.18)] lg:sticky lg:top-24">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400">
                  Prévia em tempo real
                </span>
                <span className="rounded-full border border-white/20 bg-white/[0.05] px-2.5 py-0.5 font-mono text-[10px] text-white">
                  {documentMode === 'contract_only' ? 'Só Contrato' : 'Proposta + Contrato'}
                </span>
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <span className="text-[11px] text-zinc-500">
                    {issuerName.trim() || 'Sua empresa'} → {clientName.trim() || 'Nome do cliente'}
                    {clientCompany.trim() ? ` (${clientCompany.trim()})` : ''}
                  </span>
                  <h3 className="mt-1 font-[family-name:var(--font-sora)] text-lg font-semibold leading-snug text-white">
                    {serviceDescription.trim()
                      ? serviceDescription.trim().slice(0, 72)
                      : documentMode === 'contract_only'
                        ? 'Contrato de Prestação de Serviços'
                        : 'Sua proposta comercial aparecerá aqui'}
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-white/10 bg-[#050507] p-3">
                    <span className="block font-mono text-[9.5px] uppercase tracking-wider text-zinc-500">
                      Investimento
                    </span>
                    <strong className="mt-1 block text-sm font-semibold text-white">
                      {investmentLabel.trim() || 'A combinar'}
                    </strong>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#050507] p-3">
                    <span className="block font-mono text-[9.5px] uppercase tracking-wider text-zinc-500">
                      Prazo
                    </span>
                    <strong className="mt-1 block text-sm font-semibold text-white">
                      {timeline.trim() || '15 dias úteis'}
                    </strong>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#050507] p-3.5 text-xs leading-relaxed text-zinc-300">
                  <span className="block font-mono text-[9.5px] uppercase tracking-wider text-zinc-500">
                    O que o cliente vai conseguir fazer no link
                  </span>
                  <ul className="mt-2 space-y-1.5 text-[11.5px] text-zinc-300">
                    {documentMode === 'proposal_and_contract' && (
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-white" /> Revisar proposta ou pedir ajuste em 1 clique
                      </li>
                    )}
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-white" /> Assinar contrato (desenho ou cursiva) + rubrica
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-white" /> Certificado SHA-256 + sincronização em tempo real
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-white" />
                      {issuerPaymentLink || issuerPixKey
                        ? 'Pagar direto pelo seu Link / QR Code pós-assinatura'
                        : 'Baixar comprovante PDF · NF-e em breve'}
                    </li>
                  </ul>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* LIST VIEW */}
        {viewMode === 'list' && (
          <div className="mt-7 space-y-3">
            {proposals.length === 0 ? (
              <div className="rounded-[24px] border border-dashed border-white/18 bg-[#09090C] p-12 text-center">
                <h2 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                  Nenhuma proposta ou contrato ainda
                </h2>
                <p className="mt-1.5 text-xs text-zinc-400">
                  Crie sua primeira proposta comercial ou contrato direto em menos de 30 segundos.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDocumentMode('proposal_and_contract');
                      setViewMode('new');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#050507] hover:bg-zinc-200"
                  >
                    <Plus className="h-3.5 w-3.5" /> Nova proposta
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDocumentMode('contract_only');
                      setViewMode('new');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-5 py-2.5 text-xs font-semibold text-white hover:border-white/45"
                  >
                    <FileSignature className="h-3.5 w-3.5" /> Só contrato
                  </button>
                </div>
              </div>
            ) : (
              proposals.map((prop) => {
                const signed =
                  prop.contract?.status === 'Assinado' ||
                  Boolean(prop.clientSignature) ||
                  Boolean(prop.signedAt) ||
                  prop.status === 'Assinada pelo cliente';
                const isContractOnly = prop.documentMode === 'contract_only';
                return (
                  <div
                    key={prop.id}
                    className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/12 bg-[#09090C] p-5 transition-all hover:border-white/35 hover:shadow-[0_0_32px_-16px_rgba(255,255,255,0.22)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(prop.id);
                        setDetailTab(
                          isContractOnly || (prop.contract && prop.status === 'Convertida em contrato')
                            ? 'contrato'
                            : 'proposta',
                        );
                        setViewMode('detail');
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-zinc-400">
                          {prop.clientCompany || prop.clientName}
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span className="text-xs font-semibold text-white">{prop.investmentLabel}</span>
                        {isContractOnly && (
                          <span className="rounded-full border border-white/18 bg-white/[0.06] px-2 py-0.5 font-mono text-[9.5px] uppercase text-zinc-200">
                            Só Contrato
                          </span>
                        )}
                        {prop.generatedByAI && (
                          <span className="rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5 font-mono text-[9.5px] uppercase text-zinc-300">
                            IA
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 font-[family-name:var(--font-sora)] text-base font-semibold text-white sm:text-lg">
                        {prop.title}
                      </h3>
                      <p className="mt-1 line-clamp-1 text-xs text-zinc-400">{prop.scopeSummary}</p>
                    </button>

                    <div className="flex items-center gap-2.5">
                      <span
                        className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                          signed
                            ? 'border-white bg-white text-[#050507]'
                            : 'border-white/15 bg-white/[0.04] text-zinc-200'
                        }`}
                      >
                        {signed ? 'Assinado' : prop.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteProposal(prop.id)}
                        title="Excluir documento"
                        aria-label={`Excluir ${prop.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-white/12 text-zinc-500 transition-colors hover:border-white/40 hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* DETAIL VIEW (PROPOSTA + CONTRATO + ASSINATURA + AUDITORIA) */}
        {viewMode === 'detail' && activeProposal && (
          <div className="mt-7">
            {/* Clean 2-color Tabs + Share Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div className="flex flex-wrap gap-2">
                {[
                  ...(activeProposal.documentMode === 'contract_only'
                    ? []
                    : [{ id: 'proposta' as const, label: 'Proposta', icon: FileText }]),
                  { id: 'contrato' as const, label: 'Contrato & Assinatura', icon: FileSignature },
                  { id: 'auditoria' as const, label: `Auditoria (${activeProposal.auditTrail.length})`, icon: History },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = detailTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDetailTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-white bg-white text-[#050507]'
                          : 'border-white/14 bg-white/[0.03] text-zinc-300 hover:border-white/35 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window === 'undefined') return;
                    const link = buildProposalPublicLink(activeProposal, window.location.origin);
                    navigator.clipboard?.writeText(link).catch(() => {});
                    setCopiedLink(true);
                    window.setTimeout(() => setCopiedLink(false), 2400);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white hover:border-white/45"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                  {copiedLink ? 'Link copiado!' : 'Copiar link'}
                </button>
                <a
                  href={
                    typeof window !== 'undefined'
                      ? buildProposalWhatsAppUrl(
                          activeProposal,
                          buildProposalPublicLink(activeProposal, window.location.origin),
                        )
                      : '#'
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#050507] hover:bg-zinc-200"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Enviar no WhatsApp
                </a>
                <button
                  type="button"
                  disabled={sendingEmail}
                  onClick={async () => {
                    if (typeof window === 'undefined') return;
                    setEmailFeedback('');
                    const link = buildProposalPublicLink(activeProposal, window.location.origin);
                    const toEmail = activeProposal.clientEmail?.trim() || '';
                    const openMailto = () => {
                      const subject = encodeURIComponent(
                        `${activeProposal.documentMode === 'contract_only' ? 'Contrato' : 'Proposta Comercial'}: ${activeProposal.title}`,
                      );
                      const body = encodeURIComponent(
                        `Olá ${activeProposal.clientName || ''}!\n\nSegue o link de "${activeProposal.title}" (${activeProposal.investmentLabel}) para sua revisão e assinatura eletrônica:\n\n${link}\n\nVocê pode visualizar e assinar direto pelo celular ou computador.`,
                      );
                      window.open(`mailto:${toEmail}?subject=${subject}&body=${body}`, '_blank');
                    };

                    if (!isSignedIn || !toEmail) {
                      openMailto();
                      setEmailFeedback(
                        toEmail
                          ? 'Abrindo seu app de e-mail com o link pronto.'
                          : 'Abrimos seu app de e-mail com a mensagem pronta (preencha o destinatário).',
                      );
                      return;
                    }

                    setSendingEmail(true);
                    try {
                      const res = await sendInviteEmail({
                        data: {
                          toEmail,
                          clientName: activeProposal.clientName,
                          issuerName: activeProposal.issuerName || 'CLauthor',
                          proposalTitle: activeProposal.title,
                          investmentLabel: activeProposal.investmentLabel,
                          publicLink: link,
                        },
                      });
                      if (res.ok) {
                        setEmailFeedback(res.message);
                      } else {
                        setEmailFeedback(res.error);
                        if (res.needsResendSecret) openMailto();
                      }
                    } catch {
                      openMailto();
                      setEmailFeedback('Abrindo seu app de e-mail com o link.');
                    } finally {
                      setSendingEmail(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white hover:border-white/45 disabled:opacity-60"
                >
                  {sendingEmail ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  E-mail
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/14 px-3.5 py-2 text-xs text-zinc-300 hover:border-white/40 hover:text-white"
                >
                  <Printer className="h-3.5 w-3.5" /> PDF
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/14 px-3.5 py-2 text-xs text-zinc-300 hover:border-white/40 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" /> JSON
                </button>
              </div>
            </div>

            {emailFeedback && (
              <div className="mt-4 rounded-xl border border-white/18 bg-white/[0.04] px-4 py-2.5 text-xs text-zinc-200">
                {emailFeedback}
              </div>
            )}

            {detailTab === 'proposta' && activeProposal.documentMode !== 'contract_only' && (
              <div className="mt-6 space-y-6">
                {/* Templates Bar */}
                <div className="rounded-2xl border border-white/12 bg-[#09090C] p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-zinc-400">
                      Estilo visual da proposta
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      O link enviado ao cliente abre exatamente neste layout
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    {VISUAL_PROPOSAL_TEMPLATES.map((tpl) => {
                      const active = (activeProposal.templateId ?? 'modern') === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => {
                            const updated = saveProposal({
                              ...activeProposal,
                              templateId: tpl.id as ProposalVisualTemplateId,
                            });
                            refreshAndSelect(updated);
                          }}
                          className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                            active
                              ? 'border-white bg-white/[0.09] shadow-[0_0_20px_-8px_rgba(255,255,255,0.45)]'
                              : 'border-white/10 bg-[#050507] hover:border-white/30'
                          }`}
                        >
                          <span
                            className="h-6 w-6 shrink-0 rounded-lg border border-white/15"
                            style={{ background: tpl.gradient }}
                          />
                          <strong className="block truncate text-[11.5px] font-medium leading-tight text-white">
                            {tpl.name}
                          </strong>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                    {CONTENT_PROPOSAL_PRESETS.map((preset) => {
                      const active =
                        (activeProposal.contentPreset ?? 'corporativa-premium') === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            const updated = saveProposal({
                              ...activeProposal,
                              contentPreset: preset.id as ProposalContentPresetId,
                            });
                            refreshAndSelect(updated);
                          }}
                          className={`rounded-full border px-3.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                            active
                              ? 'border-white bg-white text-[#050507]'
                              : 'border-white/14 bg-white/[0.03] text-zinc-300 hover:text-white'
                          }`}
                        >
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live themed proposal */}
                <ProposalTemplateRenderer
                  proposal={activeProposal}
                  actionLabel={
                    activeProposal.contract
                      ? 'Abrir contrato vinculado'
                      : 'Aceitar e converter em contrato'
                  }
                  onPrimaryAction={handleConvertToContract}
                />
              </div>
            )}

            {detailTab === 'contrato' && (() => {
              const clientProof = activeProposal.clientSignature;
              const isClientSigned = Boolean(
                clientProof || activeProposal.signedAt || activeProposal.status === 'Assinada pelo cliente',
              );
              const effectiveClauses =
                activeProposal.contract && activeProposal.contract.clauses.length > 0
                  ? activeProposal.contract.clauses
                  : buildDefaultClauses(activeProposal);
              const isLocked = isClientSigned || activeProposal.contract?.status === 'Assinado';

              return (
                <div className="mt-6 space-y-6">
                  {/* Remote Client Signature Proof Banner */}
                  {clientProof && (
                    <div className="rounded-[24px] border border-white/30 bg-[#09090C] p-6 shadow-[0_0_40px_-14px_rgba(255,255,255,0.28)]">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-white">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Assinado digitalmente pelo cliente
                          </span>
                          <h3 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                            {clientProof.signerName}
                          </h3>
                          <p className="text-xs text-zinc-300">
                            CPF/CNPJ: <strong className="text-white">{clientProof.signerDocument}</strong>
                            {clientProof.signerEmail ? ` · ${clientProof.signerEmail}` : ''}
                            {clientProof.rubrica ? ` · Rubrica: ${clientProof.rubrica}` : ''}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            Registrado em {new Date(clientProof.signedAt).toLocaleString('pt-BR')}
                          </p>
                        </div>
                        {clientProof.signatureDataUrl && (
                          <img
                            src={clientProof.signatureDataUrl}
                            alt={`Assinatura de ${clientProof.signerName}`}
                            className="h-20 w-auto rounded-xl border border-white/20 bg-white p-1.5"
                          />
                        )}
                      </div>
                      {clientProof.signedHash && (
                        <div className="mt-4 space-y-2.5 rounded-xl border border-white/15 bg-[#050507] px-4 py-3 text-xs text-zinc-200">
                          <div className="flex flex-wrap items-center gap-2">
                            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                            <span>Certificado SHA-256 (SignuDoc Seal):</span>
                            <code className="break-all font-mono text-[11px] text-white">
                              {clientProof.signedHash}
                            </code>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const { buildAuditCertificateHtml, buildHashChainedAudit } = await import(
                                  '@/lib/proposals/signudoc-seal'
                                );
                                const chain = await buildHashChainedAudit([
                                  {
                                    event: 'Contrato criado no CLauthor',
                                    actor: 'Contratada',
                                    timestamp: activeProposal.createdAt || clientProof.signedAt,
                                    detail: activeProposal.title,
                                  },
                                  {
                                    event: 'Assinatura digital registrada pelo cliente',
                                    actor: clientProof.signerName,
                                    timestamp: clientProof.signedAt,
                                    detail: `SHA-256 ${clientProof.signedHash}`,
                                  },
                                  {
                                    event: 'Selo criptográfico e trilha encadeada emitidos',
                                    actor: 'CLauthor SignuDoc Seal',
                                    timestamp: new Date().toISOString(),
                                  },
                                ]);
                                const html = buildAuditCertificateHtml({
                                  documentId: activeProposal.id,
                                  title: activeProposal.title,
                                  clientName: activeProposal.clientName || clientProof.signerName,
                                  signerName: clientProof.signerName,
                                  signedAt: clientProof.signedAt,
                                  signedHash: clientProof.signedHash!,
                                  verifyOrigin: window.location.origin,
                                  events: chain,
                                });
                                const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = `certificado-auditoria-${activeProposal.id.slice(0, 8)}.html`;
                                document.body.appendChild(a);
                                a.click();
                                document.body.removeChild(a);
                                setTimeout(() => URL.revokeObjectURL(url), 1000);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#0A0A0C] hover:bg-zinc-200"
                            >
                              Baixar Certificado de Auditoria (PDF/HTML)
                            </button>
                            <a
                              href={`/verify?hash=${encodeURIComponent(clientProof.signedHash)}&doc=${encodeURIComponent(activeProposal.id)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 text-[11px] font-medium text-white/80 hover:bg-white/10"
                            >
                              Verificar publicamente (/verify)
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {!activeProposal.contract && !clientProof ? (
                    <div className="rounded-2xl border border-dashed border-white/18 bg-[#09090C] p-10 text-center">
                      <p className="text-sm text-zinc-300">
                        As cláusulas padrão já estão vinculadas ao link público do cliente. Clique abaixo para personalizar cláusulas ou assinar como Contratada antes de enviar.
                      </p>
                      <button
                        type="button"
                        onClick={handleConvertToContract}
                        className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#050507] hover:bg-zinc-200"
                      >
                        <FileSignature className="h-4 w-4" /> Abrir contrato para edição / assinatura
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Contract header */}
                      <div className="rounded-2xl border border-white/14 bg-[#09090C] p-6">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <span className="font-mono text-[10.5px] uppercase tracking-wider text-zinc-400">
                              {activeProposal.contract?.id ?? activeProposal.id} · v{activeProposal.contract?.version ?? activeProposal.version}
                            </span>
                            <h2 className="mt-1 font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
                              {activeProposal.contract?.title ?? `Contrato — ${activeProposal.title}`}
                            </h2>
                          </div>
                          <span
                            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                              isLocked
                                ? 'border-white bg-white text-[#050507]'
                                : 'border-white/20 bg-white/[0.05] text-zinc-200'
                            }`}
                          >
                            {isClientSigned
                              ? 'Assinado pelo cliente'
                              : activeProposal.contract?.status ?? 'Aguardando assinatura'}
                          </span>
                        </div>

                        {activeProposal.contract?.documentHash && !clientProof && (
                          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-[#050507] px-4 py-2.5 text-xs text-zinc-200">
                            <ShieldCheck className="h-4 w-4 shrink-0 text-white" />
                            <span>Integridade SHA-256:</span>
                            <code className="break-all font-mono text-[11px] text-white">
                              {activeProposal.contract.documentHash}
                            </code>
                          </div>
                        )}
                      </div>

                      {/* Clauses */}
                      <div className="space-y-4 rounded-2xl border border-white/14 bg-[#09090C] p-6">
                        <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                          {isLocked ? 'Cláusulas do contrato (travadas após assinatura)' : 'Cláusulas do contrato (editáveis)'}
                        </h3>
                        {effectiveClauses.map((clause) => (
                          <div key={clause.id} className="border-t border-white/[0.07] pt-4 first:border-t-0 first:pt-0">
                            <strong className="block text-sm font-medium text-white">{clause.title}</strong>
                            {isLocked || !activeProposal.contract ? (
                              <p className="mt-2 whitespace-pre-wrap rounded-xl border border-white/[0.08] bg-[#050507] p-3 text-xs leading-relaxed text-zinc-300">
                                {clause.body}
                              </p>
                            ) : (
                              <textarea
                                rows={3}
                                value={clause.body}
                                onChange={(e) => handleUpdateClause(clause.id, e.target.value)}
                                className="mt-2 w-full rounded-xl border border-white/12 bg-[#050507] p-3 text-xs leading-relaxed text-zinc-200 focus:border-white/45 focus:outline-none"
                              />
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Signatories */}
                      {activeProposal.contract && (
                        <div className="rounded-2xl border border-white/14 bg-[#09090C] p-6">
                          <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                            Signatários &amp; Assinatura Eletrônica
                          </h3>
                          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                            {activeProposal.contract.signatories.map((sig) => {
                              const isClientRole = /contratante|cliente/i.test(sig.role);
                              const resolvedImg = sig.signatureDataUrl || (isClientRole ? clientProof?.signatureDataUrl : undefined);
                              const resolvedSignedAt = sig.signedAt || (isClientRole ? clientProof?.signedAt : undefined);
                              const resolvedName = (isClientRole && clientProof?.signerName) || sig.name;
                              return (
                                <div
                                  key={sig.id}
                                  className="rounded-xl border border-white/10 bg-[#050507] p-4"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-[10.5px] uppercase text-zinc-400">{sig.role}</span>
                                    {resolvedSignedAt ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white">
                                        <CheckCircle2 className="h-3.5 w-3.5" /> Assinado
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-zinc-500">Pendente</span>
                                    )}
                                  </div>
                                  <strong className="mt-1 block text-sm text-white">{resolvedName}</strong>
                                  <span className="block text-xs text-zinc-500">
                                    {sig.email}
                                    {isClientRole && clientProof?.signerDocument ? ` · ${clientProof.signerDocument}` : ''}
                                  </span>

                                  {resolvedImg ? (
                                    <div className="mt-3">
                                      <img
                                        src={resolvedImg}
                                        alt={`Assinatura de ${resolvedName}`}
                                        className="h-16 w-auto rounded-lg border border-white/15 bg-white p-1"
                                      />
                                      <span className="mt-1 block text-[10.5px] text-zinc-500">
                                        Registrada em {new Date(resolvedSignedAt!).toLocaleString('pt-BR')}
                                        {isClientRole && clientProof?.rubrica ? ` · Rubrica: ${clientProof.rubrica}` : ''}
                                      </span>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setSigningSignatoryId(sig.id)}
                                      className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#050507] hover:bg-zinc-200"
                                    >
                                      <PenLine className="h-3.5 w-3.5" /> Assinar agora
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {signingSignatoryId && (
                            <div className="mt-5">
                              <SignaturePad
                                signerName={
                                  activeProposal.contract.signatories.find((s) => s.id === signingSignatoryId)?.name ??
                                  'Signatário'
                                }
                                onCancel={() => setSigningSignatoryId(null)}
                                onConfirm={async (dataUrl) => {
                                  const updated = await signContractAsSignatory(
                                    activeProposal,
                                    signingSignatoryId,
                                    dataUrl,
                                  );
                                  refreshAndSelect(updated);
                                  setSigningSignatoryId(null);
                                }}
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })()}

            {detailTab === 'auditoria' && (
              <div className="mt-6 space-y-3 rounded-2xl border border-white/14 bg-[#09090C] p-6">
                {activeProposal.auditTrail.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3 text-xs last:border-b-0 last:pb-0"
                  >
                    <div>
                      <strong className="text-sm text-white">{ev.action}</strong>
                      <p className="mt-0.5 text-zinc-400">
                        {ev.actor} · {ev.detail}
                      </p>
                    </div>
                    <span className="text-zinc-500">{new Date(ev.timestamp).toLocaleString('pt-BR')}</span>
                  </div>
                ))}
              </div>
            )}

            <ProposalContractCrossSell
              contextLabel={
                activeProposal.documentMode === 'contract_only' || Boolean(activeProposal.contract)
                  ? 'Contrato'
                  : 'Proposta'
              }
              clientName={activeProposal.clientName}
            />
          </div>
        )}
      </main>

      {!embedded && <Footer />}

      <QuickAccountModal
        open={showQuickAuth}
        source="site"
        onClose={() => setShowQuickAuth(false)}
        onSuccess={() => {
          setIsSignedIn(true);
          setShowQuickAuth(false);
        }}
      />
    </div>
  );
}
