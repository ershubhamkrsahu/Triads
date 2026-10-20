"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Play } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import {
  EASE_OUT_EXPO,
  HOVER_LIFT,
  OPACITY_FADE,
  SPRING_TACTILE,
  TAP_PRESS,
} from "@/lib/motion";

/* ---------- Live mini boards (CSS transform/opacity loops) ---------- */

function BoardFrame({ children, tone }: { children: React.ReactNode; tone: string }) {
  return (
    <div className={`rule-board rule-board--${tone}`} aria-hidden="true">
      <div className="rule-board__grid">
        {Array.from({ length: 9 }).map((_, index) => (
          <span key={index} className="rule-board__cell" />
        ))}
        {children}
      </div>
    </div>
  );
}

function Piece({
  cell,
  player,
  className = "",
  style,
}: {
  cell: number;
  player: "x" | "o";
  className?: string;
  style?: React.CSSProperties;
}) {
  const col = (cell % 3) + 1;
  const row = Math.floor(cell / 3) + 1;
  return (
    <span
      className={`rule-piece rule-piece--${player} ${className}`}
      style={{ gridColumn: col, gridRow: row, ...style }}
    >
      <span className="rule-piece__face" aria-hidden="true">
        {player === "x" ? (
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="6" stroke="currentColor" strokeWidth="4" />
          </svg>
        )}
      </span>
    </span>
  );
}

function PlaceDiagram() {
  return (
    <BoardFrame tone="blue">
      <Piece cell={0} player="x" className="rule-piece--drop" style={{ ["--delay" as string]: "0s" }} />
      <Piece cell={4} player="o" className="rule-piece--drop" style={{ ["--delay" as string]: "0.85s" }} />
      <Piece cell={8} player="x" className="rule-piece--drop" style={{ ["--delay" as string]: "1.7s" }} />
      <Piece cell={2} player="o" className="rule-piece--drop rule-piece--soft" style={{ ["--delay" as string]: "2.55s" }} />
    </BoardFrame>
  );
}

function HopDiagram() {
  return (
    <BoardFrame tone="sage">
      <Piece cell={4} player="x" />
      <Piece cell={1} player="o" />
      <Piece cell={7} player="o" />
      <Piece cell={2} player="x" />
      {/* Ghost of the starting square + the hopping piece */}
      <span className="rule-ghost" style={{ gridColumn: 1, gridRow: 1 }} aria-hidden="true" />
      <Piece cell={0} player="x" className="rule-piece--hop" />
      <span className="rule-spark" style={{ gridColumn: 1, gridRow: 2 }} aria-hidden="true" />
    </BoardFrame>
  );
}

function WinDiagram() {
  return (
    <BoardFrame tone="gold">
      <Piece cell={0} player="x" className="rule-piece--win" style={{ ["--delay" as string]: "0s" }} />
      <Piece cell={4} player="x" className="rule-piece--win" style={{ ["--delay" as string]: "0.14s" }} />
      <Piece cell={8} player="x" className="rule-piece--win" style={{ ["--delay" as string]: "0.28s" }} />
      <Piece cell={1} player="o" />
      <Piece cell={6} player="o" />
      <span className="rule-beam" aria-hidden="true" />
    </BoardFrame>
  );
}

const STEPS = [
  {
    key: "place",
    nav: "Place 3",
    title: "Place three",
    hint: "One piece per turn",
    headline: "Take turns placing your three pieces.",
    body: "X and O each have exactly three pieces. Pick any open tile on the garden board and set one down.",
    points: [
      "X always moves first, then turns alternate.",
      "Any open tile is fair game — corners and the centre give you the most lines.",
    ],
    tone: "blue",
    Diagram: PlaceDiagram,
  },
  {
    key: "hop",
    nav: "Hop to Move",
    title: "Hop to move",
    hint: "No fourth piece",
    headline: "All three down? Now every move is a hop.",
    body: "Lift one of your own pieces and hop it to any open tile. You never add a fourth piece.",
    points: [
      "Tap one of your pieces to lift it, then tap an empty tile to land.",
      "A hop can attack a new line and block your opponent at the same time.",
    ],
    tone: "sage",
    Diagram: HopDiagram,
  },
  {
    key: "win",
    nav: "Line up 3",
    title: "Line up three",
    hint: "Across, down or diagonal",
    headline: "Land three in a row and the garden is yours.",
    body: "Any straight line of three of your pieces — across, down or diagonally — wins the round on the spot.",
    points: [
      "Lines are checked the moment your piece lands.",
      "Same position, same turn, three times? The round is a draw.",
    ],
    tone: "gold",
    Diagram: WinDiagram,
  },
] as const;

export default function RulesPage() {
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const step = STEPS[active];
  const Diagram = step.Diagram;

  const go = (next: number) => setActive(Math.max(0, Math.min(STEPS.length - 1, next)));

  return (
    <main className="site-page rules-page">
      <SiteHeader />

      <div className="rules-shell">
        <header className="rules-hero">
          <span className="eyebrow">How to play</span>
          <h1>
            Three pieces. One hop.
            <span className="rules-hero__accent"> Three in a row.</span>
          </h1>
          <p>
            Tic-tac-toe with a twist you can feel. Tap through the three moves below — each board is
            live, so you can watch the rule happen.
          </p>
        </header>

        <section className="rules-walk" aria-label="Three steps to win">
          <div className="rules-tabs" role="tablist" aria-label="Rules steps">
            {STEPS.map((item, index) => {
              const selected = index === active;
              return (
                <motion.button
                  key={item.key}
                  type="button"
                  role="tab"
                  id={`rule-tab-${item.key}`}
                  aria-selected={selected}
                  aria-controls="rule-stage-panel"
                  tabIndex={selected ? 0 : -1}
                  className={`rule-tab${selected ? " is-active" : ""}`}
                  onClick={() => setActive(index)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowRight") go(index + 1);
                    if (event.key === "ArrowLeft") go(index - 1);
                  }}
                  whileHover={reduced ? undefined : HOVER_LIFT}
                  whileTap={reduced ? undefined : TAP_PRESS}
                  transition={SPRING_TACTILE}
                >
                  {selected && (
                    <motion.span
                      className="rule-tab__pill"
                      layoutId="rule-step-pill"
                      transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                    />
                  )}
                  <span className="rule-tab__num tnum">{index + 1}</span>
                  <span className="rule-tab__copy">
                    <strong>{item.nav}</strong>
                    <small>{item.hint}</small>
                  </span>
                </motion.button>
              );
            })}
          </div>

          <div className="rules-stage">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step.key}
                id="rule-stage-panel"
                role="tabpanel"
                aria-labelledby={`rule-tab-${step.key}`}
                className={`rules-slide rules-slide--${step.tone}`}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
                transition={reduced ? OPACITY_FADE : { duration: 0.32, ease: EASE_OUT_EXPO }}
              >
                <div className="rules-slide__art">
                  <div className="rule-stage-card">
                    <Diagram />
                    <span className="rule-stage-badge">
                      Step {active + 1} of {STEPS.length}
                    </span>
                  </div>
                </div>

                <div className="rules-slide__copy">
                  <span className="eyebrow">{step.nav}</span>
                  <h2>{step.headline}</h2>
                  <p>{step.body}</p>
                  <ul className="rules-points">
                    {step.points.map((point) => (
                      <li key={point}>
                        <span className="rules-points__check" aria-hidden="true">
                          <Check size={13} />
                        </span>
                        {point}
                      </li>
                    ))}
                  </ul>

                  <div className="rules-slide__nav">
                    <button
                      type="button"
                      className="rules-btn rules-btn--ghost"
                      onClick={() => go(active - 1)}
                      disabled={active === 0}
                    >
                      <ArrowLeft size={15} aria-hidden="true" /> Back
                    </button>
                    {active < STEPS.length - 1 ? (
                      <motion.button
                        type="button"
                        className="rules-btn rules-btn--primary"
                        onClick={() => go(active + 1)}
                        whileHover={reduced ? undefined : HOVER_LIFT}
                        whileTap={reduced ? undefined : TAP_PRESS}
                        transition={SPRING_TACTILE}
                      >
                        Next: {STEPS[active + 1].nav} <ArrowRight size={15} aria-hidden="true" />
                      </motion.button>
                    ) : (
                      <motion.span
                        whileHover={reduced ? undefined : HOVER_LIFT}
                        whileTap={reduced ? undefined : TAP_PRESS}
                        transition={SPRING_TACTILE}
                      >
                        <Link href="/play?tutorial=1&mode=local" className="rules-btn rules-btn--primary">
                          <Play size={15} fill="currentColor" aria-hidden="true" /> Play the tutorial
                        </Link>
                      </motion.span>
                    )}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        <section className="rules-notes" aria-label="Good to know">
          <article className="rule-note">
            <span className="rule-note__tag">Draw rule</span>
            <h3>Threefold repeat</h3>
            <p>If the exact same board and turn comes up three times, the round ends level.</p>
          </article>
          <article className="rule-note">
            <span className="rule-note__tag">Local &amp; online</span>
            <h3>Same rules everywhere</h3>
            <p>Pass &amp; play, the Garden AI and online rooms all use the same three-piece twist.</p>
          </article>
          <article className="rule-note rule-note--cta">
            <span className="rule-note__tag">Ready?</span>
            <h3>Try a real board</h3>
            <p>Jump into a local game or let the Garden AI walk you through your first hops.</p>
            <Link href="/play?mode=ai&difficulty=seedling" className="rules-btn rules-btn--primary">
              Play Seedling AI <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </article>
        </section>
      </div>
    </main>
  );
}
