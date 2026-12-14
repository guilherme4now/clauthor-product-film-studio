import { Layers, MessageSquare, Sparkles, TrendingUp } from 'lucide-react';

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
    fallbackPrice: 79,
    tagline: 'Leads do seu site caem direto no Kanban e geram propostas em 1 clique.',
    engine: 'CLauthor CRM Nativo',
    cta: 'Em breve',
  },
  {
    id: 'prospecting_wa',
    addonId: 'prospecting-wa',
    icon: MessageSquare,
    title: 'Prospecção & WhatsApp IA',
    fallbackPrice: 79,
    tagline: 'Cadências automáticas, inbox omnichannel e agentes respondendo 24h.',
    engine: 'CLauthor WhatsApp & Inbox IA',
    cta: 'Em breve',
  },
  {
    id: 'erp_finance',
    addonId: 'erp-finance',
    icon: Layers,
    title: 'ERP & Financeiro',
    fallbackPrice: 79,
    tagline: 'Fluxo de caixa, estoque, pedidos e cobrança Pix conectados às vendas.',
    engine: 'CLauthor Financeiro & Pix',
    cta: 'Em breve',
  },
];

/**
 * Apple HIG minimalist cross-sell card displayed after Brand Launch creates a brand & website.
 * Displays upcoming ecosystem modules priced at R$ 79/month each.
 */
export function EcosystemCrossSellCard({ brandName, subdomain }: { brandName: string; subdomain?: string }) {
  return (
    <div className="space-y-4 rounded-[24px] bg-gradient-to-b from-white/[0.045] to-white/[0.02] p-5 ring-1 ring-white/[0.09]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium tracking-wide text-white/45">
            Ecossistema Conectado · Próximos lançamentos
          </p>
          <h3 className="mt-0.5 text-[16px] font-semibold tracking-[-0.02em] text-white">
            Pronto para escalar a {brandName}?
          </h3>
          <p className="mt-0.5 text-xs text-white/55">
            {subdomain
              ? `O formulário de /site/${subdomain} já está preparado para conectar aos módulos abaixo assim que liberados.`
              : 'Módulos de vendas, prospecção e financeiro integrados à sua nova marca · R$ 79/mês cada.'}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-4 py-2 text-xs font-semibold text-white/80 ring-1 ring-white/[0.12]">
          <Sparkles size={13} strokeWidth={1.8} aria-hidden="true" />
          Em breve · R$ 79/mês cada
        </span>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3">
        {UPGRADES.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.id}
              aria-disabled="true"
              className="flex flex-col justify-between rounded-[18px] bg-black/30 p-3.5 opacity-85 ring-1 ring-white/[0.08]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/[0.06] text-white/90 ring-1 ring-white/[0.08]">
                    <Icon size={15} strokeWidth={1.65} aria-hidden="true" />
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200 ring-1 ring-amber-400/30">
                      Em breve
                    </span>
                    <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      R$ 79/mês
                    </span>
                  </div>
                </div>
                <strong className="mt-3 block text-[13.5px] font-medium tracking-[-0.01em] text-white">
                  {item.title}
                </strong>
                <p className="mt-1 text-[11.5px] leading-relaxed text-white/50">{item.tagline}</p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-[11px]">
                <span className="text-white/40">{item.engine}</span>
                <span className="inline-flex items-center gap-1 font-medium text-amber-200/90">
                  Em breve
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
