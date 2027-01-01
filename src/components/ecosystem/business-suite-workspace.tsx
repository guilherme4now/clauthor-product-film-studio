import { BASIC_SITE_HOSTING } from '@/lib/billing/site-hosting-offer';
import { useCallback, useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  Plus,
  Aperture,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  createCrmLeadFn,
  createErpTransactionFn,
  deleteCrmLeadFn,
  deleteErpTransactionFn,
  getBusinessSuiteFn,
  toggleErpStatusFn,
  updateCrmLeadFn,
} from '@/lib/ecosystem/suite.functions';
import type { CrmLead, CrmStage, ErpTransaction } from '@/lib/ecosystem/suite.server';
import { startMercadoPagoPurchase } from '@/lib/billing/mp-store.functions';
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

const KANBAN_COLUMNS: Array<{ key: CrmStage; label: string; next?: CrmStage }> = [
  { key: 'novo', label: 'Novos Leads', next: 'contato' },
  { key: 'contato', label: 'Em Contato', next: 'proposta' },
  { key: 'proposta', label: 'Proposta', next: 'fechado' },
  { key: 'fechado', label: 'Fechados' },
];

function brl(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function waLink(contact: string): string | null {
  const digits = contact.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const full = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${full}`;
}

export function BusinessSuiteWorkspace() {
  const fetchSuite = useServerFn(getBusinessSuiteFn);
  const addLead = useServerFn(createCrmLeadFn);
  const editLead = useServerFn(updateCrmLeadFn);
  const removeLead = useServerFn(deleteCrmLeadFn);
  const addTx = useServerFn(createErpTransactionFn);
  const toggleTx = useServerFn(toggleErpStatusFn);
  const removeTx = useServerFn(deleteErpTransactionFn);
  const startMp = useServerFn(startMercadoPagoPurchase);

  const [tab, setTab] = useState<'crm' | 'erp' | 'upgrades'>('crm');
  const [data, setData] = useState<SuiteSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // CRM Quick-add state
  const [leadName, setLeadName] = useState('');
  const [leadContact, setLeadContact] = useState('');
  const [leadBrand, setLeadBrand] = useState('');
  const [leadValue, setLeadValue] = useState('');

  // ERP Quick-add state
  const [txKind, setTxKind] = useState<'receita' | 'despesa'>('receita');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txStatus, setTxStatus] = useState<'pago' | 'pendente'>('pago');

  // Pix checkout state
  const [pixResult, setPixResult] = useState<{
    title: string;
    amountBrl: number;
    pixCopyPaste?: string;
    qrCodeBase64?: string;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = (await fetchSuite()) as SuiteSnapshot;
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Faça login para acessar o CRM & Financeiro.');
    } finally {
      setLoading(false);
    }
  }, [fetchSuite]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadName.trim() || !leadContact.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await addLead({
        data: {
          name: leadName.trim(),
          contact: leadContact.trim(),
          brandName: leadBrand.trim() || 'Minha Marca',
          estimatedValue: Number(leadValue.replace(',', '.')) || 0,
        },
      });
      setData(res.snapshot as SuiteSnapshot);
      setLeadName('');
      setLeadContact('');
      setLeadValue('');
      setNotice('Lead adicionado ao funil!');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar lead.');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveStage = async (lead: CrmLead, nextStage: CrmStage) => {
    setBusy(true);
    setError('');
    try {
      const res = await editLead({ data: { leadId: lead.id, stage: nextStage } });
      setData(res.snapshot as SuiteSnapshot);
      if (res.createdErpTx) {
        setNotice(`Venda fechada! Receita de ${brl(res.createdErpTx.amount)} lançada automaticamente no ERP Financeiro.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao mover etapa.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(txAmount.replace(',', '.'));
    if (!txTitle.trim() || !(amount > 0) || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await addTx({
        data: { kind: txKind, title: txTitle.trim(), amount, status: txStatus },
      });
      setData(res.snapshot as SuiteSnapshot);
      setTxTitle('');
      setTxAmount('');
      setNotice('Lançamento financeiro registrado!');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao registrar lançamento.');
    } finally {
      setBusy(false);
    }
  };

  const { addons: liveAddons, paymentConfig } = useLiveAddons();

  const handleBuyUpgrade = async (packId: string, method: 'pix' | 'checkout' = 'pix') => {
    setBusy(true);
    setError('');
    setPixResult(null);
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
      setPixResult({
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
      <div className="flex min-h-[60vh] items-center justify-center text-white/70">
        <Loader2 size={20} className="animate-spin" />
      </div>
    );
  }

  const kpis = data?.kpis;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 text-white antialiased">
      {/* Apple HIG Header + Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-[13px] bg-white/[0.07] ring-1 ring-white/[0.1]">
            <TrendingUp size={18} strokeWidth={1.65} />
          </span>
          <div>
            <h1 className="text-lg font-semibold tracking-[-0.025em]">CRM &amp; Financeiro</h1>
            <p className="text-xs text-white/50">
              Da ideia à primeira venda no Pix: leads de <code className="text-white/75">/site/:slug</code> conectados ao Funil, Propostas e ERP
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-full bg-white/[0.05] p-1 text-xs ring-1 ring-white/[0.08]">
          {(
            [
              ['crm', 'Funil CRM', TrendingUp],
              ['erp', 'Financeiro ERP', Wallet],
              ['upgrades', 'Planos & Upgrades', Aperture],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                tab === key ? 'bg-white text-[#0A0A0C]' : 'text-white/65 hover:text-white'
              }`}
            >
              <Icon size={13} strokeWidth={1.7} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-red-500/10 px-4 py-2.5 text-xs text-red-200 ring-1 ring-red-400/25">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-2xl bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 ring-1 ring-emerald-400/25">
          {notice}
        </p>
      )}

      {/* TAB 1: CRM KANBAN */}
      {tab === 'crm' && data && kpis && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Total de Leads', value: String(kpis.totalLeads) },
              { label: 'Em Negociação', value: String(kpis.openLeads) },
              { label: 'Valor no Funil', value: brl(kpis.pipelineValue) },
              { label: 'Vendas Fechadas', value: brl(kpis.closedValue) },
            ].map((stat) => (
              <div key={stat.label} className="rounded-[20px] bg-white/[0.03] p-4 ring-1 ring-white/[0.08]">
                <p className="text-[11px] text-white/45">{stat.label}</p>
                <strong className="mt-1 block text-lg font-semibold tracking-[-0.02em]">{stat.value}</strong>
              </div>
            ))}
          </div>

          {/* Quick-add lead form */}
          <form
            onSubmit={(e) => void handleAddLead(e)}
            className="grid gap-2 rounded-[22px] bg-white/[0.03] p-3 ring-1 ring-white/[0.08] sm:grid-cols-[1.2fr_1.2fr_1fr_0.8fr_auto]"
          >
            <input
              value={leadName}
              onChange={(e) => setLeadName(e.target.value)}
              placeholder="Nome do lead / empresa *"
              required
              className="rounded-full bg-black/35 px-3.5 py-2 text-xs text-white ring-1 ring-white/[0.08] placeholder:text-white/35 focus:ring-white/30 focus:outline-none"
            />
            <input
              value={leadContact}
              onChange={(e) => setLeadContact(e.target.value)}
              placeholder="WhatsApp ou e-mail *"
              required
              className="rounded-full bg-black/35 px-3.5 py-2 text-xs text-white ring-1 ring-white/[0.08] placeholder:text-white/35 focus:ring-white/30 focus:outline-none"
            />
            <input
              value={leadBrand}
              onChange={(e) => setLeadBrand(e.target.value)}
              placeholder="Marca / origem"
              className="rounded-full bg-black/35 px-3.5 py-2 text-xs text-white ring-1 ring-white/[0.08] placeholder:text-white/35 focus:ring-white/30 focus:outline-none"
            />
            <input
              value={leadValue}
              onChange={(e) => setLeadValue(e.target.value)}
              placeholder="Valor R$"
              type="number"
              min="0"
              step="0.01"
              className="rounded-full bg-black/35 px-3.5 py-2 text-xs text-white ring-1 ring-white/[0.08] placeholder:text-white/35 focus:ring-white/30 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0C] transition hover:bg-white/90 active:scale-[0.98] disabled:opacity-40"
            >
              <Plus size={13} strokeWidth={2} />
              Lead
            </button>
          </form>

          {/* 4-column Apple Kanban */}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {KANBAN_COLUMNS.map((col) => {
              const items = data.leads.filter((l) => l.stage === col.key);
              return (
                <div
                  key={col.key}
                  className="flex flex-col gap-2.5 rounded-[22px] bg-white/[0.025] p-3.5 ring-1 ring-white/[0.07]"
                >
                  <div className="flex items-center justify-between px-1">
                    <strong className="text-xs font-semibold text-white/85">{col.label}</strong>
                    <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] text-white/65">
                      {items.length}
                    </span>
                  </div>

                  {items.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-white/[0.08] px-3 py-6 text-center text-[11px] text-white/35">
                      Nenhum lead nesta etapa
                    </p>
                  ) : (
                    items.map((lead) => {
                      const wa = waLink(lead.contact);
                      return (
                        <div
                          key={lead.id}
                          className="space-y-2 rounded-[18px] bg-black/35 p-3 ring-1 ring-white/[0.08]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <strong className="block truncate text-[13px] font-medium text-white">
                                {lead.name}
                              </strong>
                              <span className="block truncate text-[11px] text-white/50">{lead.contact}</span>
                            </div>
                            <button
                              type="button"
                              aria-label="Remover lead"
                              onClick={async () => {
                                const snap = (await removeLead({ data: { leadId: lead.id } })) as SuiteSnapshot;
                                setData(snap);
                              }}
                              className="text-white/25 hover:text-red-300"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-white/70">
                              {lead.brandName}
                            </span>
                            {lead.source === 'site' && (
                              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                                Via site
                              </span>
                            )}
                            {lead.estimatedValue > 0 && (
                              <span className="rounded-full bg-white/[0.08] px-2 py-0.5 font-semibold text-white">
                                {brl(lead.estimatedValue)}
                              </span>
                            )}
                          </div>

                          {lead.message && (
                            <p className="line-clamp-2 text-[11px] text-white/55">{lead.message}</p>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {wa && (
                              <a
                                href={wa}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                              >
                                <MessageSquare size={10} />
                                WhatsApp
                              </a>
                            )}
                            <a
                              href="/space?view=proposals"
                              className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[10.5px] font-medium text-white/80 hover:bg-white/12"
                            >
                              <FileText size={10} />
                              Proposta
                            </a>
                            {col.next && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleMoveStage(lead, col.next!)}
                                className="ml-auto inline-flex items-center gap-0.5 rounded-full bg-white px-2.5 py-1 text-[10.5px] font-semibold text-[#0A0A0C] hover:bg-white/90"
                              >
                                Avançar
                                <ChevronRight size={11} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: MINI-ERP FINANCEIRO */}
      {tab === 'erp' && data && kpis && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-[22px] bg-white/[0.03] p-4 ring-1 ring-white/[0.08]">
              <p className="text-[11px] text-white/45">Receitas Recebidas</p>
              <strong className="mt-1 block text-xl font-semibold text-emerald-300">{brl(kpis.paidRevenue)}</strong>
            </div>
            <div className="rounded-[22px] bg-white/[0.03] p-4 ring-1 ring-white/[0.08]">
              <p className="text-[11px] text-white/45">A Receber (Pendente)</p>
              <strong className="mt-1 block text-xl font-semibold text-amber-200">{brl(kpis.pendingRevenue)}</strong>
            </div>
            <div className="rounded-[22px] bg-white/[0.03] p-4 ring-1 ring-white/[0.08]">
              <p className="text-[11px] text-white/45">Saldo Líquido</p>
              <strong className="mt-1 block text-xl font-semibold text-white">{brl(kpis.netBalance)}</strong>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleAddTx(e)}
            className="grid gap-2 rounded-[22px] bg-white/[0.03] p-3 ring-1 ring-white/[0.08] sm:grid-cols-[0.8fr_1.6fr_0.9fr_0.8fr_auto]"
          >
            <select
              value={txKind}
              onChange={(e) => setTxKind(e.target.value as 'receita' | 'despesa')}
              className="rounded-full bg-black/40 px-3 py-2 text-xs text-white ring-1 ring-white/[0.08]"
            >
              <option value="receita">Receita (+)</option>
              <option value="despesa">Despesa (−)</option>
            </select>
            <input
              value={txTitle}
              onChange={(e) => setTxTitle(e.target.value)}
              placeholder="Descrição do lançamento *"
              required
              className="rounded-full bg-black/35 px-3.5 py-2 text-xs text-white ring-1 ring-white/[0.08] placeholder:text-white/35 focus:outline-none"
            />
            <input
              value={txAmount}
              onChange={(e) => setTxAmount(e.target.value)}
              placeholder="Valor R$ *"
              type="number"
              min="0.01"
              step="0.01"
              required
              className="rounded-full bg-black/35 px-3.5 py-2 text-xs text-white ring-1 ring-white/[0.08] placeholder:text-white/35 focus:outline-none"
            />
            <select
              value={txStatus}
              onChange={(e) => setTxStatus(e.target.value as 'pago' | 'pendente')}
              className="rounded-full bg-black/40 px-3 py-2 text-xs text-white ring-1 ring-white/[0.08]"
            >
              <option value="pago">Pago</option>
              <option value="pendente">Pendente</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0C] hover:bg-white/90"
            >
              <Plus size={13} strokeWidth={2} />
              Lançar
            </button>
          </form>

          <div className="space-y-2 rounded-[22px] bg-white/[0.03] p-4 ring-1 ring-white/[0.08]">
            {data.transactions.length === 0 ? (
              <p className="py-8 text-center text-xs text-white/45">
                Nenhum lançamento ainda. Feche um negócio no CRM ou adicione uma receita/despesa acima.
              </p>
            ) : (
              data.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/30 px-4 py-3 ring-1 ring-white/[0.07]"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full ${
                        tx.kind === 'receita' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
                      }`}
                    >
                      {tx.kind === 'receita' ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
                    </span>
                    <div>
                      <strong className="block text-xs font-medium text-white">{tx.title}</strong>
                      <span className="text-[11px] text-white/45">
                        {tx.category} · {tx.date}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <strong className={`text-sm font-semibold ${tx.kind === 'receita' ? 'text-emerald-300' : 'text-red-300'}`}>
                      {tx.kind === 'receita' ? '+' : '−'} {brl(tx.amount)}
                    </strong>
                    <button
                      type="button"
                      onClick={async () => {
                        const snap = (await toggleTx({ data: { txId: tx.id } })) as SuiteSnapshot;
                        setData(snap);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[10.5px] font-medium ring-1 ${
                        tx.status === 'pago'
                          ? 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/25'
                          : 'bg-amber-500/15 text-amber-200 ring-amber-400/25'
                      }`}
                    >
                      {tx.status === 'pago' ? 'Pago' : 'Pendente'}
                    </button>
                    <button
                      type="button"
                      aria-label="Remover lançamento"
                      onClick={async () => {
                        const snap = (await removeTx({ data: { txId: tx.id } })) as SuiteSnapshot;
                        setData(snap);
                      }}
                      className="text-white/25 hover:text-red-300"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: UPGRADES ACESSÍVEIS COM PIX REAL DO MERCADO PAGO */}
      {tab === 'upgrades' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {liveAddons.filter((p) => p.id !== BASIC_SITE_HOSTING.id && p.active).map((pack) => {
              const isCombo = pack.id === 'ecosystem-combo';
              const canPix = paymentConfig.pixEnabled && pack.allowedMethods.includes('pix');
              const canCard = paymentConfig.cardEnabled && pack.allowedMethods.includes('card');
              return (
                <div
                  key={pack.id}
                  className={`flex flex-col justify-between rounded-[22px] p-5 ring-1 ${
                    isCombo
                      ? 'bg-white/[0.07] ring-white/30'
                      : 'bg-white/[0.03] ring-white/[0.08]'
                  }`}
                >
                  <div>
                    {(pack.badge || isCombo) && (
                      <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#0A0A0C]">
                        <Layers size={10} /> {pack.badge || 'Melhor custo-benefício'}
                      </span>
                    )}
                    <strong className="block text-sm font-semibold text-white">{pack.label}</strong>
                    <p className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-white">
                      {brl(pack.priceBrl)}
                      <span className="text-xs font-normal text-white/45">
                        {pack.billingCycle === 'monthly' ? '/mês' : ' único'}
                      </span>
                    </p>
                    <p className="mt-2 text-[11.5px] text-white/55">
                      {pack.description || `Inclui ${(pack.tokens / 1000).toLocaleString('pt-BR')}k tokens de IA`}
                      {pack.credits > 0 ? ` + ${pack.credits} créditos de vídeo` : ''}.
                    </p>
                  </div>
                  <div className="mt-4 flex flex-col gap-1.5">
                    {canPix && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleBuyUpgrade(pack.id, 'pix')}
                        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-40 ${
                          isCombo
                            ? 'bg-white text-[#0A0A0C] hover:bg-white/90'
                            : 'bg-white/[0.08] text-white ring-1 ring-white/15 hover:bg-white/15'
                        }`}
                      >
                        {busy ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={13} />}
                        Ativar com Pix (MP)
                      </button>
                    )}
                    {canCard && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleBuyUpgrade(pack.id, 'checkout')}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#009ee3]/15 px-4 py-1.5 text-[11.5px] font-semibold text-sky-200 ring-1 ring-[#009ee3]/35 hover:bg-[#009ee3]/25 disabled:opacity-40"
                      >
                        Pagar no Cartão (MP)
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {pixResult && (
            <div className="rounded-[24px] bg-white/[0.04] p-5 ring-1 ring-emerald-400/30">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-300">Pix gerado · {pixResult.title}</p>
                  <p className="text-lg font-semibold text-white">{brl(pixResult.amountBrl)}</p>
                </div>
                {pixResult.pixCopyPaste && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(pixResult.pixCopyPaste!);
                      setNotice('Código Pix Copia e Cola copiado!');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0C]"
                  >
                    <Copy size={12} /> Copiar Pix
                  </button>
                )}
              </div>
              {pixResult.qrCodeBase64 && (
                <img
                  src={`data:image/png;base64,${pixResult.qrCodeBase64}`}
                  alt="QR Code Pix"
                  className="mt-4 h-44 w-44 rounded-2xl bg-white p-2"
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
