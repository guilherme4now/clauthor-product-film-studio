import { moduleVisible, type ModuleVisibility } from '@/lib/space/module-visibility';
import { useCallback, useEffect, useId, useLayoutEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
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
  moduleVisibility,
  onClose,
  onNavigateView,
  onTrySamplePrompt,
}: {
  active: boolean;
  moduleVisibility?: ModuleVisibility;
  onClose: (completed: boolean, dontShowAgain?: boolean) => void;
  onNavigateView: (view: TourTargetView) => void;
  onTrySamplePrompt?: (prompt: string) => void;
}) {
  const maskId = useId();
  const [stepIndex, setStepIndex] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });

  const steps = INTERACTIVE_TOUR_STEPS.filter((item) => !moduleVisibility || (moduleVisible(moduleVisibility, item.targetView) && (!(item.id === 'ad-team' || item.id === 'try-ad-video') || moduleVisibility['ad-video'])));
  const totalSteps = steps.length;
  const step = steps[Math.min(stepIndex, totalSteps - 1)] ?? steps[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= totalSteps - 1;

  useEffect(() => {
    if (!active) {
      setStepIndex(0);
      return;
    }
    onNavigateView(step.targetView);
  }, [active, step.targetView, onNavigateView]);

  const measureTarget = useCallback((shouldScroll = false) => {
    if (typeof window === 'undefined' || !active) return;
    setViewport({ width: window.innerWidth, height: window.innerHeight });

    const el = document.querySelector<HTMLElement>(step.selector);
    if (!el) {
      setRect(null);
      return;
    }

    if (shouldScroll) {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      } catch {
        /* ignore */
      }
    }

    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) {
      setRect(null);
      return;
    }

    const pad = 10;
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
    measureTarget(true);
    const t1 = window.setTimeout(() => measureTarget(false), 120);
    const t2 = window.setTimeout(() => measureTarget(false), 360);
    const onViewportChange = () => measureTarget(false);
    window.addEventListener('resize', onViewportChange, { passive: true });
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [active, stepIndex, measureTarget]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose(false, dontShowAgain);
      } else if (event.key === 'ArrowRight' || (event.key === 'Enter' && !event.shiftKey)) {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (event.key === 'Enter' && (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA')) return;
        event.preventDefault();
        if (isLast) onClose(true, dontShowAgain);
        else setStepIndex((i) => Math.min(totalSteps - 1, i + 1));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, isLast, totalSteps, onClose, dontShowAgain]);

  if (!active) return null;

  const cardWidth = Math.min(368, viewport.width - 32);
  const cardHeight = 274;
  const pos = computeTourCardPosition(rect, viewport, { width: cardWidth, height: cardHeight }, step.placement);

  return (
    <div className="ctour-layer" role="dialog" aria-modal="false" aria-label={`${TOUR_TITLE}: ${step.title}`}>
      {/* Apple Cinema Dim Backdrop with smooth optical cutout */}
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
                rx={16}
                ry={16}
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
          fill="rgba(4, 5, 8, 0.56)"
          mask={`url(#${maskId})`}
          onClick={() => onClose(false, dontShowAgain)}
        />
      </svg>

      {/* Optical Apple Luminous Rim around the active target */}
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
        />
      )}

      {/* Apple Frosted Glass Keynote Card */}
      <article
        className="ctour-hud"
        style={{
          top: pos.top,
          left: pos.left,
          width: cardWidth,
        }}
      >
        {/* 7-Segment Apple Stories Progress Bar */}
        <div className="ctour-segments" role="tablist" aria-label="Progresso do tour">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-label={`Etapa ${idx + 1}: ${s.title}`}
              aria-selected={idx === stepIndex}
              className={`ctour-segment ${idx === stepIndex ? 'is-active' : idx < stepIndex ? 'is-done' : ''}`}
              onClick={() => setStepIndex(idx)}
            />
          ))}
        </div>

        <div className="ctour-hud-head">
          <div className="ctour-hud-meta">
            <span className="ctour-hud-step">
              {String(stepIndex + 1).padStart(2, '0')} / {String(totalSteps).padStart(2, '0')}
            </span>
            <span className="ctour-hud-sep" aria-hidden="true">·</span>
            <span className="ctour-hud-agent">{step.agent}</span>
          </div>
          <button
            type="button"
            className="ctour-hud-close"
            onClick={() => onClose(false, dontShowAgain)}
            aria-label="Fechar tour"
            title="Fechar (Esc)"
          >
            <X size={13} strokeWidth={1.8} />
          </button>
        </div>

        <div key={step.id} className="ctour-step-body">
          <h3 className="ctour-hud-title">{step.title}</h3>
          <p className="ctour-hud-desc">{step.description}</p>

          <p className="ctour-hud-tip">
            <span>Dica</span>
            {step.proTip}
          </p>

          {step.tryActionLabel && step.samplePrompt && onTrySamplePrompt && (
            <button
              type="button"
              className="ctour-try-btn"
              onClick={() => {
                onTrySamplePrompt(step.samplePrompt!);
                onClose(true, dontShowAgain);
              }}
            >
              <span>{step.tryActionLabel}</span>
              <ChevronRight size={14} strokeWidth={2} />
            </button>
          )}
        </div>

        <div className="ctour-hud-footer">
          <div className="ctour-footer-left">
            <label className="ctour-dont-show">
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
              />
              <span>Não exibir</span>
            </label>
            <span className="ctour-kbd-hint" aria-hidden="true">
              <kbd>←</kbd>
              <kbd>→</kbd>
            </span>
          </div>

          <div className="ctour-nav-btns">
            {!isLast && (
              <button
                type="button"
                className="ctour-btn-skip"
                onClick={() => onClose(false, dontShowAgain)}
              >
                Pular
              </button>
            )}
            {!isFirst && (
              <button
                type="button"
                className="ctour-btn-ghost"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                aria-label="Etapa anterior"
              >
                <ArrowLeft size={13} strokeWidth={1.8} />
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                className="ctour-btn-primary"
                onClick={() => onClose(true, dontShowAgain)}
              >
                <Check size={13} strokeWidth={2.2} /> Concluir
              </button>
            ) : (
              <button
                type="button"
                className="ctour-btn-primary"
                onClick={() => setStepIndex((i) => Math.min(totalSteps - 1, i + 1))}
              >
                Continuar <ArrowRight size={13} strokeWidth={2} />
              </button>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
