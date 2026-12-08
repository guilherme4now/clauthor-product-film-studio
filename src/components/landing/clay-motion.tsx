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
 * Fixed 2px top scroll progress bar (Clay.com-style subtle reading indicator).
 */
export function ClayScrollProgress() {
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  if (prefersReducedMotion) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2.5px] origin-left bg-[#E5484D]"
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
 * Tactile Clay-style scroll reveal block.
 */
export function ClayReveal({
  children,
  className,
  delay = 0,
  y = 26,
  scale = 0.985,
}: ClayRevealProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y, scale }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.65, delay, ease: CLAY_EASE }}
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
 * Scroll-linked parallax depth frame for the Hero centerpiece (diorama/media).
 * Gently scales and floats with scroll progress without causing layout shift.
 */
export function ClayParallaxFrame({ children, className }: ClayParallaxFrameProps) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });

  const y = useTransform(scrollYProgress, [0, 0.5, 1], [24, 0, -28]);
  const scale = useTransform(scrollYProgress, [0, 0.45, 1], [0.97, 1, 0.975]);

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref} className="will-change-transform">
      <motion.div style={{ y, scale }} className={className}>
        {children}
      </motion.div>
    </div>
  );
}
