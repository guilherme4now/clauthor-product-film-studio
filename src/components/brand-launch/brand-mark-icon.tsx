/**
 * Custom architectural geometric Brand Mark emblem for Criar Marca (Brand Launch).
 * Clean monochrome/accent vector mark — replaces generic AI sparkles.
 */
export function BrandMarkIcon({ size = 20, className, strokeWidth = 1.65 }: { size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Architectural layered prism emblem */}
      <path
        d="M12 2.75L20.25 7.5V16.5L12 21.25L3.75 16.5V7.5L12 2.75Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path
        d="M12 2.75V12M12 12L20.25 7.5M12 12L3.75 7.5M12 12V21.25"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.82}
        strokeOpacity="0.65"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    </svg>
  );
}
