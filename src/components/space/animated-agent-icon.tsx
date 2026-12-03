import type { CSSProperties } from 'react';

export type AnimatedAgentKind =
  | 'director'
  | 'creative'
  | 'marketing'
  | 'finance'
  | 'tech'
  | 'data'
  | 'copy'
  | 'plan'
  | 'context'
  | 'reply'
  | 'review';

/**
 * Minimalist 2040 living orbital emblem for Clauthor chat messages.
 * Replaces static lightning/box icons with a calm, breathing optical ring.
 */
export function ClauthorLivingOrb({
  thinking = false,
  size = 24,
}: {
  thinking?: boolean;
  size?: number;
}) {
  return (
    <span
      className={`cl-living-orb${thinking ? ' is-thinking' : ''}`}
      style={{ width: size, height: size } as CSSProperties}
      aria-hidden="true"
    >
      <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
        {/* Outer precision orbit */}
        <circle
          cx="14"
          cy="14"
          r="11.5"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1.15"
        />
        {/* Rotating orbital arc + micro satellite */}
        <g className="cl-orb-orbit">
          <path
            d="M14 2.5A11.5 11.5 0 0 1 25.5 14"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeOpacity={thinking ? '0.95' : '0.68'}
          />
          <circle cx="25.5" cy="14" r="1.45" fill="currentColor" />
        </g>
        {/* Living inner core */}
        <circle
          className="cl-orb-core"
          cx="14"
          cy="14"
          r={thinking ? '3.3' : '2.7'}
          fill={thinking ? 'var(--signal)' : 'currentColor'}
        />
      </svg>
    </span>
  );
}

/**
 * Minimalist, subtly animated architectural glyph for each agent role in the roster.
 */
export function AnimatedAgentGlyph({
  kind,
  active = false,
  size = 16,
}: {
  kind: AnimatedAgentKind;
  active?: boolean;
  size?: number;
}) {
  const cls = `cl-agent-glyph is-${kind}${active ? ' is-active' : ''}`;
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.35,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: cls,
    'aria-hidden': true as const,
  };

  switch (kind) {
    case 'director':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.2" strokeOpacity="0.3" />
          <g className="cl-g-spin-slow">
            <path d="M12 3.8v3.2M12 17v3.2M3.8 12H7M17 12h3.2" />
          </g>
          <circle className="cl-g-breathe" cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'creative':
      return (
        <svg {...common}>
          <path d="M4.5 8.5V6a1.5 1.5 0 0 1 1.5-1.5h2.5M15.5 4.5H18A1.5 1.5 0 0 1 19.5 6v2.5M19.5 15.5V18a1.5 1.5 0 0 1-1.5 1.5h-2.5M8.5 19.5H6A1.5 1.5 0 0 1 4.5 18v-2.5" />
          <circle className="cl-g-breathe" cx="12" cy="12" r="3" />
        </svg>
      );
    case 'marketing':
      return (
        <svg {...common}>
          <path className="cl-g-pulse-line" d="M4 16.5 9.5 11l3.2 3.2L19.5 7.5" />
          <path d="M15 7.5h4.5V12" />
        </svg>
      );
    case 'finance':
      return (
        <svg {...common}>
          <path className="cl-g-bar-1" d="M6 19v-5.5" />
          <path className="cl-g-bar-2" d="M10.5 19v-9.5" />
          <path className="cl-g-bar-3" d="M15 19v-7" />
          <path className="cl-g-bar-4" d="M19.5 19V6.5" />
        </svg>
      );
    case 'tech':
      return (
        <svg {...common}>
          <rect x="7" y="7" width="10" height="10" rx="2.5" />
          <circle className="cl-g-breathe" cx="12" cy="12" r="1.8" fill="currentColor" stroke="none" />
          <path d="M12 3.5V7M12 17v3.5M3.5 12H7M17 12h3.5" strokeOpacity="0.6" />
        </svg>
      );
    case 'copy':
      return (
        <svg {...common}>
          <path d="M4.5 7.5h15" />
          <path d="M4.5 12h11" />
          <path d="M4.5 16.5h7" />
          <circle className="cl-g-blink" cx="17.5" cy="16.5" r="1.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'context':
      return (
        <svg {...common}>
          <path className="cl-g-float" d="M12 4.5 4 8.5l8 4 8-4-8-4Z" />
          <path d="M4 12.8 12 16.8l8-4" strokeOpacity="0.72" />
          <path d="M4 16.8 12 20.8l8-4" strokeOpacity="0.4" />
        </svg>
      );
    case 'reply':
      return (
        <svg {...common}>
          <path d="M5.5 6h13A1.5 1.5 0 0 1 20 7.5v8A1.5 1.5 0 0 1 18.5 17H10l-4.5 3v-3A1.5 1.5 0 0 1 4 15.5v-8A1.5 1.5 0 0 1 5.5 6Z" />
          <circle className="cl-g-blink" cx="9.5" cy="11.5" r="0.9" fill="currentColor" stroke="none" />
          <circle className="cl-g-blink-2" cx="12" cy="11.5" r="0.9" fill="currentColor" stroke="none" />
          <circle className="cl-g-blink-3" cx="14.5" cy="11.5" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'data':
    case 'review':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.2" strokeOpacity="0.32" />
          <path className="cl-g-spin-slow" d="M12 3.8A8.2 8.2 0 0 1 20.2 12" />
          <path d="m9.2 12.2 1.9 1.9 3.8-4" />
        </svg>
      );
    case 'plan':
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" strokeOpacity="0.28" />
          <g className="cl-g-spin-slow">
            <circle cx="12" cy="4" r="1.4" fill="currentColor" stroke="none" />
          </g>
          <circle className="cl-g-breathe" cx="12" cy="12" r="2.6" />
        </svg>
      );
  }
}
