import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

type TourStep = { selector: string; title: string; text: string; missing: string };

const STEPS: TourStep[] = [
  {
    selector: '[data-tour="album-options"]',
    title: 'Escolha o seu álbum',
    text: 'Comece aqui: toque no tipo de álbum que você quer criar (Mulher, Homem, Família, Pets…).',
    missing: '',
  },
  {
    selector: '#galeria',
    title: 'Escolha as imagens',
    text: 'Agora escolha as cenas que vão entrar no seu álbum. Toque nas fotos que você gostou.',
    missing: 'Primeiro escolha o tipo de álbum no passo 1 — as imagens aparecem logo depois.',
  },
  {
    selector: '#etapa-sua-foto',
    title: 'Envie a sua foto',
    text: 'Aqui você envia a sua foto (ou do seu produto). Ela fica salva, não precisa enviar de novo.',
    missing: 'Esta área aparece depois que você escolhe o álbum no passo 1.',
  },
  {
    selector: '[data-tour="generate"]',
    title: 'Gere o seu álbum',
    text: 'Por último, confira tudo e toque para gerar. Pronto, seu álbum é criado!',
    missing: 'Este botão aparece depois que você envia a sua foto no passo 3.',
  },
];

const SEEN_KEY = 'clauthor-studio-tour-seen';

/**
 * Interactive Guided Tour for the public `/estudio` page.
 *
 * - Never auto-opens to block clicks when a visitor arrives and wants to select an album immediately.
 * - Renders via `createPortal(..., document.body)` so mobile scroll layers never clip buttons.
 * - Closes cleanly on Escape, backdrop click, close button, or "Pular tour".
 * - Clamps card coordinates safely inside the viewport so action buttons are always reachable.
 */
export function StudioTour() {
  const [index, setIndex] = useState<number | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const step = index === null ? null : STEPS[index];

  const getTarget = useCallback(() => {
    if (!step) return null;
    // On phones, point at an actual scene card instead of the multi-screen gallery wrapper.
    if (index === 1 && window.innerWidth < 640) {
      return (
        document.querySelector('#galeria [role="button"][aria-pressed]') ??
        document.querySelector('#galeria h2') ??
        document.querySelector('#galeria')
      );
    }
    return document.querySelector(step.selector);
  }, [index, step]);

  const measure = useCallback(() => {
    if (!step) {
      setRect(null);
      return;
    }
    const el = getTarget();
    const bounds = el?.getBoundingClientRect();
    if (!bounds || bounds.width === 0 || bounds.height === 0) {
      setRect(null);
      return;
    }
    if (index === 1 && window.innerWidth < 640) {
      const top = Math.max(bounds.top, 64);
      const bottom = Math.min(bounds.bottom, window.innerHeight - 256);
      setRect(bottom > top ? new DOMRect(bounds.left, top, bounds.width, bottom - top) : null);
      return;
    }
    setRect(bounds);
  }, [step, index, getTarget]);

  const close = useCallback(() => {
    try {
      window.localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Ignore storage errors in private browsing modes
    }
    setIndex(null);
  }, []);

  useEffect(() => {
    if (!step) return;
    const el = getTarget();
    if (el && index === 1 && window.innerWidth < 640) {
      window.scrollTo({ top: Math.max(0, window.scrollY + el.getBoundingClientRect().top - 80), behavior: 'smooth' });
    } else if (el) {
      el.scrollIntoView({
        behavior: 'smooth',
        block: el.getBoundingClientRect().height > window.innerHeight * 0.55 ? 'start' : 'center',
      });
    }
    measure();
    const id = window.setInterval(measure, 200);
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') close();
    };
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [step, measure, index, getTarget, close]);

  if (index === null || !step) {
    return (
      <button
        type="button"
        onClick={() => setIndex(0)}
        className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#121218]/92 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_12px_30px_-12px_rgba(0,0,0,0.75)] backdrop-blur-md transition hover:scale-[1.02] hover:border-white/30 sm:bottom-5 sm:px-4 sm:py-2.5 sm:text-sm"
      >
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#E5484D] text-[11px] font-bold text-white">
          ?
        </span>
        Tour guiado
      </button>
    );
  }

  if (typeof document === 'undefined') return null;

  const pad = 8;
  const vh = window.innerHeight || 800;
  const vw = window.innerWidth || 1280;
  const visible = Boolean(rect && rect.bottom > 0 && rect.top < vh);
  const cardW = Math.min(350, vw - 24);
  const estimatedCardH = 248;
  const isCompact = vw < 640 || vh < 640;

  // Clamp highlight rect inside viewport so the spotlight never renders wildly off-screen
  const spotLeft = rect ? Math.max(6, rect.left - pad) : 0;
  const spotTop = rect ? Math.max(6, rect.top - pad) : 0;
  const spotRight = rect ? Math.min(vw - 6, rect.right + pad) : 0;
  const spotBottom = rect ? Math.min(vh - (isCompact ? 240 : 12), rect.bottom + pad) : 0;
  const hasSpot = visible && spotRight > spotLeft && spotBottom > spotTop;

  const below = !hasSpot || spotTop < vh * 0.45;
  const anchorX = hasSpot
    ? Math.min(Math.max((spotLeft + spotRight) / 2, 12 + cardW / 2), vw - 12 - cardW / 2)
    : vw / 2;

  let cardTop: number | undefined;
  let cardBottom: number | undefined;
  if (isCompact || !hasSpot) {
    cardBottom = 16;
  } else if (below) {
    cardTop = Math.min(spotBottom + 18, Math.max(12, vh - estimatedCardH));
  } else {
    cardBottom = Math.min(vh - spotTop + 18, Math.max(12, vh - estimatedCardH));
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[120]"
      role="dialog"
      aria-modal="true"
      aria-label="Tour guiado do álbum"
      onClick={close}
    >
      {hasSpot ? (
        <div
          className="pointer-events-none fixed rounded-[22px] ring-4 ring-[#E5484D] transition-all duration-200"
          style={{
            left: spotLeft,
            top: spotTop,
            width: spotRight - spotLeft,
            height: spotBottom - spotTop,
            boxShadow: '0 0 0 9999px rgba(10,10,12,0.62)',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-[rgba(10,10,12,0.62)]" />
      )}
      <div
        className="fixed max-h-[calc(100dvh-24px)] overflow-y-auto rounded-2xl border border-white/12 bg-[#121218] p-5 text-white shadow-2xl"
        style={{ width: cardW, left: anchorX - cardW / 2, top: cardTop, bottom: cardBottom }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#E5484D]">
            Passo {index + 1} de {STEPS.length}
          </p>
          <button
            type="button"
            onClick={close}
            aria-label="Fechar tour guiado"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X size={15} />
          </button>
        </div>
        <h3 className="mt-1 text-lg font-bold text-white">{rect ? `👉 ${step.title}` : step.title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">{rect ? step.text : step.missing}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={close}
            className="text-xs font-semibold text-zinc-400 underline-offset-2 hover:text-white hover:underline"
          >
            Pular tour
          </button>
          <div className="flex gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={() => setIndex(index - 1)}
                className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10"
              >
                Voltar
              </button>
            )}
            <button
              type="button"
              onClick={() => (index + 1 < STEPS.length ? setIndex(index + 1) : close())}
              className="rounded-full bg-white px-4 py-2 text-xs font-bold text-[#09090B] hover:bg-zinc-200"
            >
              {index + 1 < STEPS.length ? 'Próximo →' : 'Entendi!'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
