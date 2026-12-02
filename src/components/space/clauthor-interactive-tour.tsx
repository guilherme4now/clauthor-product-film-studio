import { useCallback, useEffect, useId, useLayoutEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  INTERACTIVE_TOUR_STEPS,
  TOUR_TITLE,
  computeTourCardPosition,
  type SpotlightRect,
  type TourTargetView,
} from '@/lib/space/tour-steps';

export function ClauthorInteractiveTour({
  active,
  onClose,
  onNavigateView,
  onTrySamplePrompt,
}: {
  active: boolean;
  onClose: (completed: boolean, dontShowAgain?: boolean) => void;
  onNavigateView: (view: TourTargetView) => void;
  onTrySamplePrompt?: (prompt: string) => void;
}) {
  const maskId = useId();
  const [stepIndex, setStepIndex] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });

  const step = INTERACTIVE_TOUR_STEPS[stepIndex] ?? INTERACTIVE_TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === INTERACTIVE_TOUR_STEPS.length - 1;

  useEffect(() => {
    if (!active) {
      setStepIndex(0);
      return;
    }
    onNavigateView(step.targetView);
  }, [active, step.targetView, onNavigateView]);

  const measureTarget = useCallback(() => {
    if (typeof window === 'undefined' || !active) return;
    setViewport({ width: window.innerWidth, height: window.innerHeight });

    const el = document.querySelector<HTMLElement>(step.selector);
    if (!el) {
      setRect(null);
      return;
    }

    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) {
      setRect(null);
      return;
    }

    const pad = 8;
    const clampedTop = Math.max(8, r.top - pad);
    const clampedLeft = Math.max(8, r.left - pad);
    const clampedBottom = Math.min(window.innerHeight - 8, r.bottom + pad);
    const clampedRight = Math.min(window.innerWidth - 8, r.right + pad);

    setRect({
      top: clampedTop,
      left: clampedLeft,
      width: Math.max(36, clampedRight - clampedLeft),
      height: Math.max(36, clampedBottom - clampedTop),
    });
  }, [active, step.selector]);

  useLayoutEffect(() => {
    if (!active) return;
    measureTarget();
    const t1 = window.setTimeout(measureTarget, 100);
    const t2 = window.setTimeout(measureTarget, 320);
    window.addEventListener('resize', measureTarget, { passive: true });
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [active, stepIndex, measureTarget]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose(false, dontShowAgain);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (isLast) onClose(true, dontShowAgain);
        else setStepIndex((i) => Math.min(INTERACTIVE_TOUR_STEPS.length - 1, i + 1));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, isLast, onClose, dontShowAgain]);

  if (!active) return null;

  const cardWidth = Math.min(396, viewport.width - 32);
  const cardHeight = 296;
  const pos = computeTourCardPosition(rect, viewport, { width: cardWidth, height: cardHeight }, step.placement);
  const progressPct = Math.round(((stepIndex + 1) / INTERACTIVE_TOUR_STEPS.length) * 100);

  return (
    <div className="ctour-layer" role="dialog" aria-modal="false" aria-label={`${TOUR_TITLE}: ${step.title}`}>
      {/* Non-blocking dim backdrop: clicking anywhere outside cleanly closes the tour */}
      <svg className="ctour-backdrop" width="100%" height="100%" aria-hidden="true">
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {rect && (
              <rect
                className="ctour-cutout"
                x={rect.left}
                y={rect.top}
                width={rect.width}
                height={rect.height}
                rx={14}
                ry={14}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(5, 6, 10, 0.62)"
          mask={`url(#${maskId})`}
          onClick={() => onClose(false, dontShowAgain)}
        />
      </svg>

      {rect && (
        <div
          className="ctour-beacon"
          aria-hidden="true"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
        >
          <span className="ctour-beacon-dot" />
        </div>
      )}

      <article
        className="ctour-hud"
        style={{
          top: pos.top,
          left: pos.left,
          width: cardWidth,
        }}
      >
        <div className="ctour-progress-rail" aria-hidden="true">
          <i style={{ width: `${progressPct}%` }} />
        </div>

        <div className="ctour-hud-head">
          <div className="ctour-hud-meta">
            <span className="ctour-hud-badge">
              <Sparkles size={11} /> {TOUR_TITLE}
            </span>
            <span className="ctour-hud-agent">{step.badge}</span>
          </div>
          <button
            type="button"
            className="ctour-hud-close"
            onClick={() => onClose(false, dontShowAgain)}
            aria-label="Fechar tour"
            title="Fechar tour"
          >
            <X size={14} />
          </button>
        </div>

        <h3 className="ctour-hud-title">{step.title}</h3>
        <p className="ctour-hud-desc">{step.description}</p>

        <div className="ctour-hud-tip">
          <strong>Dica:</strong> {step.proTip}
        </div>

        {step.tryActionLabel && step.samplePrompt && onTrySamplePrompt && (
          <button
            type="button"
            className="ctour-try-btn"
            onClick={() => {
              onTrySamplePrompt(step.samplePrompt!);
              onClose(true, dontShowAgain);
            }}
          >
            <Wand2 size={13} /> {step.tryActionLabel}
          </button>
        )}

        <label className="ctour-dont-show">
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => setDontShowAgain(e.target.checked)}
          />
          <span>Não mostrar novamente</span>
        </label>

        <div className="ctour-hud-footer">
          <div className="ctour-dots" role="tablist" aria-label="Progresso do tour">
            {INTERACTIVE_TOUR_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Etapa ${idx + 1}: ${s.title}`}
                aria-selected={idx === stepIndex}
                className={`ctour-dot ${idx === stepIndex ? 'is-active' : idx < stepIndex ? 'is-done' : ''}`}
                onClick={() => setStepIndex(idx)}
              />
            ))}
          </div>

          <div className="ctour-nav-btns">
            <button
              type="button"
              className="ctour-btn-skip"
              onClick={() => onClose(false, dontShowAgain)}
            >
              Pular tour
            </button>
            {!isFirst && (
              <button
                type="button"
                className="ctour-btn-ghost"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              >
                <ArrowLeft size={13} /> Voltar
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                className="ctour-btn-primary"
                onClick={() => onClose(true, dontShowAgain)}
              >
                <Check size={13} /> Concluir
              </button>
            ) : (
              <button
                type="button"
                className="ctour-btn-primary"
                onClick={() => setStepIndex((i) => Math.min(INTERACTIVE_TOUR_STEPS.length - 1, i + 1))}
              >
                Próximo <ArrowRight size={13} />
              </button>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
