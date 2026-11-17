
import { Zap } from 'lucide-react';
import type { CSSProperties } from 'react';

type AgentGlyphProps = {
  color: string;
  active?: boolean;
  size?: 'sm' | 'md' | 'lg';
};

const GLYPH_PX: Record<NonNullable<AgentGlyphProps['size']>, number> = {
  sm: 13,
  md: 17,
  lg: 22,
};

export function AgentGlyph({ color, active = false, size = 'md' }: AgentGlyphProps) {
  return (
    <span
      className={`agent-glyph agent-glyph-${size} ${active ? 'is-active' : ''}`}
      style={{ '--glyph-color': color } as CSSProperties}
      aria-hidden="true"
    >
      <Zap size={GLYPH_PX[size]} strokeWidth={2.2} fill="currentColor" />
    </span>
  );
}
