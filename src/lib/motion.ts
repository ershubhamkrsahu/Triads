import type { Transition } from "framer-motion";

/**
 * Shared motion language for Triad.
 * Follows strict GPU-composited transform & opacity rules, strong ease-out
 * cubic-bezier(0.23, 1, 0.32, 1), spring tactility, and reduced-motion parity.
 */
export const SPRING_TACTILE = {
  type: "spring",
  stiffness: 420,
  damping: 28,
  mass: 0.8,
} as const satisfies Transition;

export const SPRING_GENTLE = {
  type: "spring",
  stiffness: 240,
  damping: 26,
  mass: 1,
} as const satisfies Transition;

export const EASE_OUT_EXPO: [number, number, number, number] = [0.23, 1, 0.32, 1];

/** Entrance timeline (seconds) shared by the menu, header and dock. */
export const ENTRANCE = {
  canvas: 0,
  title: 0.1,
  dock: 0.2,
  dockStagger: 0.045,
  header: 0.28,
} as const;

export const OPACITY_FADE: Transition = { duration: 0.16, ease: "easeOut" };

/** Standard opacity-only fallback used whenever prefers-reduced-motion is set. */
export function fadeOnly(delay = 0): {
  initial: { opacity: number };
  animate: { opacity: number };
  transition: Transition;
} {
  return {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    transition: { ...OPACITY_FADE, delay },
  };
}

/** Springy hover/tap presets for tactile controls. */
export const HOVER_LIFT = { y: -2, scale: 1.015 } as const;
export const TAP_PRESS = { y: 2, scale: 0.97 } as const;

/** Popover / modal panel rise (never starts at scale 0). */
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
    initial: { opacity: 0, scale: 0.95, y: 8 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.97, y: 4 },
    transition: { duration: 0.18, ease: EASE_OUT_EXPO },
  };
}
