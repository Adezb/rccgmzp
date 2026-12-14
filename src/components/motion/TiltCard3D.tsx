"use client";

import {
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from "motion/react";
import * as m from "motion/react-m";
import {
  useCallback,
  useEffect,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { usePrefersReducedMotion } from "@/components/motion/usePrefersReducedMotion";

export interface TiltCard3DProps {
  children: ReactNode;
  className?: string;
  /** Max rotation in degrees on X/Y axes (default: 4; set 0 for pure lift without tilt) */
  maxTilt?: number;
  /** Vertical lift in px on desktop hover (default: -5; negative lifts upward) */
  liftY?: number;
  /** Subtle diagonal pointer-tracked sheen overlay (default: false) */
  glare?: boolean;
  /** CSS perspective distance in px (default: 1000) */
  perspective?: number;
  /** Enable tactile scale feedback on touch tap (default: true) */
  tapFeedback?: boolean;
  /** Border radius class for the optional glare clipping layer (default: "rounded-2xl") */
  glareRadiusClass?: string;
}

const TILT_SPRING = { stiffness: 260, damping: 24, mass: 0.6 };
const GLARE_SPRING = { stiffness: 240, damping: 28 };

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function TiltCard3D({
  children,
  className = "",
  maxTilt = 4,
  liftY = -5,
  glare = false,
  perspective = 1000,
  tapFeedback = true,
  glareRadiusClass = "rounded-2xl",
}: TiltCard3DProps) {
  const [canHover, setCanHover] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rawLift = useMotionValue(0);
  const rawGlareOpacity = useMotionValue(0);

  const springX = useSpring(rawX, TILT_SPRING);
  const springY = useSpring(rawY, TILT_SPRING);
  const y = useSpring(rawLift, TILT_SPRING);
  const glareOpacity = useSpring(rawGlareOpacity, GLARE_SPRING);

  const rotateX = useTransform(springY, [-0.5, 0.5], [maxTilt, -maxTilt]);
  const rotateY = useTransform(springX, [-0.5, 0.5], [-maxTilt, maxTilt]);

  const glareX = useTransform(springX, [-0.5, 0.5], [15, 85]);
  const glareY = useTransform(springY, [-0.5, 0.5], [15, 85]);
  const glareBg = useMotionTemplate`radial-gradient(circle 340px at ${glareX}% ${glareY}%, rgba(243, 228, 178, 0.9), rgba(255, 255, 255, 0.65) 38%, transparent 72%)`;

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const mediaQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setCanHover(mediaQuery.matches);
    sync();

    mediaQuery.addEventListener("change", sync);
    return () => mediaQuery.removeEventListener("change", sync);
  }, []);

  const enableDesktopMotion = canHover && !prefersReducedMotion;

  const resetValues = useCallback(() => {
    rawX.set(0);
    rawY.set(0);
    rawLift.set(0);
    rawGlareOpacity.set(0);
  }, [rawGlareOpacity, rawLift, rawX, rawY]);

  useEffect(() => {
    if (!enableDesktopMotion) {
      resetValues();
    }
  }, [enableDesktopMotion, resetValues]);

  const handlePointerEnter = (event: PointerEvent<HTMLDivElement>) => {
    if (!enableDesktopMotion || event.pointerType === "touch") return;
    rawLift.set(liftY);
    if (glare) {
      rawGlareOpacity.set(0.16);
    }
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!enableDesktopMotion || event.pointerType === "touch") return;
    if (maxTilt <= 0 && !glare) return;

    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = clamp((event.clientX - rect.left) / rect.width - 0.5, -0.5, 0.5);
    const py = clamp((event.clientY - rect.top) / rect.height - 0.5, -0.5, 0.5);
    rawX.set(px);
    rawY.set(py);
    rawLift.set(liftY);
    if (glare) {
      rawGlareOpacity.set(0.16);
    }
  };

  return (
    <m.div
      tabIndex={-1}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetValues}
      onPointerCancel={resetValues}
      whileTap={
        !canHover && !prefersReducedMotion && tapFeedback
          ? { scale: 0.985 }
          : undefined
      }
      transition={{ type: "spring", stiffness: 450, damping: 28 }}
      style={{
        transformPerspective: perspective,
        transformStyle: "preserve-3d",
        rotateX: enableDesktopMotion && maxTilt > 0 ? rotateX : 0,
        rotateY: enableDesktopMotion && maxTilt > 0 ? rotateY : 0,
        y: enableDesktopMotion ? y : 0,
      }}
      className={`relative transform-3d ${className}`.trim()}
    >
      {children}

      {glare && enableDesktopMotion ? (
        <m.div
          aria-hidden="true"
          style={{
            backgroundImage: glareBg,
            opacity: glareOpacity,
            transform: "translateZ(1px)",
          }}
          className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${glareRadiusClass}`}
        />
      ) : null}
    </m.div>
  );
}
