"use client";

import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { usePrefersReducedMotion } from "@/components/motion/usePrefersReducedMotion";

export interface Reveal3DProps {
  children: ReactNode;
  className?: string;
  /** Stagger delay in seconds (default: 0) */
  delay?: number;
  /** Animation duration in seconds (default: 0.52) */
  duration?: number;
  /** Initial vertical offset in px (default: 18) */
  y?: number;
  /** Initial subtle X-axis pitch in degrees (default: 5) */
  rotateX?: number;
  /** Semantic wrapper tag: "div" | "li" | "article" (default: "div") */
  as?: "div" | "li" | "article";
  /**
   * For above-the-fold hero elements: animates on mount without whileInView
   * and keeps initial opacity at 1 so LCP is never delayed.
   */
  aboveFold?: boolean;
}

const EASE_OUT_ARCHITECTURAL = [0.22, 1, 0.36, 1] as const;

export function Reveal3D({
  children,
  className = "",
  delay = 0,
  duration = 0.52,
  y = 18,
  rotateX = 5,
  as = "div",
  aboveFold = false,
}: Reveal3DProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const Component = as === "li" ? m.li : as === "article" ? m.article : m.div;

  if (aboveFold) {
    if (prefersReducedMotion) {
      return <Component className={className}>{children}</Component>;
    }

    return (
      <Component
        className={className}
        initial={{ y, rotateX, scale: 0.99, transformPerspective: 1000 }}
        animate={{ y: 0, rotateX: 0, scale: 1, transformPerspective: 1000 }}
        transition={{ duration, delay, ease: EASE_OUT_ARCHITECTURAL }}
      >
        {children}
      </Component>
    );
  }

  if (prefersReducedMotion) {
    return (
      <Component
        className={className}
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true, amount: "some" }}
        transition={{ duration: 0.25, delay }}
      >
        {children}
      </Component>
    );
  }

  return (
    <Component
      className={className}
      initial={{ opacity: 0, y, rotateX, transformPerspective: 1000 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0, transformPerspective: 1000 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration, delay, ease: EASE_OUT_ARCHITECTURAL }}
    >
      {children}
    </Component>
  );
}
