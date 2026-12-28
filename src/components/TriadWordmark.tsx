"use client";

import { motion, useReducedMotion } from "framer-motion";

const LETTERS = [
  {
    char: "T",
    x: 132,
    y: 122,
    rot: -7,
    fill: "url(#triad-fill-cream)",
    shine: "#FFFFFF",
    delay: 0,
  },
  {
    char: "R",
    x: 228,
    y: 114,
    rot: 4.5,
    fill: "url(#triad-fill-gold)",
    shine: "#FFF7D6",
    delay: 0.14,
  },
  {
    char: "I",
    x: 318,
    y: 112,
    rot: -2.5,
    fill: "url(#triad-fill-cobalt)",
    shine: "#CFE4FF",
    delay: 0.28,
  },
  {
    char: "A",
    x: 406,
    y: 115,
    rot: 5.5,
    fill: "url(#triad-fill-coral)",
    shine: "#FFE0E6",
    delay: 0.42,
  },
  {
    char: "D",
    x: 506,
    y: 122,
    rot: -5.5,
    fill: "url(#triad-fill-sage)",
    shine: "#DFF5E3",
    delay: 0.56,
  },
] as const;

/**
 * Huge, funky sculpted Nintendo Toy-Box wordmark combining oversized staggered
 * Darumadrop One letterforms, thick espresso-walnut ink outlines, stepped 3D
 * extrusion, glazed ceramic gradients, and floating cobalt + / coral O charms.
 */
export default function TriadWordmark() {
  const reduced = useReducedMotion();

  return (
    <span className="triad-wordmark">
      <span className="sr-only">Triad</span>
      <svg
        className="triad-wordmark__svg"
        viewBox="0 0 640 168"
        role="presentation"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="triad-fill-cream" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="52%" stopColor="#FFF8EA" />
            <stop offset="100%" stopColor="#F0DCBA" />
          </linearGradient>
          <linearGradient id="triad-fill-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF1A8" />
            <stop offset="48%" stopColor="#FFD25A" />
            <stop offset="100%" stopColor="#E79E24" />
          </linearGradient>
          <linearGradient id="triad-fill-cobalt" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7BB4FF" />
            <stop offset="50%" stopColor="#3582F6" />
            <stop offset="100%" stopColor="#1B55C8" />
          </linearGradient>
          <linearGradient id="triad-fill-coral" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFA5B4" />
            <stop offset="50%" stopColor="#F4637B" />
            <stop offset="100%" stopColor="#CE3E59" />
          </linearGradient>
          <linearGradient id="triad-fill-sage" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ACE3BA" />
            <stop offset="50%" stopColor="#6BB07E" />
            <stop offset="100%" stopColor="#437F56" />
          </linearGradient>
          <filter id="triad-funky-shadow" x="-14%" y="-18%" width="128%" height="146%">
            <feDropShadow dx="0" dy="11" stdDeviation="6.5" floodColor="#25180E" floodOpacity="0.38" />
          </filter>
        </defs>

        {/* Subtle curving cream backdrop ribbon behind letterforms */}
        <path
          d="M78 108 Q 320 76 562 108"
          fill="none"
          stroke="rgba(63, 40, 29, 0.22)"
          strokeWidth="26"
          strokeLinecap="round"
        />

        {/* Staggered funky 3D glazed letterforms */}
        <g filter="url(#triad-funky-shadow)">
          {LETTERS.map((letter) => (
            <g
              key={letter.char}
              transform={`translate(${letter.x}, ${letter.y}) rotate(${letter.rot})`}
            >
              <motion.g
                animate={reduced ? undefined : { y: [-3.5, 2.5, -3.5] }}
                transition={{
                  duration: 3.2,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: letter.delay,
                }}
              >
                {/* Deep stepped walnut block extrusion */}
                <text
                  x="0"
                  y="10"
                  textAnchor="middle"
                  className="triad-wordmark__text triad-wordmark__extrude"
                >
                  {letter.char}
                </text>
                <text
                  x="0"
                  y="5"
                  textAnchor="middle"
                  className="triad-wordmark__text triad-wordmark__extrude"
                >
                  {letter.char}
                </text>
                {/* Glossy ink-outlined toy letterface */}
                <text
                  x="0"
                  y="0"
                  textAnchor="middle"
                  fill={letter.fill}
                  stroke="#3A2317"
                  strokeWidth="7.5"
                  strokeLinejoin="round"
                  paintOrder="stroke fill"
                  className="triad-wordmark__text"
                >
                  {letter.char}
                </text>
                {/* Crisp glossy top rim flash */}
                <text
                  x="-1.5"
                  y="-2"
                  textAnchor="middle"
                  fill="none"
                  stroke={letter.shine}
                  strokeOpacity="0.45"
                  strokeWidth="1.8"
                  className="triad-wordmark__text"
                >
                  {letter.char}
                </text>
              </motion.g>
            </g>
          ))}
        </g>

        {/* Floating funky Cobalt + charm top-left */}
        <g transform="translate(65, 57) rotate(-14)">
          <motion.g
            animate={reduced ? undefined : { y: [-3, 3, -3], rotate: [-4, 4, -4] }}
            transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
          >
            <rect x="-19" y="-15" width="38" height="38" rx="11" fill="#3A2317" />
            <rect
              x="-19"
              y="-19"
              width="38"
              height="38"
              rx="11"
              fill="url(#triad-fill-cobalt)"
              stroke="#3A2317"
              strokeWidth="3.2"
            />
            <path
              d="M0 -9v18M-9 0h18"
              stroke="#FFFDF7"
              strokeWidth="4.4"
              strokeLinecap="round"
            />
          </motion.g>
        </g>

        {/* Floating funky Coral O charm top-right */}
        <g transform="translate(575, 53) rotate(13)">
          <motion.g
            animate={reduced ? undefined : { y: [3, -3, 3], rotate: [4, -4, 4] }}
            transition={{ duration: 3.9, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
          >
            <circle cx="0" cy="4" r="19" fill="#3A2317" />
            <circle
              cx="0"
              cy="0"
              r="19"
              fill="url(#triad-fill-coral)"
              stroke="#3A2317"
              strokeWidth="3.2"
            />
            <circle cx="0" cy="0" r="8.5" fill="none" stroke="#FFFDF7" strokeWidth="4.2" />
          </motion.g>
        </g>

        {/* Four-point toy-box glints anchored around local (0, 0) */}
        <g transform="translate(174, 29)">
          <motion.path
            d="M0 -13 l3.5 9.5 9.5 3.5-9.5 3.5-3.5 9.5-3.5-9.5-9.5-3.5 9.5-3.5Z"
            fill="#FFD25A"
            stroke="#3A2317"
            strokeWidth="1.8"
            strokeLinejoin="round"
            animate={reduced ? undefined : { scale: [0.82, 1.15, 0.82], opacity: [0.8, 1, 0.8] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          />
        </g>
        <g transform="translate(468, 25)">
          <motion.path
            d="M0 -11 l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"
            fill="#FFFDF7"
            stroke="#3A2317"
            strokeWidth="1.8"
            strokeLinejoin="round"
            animate={reduced ? undefined : { scale: [1.12, 0.8, 1.12], opacity: [0.85, 1, 0.85] }}
            transition={{ duration: 3.1, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
          />
        </g>
      </svg>
    </span>
  );
}
