import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  CheckCircle2,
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
} from 'lucide-react';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';
import { ClayReveal, ClayScrollProgress } from '@/components/landing/clay-motion';
import { QuickAccountModal } from '@/components/auth/quick-account-modal';
import { SignaturePad } from '@/components/proposals/signature-pad';
import { ProposalTemplateRenderer } from '@/components/proposals/proposal-template-renderer';
import { supabase } from '@/lib/supabase';
import {
  buildDefaultClauses,
  buildProposalPublicLink,
  buildProposalWhatsAppUrl,
  CONTENT_PROPOSAL_PRESETS,
  convertProposalToContract,
  listProposals,
  loadIssuerProfile,
  saveIssuerProfile,
  saveProposal,
  signContractAsSignatory,
  VISUAL_PROPOSAL_TEMPLATES,
  type ContractClause,
  type ProposalContentPresetId,
  type ProposalRecord,
  type ProposalVisualTemplateId,
} from '@/lib/proposals/proposal-contract-store';
import { generateProposalAndContractWithAI } from '@/lib/proposals/proposal-ai.functions';
import { sendProposalInviteEmail } from '@/lib/proposals/proposal-email.functions';
import {
  fetchProposalsFromSupabase,
  syncProposalToSupabase,
} from '@/lib/proposals/proposal-supabase';
import {
  loadCompanyContext,
  summarizeCompanyContextForPrompt,
} from '@/lib/solutions/company-context-store';

export const Route = createFileRoute('/propostas')({
  head: () => ({
    meta: [
      { title: 'Propostas e Contratos — CLauthor' },
      {
        name: 'description',
        content:
          'Crie propostas comerciais com IA, converta em contrato em 1 clique, edite cláusulas e colete assinatura eletrônica com hash SHA-256.',
      },
    ],
  }),
  component: PropostasPage,
});

function PropostasPage() {
  return <ProposalsWorkspace embedded={false} />;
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

  // White-label issuer fields (saved once & reused)
  const [issuerName, setIssuerName] = useState('');
  const [issuerWhatsApp, setIssuerWhatsApp] = useState('');
  const [issuerDocument, setIssuerDocument] = useState('');
  const [issuerPixKey, setIssuerPixKey] = useState('');
  const [issuerPaymentLink, setIssuerPaymentLink] = useState('');

  // New proposal form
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
    setIssuerName(savedIssuer.issuerName || ctxCompanyName);
    setIssuerWhatsApp(savedIssuer.issuerWhatsApp);
    setIssuerDocument(savedIssuer.issuerDocument);
    setIssuerPixKey(savedIssuer.issuerPixKey);
    setIssuerPaymentLink(savedIssuer.issuerPaymentLink ?? '');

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
      if (signed) void loadCloudAndSubscribe();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const signed = Boolean(session);
      setIsSignedIn(signed);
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

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setQuotaNotice('');
    if (!clientName.trim() || !serviceDescription.trim()) {
      setFormError('Informe pelo menos o nome do cliente e o serviço/escopo da proposta.');
      return;
    }

    const cleanIssuerName = issuerName.trim();
    const cleanIssuerWhatsApp = issuerWhatsApp.trim();
    const cleanIssuerDocument = issuerDocument.trim();
    const cleanIssuerPixKey = issuerPixKey.trim();
    const cleanIssuerPaymentLink = issuerPaymentLink.trim();
    saveIssuerProfile({
      issuerName: cleanIssuerName,
      issuerWhatsApp: cleanIssuerWhatsApp,
      issuerDocument: cleanIssuerDocument,
      issuerPixKey: cleanIssuerPixKey,
      issuerPaymentLink: cleanIssuerPaymentLink,
      issuerEmail: '',
    });

    const now = new Date().toISOString();
    const id = `prop-${Date.now().toString(36)}`;
    let generatedClauses: ContractClause[] | undefined;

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
            aiRes.error || 'Seus tokens de IA acabaram. Criamos a versão estruturada para você não perder o cliente.',
          );
        } else {
          generatedClauses = aiRes.data.clauses;
          const record: ProposalRecord = {
            id,
            generatedByAI: true,
            showWatermark: false,
            issuerName: cleanIssuerName || undefined,
            issuerWhatsApp: cleanIssuerWhatsApp || undefined,
            issuerDocument: cleanIssuerDocument || undefined,
            issuerPixKey: cleanIssuerPixKey || undefined,
            issuerPaymentLink: cleanIssuerPaymentLink || undefined,
            title: aiRes.data.title,
            clientName: clientName.trim(),
            clientCompany: clientCompany.trim() || clientName.trim(),
            clientEmail: clientEmail.trim(),
            scopeSummary: aiRes.data.scopeSummary,
            deliverables: aiRes.data.deliverables,
            investmentLabel: investmentLabel.trim() || 'A combinar',
            paymentTerms: paymentTerms.trim() || '50% no aceite + 50% na entrega',
            timeline: timeline.trim() || '15 dias',
            validityDays: 7,
            differentials: aiRes.data.differentials,
            status: 'Aguardando aprovação',
            version: 1,
            createdAt: now,
            updatedAt: now,
            auditTrail: [
              {
                id: `ev-${Date.now()}`,
                timestamp: now,
                action: `Proposta e minuta geradas com IA (${aiRes.provider})`,
                actor: cleanIssuerName || 'Motor CLauthor',
                detail: 'Pronta para revisão humana antes de enviar ou converter em contrato.',
              },
            ],
          };
          const saved = saveProposal(record);
          // Attach pre-generated clauses seamlessly when converted
          if (generatedClauses && generatedClauses.length > 0) {
            const withContractDraft = saveProposal({
              ...saved,
              contract: {
                id: `ctr-${Date.now().toString(36)}`,
                title: `Contrato de Prestação de Serviços — ${saved.title}`,
                status: 'Rascunho',
                version: 1,
                clauses: generatedClauses,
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
                    email: 'comercial@empresa.com.br',
                  },
                ],
                createdAt: now,
                updatedAt: now,
              },
            });
            refreshAndSelect(withContractDraft);
          } else {
            refreshAndSelect(saved);
          }
          setViewMode('detail');
          setDetailTab('proposta');
          setAiLoading(false);
          return;
        }
      } catch {
        // graceful fallback below
      } finally {
        setAiLoading(false);
      }
    }

    // Structured fallback (signed-out demo or quota exceeded)
    const fallbackRecord: ProposalRecord = {
      id,
      generatedByAI: false,
      showWatermark: !sessionData.session,
      issuerName: cleanIssuerName || undefined,
      issuerWhatsApp: cleanIssuerWhatsApp || undefined,
      issuerDocument: cleanIssuerDocument || undefined,
      issuerPixKey: cleanIssuerPixKey || undefined,
      issuerPaymentLink: cleanIssuerPaymentLink || undefined,
      title: serviceDescription.trim().slice(0, 80),
      clientName: clientName.trim(),
      clientCompany: clientCompany.trim() || clientName.trim(),
      clientEmail: clientEmail.trim(),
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
      status: 'Aguardando aprovação',
      version: 1,
      createdAt: now,
      updatedAt: now,
      auditTrail: [
        {
          id: `ev-${Date.now()}`,
          timestamp: now,
          action: 'Proposta criada (modo estruturado)',
          actor: 'Usuário',
          detail: 'Faça login para gerar propostas e cláusulas personalizadas com IA.',
        },
      ],
    };

    const saved = saveProposal(fallbackRecord);
    refreshAndSelect(saved);
    setViewMode('detail');
    setDetailTab('proposta');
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
          ? 'rounded-2xl border border-white/[0.08] bg-[#07070B] p-4 text-[#F5F5F7] sm:p-6'
          : 'public-site is-clay min-h-screen bg-[#FAF9F6] text-[#111111]'
      }
    >
      {!embedded && <ClayScrollProgress />}
      {!embedded && <Navbar />}

      <main className={embedded ? 'mx-auto max-w-6xl' : 'mx-auto max-w-6xl px-5 pb-24 pt-20 sm:px-8 sm:pt-24'}>
        {/* Header */}
        <ClayReveal
          className={`flex flex-wrap items-end justify-between gap-4 border-b pb-6 ${
            embedded ? 'border-white/[0.07]' : 'border-[#E7E5DF]'
          }`}
        >
          <div className="max-w-2xl">
            {!embedded && (
              <>
                <span className="inline-flex items-center gap-2 rounded-full border border-[#E7E5DF] bg-white px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#52525B] shadow-sm">
                  Propostas &amp; Contratos
                </span>
                <h1 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.06] tracking-[-0.04em] text-[#111111] sm:text-5xl">
                  Da proposta ao contrato assinado em minutos
                  <span className="text-[#E5484D]">.</span>
                </h1>
              </>
            )}
            <p className={`${embedded ? 'text-[#8E8E97]' : 'mt-3 text-[#52525B]'} text-sm leading-relaxed`}>
              Estruture propostas comerciais com IA, escolha entre 7 templates, envie no WhatsApp ou e-mail e colete assinatura eletrônica com hash SHA-256 e Pix direto (0% taxa).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode !== 'list' && (
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={
                  embedded
                    ? 'rounded-full border border-white/15 px-4 py-2 text-xs font-medium text-zinc-300 hover:border-white/35 hover:text-white'
                    : 'rounded-full border border-[#D6D3CB] bg-white px-4 py-2 text-xs font-semibold text-[#111111] hover:border-[#111111]'
                }
              >
                Ver todas ({proposals.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setViewMode('new');
              }}
              className={
                embedded
                  ? 'inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-5 py-2.5 text-xs font-semibold text-[#050507] transition-colors hover:bg-white'
                  : 'inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-6 py-3 text-xs font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-black'
              }
            >
              <Plus className="h-3.5 w-3.5" /> Nova proposta
            </button>
          </div>
        </ClayReveal>

        {/* Guided 3-step onboarding strip */}
        <ClayReveal delay={0.06} className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {[
            { n: '01', title: 'Proposta + Contrato em 30s', desc: 'IA monta escopo + 6 cláusulas em 7 templates' },
            { n: '02', title: 'Cliente assina no link', desc: 'Assinatura cursiva + rubrica + SHA-256 em tempo real' },
            { n: '03', title: 'Pagamento + NF-e (Em breve)', desc: 'QR Code ou Link de pagamento após assinar · NF-e em breve' },
          ].map((step) => (
            <div
              key={step.n}
              className={
                embedded
                  ? 'flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3'
                  : 'flex items-start gap-3 rounded-2xl border border-[#E7E5DF] bg-white px-4 py-3.5 shadow-sm'
              }
            >
              <span className="font-mono text-[11px] font-semibold text-[#E5484D]">{step.n}</span>
              <div>
                <strong className={`block text-xs font-semibold ${embedded ? 'text-white' : 'text-[#111111]'}`}>
                  {step.title}
                </strong>
                <span className={`text-[11px] ${embedded ? 'text-[#8E8E97]' : 'text-[#52525B]'}`}>
                  {step.desc}
                </span>
              </div>
            </div>
          ))}
        </ClayReveal>

        {/* Guest onboarding CTA */}
        {!isSignedIn && (
          <ClayReveal
            delay={0.1}
            className={
              embedded
                ? 'mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.03] px-5 py-3.5'
                : 'mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E5DF] bg-white px-5 py-3.5 shadow-sm'
            }
          >
            <div className={`text-xs ${embedded ? 'text-zinc-300' : 'text-[#52525B]'}`}>
              <strong className={embedded ? 'text-white' : 'text-[#111111]'}>Modo demonstração ativo:</strong> crie sua conta grátis em 10s para
              redigir propostas e contratos com IA e remover o selo CLauthor (White-label).
            </div>
            <button
              type="button"
              onClick={() => setShowQuickAuth(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#E5484D] px-4 py-2 text-xs font-bold text-white hover:bg-[#d33a40]"
            >
              <Sparkles className="h-3.5 w-3.5" /> Criar conta grátis (10s)
            </button>
          </ClayReveal>
        )}

        {/* Quota / Tokens alert */}
        {quotaNotice && (
          <div
            className={
              embedded
                ? 'mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-5 py-3.5 text-xs text-amber-100'
                : 'mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs text-amber-950'
            }
          >
            <span>{quotaNotice}</span>
            <a
              href="/tokens"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-400 px-4 py-1.5 text-xs font-bold text-black hover:bg-amber-300"
            >
              Recarregar tokens
            </a>
          </div>
        )}

        <div
          className={
            embedded
              ? ''
              : 'mt-8 rounded-[28px] border border-black/10 bg-[#09090D] p-5 text-[#F5F5F7] shadow-[0_28px_72px_-28px_rgba(17,17,17,0.22)] sm:p-7'
          }
        >
        {/* CREATE NEW PROPOSAL */}
        {viewMode === 'new' && (
          <form
            onSubmit={(e) => void handleCreateProposal(e)}
            className="mx-auto mt-2 max-w-3xl rounded-2xl border border-white/10 bg-[#0B0B0F] p-6 sm:p-8"
          >
            <h2 className="font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
              Criar nova proposta comercial
            </h2>
            <p className="mt-1 text-xs text-[#8E8E97]">
              Preencha o essencial — quando você estiver logado, o CLauthor redige a proposta e a minuta de contrato sob medida com IA.
            </p>

            <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="block font-mono text-[10.5px] uppercase tracking-wider text-zinc-400">
                  Seus dados na proposta (salvos automaticamente)
                </span>
                <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-200">
                  NF-e / NFS-e · Em breve
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[11px] text-zinc-400">Sua empresa / marca</span>
                  <input
                    type="text"
                    value={issuerName}
                    onChange={(e) => setIssuerName(e.target.value)}
                    placeholder="Ex.: Studio Silva"
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#060609] px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-zinc-400">Seu WhatsApp (retorno)</span>
                  <input
                    type="tel"
                    value={issuerWhatsApp}
                    onChange={(e) => setIssuerWhatsApp(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#060609] px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-zinc-400">Seu CNPJ / CPF (opcional)</span>
                  <input
                    type="text"
                    value={issuerDocument}
                    onChange={(e) => setIssuerDocument(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#060609] px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-zinc-400">QR Code de pagamento (chave opcional · só na página após assinar)</span>
                  <input
                    type="text"
                    value={issuerPixKey}
                    onChange={(e) => setIssuerPixKey(e.target.value)}
                    placeholder="CPF, CNPJ, e-mail, celular ou chave aleatória"
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#060609] px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-[11px] text-zinc-400">Link de pagamento (opcional — Stripe, Mercado Pago, Asaas, InfinitePay...)</span>
                  <input
                    type="url"
                    value={issuerPaymentLink}
                    onChange={(e) => setIssuerPaymentLink(e.target.value)}
                    placeholder="https://pay.suaempresa.com.br/checkout"
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#060609] px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Nome do cliente</span>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Ex.: Carlos Mendes"
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Empresa do cliente</span>
                <input
                  type="text"
                  value={clientCompany}
                  onChange={(e) => setClientCompany(e.target.value)}
                  placeholder="Ex.: Mendes Odontologia"
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">E-mail do cliente (opcional)</span>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="cliente@empresa.com.br"
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Serviço / Escopo do projeto
                </span>
                <textarea
                  rows={3}
                  value={serviceDescription}
                  onChange={(e) => setServiceDescription(e.target.value)}
                  placeholder="Ex.: Gestão de conteúdo de 30 dias + campanha de captação no WhatsApp + 15 criativos em 2K"
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Investimento</span>
                <input
                  type="text"
                  value={investmentLabel}
                  onChange={(e) => setInvestmentLabel(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Prazo estimado</span>
                <input
                  type="text"
                  value={timeline}
                  onChange={(e) => setTimeline(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Condições de pagamento</span>
                <input
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </label>
            </div>

            {formError && (
              <p className="mt-4 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                {formError}
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.08] pt-5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="rounded-full border border-white/15 px-4 py-2.5 text-xs text-zinc-300 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={aiLoading}
                className="inline-flex items-center gap-2 rounded-full bg-[#E5484D] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#d33a40] disabled:opacity-60"
              >
                {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {aiLoading ? 'Gerando proposta e contrato…' : 'Gerar proposta comercial'}
              </button>
            </div>
          </form>
        )}

        {/* LIST VIEW */}
        {viewMode === 'list' && (
          <div className="mt-8 space-y-3">
            {proposals.map((prop) => (
              <button
                key={prop.id}
                type="button"
                onClick={() => {
                  setActiveId(prop.id);
                  setDetailTab(prop.contract && prop.status === 'Convertida em contrato' ? 'contrato' : 'proposta');
                  setViewMode('detail');
                }}
                className="group flex w-full flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0B0B0F] p-5 text-left transition-colors hover:border-white/25"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-[#7A7A85]">{prop.clientCompany}</span>
                    <span className="text-zinc-600">·</span>
                    <span className="text-xs font-semibold text-white">{prop.investmentLabel}</span>
                    {prop.generatedByAI && (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        IA
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1.5 font-[family-name:var(--font-sora)] text-lg font-medium text-white">
                    {prop.title}
                  </h3>
                  <p className="mt-1 line-clamp-1 text-xs text-[#8E8E97]">{prop.scopeSummary}</p>
                </div>

                <div className="flex items-center gap-3">
                  {(() => {
                    const signed =
                      prop.contract?.status === 'Assinado' ||
                      Boolean(prop.clientSignature) ||
                      Boolean(prop.signedAt) ||
                      prop.status === 'Assinada pelo cliente';
                    return (
                      <span
                        className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                          signed
                            ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                            : 'border-white/12 bg-white/[0.04] text-zinc-200'
                        }`}
                      >
                        {signed ? 'Assinado' : prop.status}
                      </span>
                    );
                  })()}
                </div>
              </button>
            ))}
          </div>
        )}

        {/* DETAIL VIEW (PROPOSTA + CONTRATO + ASSINATURA + AUDITORIA) */}
        {viewMode === 'detail' && activeProposal && (
          <div className="mt-8">
            {/* Tabs + export actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'proposta' as const, label: 'Proposta', icon: FileText },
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
                          : 'border-white/12 bg-white/[0.03] text-zinc-300 hover:text-white'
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
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.05] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.12]"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Link2 className="h-3.5 w-3.5" />}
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
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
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
                        `Proposta Comercial: ${activeProposal.title}`,
                      );
                      const body = encodeURIComponent(
                        `Olá ${activeProposal.clientName || ''}!\n\nSegue a proposta "${activeProposal.title}" (${activeProposal.investmentLabel}) para sua revisão e assinatura eletrônica:\n\n${link}\n\nVocê pode visualizar e assinar direto pelo celular ou computador.`,
                      );
                      window.open(`mailto:${toEmail}?subject=${subject}&body=${body}`, '_blank');
                    };

                    if (!isSignedIn || !toEmail) {
                      openMailto();
                      setEmailFeedback(
                        toEmail
                          ? 'Abrindo seu app de e-mail com o link da proposta (faça login para envio automático pelo servidor).'
                          : 'Preencha o e-mail do cliente para disparo automático — abrimos seu app de e-mail com a mensagem pronta.',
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
                      setEmailFeedback('Abrindo seu app de e-mail com o link da proposta.');
                    } finally {
                      setSendingEmail(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.05] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.12] disabled:opacity-60"
                >
                  {sendingEmail ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  Enviar por E-mail
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-zinc-200 hover:border-white/35 hover:text-white"
                >
                  <Printer className="h-3.5 w-3.5" /> PDF
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-zinc-200 hover:border-white/35 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" /> JSON
                </button>
              </div>
            </div>

            {emailFeedback && (
              <div className="mt-4 rounded-xl border border-white/12 bg-white/[0.03] px-4 py-2.5 text-xs text-zinc-200">
                {emailFeedback}
              </div>
            )}

            {detailTab === 'proposta' && (
              <div className="mt-6 space-y-6">
                {/* 7 Templates bar: 5 Visual Styles + 2 Content Presets */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0F] p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#8E8E97]">
                      5 templates visuais + 2 modelos de conteúdo
                    </span>
                    <span className="text-[11px] text-[#7A7A85]">
                      O link compartilhado no WhatsApp abre exatamente no template escolhido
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
                              ? 'border-white/60 bg-white/[0.08]'
                              : 'border-white/[0.08] bg-[#07070A] hover:border-white/25'
                          }`}
                        >
                          <span
                            className="h-7 w-7 shrink-0 rounded-lg border border-white/15"
                            style={{ background: tpl.gradient }}
                          />
                          <div className="min-w-0">
                            <strong className="block text-[11.5px] font-medium leading-tight text-white">
                              {tpl.name}
                            </strong>
                          </div>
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
                              : 'border-white/12 bg-white/[0.03] text-zinc-300 hover:text-white'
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
                  {/* Remote Client Signature Proof Banner (synced in real time from /p/$token) */}
                  {clientProof && (
                    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] p-6">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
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
                            className="h-20 w-auto rounded-xl border border-white/15 bg-white p-1.5"
                          />
                        )}
                      </div>
                      {clientProof.signedHash && (
                        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/25 bg-black/30 px-4 py-2.5 text-xs text-emerald-200">
                          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                          <span>Certificado SHA-256:</span>
                          <code className="break-all font-mono text-[11px] text-white">
                            {clientProof.signedHash}
                          </code>
                        </div>
                      )}
                    </div>
                  )}

                  {!activeProposal.contract && !clientProof ? (
                    <div className="rounded-2xl border border-dashed border-white/15 bg-[#0B0B0F] p-10 text-center">
                      <p className="text-sm text-zinc-300">
                        As cláusulas padrão já estão vinculadas ao link público do cliente. Clique abaixo se quiser
                        personalizar cláusulas ou assinar como Contratada antes de enviar.
                      </p>
                      <button
                        type="button"
                        onClick={handleConvertToContract}
                        className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#F5F5F7] px-5 py-2.5 text-xs font-semibold text-[#050507] hover:bg-white"
                      >
                        <FileSignature className="h-4 w-4" /> Abrir contrato para edição / assinatura
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Contract header + SHA-256 badge */}
                      <div className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-6">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <span className="font-mono text-[11px] uppercase tracking-wider text-[#8E8E97]">
                              {activeProposal.contract?.id ?? activeProposal.id} · v{activeProposal.contract?.version ?? activeProposal.version}
                            </span>
                            <h2 className="mt-1 font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
                              {activeProposal.contract?.title ?? `Contrato — ${activeProposal.title}`}
                            </h2>
                          </div>
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              isLocked
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-200'
                            }`}
                          >
                            {isClientSigned
                              ? 'Assinado pelo cliente'
                              : activeProposal.contract?.status ?? 'Aguardando assinatura'}
                          </span>
                        </div>

                        {activeProposal.contract?.documentHash && !clientProof && (
                          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-2.5 text-xs text-emerald-200">
                            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                            <span>Integridade SHA-256:</span>
                            <code className="break-all font-mono text-[11px] text-white">
                              {activeProposal.contract.documentHash}
                            </code>
                          </div>
                        )}
                      </div>

                      {/* Clauses (editable before signing, locked after signing) */}
                      <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0B0B0F] p-6">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                            {isLocked ? 'Cláusulas do contrato (travadas após assinatura)' : 'Cláusulas do contrato (editáveis)'}
                          </h3>
                        </div>
                        {effectiveClauses.map((clause) => (
                          <div key={clause.id} className="border-t border-white/[0.07] pt-4 first:border-t-0 first:pt-0">
                            <strong className="block text-sm font-medium text-white">{clause.title}</strong>
                            {isLocked || !activeProposal.contract ? (
                              <p className="mt-2 whitespace-pre-wrap rounded-xl border border-white/[0.06] bg-[#060609] p-3 text-xs leading-relaxed text-zinc-300">
                                {clause.body}
                              </p>
                            ) : (
                              <textarea
                                rows={3}
                                value={clause.body}
                                onChange={(e) => handleUpdateClause(clause.id, e.target.value)}
                                className="mt-2 w-full rounded-xl border border-white/10 bg-[#060609] p-3 text-xs leading-relaxed text-zinc-200 focus:border-white/35 focus:outline-none"
                              />
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Signatories + Canvas Signature */}
                      {activeProposal.contract && (
                        <div className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-6">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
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
                                  className="rounded-xl border border-white/[0.08] bg-[#07070A] p-4"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-[10.5px] uppercase text-[#8E8E97]">{sig.role}</span>
                                    {resolvedSignedAt ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                                        <CheckCircle2 className="h-3.5 w-3.5" /> Assinado
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-amber-200">Pendente</span>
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
                                      className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-4 py-2 text-xs font-semibold text-[#050507] hover:bg-white"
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
              <div className="mt-6 space-y-3 rounded-2xl border border-white/10 bg-[#0B0B0F] p-6">
                {activeProposal.auditTrail.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3 last:border-b-0 last:pb-0 text-xs"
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
          </div>
        )}
        </div>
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
