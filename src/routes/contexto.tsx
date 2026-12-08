import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import {
  Building2,
  CheckCircle2,
  Clock,
  Database,
  Download,
  FolderKanban,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';
import {
  clearTemporaryExecutionContext,
  createEmptyCompanyContext,
  loadCompanyContext,
  resetCompanyContext,
  saveCompanyContext,
  type FullCompanyContext,
} from '@/lib/solutions/company-context-store';

export const Route = createFileRoute('/contexto')({
  head: () => ({
    meta: [
      { title: 'Contexto da Empresa — CLauthor' },
      {
        name: 'description',
        content: 'Gerencie a memória da empresa, memória do projeto e dados temporários de execução.',
      },
    ],
  }),
  component: ContextoPage,
});

function ContextoPage() {
  const [ctx, setCtx] = useState<FullCompanyContext>(() => createEmptyCompanyContext());
  const [activeTab, setActiveTab] = useState<'company' | 'project' | 'temporary'>('company');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    setCtx(loadCompanyContext());
  }, []);

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    const updated = saveCompanyContext(ctx);
    setCtx(updated);
    setSavedMsg('Contexto salvo! As próximas execuções em /solucoes já vão usar essas referências.');
    window.setTimeout(() => setSavedMsg(''), 3500);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(ctx, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clauthor-contexto-${(ctx.company.companyName || 'empresa').toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleClearTemp = () => {
    const next = clearTemporaryExecutionContext();
    setCtx(next);
    setSavedMsg('Dados temporários limpos com segurança.');
    window.setTimeout(() => setSavedMsg(''), 2500);
  };

  const handleResetAll = () => {
    if (typeof window !== 'undefined' && !window.confirm('Apagar todos os dados de contexto salvos neste navegador?')) {
      return;
    }
    setCtx(resetCompanyContext());
    setSavedMsg('Memória redefinida.');
    window.setTimeout(() => setSavedMsg(''), 2500);
  };

  return (
    <div className="min-h-screen bg-[#050507] text-[#F5F5F7]">
      <Navbar />

      <main className="mx-auto max-w-5xl px-5 pb-24 pt-28 sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-300">
              <Database className="h-3.5 w-3.5 text-[#E5484D]" />
              Memória da Empresa
            </span>
            <h1 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">
              Contexto da empresa, projeto e execução
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Separe claramente o que é permanente da sua empresa, o que pertence ao projeto atual e o que é temporário. Você pode editar, exportar ou apagar qualquer informação.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-white/35 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" /> Exportar JSON
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" /> Apagar tudo
            </button>
          </div>
        </div>

        {/* 3-tier memory tabs */}
        <div className="mt-8 flex flex-wrap gap-2 border-b border-white/[0.08] pb-4" role="tablist">
          {[
            { id: 'company' as const, label: 'Memória da empresa', icon: Building2 },
            { id: 'project' as const, label: 'Memória do projeto', icon: FolderKanban },
            { id: 'temporary' as const, label: 'Dados temporários da execução', icon: Clock },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-all ${
                  active
                    ? 'border-white bg-white text-[#070709]'
                    : 'border-white/12 bg-white/[0.03] text-zinc-300 hover:border-white/30 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {savedMsg && (
          <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{savedMsg}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="mt-6 rounded-2xl border border-white/10 bg-[#0B0B0F] p-6 sm:p-7">
          {activeTab === 'company' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <span>
                  <strong className="text-zinc-200">Fonte:</strong> {ctx.company.source}
                </span>
                <span>Atualizado em {new Date(ctx.company.updatedAt).toLocaleString('pt-BR')}</span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Nome da empresa</span>
                  <input
                    type="text"
                    value={ctx.company.companyName}
                    onChange={(e) => setCtx({ ...ctx, company: { ...ctx.company, companyName: e.target.value } })}
                    placeholder="Ex.: Clínica Viva Odonto"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Canais utilizados</span>
                  <input
                    type="text"
                    value={ctx.company.channels}
                    onChange={(e) => setCtx({ ...ctx, company: { ...ctx.company, channels: e.target.value } })}
                    placeholder="Ex.: Instagram, WhatsApp Business, Google"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </label>

                <label className="block md:col-span-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Descrição do negócio</span>
                  <textarea
                    rows={2}
                    value={ctx.company.businessDescription}
                    onChange={(e) =>
                      setCtx({ ...ctx, company: { ...ctx.company, businessDescription: e.target.value } })
                    }
                    placeholder="O que sua empresa faz, onde atua e como entrega valor"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Produtos e serviços</span>
                  <textarea
                    rows={3}
                    value={ctx.company.productsAndServices}
                    onChange={(e) =>
                      setCtx({ ...ctx, company: { ...ctx.company, productsAndServices: e.target.value } })
                    }
                    placeholder="Liste seus principais produtos/serviços"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Público-alvo e personas</span>
                  <textarea
                    rows={3}
                    value={ctx.company.targetAudience}
                    onChange={(e) =>
                      setCtx({ ...ctx, company: { ...ctx.company, targetAudience: e.target.value } })
                    }
                    placeholder="Quem compra, idade, região, principais dores"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Tom de voz</span>
                  <input
                    type="text"
                    value={ctx.company.toneOfVoice}
                    onChange={(e) => setCtx({ ...ctx, company: { ...ctx.company, toneOfVoice: e.target.value } })}
                    placeholder="Ex.: Consultivo, direto, humano e confiável"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Palavras proibidas</span>
                  <input
                    type="text"
                    value={ctx.company.forbiddenWords}
                    onChange={(e) => setCtx({ ...ctx, company: { ...ctx.company, forbiddenWords: e.target.value } })}
                    placeholder="Ex.: milagroso, garantido 100%, barato"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Ofertas e preços</span>
                  <textarea
                    rows={2}
                    value={ctx.company.offers}
                    onChange={(e) => setCtx({ ...ctx, company: { ...ctx.company, offers: e.target.value } })}
                    placeholder="Condições reais, pacotes e faixas de preço"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Diferenciais e concorrentes</span>
                  <textarea
                    rows={2}
                    value={ctx.company.differentials}
                    onChange={(e) => setCtx({ ...ctx, company: { ...ctx.company, differentials: e.target.value } })}
                    placeholder="Por que clientes escolhem vocês + principais concorrentes"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </label>

                <label className="block md:col-span-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" /> Regras de aprovação humana
                  </span>
                  <textarea
                    rows={2}
                    value={ctx.company.approvalRules}
                    onChange={(e) => setCtx({ ...ctx, company: { ...ctx.company, approvalRules: e.target.value } })}
                    className="mt-1.5 w-full rounded-xl border border-emerald-500/25 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Identidade visual e referências
                  </span>
                  <input
                    type="text"
                    value={ctx.company.visualIdentity}
                    onChange={(e) => setCtx({ ...ctx, company: { ...ctx.company, visualIdentity: e.target.value } })}
                    placeholder="Cores, fontes ou arquivos de referência"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Links importantes</span>
                  <input
                    type="text"
                    value={ctx.company.importantLinks}
                    onChange={(e) => setCtx({ ...ctx, company: { ...ctx.company, importantLinks: e.target.value } })}
                    placeholder="Site, Instagram, catálogo ou página de vendas"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'project' && (
            <div className="space-y-4">
              <p className="text-xs text-zinc-400">
                Use a <strong className="text-zinc-200">Memória do projeto</strong> para campanhas, lançamentos ou frentes específicas sem alterar o perfil fixo da empresa.
              </p>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Nome do projeto</span>
                  <input
                    type="text"
                    value={ctx.project.projectName}
                    onChange={(e) => setCtx({ ...ctx, project: { ...ctx.project, projectName: e.target.value } })}
                    placeholder="Ex.: Campanha de Fim de Ano"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Datas-chave</span>
                  <input
                    type="text"
                    value={ctx.project.keyDates}
                    onChange={(e) => setCtx({ ...ctx, project: { ...ctx.project, keyDates: e.target.value } })}
                    placeholder="Ex.: Abertura dia 10 · encerramento dia 24"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:outline-none"
                  />
                </label>
                <label className="block md:col-span-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Oferta ou foco ativo</span>
                  <textarea
                    rows={3}
                    value={ctx.project.activeOffer}
                    onChange={(e) => setCtx({ ...ctx, project: { ...ctx.project, activeOffer: e.target.value } })}
                    placeholder="Condição especial, meta comercial e observações deste projeto"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'temporary' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-xs text-amber-200">
                <span>{ctx.temporary.expiresNote}</span>
                <button
                  type="button"
                  onClick={handleClearTemp}
                  className="font-semibold text-white underline underline-offset-2"
                >
                  Limpar dados temporários
                </button>
              </div>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Notas rápidas ou dados colados para a próxima execução
                </span>
                <textarea
                  rows={6}
                  value={ctx.temporary.pastedData}
                  onChange={(e) => setCtx({ ...ctx, temporary: { ...ctx.temporary, pastedData: e.target.value } })}
                  placeholder="Cole aqui uma lista de objeções recentes, resumo de vendas ou rascunho temporário (nunca cole senhas ou tokens)."
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </label>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.08] pt-5">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-full bg-[#E5484D] px-6 py-3 text-sm font-bold text-white hover:bg-[#d33a40]"
            >
              <Save className="h-4 w-4" /> Salvar contexto
            </button>
          </div>
        </form>
      </main>

      <Footer />
    </div>
  );
}
