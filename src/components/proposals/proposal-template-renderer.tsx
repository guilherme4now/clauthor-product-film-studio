import { CheckCircle2, Clock, FileSignature, ShieldCheck } from 'lucide-react';
import {
  CONTENT_PROPOSAL_PRESETS,
  type ProposalRecord,
  type ProposalVisualTemplateId,
} from '@/lib/proposals/proposal-contract-store';

const THEME_STYLES: Record<
  ProposalVisualTemplateId,
  {
    wrapper: string;
    headerBg: string;
    accentText: string;
    badgeBg: string;
    ctaClass: string;
    checkColor: string;
  }
> = {
  modern: {
    wrapper: 'border-white/10 bg-[#0B0B0F] text-[#F5F5F7]',
    headerBg: 'bg-gradient-to-br from-white/[0.04] via-transparent to-[#E5484D]/[0.07]',
    accentText: 'text-[#E5484D]',
    badgeBg: 'border-white/15 bg-white/[0.05] text-zinc-200',
    ctaClass: 'bg-[#F5F5F7] text-[#050507] hover:bg-white',
    checkColor: 'text-emerald-400',
  },
  executive: {
    wrapper: 'border-blue-400/20 bg-[#070D1A] text-slate-100',
    headerBg: 'bg-gradient-to-br from-[#1e3a8a]/50 via-[#0f172a] to-transparent',
    accentText: 'text-blue-400',
    badgeBg: 'border-blue-400/30 bg-blue-500/15 text-blue-200',
    ctaClass: 'bg-blue-500 text-white hover:bg-blue-400',
    checkColor: 'text-blue-400',
  },
  creative: {
    wrapper: 'border-fuchsia-400/20 bg-[#0D0814] text-zinc-100',
    headerBg: 'bg-gradient-to-br from-[#7c3aed]/35 via-[#06b6d4]/15 to-transparent',
    accentText: 'text-cyan-300',
    badgeBg: 'border-cyan-400/30 bg-cyan-500/15 text-cyan-200',
    ctaClass: 'bg-gradient-to-r from-[#7c3aed] to-[#06b6d4] text-white hover:opacity-95',
    checkColor: 'text-cyan-300',
  },
  tech: {
    wrapper: 'border-cyan-400/20 bg-[#050B14] text-slate-100',
    headerBg: 'bg-gradient-to-br from-[#0f172a] via-cyan-500/10 to-transparent',
    accentText: 'text-cyan-400',
    badgeBg: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-300',
    ctaClass: 'bg-cyan-400 text-[#050B14] hover:bg-cyan-300',
    checkColor: 'text-cyan-400',
  },
  luxury: {
    wrapper: 'border-[#d4af37]/30 bg-[#12100E] text-[#F5F2EB]',
    headerBg: 'bg-gradient-to-br from-[#d4af37]/18 via-[#1c1917] to-transparent',
    accentText: 'text-[#d4af37]',
    badgeBg: 'border-[#d4af37]/40 bg-[#d4af37]/10 text-[#f3dfb0]',
    ctaClass: 'bg-[#d4af37] text-[#12100E] hover:bg-[#e3c052]',
    checkColor: 'text-[#d4af37]',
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

  return (
    <article className={`overflow-hidden rounded-[24px] border shadow-2xl ${theme.wrapper}`}>
      {/* Header */}
      <div className={`border-b border-white/[0.08] p-6 sm:p-9 ${theme.headerBg}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10.5px] uppercase tracking-wider ${theme.badgeBg}`}
            >
              Proposta Comercial · v{proposal.version}
            </span>
            <h2 className="mt-4 font-[family-name:var(--font-sora)] text-2xl font-semibold leading-tight tracking-[-0.025em] sm:text-3xl">
              {proposal.title}
            </h2>
            <p className="mt-2 text-sm opacity-75">
              Preparada para <strong className="opacity-100">{proposal.clientName}</strong>
              {proposal.clientCompany ? ` · ${proposal.clientCompany}` : ''}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-black/30 px-5 py-4 text-left sm:text-right">
            <span className="block font-mono text-[10.5px] uppercase tracking-wider opacity-65">
              Investimento
            </span>
            <strong className="mt-1 block font-[family-name:var(--font-sora)] text-2xl font-semibold">
              {proposal.investmentLabel}
            </strong>
            <span className="mt-0.5 block text-xs opacity-75">{proposal.paymentTerms}</span>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="space-y-8 p-6 sm:p-9">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <div>
            <h3 className={`font-mono text-[11px] font-semibold uppercase tracking-widest ${theme.accentText}`}>
              01 · Escopo do trabalho
            </h3>
            <p className="mt-3 text-sm leading-relaxed opacity-85">{proposal.scopeSummary}</p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-xs opacity-80">
              <Clock className="h-3.5 w-3.5" />
              Prazo: {proposal.timeline} · Validade: {proposal.validityDays} dias
            </div>
          </div>

          <div>
            <h3 className={`font-mono text-[11px] font-semibold uppercase tracking-widest ${theme.accentText}`}>
              02 · Entregáveis incluídos
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              {proposal.deliverables.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${theme.checkColor}`} />
                  <span className="opacity-90">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Differentials (both presets) */}
        {preset.showDifferentials && proposal.differentials.length > 0 && (
          <div className="border-t border-white/[0.08] pt-6">
            <h3 className={`font-mono text-[11px] font-semibold uppercase tracking-widest ${theme.accentText}`}>
              03 · Diferenciais e governança
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {proposal.differentials.map((dif) => (
                <div
                  key={dif}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 text-xs leading-relaxed opacity-90"
                >
                  {dif}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Timeline (Corporativa Premium preset) */}
        {preset.showTimeline && (
          <div className="border-t border-white/[0.08] pt-6">
            <h3 className={`font-mono text-[11px] font-semibold uppercase tracking-widest ${theme.accentText}`}>
              04 · Cronograma sugerido
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { step: 'Etapa 1', label: 'Alinhamento & Contexto', detail: 'Confirmação de briefing e materiais' },
                { step: 'Etapa 2', label: 'Produção & Revisão', detail: 'Entregas parciais com aprovação humana' },
                { step: 'Etapa 3', label: 'Entrega Final', detail: `Conclusão prevista em ${proposal.timeline}` },
              ].map((t) => (
                <div key={t.step} className="rounded-xl border border-white/[0.08] bg-black/25 p-3.5">
                  <span className={`font-mono text-[10.5px] font-semibold ${theme.accentText}`}>{t.step}</span>
                  <strong className="mt-1 block text-xs">{t.label}</strong>
                  <span className="mt-0.5 block text-[11px] opacity-70">{t.detail}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FAQ (Corporativa Premium preset) */}
        {preset.showFaq && (
          <div className="border-t border-white/[0.08] pt-6">
            <h3 className={`font-mono text-[11px] font-semibold uppercase tracking-widest ${theme.accentText}`}>
              05 · Perguntas frequentes
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <strong className="block">Como funciona a aprovação?</strong>
                <p className="mt-1 opacity-75">
                  Nenhuma publicação ou ação externa acontece sem sua aprovação explícita registrada.
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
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
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-6">
            <span className="inline-flex items-center gap-1.5 text-xs opacity-75">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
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
      </div>
    </article>
  );
}
