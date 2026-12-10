import { useRef, type ReactNode } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';

export const CLAY_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/**
 * Subtle hairline top scroll progress indicator (Apple/Linear style).
 */
export function ClayScrollProgress() {
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 34,
    restDelta: 0.001,
  });

  if (prefersReducedMotion) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[1.5px] origin-left bg-[#111111]/75"
    />
  );
}

interface ClayRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  scale?: number;
}

/**
 * Calm, refined Apple/Notion scroll reveal — short vertical travel, zero bouncy zoom.
 */
export function ClayReveal({
  children,
  className,
  delay = 0,
  y = 14,
  scale = 1,
}: ClayRevealProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y, scale }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.52, delay, ease: CLAY_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface ClayParallaxFrameProps {
  children: ReactNode;
  className?: string;
}

/**
 * Weightless, restrained scroll-linked elevation frame (Apple product showcase feel).
 */
export function ClayParallaxFrame({ children, className }: ClayParallaxFrameProps) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });

  const smooth = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 32,
    mass: 0.45,
  });

  const rotateX = useTransform(smooth, [0, 0.45, 1], [3, 0, -1.5]);
  const y = useTransform(smooth, [0, 0.5, 1], [16, 0, -16]);
  const scale = useTransform(smooth, [0, 0.45, 1], [0.985, 1, 0.99]);

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref} style={{ perspective: 1400 }} className="will-change-transform">
      <motion.div style={{ rotateX, y, scale, transformStyle: 'preserve-3d' }} className={className}>
        {children}
      </motion.div>
    </div>
  );
}

interface ClayScrollTrackProps {
  children: ReactNode;
  direction?: 'left' | 'right';
  distance?: number;
  className?: string;
}

/**
 * Horizontal scroll-scrubbed ribbon: moves smoothly left or right in direct sync
 * with vertical scroll progress.
 */
export function ClayScrollTrack({
  children,
  direction = 'left',
  distance = 160,
  className,
}: ClayScrollTrackProps) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });

  const smooth = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 28,
    mass: 0.4,
  });

  const x = useTransform(
    smooth,
    [0, 1],
    direction === 'left' ? [distance * 0.4, -distance] : [-distance, distance * 0.4],
  );

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref} className="overflow-hidden">
      <motion.div style={{ x }} className={`will-change-transform ${className ?? ''}`}>
        {children}
      </motion.div>
    </div>
  );
}
