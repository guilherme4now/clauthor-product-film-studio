import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { ArrowUpRight, CheckCircle2, Clock, Lock, Plug, ShieldCheck } from 'lucide-react';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';
import Link from '@/lib/next-compat/link';

export const Route = createFileRoute('/integracoes')({
  head: () => ({
    meta: [
      { title: 'Integrações — CLauthor' },
      {
        name: 'description',
        content:
          'Veja integrações disponíveis, conectadas pelo administrador e em breve — sem simular conexões falsas.',
      },
    ],
  }),
  component: IntegracoesPage,
});

type IntegrationItem = {
  id: string;
  name: string;
  category: 'disponivel' | 'em_breve';
  scope: string;
  description: string;
  permissions: string;
  configureHref?: string;
};

const INTEGRATIONS: IntegrationItem[] = [
  {
    id: 'whatsapp-business',
    name: 'WhatsApp Business (Evolution)',
    category: 'disponivel',
    scope: 'Mensageria e atendimento comercial',
    description:
      'Conecte sua instância WhatsApp no painel /space ou /admin para responder leads com regras explícitas e aprovação humana.',
    permissions: 'Leitura de mensagens autorizadas · envio somente conforme regras aprovadas',
    configureHref: '/space?view=account',
  },
  {
    id: 'instagram-postiz',
    name: 'Instagram e Redes Sociais (via Postiz)',
    category: 'disponivel',
    scope: 'Agendamento de conteúdo aprovado',
    description:
      'Agende posts, legendas e artes após aprovação humana usando sua conta Postiz conectada no painel.',
    permissions: 'Escrita de agendamento somente após aprovação explícita do lote',
    configureHref: '/space?view=studio',
  },
  {
    id: 'mercadopago-pix',
    name: 'Mercado Pago (Pix)',
    category: 'disponivel',
    scope: 'Cobrança e liberação automática',
    description:
      'Geração de QR Code Pix, Copia e Cola e confirmação automática via webhook oficial no backend.',
    permissions: 'Credenciais isoladas no servidor · nunca expostas ao navegador ou agentes',
    configureHref: '/admin?tab=apis',
  },
  {
    id: 'google-drive',
    name: 'Google Drive',
    category: 'em_breve',
    scope: 'Arquivos de referência e entrega',
    description: 'Leitura controlada de pastas de referência da marca e exportação direta de documentos.',
    permissions: 'Leitura restrita às pastas escolhidas · escrita sob aprovação',
  },
  {
    id: 'google-docs',
    name: 'Google Docs',
    category: 'em_breve',
    scope: 'Documentos e propostas',
    description: 'Envie planos, briefings e páginas de produto diretamente como documentos editáveis.',
    permissions: 'Criação de novos documentos apenas quando solicitado',
  },
  {
    id: 'google-sheets',
    name: 'Google Sheets',
    category: 'em_breve',
    scope: 'Calendários e planilhas comerciais',
    description: 'Importe listas de clientes inativos e exporte calendários de 30 dias automaticamente.',
    permissions: 'Separação entre leitura de base e escrita de novas abas',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    category: 'em_breve',
    scope: 'Follow-up e propostas comerciais',
    description: 'Crie rascunhos de e-mail para aprovação antes de qualquer disparo.',
    permissions: 'Rascunho primeiro · envio externo bloqueado sem aprovação',
  },
  {
    id: 'google-calendar',
    name: 'Google Calendar',
    category: 'em_breve',
    scope: 'Reuniões comerciais',
    description: 'Prepare pautas de reuniões com base na agenda comercial do dia.',
    permissions: 'Somente leitura de eventos autorizados',
  },
  {
    id: 'canva',
    name: 'Canva',
    category: 'em_breve',
    scope: 'Criativos e identidade visual',
    description: 'Sincronize templates e ativos de marca com as execuções de conteúdo.',
    permissions: 'Acesso restrito a kits de marca autorizados',
  },
  {
    id: 'shopify-nuvemshop',
    name: 'Shopify / Nuvemshop',
    category: 'em_breve',
    scope: 'E-commerce e páginas de produto',
    description: 'Leia catálogo real de produtos e proponha melhorias de página sem alterar preços sem aprovação.',
    permissions: 'Alterações de preço ou publicação exigem aprovação obrigatória',
  },
  {
    id: 'crm',
    name: 'CRM (RD Station / HubSpot / Pipedrive)',
    category: 'em_breve',
    scope: 'Pipeline comercial e reativação',
    description: 'Identifique negócios parados e proponha ações de retomada com atualização auditada.',
    permissions: 'Escrita no CRM somente após aprovação humana',
  },
];

const WAITLIST_KEY = 'clauthor_integration_waitlist_v1';

function IntegracoesPage() {
  const [waitlist, setWaitlist] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(WAITLIST_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setWaitlist(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleWaitlist = (id: string) => {
    setWaitlist((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(WAITLIST_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const available = INTEGRATIONS.filter((i) => i.category === 'disponivel');
  const upcoming = INTEGRATIONS.filter((i) => i.category === 'em_breve');

  return (
    <div className="min-h-screen bg-[#050507] text-[#F5F5F7]">
      <Navbar />

      <main className="mx-auto max-w-6xl px-5 pb-24 pt-28 sm:px-8">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-300">
            <Plug className="h-3.5 w-3.5 text-[#E5484D]" />
            Integrações & Conectores
          </span>
          <h1 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">
            Conecte ferramentas com transparência e permissão explícita.
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Nunca simulamos que uma integração está conectada quando ela não está. Credenciais ficam restritas ao servidor e nunca são exibidas para agentes.
          </p>
        </div>

        {/* Security callout */}
        <div className="mt-8 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] px-5 py-3.5 text-xs text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            Arquitetura separada: <strong>Agente propõe</strong> → <strong>Sistema valida</strong> →{' '}
            <strong>Você aprova</strong> → <strong>Conector executa</strong>.
          </span>
        </div>

        {/* Available now */}
        <section className="mt-10">
          <h2 className="flex items-center gap-2 font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            Disponíveis para configurar agora ({available.length})
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Conecte sua conta no painel autenticado para ativar estes conectores reais.
          </p>
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            {available.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0B0B0F] p-5"
              >
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                    Disponível
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-white">{item.name}</h3>
                  <p className="mt-1 text-[11px] font-medium text-zinc-400">{item.scope}</p>
                  <p className="mt-2.5 text-xs leading-relaxed text-zinc-300">{item.description}</p>
                  <p className="mt-3 flex items-start gap-1.5 text-[11px] text-zinc-400">
                    <Lock className="mt-0.5 h-3 w-3 shrink-0 text-zinc-400" />
                    <span>{item.permissions}</span>
                  </p>
                </div>
                {item.configureHref && (
                  <Link
                    href={item.configureHref}
                    className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#070709] hover:bg-zinc-200"
                  >
                    Configurar no painel <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>

        {/* Upcoming / Waitlist */}
        <section className="mt-14">
          <h2 className="flex items-center gap-2 font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
            <Clock className="h-5 w-5 text-zinc-400" />
            Em breve ({upcoming.length})
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Solicite prioridade para as integrações que sua empresa mais usa no dia a dia.
          </p>
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {upcoming.map((item) => {
              const requested = waitlist.includes(item.id);
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0B0B0F] p-5"
                >
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 text-[10.5px] font-medium text-zinc-400">
                      Em breve
                    </span>
                    <h3 className="mt-3 text-base font-semibold text-white">{item.name}</h3>
                    <p className="mt-1 text-[11px] text-zinc-500">{item.scope}</p>
                    <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleWaitlist(item.id)}
                    className={`mt-5 inline-flex items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                      requested
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/15 bg-white/[0.04] text-zinc-200 hover:border-white/35 hover:text-white'
                    }`}
                  >
                    {requested ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Na lista de espera
                      </>
                    ) : (
                      'Entrar na lista de espera'
                    )}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
