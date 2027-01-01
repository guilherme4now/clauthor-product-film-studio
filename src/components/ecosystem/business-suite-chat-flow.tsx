import { BASIC_SITE_HOSTING } from '@/lib/billing/site-hosting-offer';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  CreditCard,
  ExternalLink,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  Aperture,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  createCrmLeadFn,
  createErpTransactionFn,
  getBusinessSuiteFn,
  toggleErpStatusFn,
  updateCrmLeadFn,
} from '@/lib/ecosystem/suite.functions';
import type { CrmLead, CrmStage, ErpTransaction } from '@/lib/ecosystem/suite.server';
import { checkMercadoPagoPurchase, startMercadoPagoPurchase } from '@/lib/billing/mp-store.functions';
import { useLiveAddons } from '@/lib/billing/use-live-addons';

type SuiteSnapshot = {
  leads: CrmLead[];
  transactions: ErpTransaction[];
  kpis: {
    totalLeads: number;
    openLeads: number;
    closedLeads: number;
    pipelineValue: number;
    closedValue: number;
    paidRevenue: number;
    pendingRevenue: number;
    totalExpenses: number;
    netBalance: number;
  };
};

type Props = {
  externalPrompt?: { id: number; text: string };
  onClose?: () => void;
};

const NEXT_STAGE: Partial<Record<CrmStage, CrmStage>> = {
  novo: 'contato',
  contato: 'proposta',
  proposta: 'fechado',
};

const STAGE_LABEL: Record<CrmStage, string> = {
  novo: 'Novo',
  contato: 'Contato',
  proposta: 'Proposta',
  fechado: 'Fechado',
  perdido: 'Perdido',
};

function brl(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function waLink(contact: string): string | null {
  const digits = contact.replace(/\D/g, '');
  if (digits.length < 10) return null;
  return `https://wa.me/${digits.length <= 11 ? `55${digits}` : digits}`;
}

/**
 * Chat-first Apple HIG CRM Kanban & Mini-ERP experience embedded directly inside the main CLauthor chat.
 * Everything happens inside the conversation; paying an affordable Pix upgrade (R$ 49–179/month)
 * unlocks the dedicated full-screen `/crm` workspace page.
 */
export function BusinessSuiteChatFlow({ externalPrompt, onClose }: Props) {
  const fetchSuite = useServerFn(getBusinessSuiteFn);
  const addLead = useServerFn(createCrmLeadFn);
  const editLead = useServerFn(updateCrmLeadFn);
  const addTx = useServerFn(createErpTransactionFn);
  const toggleTx = useServerFn(toggleErpStatusFn);
  const startMp = useServerFn(startMercadoPagoPurchase);
  const checkMp = useServerFn(checkMercadoPagoPurchase);
  const { addons: liveAddons, paymentConfig } = useLiveAddons();

  const [tab, setTab] = useState<'crm' | 'erp' | 'unlock'>('crm');
  const [data, setData] = useState<SuiteSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Quick inline forms
  const [leadName, setLeadName] = useState('');
  const [leadContact, setLeadContact] = useState('');
  const [leadValue, setLeadValue] = useState('');
  const [txKind, setTxKind] = useState<'receita' | 'despesa'>('receita');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');

  // Payment & dedicated page unlock state
  const [pageUnlocked, setPageUnlocked] = useState(false);
  const [pixData, setPixData] = useState<{
    paymentId: string;
    title: string;
    amountBrl: number;
    pixCopyPaste?: string;
    qrCodeBase64?: string;
  } | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);
  const lastPromptId = useRef(0);

  const load = useCallback(async () => {
    try {
      const snap = (await fetchSuite()) as SuiteSnapshot;
      setData(snap);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Faça login para usar CRM & Financeiro no chat.');
    } finally {
      setLoading(false);
    }
  }, [fetchSuite]);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll Pix confirmation to unlock dedicated `/crm` page automatically
  useEffect(() => {
    if (!pixData?.paymentId || pageUnlocked) return;
    const timer = setInterval(async () => {
      try {
        const res = await checkMp({ data: { paymentId: pixData.paymentId } });
        if (res.status === 'paid') {
          setPageUnlocked(true);
          setNotice('Pagamento aprovado! Sua página dedicada /crm foi criada e liberada.');
        }
      } catch {
        // Keep polling quietly
      }
    }, 4500);
    return () => clearInterval(timer);
  }, [checkMp, pageUnlocked, pixData?.paymentId]);

  // Handle natural-language commands sent from the main CLauthor chat composer
  const handleChatCommand = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      const lower = text.toLowerCase();
      setError('');
      setNotice('');

      if (/\b(erp|financeiro|caixa|saldo|receita|despesa)\b/.test(lower) && !/\b(lan[çc]ar|adicionar|registrar)\b/.test(lower)) {
        setTab('erp');
      } else if (/\b(plano|pagar|upgrade|p[aá]gina|desbloquear|pix)\b/.test(lower)) {
        setTab('unlock');
        return;
      }

      // Quick command: "receita Consultoria 1500" or "despesa Trafego 300"
      const txMatch = text.match(/\b(receita|despesa)\s+(.+?)\s+(?:r\$?\s*)?(\d+(?:[.,]\d{1,2})?)\b/i);
      if (txMatch) {
        setBusy(true);
        try {
          const kind = txMatch[1].toLowerCase() === 'despesa' ? 'despesa' : 'receita';
          const amount = Number(txMatch[3].replace(',', '.'));
          const res = await addTx({ data: { kind, title: txMatch[2].trim(), amount, status: 'pago' } });
          setData(res.snapshot as SuiteSnapshot);
          setTab('erp');
          setNotice(`${kind === 'receita' ? 'Receita' : 'Despesa'} "${txMatch[2].trim()}" (${brl(amount)}) lançada no chat!`);
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Erro ao lançar no financeiro.');
        } finally {
          setBusy(false);
        }
        return;
      }

      // Quick command: "lead Maria 11999998888 2000"
      const leadMatch = text.match(/\b(?:novo\s+)?lead\s+([^0-9@]+?)\s+((?:\+?\d[\d\s-]{8,})|(?:[^\s@]+@[^\s@]+\.[^\s@]+))(?:\s+(?:r\$?\s*)?(\d+(?:[.,]\d{1,2})?))?/i);
      if (leadMatch) {
        setBusy(true);
        try {
          const res = await addLead({
            data: {
              name: leadMatch[1].trim(),
              contact: leadMatch[2].trim(),
              brandName: 'Chat CLauthor',
              estimatedValue: leadMatch[3] ? Number(leadMatch[3].replace(',', '.')) : 0,
            },
          });
          setData(res.snapshot as SuiteSnapshot);
          setTab('crm');
          setNotice(`Lead "${leadMatch[1].trim()}" adicionado ao funil no chat!`);
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Erro ao criar lead.');
        } finally {
          setBusy(false);
        }
      }
    },
    [addLead, addTx, busy],
  );

  useEffect(() => {
    if (!externalPrompt || externalPrompt.id <= lastPromptId.current) return;
    lastPromptId.current = externalPrompt.id;
    void handleChatCommand(externalPrompt.text);
  }, [externalPrompt, handleChatCommand]);

  const handleStartPayment = async (packId: string, method: 'pix' | 'checkout' = 'pix') => {
    setBusy(true);
    setError('');
    setPixData(null);
    try {
      const res = await startMp({
        data: {
          item: { kind: 'ecosystem_addon', packId },
          method,
          returnOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
        },
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      if (res.mode === 'redirect') {
        window.location.href = res.url;
        return;
      }
      setPixData({
        paymentId: res.paymentId,
        title: res.title,
        amountBrl: res.amountBrl,
        pixCopyPaste: res.pixCopyPaste,
        qrCodeBase64: res.qrCodeBase64,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao iniciar pagamento no Mercado Pago.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-xs text-white/60">
        <Loader2 size={15} className="animate-spin" /> Carregando CRM &amp; Financeiro no chat…
      </div>
    );
  }

  const kpis = data?.kpis;

  return (
    <div className="flex w-full flex-col space-y-4 text-white antialiased">
      {/* Apple HIG Header inside the chat */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07] pb-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/[0.07] ring-1 ring-white/[0.1]">
            <TrendingUp size={15} strokeWidth={1.7} />
          </span>
          <div>
            <strong className="block text-[14.5px] font-semibold tracking-[-0.02em]">
              CRM &amp; Financeiro no Chat
            </strong>
            <span className="text-[11px] text-white/45">
              Gerencie aqui no chat · ao pagar, libera sua página dedicada
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-full bg-white/[0.05] p-0.5 text-[11px] ring-1 ring-white/[0.08]">
            {(
              [
                ['crm', 'Funil CRM'],
                ['erp', 'ERP Caixa'],
                ['unlock', pageUnlocked ? 'Página ativa' : 'Criar página'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  tab === k ? 'bg-white text-[#0A0A0C]' : 'text-white/65 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {pageUnlocked ? (
            <a
              href="/crm"
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-200 ring-1 ring-emerald-400/35 hover:bg-emerald-500/30"
            >
              Abrir página /crm <ExternalLink size={11} />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setTab('unlock')}
              className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-white/75 ring-1 ring-white/[0.08] hover:bg-white/[0.12]"
            >
              <Lock size={10} /> Página dedicada
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[11px] text-white/60 ring-1 ring-white/[0.08] hover:bg-white/[0.1] hover:text-white"
            >
              Fechar
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-red-500/10 px-3.5 py-2 text-xs text-red-200 ring-1 ring-red-400/25">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-2xl bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200 ring-1 ring-emerald-400/25">
          {notice}
        </p>
      )}

      {/* TAB 1: CRM IN CHAT */}
      {tab === 'crm' && data && kpis && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { l: 'Leads', v: String(kpis.totalLeads) },
              { l: 'Abertos', v: String(kpis.openLeads) },
              { l: 'No Funil', v: brl(kpis.pipelineValue) },
              { l: 'Fechados', v: brl(kpis.closedValue) },
            ].map((s) => (
              <div key={s.l} className="rounded-[18px] bg-white/[0.03] px-3.5 py-2.5 ring-1 ring-white/[0.07]">
                <span className="text-[10.5px] text-white/45">{s.l}</span>
                <strong className="mt-0.5 block text-sm font-semibold">{s.v}</strong>
              </div>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!leadName.trim() || !leadContact.trim() || busy) return;
              setBusy(true);
              try {
                const res = await addLead({
                  data: {
                    name: leadName.trim(),
                    contact: leadContact.trim(),
                    brandName: 'Chat CLauthor',
                    estimatedValue: Number(leadValue.replace(',', '.')) || 0,
                  },
                });
                setData(res.snapshot as SuiteSnapshot);
                setLeadName('');
                setLeadContact('');
                setLeadValue('');
                setNotice('Lead salvo no funil!');
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Erro ao salvar lead.');
              } finally {
                setBusy(false);
              }
            }}
            className="grid gap-2 rounded-[20px] bg-white/[0.03] p-2.5 ring-1 ring-white/[0.08] sm:grid-cols-[1.2fr_1.2fr_0.7fr_auto]"
          >
            <input
              value={leadName}
              onChange={(e) => setLeadName(e.target.value)}
              placeholder="Nome do lead *"
              required
              className="rounded-full bg-black/35 px-3 py-1.5 text-xs text-white ring-1 ring-white/[0.08] placeholder:text-white/35 focus:outline-none"
            />
            <input
              value={leadContact}
              onChange={(e) => setLeadContact(e.target.value)}
              placeholder="WhatsApp ou e-mail *"
              required
              className="rounded-full bg-black/35 px-3 py-1.5 text-xs text-white ring-1 ring-white/[0.08] placeholder:text-white/35 focus:outline-none"
            />
            <input
              value={leadValue}
              onChange={(e) => setLeadValue(e.target.value)}
              placeholder="Valor R$"
              type="number"
              min="0"
              className="rounded-full bg-black/35 px-3 py-1.5 text-xs text-white ring-1 ring-white/[0.08] placeholder:text-white/35 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0C] hover:bg-white/90"
            >
              <Plus size={12} /> Lead
            </button>
          </form>

          {data.leads.length === 0 ? (
            <p className="rounded-[20px] border border-dashed border-white/[0.1] px-4 py-6 text-center text-xs text-white/50">
              Nenhum lead ainda. Adicione acima, publique um site ou digite no chat:{' '}
              <strong className="text-white/80">“lead João 11999998888 1500”</strong>.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {data.leads.slice(0, 8).map((lead) => {
                const next = NEXT_STAGE[lead.stage];
                const wa = waLink(lead.contact);
                return (
                  <div
                    key={lead.id}
                    className="flex flex-col gap-2 rounded-[18px] bg-white/[0.03] p-3.5 ring-1 ring-white/[0.08]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <strong className="block truncate text-[13.5px] font-medium">{lead.name}</strong>
                        <span className="block truncate text-[11px] text-white/50">{lead.contact}</span>
                      </div>
                      <span className="shrink-0 rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[10px] font-medium text-white/80">
                        {STAGE_LABEL[lead.stage]}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                      {lead.estimatedValue > 0 && (
                        <span className="rounded-full bg-white/[0.08] px-2 py-0.5 font-semibold">
                          {brl(lead.estimatedValue)}
                        </span>
                      )}
                      {wa && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-200 hover:bg-emerald-500/25"
                        >
                          <MessageSquare size={10} /> WhatsApp
                        </a>
                      )}
                      {next && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              const res = await editLead({ data: { leadId: lead.id, stage: next } });
                              setData(res.snapshot as SuiteSnapshot);
                              if (res.createdErpTx) {
                                setNotice(`Venda fechada! ${brl(res.createdErpTx.amount)} lançado no ERP Caixa.`);
                              }
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="ml-auto inline-flex items-center gap-0.5 rounded-full bg-white px-2.5 py-0.5 font-semibold text-[#0A0A0C]"
                        >
                          Mover para {STAGE_LABEL[next]} <ChevronRight size={10} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MINI-ERP IN CHAT */}
      {tab === 'erp' && data && kpis && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-[18px] bg-white/[0.03] px-3.5 py-2.5 ring-1 ring-white/[0.07]">
              <span className="text-[10.5px] text-white/45">Recebido</span>
              <strong className="mt-0.5 block text-sm font-semibold text-emerald-300">{brl(kpis.paidRevenue)}</strong>
            </div>
            <div className="rounded-[18px] bg-white/[0.03] px-3.5 py-2.5 ring-1 ring-white/[0.07]">
              <span className="text-[10.5px] text-white/45">A Receber</span>
              <strong className="mt-0.5 block text-sm font-semibold text-amber-200">{brl(kpis.pendingRevenue)}</strong>
            </div>
            <div className="rounded-[18px] bg-white/[0.03] px-3.5 py-2.5 ring-1 ring-white/[0.07]">
              <span className="text-[10.5px] text-white/45">Saldo</span>
              <strong className="mt-0.5 block text-sm font-semibold">{brl(kpis.netBalance)}</strong>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const amount = Number(txAmount.replace(',', '.'));
              if (!txTitle.trim() || !(amount > 0) || busy) return;
              setBusy(true);
              try {
                const res = await addTx({ data: { kind: txKind, title: txTitle.trim(), amount, status: 'pago' } });
                setData(res.snapshot as SuiteSnapshot);
                setTxTitle('');
                setTxAmount('');
                setNotice('Lançamento registrado no ERP!');
              } finally {
                setBusy(false);
              }
            }}
            className="grid gap-2 rounded-[20px] bg-white/[0.03] p-2.5 ring-1 ring-white/[0.08] sm:grid-cols-[0.8fr_1.5fr_0.8fr_auto]"
          >
            <select
              value={txKind}
              onChange={(e) => setTxKind(e.target.value as 'receita' | 'despesa')}
              className="rounded-full bg-black/40 px-3 py-1.5 text-xs text-white ring-1 ring-white/[0.08]"
            >
              <option value="receita">Receita (+)</option>
              <option value="despesa">Despesa (−)</option>
            </select>
            <input
              value={txTitle}
              onChange={(e) => setTxTitle(e.target.value)}
              placeholder="Descrição *"
              required
              className="rounded-full bg-black/35 px-3 py-1.5 text-xs text-white ring-1 ring-white/[0.08] placeholder:text-white/35 focus:outline-none"
            />
            <input
              value={txAmount}
              onChange={(e) => setTxAmount(e.target.value)}
              placeholder="Valor R$ *"
              type="number"
              min="0.01"
              step="0.01"
              required
              className="rounded-full bg-black/35 px-3 py-1.5 text-xs text-white ring-1 ring-white/[0.08] placeholder:text-white/35 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0C]"
            >
              <Plus size={12} /> Lançar
            </button>
          </form>

          {data.transactions.length === 0 ? (
            <p className="rounded-[20px] border border-dashed border-white/[0.1] px-4 py-6 text-center text-xs text-white/50">
              Nenhum lançamento ainda. Digite no chat: <strong className="text-white/80">“receita Consultoria 1200”</strong>.
            </p>
          ) : (
            <div className="space-y-1.5">
              {data.transactions.slice(0, 6).map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-white/[0.03] px-3.5 py-2.5 text-xs ring-1 ring-white/[0.07]"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${
                        tx.kind === 'receita' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
                      }`}
                    >
                      {tx.kind === 'receita' ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                    </span>
                    <div>
                      <strong className="block font-medium">{tx.title}</strong>
                      <span className="text-[10.5px] text-white/45">{tx.date}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <strong className={tx.kind === 'receita' ? 'text-emerald-300' : 'text-red-300'}>
                      {tx.kind === 'receita' ? '+' : '−'} {brl(tx.amount)}
                    </strong>
                    <button
                      type="button"
                      onClick={async () => {
                        const snap = (await toggleTx({ data: { txId: tx.id } })) as SuiteSnapshot;
                        setData(snap);
                      }}
                      className={`rounded-full px-2 py-0.5 text-[10px] ring-1 ${
                        tx.status === 'pago'
                          ? 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/25'
                          : 'bg-amber-500/15 text-amber-200 ring-amber-400/25'
                      }`}
                    >
                      {tx.status === 'pago' ? 'Pago' : 'Pendente'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PAY PIX IN CHAT -> UNLOCK DEDICATED /crm PAGE */}
      {tab === 'unlock' && (
        <div className="space-y-3">
          {pageUnlocked ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] bg-emerald-500/12 p-4 ring-1 ring-emerald-400/30">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={20} className="text-emerald-400" />
                <div>
                  <strong className="block text-sm text-emerald-200">Página dedicada criada e liberada!</strong>
                  <span className="text-xs text-white/65">
                    Agora você pode usar tanto aqui no chat quanto na página completa /crm.
                  </span>
                </div>
              </div>
              <a
                href="/crm"
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0C]"
              >
                Abrir página /crm <ExternalLink size={12} />
              </a>
            </div>
          ) : (
            <>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {liveAddons.filter((p) => p.id !== 'site-publish-49' && p.id !== BASIC_SITE_HOSTING.id && p.active).map((pack) => {
                  const isCombo = pack.id === 'ecosystem-combo';
                  const canPix = paymentConfig.pixEnabled && pack.allowedMethods.includes('pix');
                  const canCard = paymentConfig.cardEnabled && pack.allowedMethods.includes('card');
                  return (
                    <div
                      key={pack.id}
                      className={`flex flex-col justify-between rounded-[20px] p-4 ring-1 ${
                        isCombo ? 'bg-white/[0.07] ring-white/25' : 'bg-white/[0.03] ring-white/[0.08]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-[13px] font-semibold">{pack.label}</strong>
                          <span className="shrink-0 rounded-full bg-white/[0.08] px-2.5 py-0.5 text-xs font-semibold">
                            {brl(pack.priceBrl)}
                            {pack.billingCycle === 'monthly' ? '/mês' : ''}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-white/50">
                          {pack.description || `Libera página dedicada + ${(pack.tokens / 1000).toLocaleString('pt-BR')}k tokens IA`}
                          {pack.credits > 0 ? ` · +${pack.credits} vídeos` : ''}
                        </p>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {canPix && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleStartPayment(pack.id, 'pix')}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition active:scale-[0.98] ${
                              isCombo
                                ? 'bg-white text-[#0A0A0C] hover:bg-white/90'
                                : 'bg-white/[0.08] text-white ring-1 ring-white/12 hover:bg-white/15'
                            }`}
                          >
                            {busy ? <Loader2 size={12} className="animate-spin" /> : <Aperture size={12} />}
                            Pix
                          </button>
                        )}
                        {canCard && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleStartPayment(pack.id, 'checkout')}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#009ee3]/15 px-3 py-2 text-xs font-semibold text-sky-200 ring-1 ring-[#009ee3]/35 transition hover:bg-[#009ee3]/25"
                          >
                            <CreditCard size={12} />
                            Cartão MP
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {pixData && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-[22px] bg-black/40 p-4 ring-1 ring-emerald-400/30">
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-emerald-300">Pix gerado · {pixData.title}</p>
                    <p className="text-base font-semibold">{brl(pixData.amountBrl)}</p>
                    <p className="text-[11px] text-white/55">
                      Assim que pagar, sua página dedicada <code>/crm</code> é liberada automaticamente aqui.
                    </p>
                    {pixData.pixCopyPaste && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(pixData.pixCopyPaste!);
                          setCopiedPix(true);
                          setTimeout(() => setCopiedPix(false), 2000);
                        }}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#0A0A0C]"
                      >
                        {copiedPix ? <Check size={12} /> : <Copy size={12} />}
                        {copiedPix ? 'Pix copiado!' : 'Copiar Pix Copia e Cola'}
                      </button>
                    )}
                  </div>
                  {pixData.qrCodeBase64 && (
                    <img
                      src={`data:image/png;base64,${pixData.qrCodeBase64}`}
                      alt="QR Code Pix"
                      className="h-32 w-32 rounded-2xl bg-white p-1.5"
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
