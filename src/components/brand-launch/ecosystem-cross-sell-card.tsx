import { ChevronRight, Layers, MessageSquare, Sparkles, TrendingUp } from 'lucide-react';
import { useLiveAddons } from '@/lib/billing/use-live-addons';

type EcosystemUpgrade = {
  id: string;
  addonId: string;
  icon: typeof TrendingUp;
  title: string;
  fallbackPrice: number;
  tagline: string;
  engine: string;
  cta: string;
};

const UPGRADES: EcosystemUpgrade[] = [
  {
    id: 'crm_funnel',
    addonId: 'crm-funnel',
    icon: TrendingUp,
    title: 'CRM & Funil de Vendas',
    fallbackPrice: 49,
    tagline: 'Leads do seu site caem direto no Kanban e geram propostas em 1 clique.',
    engine: 'CLauthor CRM Nativo',
    cta: 'Ativar Funil',
  },
  {
    id: 'prospecting_wa',
    addonId: 'prospecting-wa',
    icon: MessageSquare,
    title: 'Prospecção & WhatsApp IA',
    fallbackPrice: 79,
    tagline: 'Cadências automáticas, inbox omnichannel e agentes respondendo 24h.',
    engine: 'CLauthor WhatsApp & Inbox IA',
    cta: 'Ativar Prospecção',
  },
  {
    id: 'erp_finance',
    addonId: 'erp-finance',
    icon: Layers,
    title: 'ERP & Financeiro',
    fallbackPrice: 99,
    tagline: 'Fluxo de caixa, estoque, pedidos e cobrança Pix conectados às vendas.',
    engine: 'CLauthor Financeiro & Pix',
    cta: 'Ativar ERP',
  },
];

/**
 * Apple HIG minimalist cross-sell card displayed after Brand Launch creates a brand & website.
 * Displays live Admin-configured prices with Mercado Pago checkout.
 */
export function EcosystemCrossSellCard({ brandName, subdomain }: { brandName: string; subdomain?: string }) {
  const { getPrice } = useLiveAddons();
  const comboPrice = getPrice('ecosystem-combo', 179);

  return (
    <div className="space-y-4 rounded-[24px] bg-gradient-to-b from-white/[0.045] to-white/[0.02] p-5 ring-1 ring-white/[0.09]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium tracking-wide text-white/45">
            Ecossistema Conectado · Cross-sell inteligente
          </p>
          <h3 className="mt-0.5 text-[16px] font-semibold tracking-[-0.02em] text-white">
            Pronto para escalar a {brandName}?
          </h3>
          <p className="mt-0.5 text-xs text-white/55">
            {subdomain
              ? `O formulário de /site/${subdomain} já está pronto para enviar leads direto para o seu funil.`
              : 'Conecte vendas, prospecção e financeiro à sua nova marca em 1 clique.'}
          </p>
        </div>
        <a
          href="/space?view=crm-erp"
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0C] transition hover:bg-white/92 active:scale-[0.98]"
        >
          <Sparkles size={13} strokeWidth={1.8} aria-hidden="true" />
          Abrir CRM &amp; Financeiro no chat · R$ {comboPrice}/mês
          <ChevronRight size={13} strokeWidth={2} aria-hidden="true" />
        </a>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3">
        {UPGRADES.map((item) => {
          const Icon = item.icon;
          const livePrice = getPrice(item.addonId, item.fallbackPrice);
          return (
            <a
              key={item.id}
              href="/space?view=crm-erp"
              className="group flex flex-col justify-between rounded-[18px] bg-black/30 p-3.5 ring-1 ring-white/[0.08] transition duration-200 hover:-translate-y-0.5 hover:bg-white/[0.06] hover:ring-white/[0.18]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/[0.06] text-white/90 ring-1 ring-white/[0.08]">
                    <Icon size={15} strokeWidth={1.65} aria-hidden="true" />
                  </span>
                  <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    R$ {livePrice}/mês
                  </span>
                </div>
                <strong className="mt-3 block text-[13.5px] font-medium tracking-[-0.01em] text-white">
                  {item.title}
                </strong>
                <p className="mt-1 text-[11.5px] leading-relaxed text-white/50">{item.tagline}</p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-[11px]">
                <span className="text-white/40">{item.engine}</span>
                <span className="inline-flex items-center gap-0.5 font-medium text-white/85 group-hover:text-white">
                  {item.cta}
                  <ChevronRight size={12} strokeWidth={1.8} className="transition group-hover:translate-x-0.5" />
                </span>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}
