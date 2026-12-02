import type { SVGProps } from 'react';

export type StudioIconProps = SVGProps<SVGSVGElement> & {
  size?: number;
  strokeWidth?: number;
};

function baseProps(size = 16, strokeWidth = 1.4, props: SVGProps<SVGSVGElement>) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    ...props,
  };
}

/** Architectural viewfinder — framing & photography */
export function IconFrame({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8" />
      <path d="M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8" />
      <path d="M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16" />
      <path d="M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

/** Precision editorial grid — albums & contact sheets */
export function IconContactSheet({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </svg>
  );
}

/** Concentric identity ring — subject & brand preservation */
export function IconIdentityMark({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Precision upload tray */
export function IconUploadTray({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <path d="M12 15.5V4.5" />
      <path d="M7.5 9 12 4.5 16.5 9" />
      <path d="M4.5 15.5v2.5A1.5 1.5 0 0 0 6 19.5h12a1.5 1.5 0 0 0 1.5-1.5v-2.5" />
    </svg>
  );
}

/** Architectural 4-point star — creative refinement */
export function IconPrecisionStar({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <path d="M12 3.5 14 10l6.5 2-6.5 2-2 6.5-2-6.5L3.5 12 10 10l2-6.5Z" />
    </svg>
  );
}

/** Editorial director mark — leadership & direction */
export function IconDirectorMark({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <path d="M12 3.5v17" />
      <path d="M3.5 12h17" />
      <circle cx="12" cy="12" r="5.5" />
    </svg>
  );
}

/** Marketing & growth vector */
export function IconGrowthVector({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <path d="M4 17.5 10 11.5l3.5 3.5L20 8.5" />
      <path d="M15 8.5h5v5" />
    </svg>
  );
}

/** Finance & balance scale / bars */
export function IconBalanceBars({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <path d="M5 19.5V13" />
      <path d="M10 19.5V9.5" />
      <path d="M15 19.5V12" />
      <path d="M20 19.5V5.5" />
    </svg>
  );
}

/** Copywriting & script nib */
export function IconScriptLine({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <path d="M4.5 7h15" />
      <path d="M4.5 12h11" />
      <path d="M4.5 17h7.5" />
      <circle cx="18" cy="16.5" r="2" />
    </svg>
  );
}

/** Layered orchestration — team & workflow */
export function IconOrchestStack({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <path d="M12 4 3.5 8.5 12 13l8.5-4.5L12 4Z" />
      <path d="M3.5 12.75 12 17.25l8.5-4.5" />
      <path d="M3.5 16.5 12 21l8.5-4.5" />
    </svg>
  );
}

/** Technology / automation node */
export function IconSystemNode({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <rect x="6.5" y="6.5" width="11" height="11" rx="2.5" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21" />
    </svg>
  );
}

/** Quality & brand seal */
export function IconQualitySeal({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <path d="M12 3.5 19 6.5v5.2c0 4.2-2.9 7.5-7 8.8-4.1-1.3-7-4.6-7-8.8V6.5l7-3Z" />
      <path d="m9.2 12.1 1.9 1.9 3.8-4" />
    </svg>
  );
}

/** Conversation & approval bubble */
export function IconDialogue({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <path d="M5.5 6h13A1.5 1.5 0 0 1 20 7.5v8A1.5 1.5 0 0 1 18.5 17H10l-4.5 3v-3H5.5A1.5 1.5 0 0 1 4 15.5v-8A1.5 1.5 0 0 1 5.5 6Z" />
    </svg>
  );
}

/** Minimalist editorial pet mark */
export function IconPetMark({ size, strokeWidth, ...props }: StudioIconProps) {
  return (
    <svg {...baseProps(size, strokeWidth, props)}>
      <circle cx="7.5" cy="9.5" r="1.4" />
      <circle cx="12" cy="7.5" r="1.4" />
      <circle cx="16.5" cy="9.5" r="1.4" />
      <path d="M8.5 15.5c0-1.9 1.6-3.3 3.5-3.3s3.5 1.4 3.5 3.3c0 1.3-1 2.2-2.3 2.2-.7 0-1.2-.2-1.2-.2s-.5.2-1.2.2c-1.3 0-2.3-.9-2.3-2.2Z" />
    </svg>
  );
}
