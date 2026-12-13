import { ChevronRight, Globe, Layers, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import { useLiveAddons } from '@/lib/billing/use-live-addons';

/**
 * Apple HIG Cross-Sell card rendered at the end of Proposals & Contracts (both public `/p/:token`
 * and internal workspace, hidden on print so legal PDFs remain pristine).
 */
export function ProposalContractCrossSell({
  contextLabel = 'Proposta & Contrato',
  clientName,
}: {
  contextLabel?: string;
  clientName?: string;
}) {
  const { getPrice } = useLiveAddons();
  const sitePrice = getPrice('site-publish-49', 49);
  const crmPrice = getPrice('crm-funnel', 49);
  const erpPrice = getPrice('erp-finance', 99);
  const comboPrice = getPrice('ecosystem-combo', 179);

  return (
    <section className="mt-8 rounded-[24px] bg-gradient-to-b from-white/[0.05] to-white/[0.02] p-5 text-white ring-1 ring-white/[0.1] print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/50">
            <ShieldCheck size={12} className="text-emerald-400" />
            {contextLabel} emitido com selo CLauthor · Ecossistema Completo
          </span>
          <h3 className="mt-1 text-[15.5px] font-semibold tracking-[-0.02em] text-white">
            {clientName
              ? `Transforme o projeto de ${clientName} em uma operação completa`
              : 'Crie sua marca, site, contratos e gestão financeira em um só lugar'}
          </h3>
          <p className="mt-0.5 text-xs text-white/55">
            Tudo conectado no mesmo chat: da identidade visual e website ao CRM, contratos assinados e ERP no Mercado Pago.
          </p>
        </div>

        <a
          href="/space?view=crm-erp"
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0C] transition hover:bg-white/90 active:scale-[0.98]"
        >
          <Sparkles size={12} />
          Combo Completo · R$ {comboPrice}/mês
          <ChevronRight size={13} />
        </a>
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
        <a
          href="/space?view=brand-launch"
          className="group flex flex-col justify-between rounded-[18px] bg-black/35 p-3.5 ring-1 ring-white/[0.08] transition hover:-translate-y-0.5 hover:bg-white/[0.06] hover:ring-white/20"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.07] text-white">
                <Globe size={15} />
              </span>
              <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] font-semibold">
                R$ {sitePrice}/mês
              </span>
            </div>
            <strong className="mt-2.5 block text-xs font-semibold text-white">Marca, Logo IA &amp; Site no Ar</strong>
            <p className="mt-1 text-[11px] leading-relaxed text-white/50">
              Crie logotipo com Nano Banana, mockups editáveis e site com domínio próprio em minutos.
            </p>
          </div>
          <span className="mt-3 inline-flex items-center gap-0.5 text-[11px] font-medium text-white/80 group-hover:text-white">
            Criar minha marca <ChevronRight size={12} />
          </span>
        </a>

        <a
          href="/space?view=crm-erp"
          className="group flex flex-col justify-between rounded-[18px] bg-black/35 p-3.5 ring-1 ring-white/[0.08] transition hover:-translate-y-0.5 hover:bg-white/[0.06] hover:ring-white/20"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.07] text-white">
                <TrendingUp size={15} />
              </span>
              <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] font-semibold">
                R$ {crmPrice}/mês
              </span>
            </div>
            <strong className="mt-2.5 block text-xs font-semibold text-white">CRM &amp; Funil de Vendas</strong>
            <p className="mt-1 text-[11px] leading-relaxed text-white/50">
              Capture leads automaticamente, gere propostas e acompanhe cada fechamento no chat.
            </p>
          </div>
          <span className="mt-3 inline-flex items-center gap-0.5 text-[11px] font-medium text-white/80 group-hover:text-white">
            Ativar Funil <ChevronRight size={12} />
          </span>
        </a>

        <a
          href="/space?view=crm-erp"
          className="group flex flex-col justify-between rounded-[18px] bg-black/35 p-3.5 ring-1 ring-white/[0.08] transition hover:-translate-y-0.5 hover:bg-white/[0.06] hover:ring-white/20"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.07] text-white">
                <Layers size={15} />
              </span>
              <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] font-semibold">
                R$ {erpPrice}/mês
              </span>
            </div>
            <strong className="mt-2.5 block text-xs font-semibold text-white">ERP &amp; Financeiro Conectado</strong>
            <p className="mt-1 text-[11px] leading-relaxed text-white/50">
              Contrato assinado já vira receita no caixa com cobrança Pix e Cartão via Mercado Pago.
            </p>
          </div>
          <span className="mt-3 inline-flex items-center gap-0.5 text-[11px] font-medium text-white/80 group-hover:text-white">
            Ativar ERP <ChevronRight size={12} />
          </span>
        </a>
      </div>
    </section>
  );
}
