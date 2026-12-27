"use client";

import { motion, useReducedMotion } from "framer-motion";

function CeramicBoardShell({
  accent,
  children,
}: {
  accent: string;
  children: React.ReactNode;
}) {
  const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  return (
    <svg
      className="rule-svg-board"
      viewBox="0 0 260 260"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`slab-${accent}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFDF8" />
          <stop offset="100%" stopColor="#EFE5D3" />
        </linearGradient>
        <linearGradient id="cobalt-token" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5C9BFF" />
          <stop offset="100%" stopColor="#2874F0" />
        </linearGradient>
        <linearGradient id="coral-token" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF889D" />
          <stop offset="100%" stopColor="#F05D74" />
        </linearGradient>
      </defs>

      {/* Walnut plinth lip */}
      <rect x="16" y="22" width="228" height="226" rx="34" fill="#5E3B28" />
      <rect x="16" y="16" width="228" height="226" rx="34" fill={`url(#slab-${accent})`} stroke="#5E3B28" strokeWidth="2.5" />
      {/* Brass corner rivets */}
      {[
        [32, 32],
        [228, 32],
        [32, 226],
        [228, 226],
      ].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4.5" fill="#D8B36A" stroke="#8C6B30" strokeWidth="1" />
      ))}

      {/* 9 sculpted ceramic recessed wells */}
      {cells.map((idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const x = 42 + col * 62;
        const y = 40 + row * 62;
        return (
          <g key={idx}>
            <rect
              x={x}
              y={y}
              width="52"
              height="52"
              rx="14"
              fill="#E8DEC9"
              stroke="rgba(94,59,40,0.16)"
              strokeWidth="1.2"
            />
            <rect
              x={x + 4}
              y={y + 4}
              width="44"
              height="44"
              rx="11"
              fill="#FAF5EB"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth="1"
            />
          </g>
        );
      })}
      {children}
    </svg>
  );
}

function SvgToken({
  cx,
  cy,
  player,
}: {
  cx: number;
  cy: number;
  player: "x" | "o";
}) {
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      <circle cx="0" cy="1.8" r="17.2" fill="rgba(63,43,34,0.2)" />
      <circle cx="0" cy="0.8" r="16.8" fill="#D8B36A" />
      <circle
        cx="0"
        cy="0"
        r="16.5"
        fill={player === "x" ? "url(#cobalt-token)" : "url(#coral-token)"}
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1.2"
      />
      {player === "x" ? (
        <path d="M-5.2-5.2 5.2 5.2M5.2-5.2-5.2 5.2" stroke="#FFFDF7" strokeWidth="3.4" strokeLinecap="round" />
      ) : (
        <circle cx="0" cy="0" r="6.8" stroke="#FFFDF7" strokeWidth="3.3" fill="none" />
      )}
    </g>
  );
}

const cellCenter = (cell: number): [number, number] => {
  const col = cell % 3;
  const row = Math.floor(cell / 3);
  return [42 + col * 62 + 26, 40 + row * 62 + 26];
};

/** 1. Place 3: Pieces softly drop into recessed ceramic wells with ripple. */
export function PlaceDiagram() {
  const reduced = useReducedMotion();
  const [c0x, c0y] = cellCenter(0);
  const [c4x, c4y] = cellCenter(4);
  const [c8x, c8y] = cellCenter(8);
  const [c2x, c2y] = cellCenter(2);

  return (
    <CeramicBoardShell accent="place">
      {/* Always-visible starter tokens so the diagram reads immediately */}
      <SvgToken cx={c0x} cy={c0y} player="x" />
      <SvgToken cx={c4x} cy={c4y} player="o" />

      {/* Pulsing open-well landing hint */}
      <motion.rect
        x={c8x - 20}
        y={c8y - 20}
        width="40"
        height="40"
        rx="11"
        stroke="#2874F0"
        strokeWidth="2.2"
        strokeDasharray="4 4"
        fill="rgba(40, 116, 240, 0.08)"
        animate={reduced ? undefined : { opacity: [0.35, 0.9, 0.35] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Animated third placement + counter-drop anchored at cell center (0,0) */}
      {[
        { cx: c8x, cy: c8y, player: "x" as const, delay: 0.2 },
        { cx: c2x, cy: c2y, player: "o" as const, delay: 1.1 },
      ].map(({ cx, cy, player, delay }) => (
        <g key={`${cx}-${cy}`} transform={`translate(${cx}, ${cy})`}>
          {!reduced && (
            <motion.circle
              cx={0}
              cy={0}
              r={13}
              stroke={player === "x" ? "#2874F0" : "#F05D74"}
              strokeWidth="2.2"
              fill="none"
              initial={{ opacity: 0, r: 13 }}
              animate={{ opacity: [0, 0.78, 0], r: [13, 25, 27] }}
              transition={{
                duration: 0.9,
                delay: delay + 0.18,
                repeat: Infinity,
                repeatDelay: 2.5,
                ease: "easeOut",
              }}
            />
          )}
          <motion.g
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: -16, scale: 0.94 }}
            animate={
              reduced
                ? { opacity: 1 }
                : {
                    opacity: [0, 1, 1, 0],
                    y: [-16, 0, 0, -4],
                    scale: [0.94, 1.04, 1, 0.96],
                  }
            }
            transition={{
              duration: 3.4,
              delay,
              times: [0, 0.14, 0.84, 1],
              repeat: Infinity,
              ease: [0.23, 1, 0.32, 1],
            }}
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
          >
            <SvgToken cx={0} cy={0} player={player} />
          </motion.g>
        </g>
      ))}
    </CeramicBoardShell>
  );
}

/** 2. Hop Anywhere: Glowing piece lifts in a smooth curved arc to a new well. */
export function HopDiagram() {
  const reduced = useReducedMotion();
  const [sx, sy] = cellCenter(0);
  const [tx, ty] = cellCenter(3);
  const [c4x, c4y] = cellCenter(4);
  const [c1x, c1y] = cellCenter(1);
  const [c7x, c7y] = cellCenter(7);
  const [c2x, c2y] = cellCenter(2);

  return (
    <CeramicBoardShell accent="hop">
      {/* Stationary pieces */}
      <SvgToken cx={c4x} cy={c4y} player="x" />
      <SvgToken cx={c2x} cy={c2y} player="x" />
      <SvgToken cx={c1x} cy={c1y} player="o" />
      <SvgToken cx={c7x} cy={c7y} player="o" />

      {/* Dashed origin well */}
      <rect
        x={sx - 20}
        y={sy - 20}
        width="40"
        height="40"
        rx="11"
        stroke="#6B9E78"
        strokeWidth="2.2"
        strokeDasharray="4 4"
        fill="none"
        opacity="0.7"
      />

      {/* Curved hop arc guide */}
      <path
        d={`M ${sx} ${sy} Q ${sx - 26} ${(sy + ty) / 2} ${tx} ${ty}`}
        stroke="#6B9E78"
        strokeWidth="2.2"
        strokeDasharray="3 5"
        fill="none"
        opacity="0.6"
      />

      {/* Arrival ripple centered strictly on destination cell (tx, ty) via SVG r */}
      {!reduced && (
        <g transform={`translate(${tx}, ${ty})`}>
          <motion.circle
            cx={0}
            cy={0}
            r={19}
            stroke="#6B9E78"
            strokeWidth="2.5"
            fill="none"
            animate={{ opacity: [0, 0, 0.88, 0], r: [19, 19, 26, 30] }}
            transition={{
              duration: 3.4,
              times: [0, 0.46, 0.64, 0.88],
              repeat: Infinity,
              ease: "easeOut",
            }}
          />
        </g>
      )}

      {/* Hopping X token anchored at (sx, sy) with clean curved arc */}
      <g transform={`translate(${sx}, ${sy})`}>
        <motion.g
          animate={
            reduced
              ? { x: 0, y: ty - sy }
              : {
                  x: [0, 0, -14, 0, 0],
                  y: [0, 0, (ty - sy) * 0.5, ty - sy, ty - sy],
                  scale: [1, 1, 1.12, 1, 1],
                }
          }
          transition={{
            duration: 3.4,
            times: [0, 0.1, 0.3, 0.5, 1],
            repeat: Infinity,
            ease: [0.23, 1, 0.32, 1],
          }}
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
        >
          <SvgToken cx={0} cy={0} player="x" />
        </motion.g>
      </g>
    </CeramicBoardShell>
  );
}

/** 3. Align 3: Winning row lights up in warm gold and pieces pop up cleanly in place. */
export function WinDiagram() {
  const reduced = useReducedMotion();
  const [c0x, c0y] = cellCenter(0);
  const [c4x, c4y] = cellCenter(4);
  const [c8x, c8y] = cellCenter(8);
  const [c1x, c1y] = cellCenter(1);
  const [c6x, c6y] = cellCenter(6);

  return (
    <CeramicBoardShell accent="win">
      <SvgToken cx={c1x} cy={c1y} player="o" />
      <SvgToken cx={c6x} cy={c6y} player="o" />

      {/* Warm gold winning beam */}
      <motion.line
        x1={c0x}
        y1={c0y}
        x2={c8x}
        y2={c8y}
        stroke="#E2A43B"
        strokeWidth="8"
        strokeLinecap="round"
        opacity={0.75}
        animate={reduced ? undefined : { opacity: [0.28, 0.88, 0.28] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
      />

      {[
        [c0x, c0y, 0],
        [c4x, c4y, 0.16],
        [c8x, c8y, 0.32],
      ].map(([cx, cy, delay]) => (
        <g key={`${cx}-${cy}`} transform={`translate(${cx}, ${cy})`}>
          <motion.g
            animate={
              reduced
                ? undefined
                : {
                    y: [0, -9, 0, 0],
                  }
            }
            transition={{
              duration: 2.2,
              delay,
              times: [0, 0.28, 0.56, 1],
              repeat: Infinity,
              ease: [0.23, 1, 0.32, 1],
            }}
          >
            {!reduced && (
              <motion.circle
                cx={0}
                cy={0}
                r={20}
                stroke="#E2A43B"
                strokeWidth="2.2"
                fill="none"
                animate={{ opacity: [0.22, 0.88, 0.22], r: [20, 25, 20] }}
                transition={{ duration: 2.2, delay, repeat: Infinity, ease: "easeInOut" }}
              />
            )}
            <SvgToken cx={0} cy={0} player="x" />
          </motion.g>
        </g>
      ))}
    </CeramicBoardShell>
  );
}
