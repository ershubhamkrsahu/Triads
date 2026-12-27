"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import { useAudio } from "@/providers/AudioProvider";
import { SPRING_TACTILE } from "@/lib/motion";

export type BurstTone = "sage" | "cobalt" | "coral" | "wood" | "gold";

interface ParticleSpec {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  rot: number;
  scale: number;
  color: string;
  shape: "plus" | "ring" | "diamond" | "dot";
}

interface TactileContextValue {
  triggerBurst: (x: number, y: number, tone?: BurstTone, count?: number) => void;
  fireHaptic: (ms?: number) => void;
}

const TONE_PALETTES: Record<BurstTone, string[]> = {
  sage: ["#6b9e78", "#9fd3aa", "#e2a43b", "#fffdf7"],
  cobalt: ["#2874f0", "#6ba4ff", "#e2a43b", "#ffffff"],
  coral: ["#f05d74", "#ff96ab", "#e2a43b", "#fffdf7"],
  wood: ["#8a5d3f", "#d8b36a", "#f05d74", "#fff7ec"],
  gold: ["#e2a43b", "#ffd370", "#6b9e78", "#2874f0"],
};

const TACTILE_CLICK_SELECTOR = [
  "button",
  ".dock-tile",
  ".ai-chip",
  ".rules-btn",
  ".online-btn",
  ".lb-btn",
  ".lb-more-btn",
  ".theme-swatch",
  ".menu-utility-btn",
].join(", ");

const BURST_TRIGGER_SELECTOR = [
  ".dock-tile",
  ".ai-chip",
  ".claim-btn",
  ".rules-btn--primary",
  ".online-btn--primary",
  ".win-banner button",
  ".theme-swatch",
  ".atmosphere-reroll-btn",
  ".hud-circle-btn--reset",
  ".site-invite-btn",
  ".online-bar-btn--primary",
].join(", ");

const TactileContext = createContext<TactileContextValue>({
  triggerBurst: () => undefined,
  fireHaptic: () => undefined,
});

export function useTactile() {
  return useContext(TactileContext);
}

function inferTone(el: HTMLElement): BurstTone {
  if (el.closest(".dock-tile--cobalt, .win-banner--blue, .google-signin")) return "cobalt";
  if (el.closest(".dock-tile--clay, .win-banner--pink, .hud-circle-btn--reset")) return "coral";
  if (el.closest(".dock-tile--wood, .ai-chip--master, .win-banner")) return "wood";
  if (el.closest(".claim-btn, .ai-chip--gardener, .atmosphere-reroll-btn")) return "gold";
  return "sage";
}

function ParticleBurst({ spec }: { spec: ParticleSpec }) {
  return (
    <motion.span
      className="tactile-spark"
      style={{
        left: spec.x,
        top: spec.y,
        color: spec.color,
      }}
      initial={{ x: 0, y: 0, scale: 0.4, rotate: 0, opacity: 1 }}
      animate={{
        x: spec.dx,
        y: spec.dy,
        scale: [0.55, spec.scale * 1.15, 0.2],
        rotate: spec.rot,
        opacity: [1, 1, 0],
      }}
      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
      aria-hidden="true"
    >
      {spec.shape === "plus" ? (
        <svg viewBox="0 0 12 12" width="10" height="10">
          <path
            d="M6 1.5v9M1.5 6h9"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      ) : spec.shape === "ring" ? (
        <svg viewBox="0 0 12 12" width="10" height="10">
          <circle cx="6" cy="6" r="3.6" fill="none" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      ) : spec.shape === "diamond" ? (
        <svg viewBox="0 0 12 12" width="9" height="9">
          <path d="M6 1L10.5 6L6 11L1.5 6Z" fill="currentColor" />
        </svg>
      ) : (
        <span className="tactile-spark__dot" />
      )}
    </motion.span>
  );
}

export function TactileProvider({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [particles, setParticles] = useState<ParticleSpec[]>([]);
  const seqRef = useRef(0);
  const timersRef = useRef<Set<number>>(new Set());

  const fireHaptic = useCallback((ms = 8) => {
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore platforms that restrict vibration outside direct user activation.
    }
  }, []);

  const triggerBurst = useCallback(
    (x: number, y: number, tone: BurstTone = "sage", count = 7) => {
      if (reduced || typeof window === "undefined") return;
      const palette = TONE_PALETTES[tone];
      const shapes: ParticleSpec["shape"][] = ["plus", "ring", "diamond", "dot"];
      const batch: ParticleSpec[] = [];
      const baseAngle = Math.random() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const dist = 22 + Math.random() * 26;
        batch.push({
          id: ++seqRef.current,
          x,
          y,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist - 6,
          rot: (Math.random() - 0.5) * 160,
          scale: 0.78 + Math.random() * 0.52,
          color: palette[i % palette.length],
          shape: shapes[i % shapes.length],
        });
      }
      const ids = new Set(batch.map((p) => p.id));
      setParticles((prev) => [...prev.slice(-24), ...batch]);
      const timer = window.setTimeout(() => {
        timersRef.current.delete(timer);
        setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
      }, 520);
      timersRef.current.add(timer);
    },
    [reduced]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      const control = target?.closest<HTMLElement>(TACTILE_CLICK_SELECTOR);
      if (!control) return;
      if ((control as HTMLButtonElement).disabled || control.getAttribute("aria-disabled") === "true") {
        return;
      }

      const rect = control.getBoundingClientRect();
      const rx = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      const ry = ((event.clientY - rect.top) / Math.max(1, rect.height)) * 100;
      control.style.setProperty("--rx", `${rx.toFixed(1)}%`);
      control.style.setProperty("--ry", `${ry.toFixed(1)}%`);

      if (!reduced) {
        control.classList.remove("is-rippling");
        // Reading offsetWidth forces a synchronous reflow to restart CSS ripple cleanly.
        void control.offsetWidth;
        control.classList.add("is-rippling");
      }

      fireHaptic(8);
    };

    const onClick = (event: MouseEvent) => {
      if (reduced) return;
      const target = event.target as HTMLElement | null;
      const burstTarget = target?.closest<HTMLElement>(BURST_TRIGGER_SELECTOR);
      if (!burstTarget) return;
      if (
        (burstTarget as HTMLButtonElement).disabled ||
        burstTarget.getAttribute("aria-disabled") === "true"
      ) {
        return;
      }
      const rect = burstTarget.getBoundingClientRect();
      const cx = event.clientX > 0 ? event.clientX : rect.left + rect.width / 2;
      const cy = event.clientY > 0 ? event.clientY : rect.top + rect.height / 2;
      triggerBurst(cx, cy, inferTone(burstTarget), 8);
    };

    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    document.addEventListener("click", onClick, { capture: true, passive: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, [fireHaptic, reduced, triggerBurst]);

  const value = useMemo<TactileContextValue>(
    () => ({ triggerBurst, fireHaptic }),
    [triggerBurst, fireHaptic]
  );

  return (
    <TactileContext value={value}>
      {children}
      <div className="tactile-burst-layer" aria-hidden="true">
        {particles.map((spec) => (
          <ParticleBurst key={spec.id} spec={spec} />
        ))}
      </div>
    </TactileContext>
  );
}

/**
 * Cursor-tracked 3D tilt + magnetic surface pull + live spotlight highlight.
 * Zero per-frame React state updates (uses direct CSS variables + Framer MotionValues).
 */
export function MagneticTile({
  children,
  className = "",
  pull = 3.5,
  tilt = 5,
}: {
  children: ReactNode;
  className?: string;
  pull?: number;
  tilt?: number;
}) {
  const reduced = useReducedMotion();
  const { playChime } = useAudio();
  const ref = useRef<HTMLDivElement>(null);
  const fineRef = useRef(false);

  const mvX = useMotionValue(0);
  const mvY = useMotionValue(0);
  const mvRx = useMotionValue(0);
  const mvRy = useMotionValue(0);

  const springCfg = { stiffness: 320, damping: 24, mass: 0.55 };
  const x = useSpring(mvX, springCfg);
  const y = useSpring(mvY, springCfg);
  const rotateX = useSpring(mvRx, springCfg);
  const rotateY = useSpring(mvRy, springCfg);

  useEffect(() => {
    if (typeof window === "undefined") return;
    fineRef.current = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  }, []);

  const reset = useCallback(() => {
    mvX.set(0);
    mvY.set(0);
    mvRx.set(0);
    mvRy.set(0);
  }, [mvRx, mvRy, mvX, mvY]);

  const handlePointerEnter = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (reduced || event.pointerType === "touch") return;
      playChime("tick");
    },
    [playChime, reduced]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (reduced || !fineRef.current || event.pointerType === "touch") return;
      const node = ref.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const px = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
      const py = Math.max(0, Math.min(1, (event.clientY - rect.top) / Math.max(1, rect.height)));
      const nx = px * 2 - 1;
      const ny = py * 2 - 1;

      // Update specular spotlight directly on nested tile element without re-rendering React.
      const tileEl = node.querySelector<HTMLElement>(".dock-tile") ?? node;
      tileEl.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
      tileEl.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);

      mvX.set(nx * pull);
      mvY.set(ny * pull);
      mvRy.set(nx * tilt);
      mvRx.set(-ny * tilt);
    },
    [mvRx, mvRy, mvX, mvY, pull, reduced, tilt]
  );

  return (
    <motion.div
      ref={ref}
      className={className}
      style={
        reduced
          ? undefined
          : {
              x,
              y,
              rotateX,
              rotateY,
              transformPerspective: 680,
              transformStyle: "preserve-3d",
            }
      }
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={reset}
      onPointerCancel={reset}
    >
      {children}
    </motion.div>
  );
}

/**
 * Masked vertical rolling counter so Elo, win counts, and coins flip smoothly.
 */
export function RollingNumber({
  value,
  className = "",
}: {
  value: number | string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const display = String(value);

  if (reduced) {
    return <span className={`tnum ${className}`}>{display}</span>;
  }

  return (
    <span className={`rolling-num tnum ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={display}
          className="rolling-num__digit"
          initial={{ y: "62%", opacity: 0, filter: "blur(1.5px)" }}
          animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
          exit={{ y: "-62%", opacity: 0, filter: "blur(1.5px)" }}
          transition={SPRING_TACTILE}
        >
          {display}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
