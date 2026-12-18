import { Check } from 'lucide-react';

export type GuidedJourneyStepId =
  | 'album'
  | 'images'
  | 'photo'
  | 'login'
  | 'payment'
  | 'generation';

export const GUIDED_JOURNEY_STEPS: Array<{
  id: GuidedJourneyStepId;
  label: string;
  shortLabel: string;
}> = [
  { id: 'album', label: 'Álbum', shortLabel: 'Álbum' },
  { id: 'images', label: 'Imagens', shortLabel: 'Imagens' },
  { id: 'photo', label: 'Sua foto', shortLabel: 'Foto' },
  { id: 'login', label: 'Login', shortLabel: 'Login' },
  { id: 'payment', label: 'Pagamento', shortLabel: 'Pix' },
  { id: 'generation', label: 'Geração', shortLabel: 'Pronto' },
];

export interface GuidedStepperProps {
  currentStep: GuidedJourneyStepId;
  completedSteps?: GuidedJourneyStepId[];
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export function GuidedStepper({
  currentStep,
  completedSteps = [],
  variant = 'light',
  compact = false,
}: GuidedStepperProps) {
  const currentIdx = GUIDED_JOURNEY_STEPS.findIndex((s) => s.id === currentStep);
  const completedSet = new Set(completedSteps);
  const isDark = variant === 'dark';

  return (
    <nav
      aria-label="Progresso da criação do álbum"
      className={`w-full overflow-x-auto ${compact ? 'py-1' : 'py-2'}`}
    >
      <ol className="flex min-w-max items-center justify-between gap-1.5 sm:gap-2">
        {GUIDED_JOURNEY_STEPS.map((step, idx) => {
          const isCurrent = step.id === currentStep;
          const isDone = completedSet.has(step.id) || idx < currentIdx;

          return (
            <li key={step.id} className="flex items-center gap-1.5 sm:gap-2">
              <div
                aria-current={isCurrent ? 'step' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all sm:px-3 sm:py-1.5 sm:text-xs ${
                  isCurrent
                    ? 'border-[#E5484D] bg-[#E5484D] text-white shadow-sm'
                    : isDone
                      ? isDark
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : isDark
                        ? 'border-white/10 bg-white/[0.04] text-zinc-400'
                        : 'border-[#E7E5DF] bg-white text-[#71717A]'
                }`}
              >
                <span
                  className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    isCurrent
                      ? 'bg-white/20 text-white'
                      : isDone
                        ? isDark
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : 'bg-emerald-600 text-white'
                        : isDark
                          ? 'bg-white/10 text-zinc-300'
                          : 'bg-[#F4F3EE] text-[#71717A]'
                  }`}
                >
                  {isDone && !isCurrent ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : idx + 1}
                </span>
                <span className="hidden sm:inline">{step.label}</span>
                <span className="sm:hidden">{step.shortLabel}</span>
              </div>
              {idx < GUIDED_JOURNEY_STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`text-[10px] font-semibold ${
                    isDone
                      ? 'text-emerald-500'
                      : isDark
                        ? 'text-zinc-600'
                        : 'text-[#C4C1B8]'
                  }`}
                >
                  →
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * Friendly confirmation copy for Etapa 1 based on the chosen album/category.
 */
export function getAlbumConfirmationMessage(subjectType: string, label?: string): {
  headline: string;
  guidance: string;
} {
  const normalized = subjectType.toLowerCase();
  let albumPhrase = label ? `o álbum ${label.toLowerCase()}` : 'este álbum';
  if (normalized === 'homem') albumPhrase = 'o álbum masculino';
  else if (normalized === 'mulher') albumPhrase = 'o álbum feminino';
  else if (normalized === 'bebe') albumPhrase = 'o álbum de bebê';
  else if (normalized === 'pet') albumPhrase = 'o álbum pet';
  else if (normalized === 'produto') albumPhrase = 'o álbum de produto';
  else if (normalized === 'familia') albumPhrase = 'o álbum de família';

  return {
    headline: `Perfeito! Você escolheu ${albumPhrase}. Agora vamos escolher as fotos que você mais gostou.`,
    guidance:
      'Desça a página, explore as opções e selecione as imagens que deseja gerar. Vou te acompanhar em cada etapa!',
  };
}

export const GUIDED_ALBUM_SELECT_EVENT = 'clauthor:guided-album-selected';

export interface GuidedAlbumSelectionDetail {
  albumId: string;
  subjectType: string;
  label: string;
}

export function emitGuidedAlbumSelection(detail: GuidedAlbumSelectionDetail): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent<GuidedAlbumSelectionDetail>(GUIDED_ALBUM_SELECT_EVENT, { detail }));
  } catch {
    // ignore event dispatch errors
  }
}

/** Gallery requests the same album selection used by the main upload form. */
export const GUIDED_ALBUM_REQUEST_EVENT = 'clauthor:guided-album-request';
export function requestGuidedAlbum(albumId: string): boolean {
  if (typeof window === 'undefined') return false;
  const detail = { albumId, accepted: false };
  window.dispatchEvent(new CustomEvent(GUIDED_ALBUM_REQUEST_EVENT, { detail }));
  return detail.accepted;
}
