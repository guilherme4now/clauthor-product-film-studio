import { CheckCircle2, Clock, FileSignature, ShieldCheck } from 'lucide-react';
import {
  CONTENT_PROPOSAL_PRESETS,
  type ProposalRecord,
  type ProposalVisualTemplateId,
} from '@/lib/proposals/proposal-contract-store';

interface ThemeConfig {
  isLight: boolean;
  isCenteredMasthead?: boolean;
  isSerifTitle?: boolean;
  isTechSpec?: boolean;
  wrapper: string;
  headerBg: string;
  headerText: string;
  divider: string;
  accentText: string;
  badgeBg: string;
  priceBox: string;
  cardBg: string;
  pillBg: string;
  ctaClass: string;
  checkColor: string;
}

const THEME_STYLES: Record<ProposalVisualTemplateId, ThemeConfig> = {
  modern: {
    isLight: false,
    wrapper: 'border-white/10 bg-[#0B0B0F] text-[#F5F5F7]',
    headerBg: 'bg-gradient-to-br from-white/[0.04] via-transparent to-[#E5484D]/[0.07]',
    headerText: 'text-[#F5F5F7]',
    divider: 'border-white/[0.08]',
    accentText: 'text-[#E5484D]',
    badgeBg: 'border-white/15 bg-white/[0.05] text-zinc-200',
    priceBox: 'border-white/10 bg-black/35 text-white',
    cardBg: 'border-white/[0.08] bg-white/[0.025]',
    pillBg: 'border-white/10 bg-white/[0.03] text-zinc-200',
    ctaClass: 'bg-[#F5F5F7] text-[#050507] hover:bg-white',
    checkColor: 'text-emerald-400',
  },
  executive: {
    isLight: true,
    wrapper: 'border-slate-200 bg-white text-slate-900',
    headerBg: 'bg-[#0F172A] text-white',
    headerText: 'text-white',
    divider: 'border-slate-200',
    accentText: 'text-blue-700',
    badgeBg: 'border-blue-300/30 bg-blue-500/20 text-blue-100',
    priceBox: 'border-white/15 bg-white/10 text-white',
    cardBg: 'border-slate-200 bg-slate-50',
    pillBg: 'border-slate-200 bg-slate-100 text-slate-700',
    ctaClass: 'bg-[#0F172A] text-white hover:bg-slate-800',
    checkColor: 'text-blue-700',
  },
  creative: {
    isLight: false,
    wrapper: 'border-fuchsia-400/25 bg-[#0D0814] text-zinc-100',
    headerBg: 'bg-gradient-to-r from-[#7c3aed]/45 via-[#a855f7]/20 to-[#06b6d4]/30',
    headerText: 'text-white',
    divider: 'border-white/[0.09]',
    accentText: 'text-cyan-300',
    badgeBg: 'border-cyan-300/35 bg-cyan-400/15 text-cyan-100',
    priceBox: 'border-fuchsia-300/25 bg-black/40 text-white',
    cardBg: 'border-fuchsia-400/15 bg-white/[0.03]',
    pillBg: 'border-cyan-400/20 bg-cyan-400/10 text-cyan-100',
    ctaClass: 'bg-gradient-to-r from-[#7c3aed] to-[#06b6d4] text-white hover:opacity-95',
    checkColor: 'text-cyan-300',
  },
  tech: {
    isLight: false,
    isTechSpec: true,
    wrapper: 'border-cyan-400/25 bg-[#050B14] text-slate-100',
    headerBg: 'bg-[radial-gradient(circle_at_top_right,rgba(34,211,238,0.16),transparent_55%)]',
    headerText: 'text-slate-100',
    divider: 'border-cyan-500/15',
    accentText: 'text-cyan-400',
    badgeBg: 'border-cyan-400/35 bg-cyan-500/10 text-cyan-300',
    priceBox: 'border-cyan-400/25 bg-[#0A1525] text-cyan-50',
    cardBg: 'border-cyan-500/15 bg-[#081220]',
    pillBg: 'border-cyan-400/25 bg-cyan-500/10 text-cyan-200',
    ctaClass: 'bg-cyan-400 text-[#050B14] hover:bg-cyan-300',
    checkColor: 'text-cyan-400',
  },
  luxury: {
    isLight: true,
    isCenteredMasthead: true,
    isSerifTitle: true,
    wrapper: 'border-[#C8A96A]/45 bg-[#FAF8F3] text-[#181614]',
    headerBg: 'bg-gradient-to-b from-[#F3EDE0] to-[#FAF8F3]',
    headerText: 'text-[#181614]',
    divider: 'border-[#C8A96A]/30',
    accentText: 'text-[#9A7524]',
    badgeBg: 'border-[#B8912E]/40 bg-[#B8912E]/10 text-[#7A5B15]',
    priceBox: 'border-[#C8A96A]/45 bg-white text-[#181614]',
    cardBg: 'border-[#C8A96A]/30 bg-white',
    pillBg: 'border-[#C8A96A]/40 bg-[#F3EDE0] text-[#574521]',
    ctaClass: 'bg-[#181614] text-[#FAF8F3] hover:bg-[#2B2723]',
    checkColor: 'text-[#9A7524]',
  },
};

export interface ProposalTemplateRendererProps {
  proposal: ProposalRecord;
  actionLabel?: string;
  onPrimaryAction?: () => void;
}

export function ProposalTemplateRenderer({
  proposal,
  actionLabel,
  onPrimaryAction,
}: ProposalTemplateRendererProps) {
  const theme = THEME_STYLES[proposal.templateId ?? 'modern'];
  const preset =
    CONTENT_PROPOSAL_PRESETS.find((p) => p.id === (proposal.contentPreset ?? 'corporativa-premium')) ??
    CONTENT_PROPOSAL_PRESETS[0];

  const issuerLabel = proposal.issuerName?.trim();

  return (
    <article
      className={`overflow-hidden rounded-[24px] border shadow-2xl print:rounded-none print:border-zinc-300 print:bg-white print:text-black print:shadow-none ${theme.wrapper}`}
    >
      {/* Header */}
      <div
        className={`border-b p-6 sm:p-9 print:border-zinc-300 print:bg-white print:text-black ${theme.divider} ${theme.headerBg} ${theme.headerText}`}
      >
        {theme.isTechSpec && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 pb-3 font-mono text-[10.5px] uppercase tracking-widest text-cyan-300/80 print:border-zinc-300 print:text-zinc-600">
            <span>SPEC // PROPOSAL v{proposal.version}.0</span>
            <span>SLA: {proposal.timeline}</span>
            <span>VALIDADE: {proposal.validityDays}D</span>
          </div>
        )}

        <div
          className={
            theme.isCenteredMasthead
              ? 'flex flex-col items-center text-center'
              : 'flex flex-wrap items-start justify-between gap-5'
          }
        >
          <div className={theme.isCenteredMasthead ? 'max-w-2xl' : 'max-w-2xl'}>
            <div
              className={`flex flex-wrap items-center gap-2 ${theme.isCenteredMasthead ? 'justify-center' : ''}`}
            >
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10.5px] uppercase tracking-wider print:border-zinc-400 print:bg-zinc-100 print:text-black ${theme.badgeBg}`}
              >
                {issuerLabel ? `${issuerLabel} · ` : ''}Proposta Comercial · v{proposal.version}
              </span>
              {proposal.issuerDocument && (
                <span className="font-mono text-[10.5px] opacity-65">
                  {proposal.issuerDocument}
                </span>
              )}
            </div>

            <h2
              className={`mt-4 text-2xl font-semibold leading-tight tracking-[-0.025em] sm:text-3xl ${
                theme.isSerifTitle ? 'font-serif tracking-[-0.01em] sm:text-4xl' : 'font-[family-name:var(--font-sora)]'
              }`}
            >
              {proposal.title}
            </h2>
            <p className="mt-2 text-sm opacity-80">
              Preparada exclusivamente para <strong className="opacity-100">{proposal.clientName}</strong>
              {proposal.clientCompany ? ` · ${proposal.clientCompany}` : ''}
            </p>
          </div>

          <div
            className={`rounded-2xl border px-5 py-4 print:border-zinc-300 print:bg-zinc-50 print:text-black ${theme.priceBox} ${
              theme.isCenteredMasthead ? 'mt-6 w-full max-w-md text-center' : 'text-left sm:text-right'
            }`}
          >
            <span className="block font-mono text-[10.5px] uppercase tracking-wider opacity-65">
              Investimento Total
            </span>
            <strong
              className={`mt-1 block text-2xl font-semibold ${
                theme.isSerifTitle ? 'font-serif text-3xl' : 'font-[family-name:var(--font-sora)]'
              }`}
            >
              {proposal.investmentLabel}
            </strong>
            <span className="mt-0.5 block text-xs opacity-75">{proposal.paymentTerms}</span>
          </div>
        </div>
      </div>

      {/* Executive KPI Summary Strip */}
      <div
        className={`grid grid-cols-2 border-b sm:grid-cols-4 print:border-zinc-300 ${theme.divider}`}
      >
        {[
          { label: 'Investimento', value: proposal.investmentLabel || 'Sob consulta' },
          { label: 'Prazo estimado', value: proposal.timeline || 'A combinar' },
          { label: 'Entregáveis', value: `${proposal.deliverables.length} itens inclusos` },
          { label: 'Validade', value: `${proposal.validityDays} dias` },
        ].map((metric, idx) => (
          <div
            key={metric.label}
            className={`px-5 py-3.5 ${idx > 0 ? `border-l ${theme.divider}` : ''} print:border-zinc-300`}
          >
            <span className="block font-mono text-[10px] uppercase tracking-wider opacity-60">
              {metric.label}
            </span>
            <strong className="mt-0.5 block text-xs font-semibold sm:text-[13px]">
              {metric.value}
            </strong>
          </div>
        ))}
      </div>

      {/* Body */}
      <div className="space-y-8 p-6 sm:p-9">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <div>
            <h3 className={`font-mono text-[11px] font-semibold uppercase tracking-widest print:text-black ${theme.accentText}`}>
              01 · Escopo do trabalho
            </h3>
            <p className="mt-3 text-sm leading-relaxed opacity-85">{proposal.scopeSummary}</p>
            <div
              className={`mt-4 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs print:border-zinc-300 print:bg-zinc-100 print:text-black ${theme.pillBg}`}
            >
              <Clock className="h-3.5 w-3.5" />
              Prazo: {proposal.timeline} · Validade: {proposal.validityDays} dias
            </div>
          </div>

          <div>
            <h3 className={`font-mono text-[11px] font-semibold uppercase tracking-widest print:text-black ${theme.accentText}`}>
              02 · Entregáveis incluídos
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              {proposal.deliverables.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 print:text-black ${theme.checkColor}`} />
                  <span className="opacity-90">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Differentials (both presets) */}
        {preset.showDifferentials && proposal.differentials.length > 0 && (
          <div className={`border-t pt-6 print:border-zinc-300 ${theme.divider}`}>
            <h3 className={`font-mono text-[11px] font-semibold uppercase tracking-widest print:text-black ${theme.accentText}`}>
              03 · Diferenciais e governança
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {proposal.differentials.map((dif) => (
                <div
                  key={dif}
                  className={`rounded-xl border p-3.5 text-xs leading-relaxed opacity-90 print:border-zinc-300 print:bg-zinc-50 ${theme.cardBg}`}
                >
                  {dif}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Timeline (Corporativa Premium preset) */}
        {preset.showTimeline && (
          <div className={`border-t pt-6 print:border-zinc-300 ${theme.divider}`}>
            <h3 className={`font-mono text-[11px] font-semibold uppercase tracking-widest print:text-black ${theme.accentText}`}>
              04 · Cronograma sugerido
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { step: 'Etapa 1', label: 'Alinhamento & Contexto', detail: 'Confirmação de briefing e materiais' },
                { step: 'Etapa 2', label: 'Produção & Revisão', detail: 'Entregas parciais com aprovação humana' },
                { step: 'Etapa 3', label: 'Entrega Final', detail: `Conclusão prevista em ${proposal.timeline}` },
              ].map((t) => (
                <div
                  key={t.step}
                  className={`rounded-xl border p-3.5 print:border-zinc-300 print:bg-zinc-50 ${theme.cardBg}`}
                >
                  <span className={`font-mono text-[10.5px] font-semibold print:text-black ${theme.accentText}`}>
                    {t.step}
                  </span>
                  <strong className="mt-1 block text-xs">{t.label}</strong>
                  <span className="mt-0.5 block text-[11px] opacity-75">{t.detail}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FAQ (Corporativa Premium preset) */}
        {preset.showFaq && (
          <div className={`border-t pt-6 print:border-zinc-300 ${theme.divider}`}>
            <h3 className={`font-mono text-[11px] font-semibold uppercase tracking-widest print:text-black ${theme.accentText}`}>
              05 · Perguntas frequentes
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className={`rounded-xl border p-3.5 print:border-zinc-300 print:bg-zinc-50 ${theme.cardBg}`}>
                <strong className="block">Como funciona a aprovação?</strong>
                <p className="mt-1 opacity-75">
                  Nenhuma publicação ou ação externa acontece sem sua aprovação explícita registrada.
                </p>
              </div>
              <div className={`rounded-xl border p-3.5 print:border-zinc-300 print:bg-zinc-50 ${theme.cardBg}`}>
                <strong className="block">O que acontece após o aceite?</strong>
                <p className="mt-1 opacity-75">
                  A proposta é convertida em contrato digital com cláusulas claras e assinatura eletrônica SHA-256.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Footer CTA */}
        {onPrimaryAction && (
          <div
            className={`flex flex-wrap items-center justify-between gap-4 border-t pt-6 print:hidden ${theme.divider}`}
          >
            <span className="inline-flex items-center gap-1.5 text-xs opacity-75">
              <ShieldCheck className={`h-4 w-4 ${theme.checkColor}`} />
              Aceite auditável · conversão imediata em contrato digital
            </span>
            <button
              type="button"
              onClick={onPrimaryAction}
              className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-bold transition-all ${theme.ctaClass}`}
            >
              <FileSignature className="h-4 w-4" />
              {actionLabel ?? 'Aceitar proposta e assinar contrato'}
            </button>
          </div>
        )}

        {/* Discreet viral footer for free/guest proposals (hidden on paid white-label) */}
        {proposal.showWatermark && (
          <div className={`border-t pt-4 text-center text-[11px] opacity-60 print:hidden ${theme.divider}`}>
            Criado com{' '}
            <a
              href="/propostas"
              className="font-semibold underline underline-offset-4 hover:opacity-100"
            >
              CLauthor Propostas &amp; Contratos
            </a>{' '}
            · Crie propostas com IA e assinatura digital em 1 clique
          </div>
        )}
      </div>
    </article>
  );
}
