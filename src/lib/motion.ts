import type { Transition } from "framer-motion";

/**
 * Shared motion language for Triad.
 * Tactile spring for physical controls, gentle spring for larger surfaces,
 * and one expressive ease-out curve for entrances and camera-like reveals.
 * Only transform, opacity and clip-path should be animated with these.
 */
export const SPRING_TACTILE = {
  type: "spring",
  stiffness: 420,
  damping: 28,
  mass: 0.8,
} as const satisfies Transition;

export const SPRING_GENTLE = {
  type: "spring",
  stiffness: 220,
  damping: 26,
  mass: 1,
} as const satisfies Transition;

export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Entrance timeline (seconds) shared by the menu, header and dock. */
export const ENTRANCE = {
  canvas: 0,
  title: 0.12,
  dock: 0.22,
  dockStagger: 0.05,
  header: 0.32,
} as const;

export const OPACITY_FADE: Transition = { duration: 0.15, ease: "easeOut" };

/** Standard opacity-only fallback used whenever prefers-reduced-motion is set. */
export function fadeOnly(delay = 0): { initial: { opacity: number }; animate: { opacity: number }; transition: Transition } {
  return {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    transition: { ...OPACITY_FADE, delay },
  };
}

/** Springy hover/tap presets for tactile controls. */
export const HOVER_LIFT = { y: -2, scale: 1.015 } as const;
export const TAP_PRESS = { y: 2, scale: 0.97 } as const;

/** Popover / modal panel rise. */
export function panelReveal(reduced: boolean | null): {
  initial: { opacity: number; scale?: number; y?: number };
  animate: { opacity: number; scale?: number; y?: number };
  exit: { opacity: number; scale?: number; y?: number };
  transition: Transition;
} {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0.15, ease: "easeOut" },
    };
  }
  return {
    initial: { opacity: 0, scale: 0.96, y: 10 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.98, y: 4 },
    transition: { duration: 0.16, ease: EASE_OUT_EXPO },
  };
}
