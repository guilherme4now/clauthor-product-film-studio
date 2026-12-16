import { useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';
import { TRADEMARK_DISCLAIMER, type TrademarkRisk } from '@/lib/brand-launch/domain';

/**
 * Sanitizes internal trademark provider names ("Signa", "Infosimples") so end users
 * only see clean Clauthor / INPI Brasil labels (admin panel still shows exact APIs).
 */
export function formatInpiSourceForUser(rawSource?: string | null): string {
  const s = (rawSource ?? '').trim();
  if (!s) return 'INPI Brasil · Consulta Oficial';
  if (/infosimples/i.test(s)) {
    return /tempo real/i.test(s)
      ? 'INPI Brasil · Consulta em Tempo Real'
      : 'INPI Brasil · Consulta Oficial';
  }
  if (/signa/i.test(s)) {
    return /6,7M|6\.7M/i.test(s)
      ? 'INPI Brasil · Base Oficial (6,7M marcas)'
      : 'INPI Brasil · Base Oficial';
  }
  return s.replace(/\s*\(via\s+[^)]+\)/gi, '').trim() || 'INPI Brasil · Consulta Oficial';
}

export function formatInpiBaseVersionForUser(rawVersion?: string | null): string {
  const v = (rawVersion ?? '').trim();
  if (!v) return 'Consulta preliminar INPI Brasil';
  if (/signa|infosimples|admin\s*→\s*apis/i.test(v)) {
    return 'Consulta automática INPI temporariamente indisponível';
  }
  return v;
}

export const INPI_RISK_EXPLANATIONS: Record<
  TrademarkRisk | 'unloaded',
  { label: string; shortTip: string; explanation: string; dotClass: string }
> = {
  low: {
    label: 'Baixo risco preliminar',
    shortTip: 'Nenhuma marca idêntica ou muito parecida foi encontrada na classe do seu segmento.',
    explanation:
      'Nenhuma marca idêntica ou muito semelhante apareceu na classe do seu negócio nesta triagem inicial. É um ótimo sinal para seguir, mas confirme no portal oficial do INPI antes de protocolar.',
    dotClass: 'bg-emerald-400',
  },
  attention: {
    label: 'Atenção',
    shortTip: 'Existem marcas parecidas no INPI (escrita/som semelhante ou em classe relacionada).',
    explanation:
      'Foram encontradas marcas com escrita ou som parecido (na mesma área ou em classes relacionadas). Não impede automaticamente o uso, mas vale clicar no selo para conferir os processos encontrados.',
    dotClass: 'bg-amber-400',
  },
  high: {
    label: 'Alto risco preliminar',
    shortTip: 'Marcas muito semelhantes já existem na mesma área do seu negócio.',
    explanation:
      'Há marcas muito parecidas já registradas ou em análise na mesma classe de atividade. O risco de oposição ou indeferimento no INPI é elevado — avalie ajustes no nome ou escolha outra opção.',
    dotClass: 'bg-orange-400',
  },
  not_recommended: {
    label: 'Não recomendado',
    shortTip: 'Já existe marca idêntica ou quase idêntica ativa na mesma classe do INPI.',
    explanation:
      'Encontramos registro idêntico ou praticamente igual ativo na mesma classe do seu segmento no INPI. Recomendamos escolher outro nome para evitar problemas jurídicos e perda de investimento.',
    dotClass: 'bg-red-400',
  },
  unloaded: {
    label: 'Ainda não consultado',
    shortTip: 'Clique no selo INPI para rodar a consulta preliminar ao vivo para este nome.',
    explanation:
      'Este nome ainda não foi consultado ao vivo na base do INPI. Clique no selo INPI ao lado para verificar processos existentes e análise de conflitos agora.',
    dotClass: 'bg-white/50',
  },
};

/**
 * Unmistakable "?" help icon rendered right beside any INPI status badge.
 * Shows a quick native tooltip on hover and opens a clear body-portal legend modal on click
 * (works seamlessly on desktop and mobile touchscreens).
 */
export function InpiRiskHelpButton({
  risk,
  baseLoaded,
  brandName,
  onInspectName,
}: {
  risk: TrademarkRisk | null;
  baseLoaded: boolean;
  brandName?: string;
  onInspectName?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const activeKey: TrademarkRisk | 'unloaded' = baseLoaded && risk ? risk : 'unloaded';
  const current = INPI_RISK_EXPLANATIONS[activeKey];

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        title={`${current.label}: ${current.shortTip} (clique para entender todos os níveis)`}
        aria-label={`O que significa INPI: ${current.label}?`}
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/75 transition hover:bg-white/15 hover:text-white"
      >
        <HelpCircle size={11} strokeWidth={2.2} aria-hidden="true" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label="O que significam os status do INPI"
            onClick={() => setOpen(false)}
          >
            <div
              className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-[24px] bg-[#101016] text-white shadow-2xl ring-1 ring-white/15"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
                <div>
                  <p className="text-[11px] font-medium tracking-wide text-white/50">Entenda a consulta INPI</p>
                  <h3 className="mt-0.5 text-[15px] font-semibold text-white">
                    {brandName ? `Status de “${brandName}”` : 'O que significa cada nível?'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar explicação INPI"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-white/70 hover:bg-white/15 hover:text-white"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="space-y-3 p-5 text-xs">
                <div className="rounded-2xl bg-white/[0.05] p-3.5 ring-1 ring-white/15">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${current.dotClass}`} />
                    <strong className="text-[13px] text-white">Status atual: {current.label}</strong>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-white/80">{current.explanation}</p>
                </div>

                <div className="space-y-2">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-white/45">
                    Guia rápido dos níveis INPI
                  </p>
                  {(['low', 'attention', 'high', 'not_recommended'] as const).map((level) => {
                    const info = INPI_RISK_EXPLANATIONS[level];
                    const isCurrent = activeKey === level;
                    return (
                      <div
                        key={level}
                        className={`rounded-xl p-2.5 ring-1 ${
                          isCurrent
                            ? 'bg-white/[0.06] ring-white/20'
                            : 'bg-black/25 ring-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${info.dotClass}`} />
                          <strong className="text-[12px] text-white">{info.label}</strong>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-white/65">{info.explanation}</p>
                      </div>
                    );
                  })}
                </div>

                <p className="text-[10.5px] leading-relaxed text-white/45">{TRADEMARK_DISCLAIMER}</p>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-black/25 px-5 py-3">
                {onInspectName ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onInspectName();
                    }}
                    className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0C] hover:bg-white/90"
                  >
                    Ver processos encontrados
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-full bg-white/[0.08] px-3.5 py-1.5 text-xs font-medium text-white/85 hover:bg-white/15"
                >
                  Entendi
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
