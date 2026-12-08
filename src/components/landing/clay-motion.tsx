import { useRef, type ReactNode } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';

export const CLAY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Fixed top scroll progress indicator driven by spring physics.
 */
export function ClayScrollProgress() {
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 30,
    restDelta: 0.001,
  });

  if (prefersReducedMotion) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px] origin-left bg-gradient-to-r from-[#E5484D] via-[#F97316] to-[#111111]"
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
 * Tactile Clay-style scroll reveal with smooth spring-like deceleration.
 */
export function ClayReveal({
  children,
  className,
  delay = 0,
  y = 40,
  scale = 0.965,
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
      transition={{ duration: 0.72, delay, ease: CLAY_EASE }}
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
 * Continuous scroll-scrubbed 3D perspective tilt + scale frame (Clay / Apple hero motion).
 * Reacts continuously to every pixel scrolled with silky spring inertia.
 */
export function ClayParallaxFrame({ children, className }: ClayParallaxFrameProps) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });

  const smooth = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    mass: 0.5,
  });

  const rotateX = useTransform(smooth, [0, 0.45, 1], [10, 0, -5]);
  const y = useTransform(smooth, [0, 0.5, 1], [44, 0, -44]);
  const scale = useTransform(smooth, [0, 0.45, 1], [0.93, 1.015, 0.96]);

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref} style={{ perspective: 1200 }} className="will-change-transform">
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
