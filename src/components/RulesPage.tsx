"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Play } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { HopDiagram, PlaceDiagram, WinDiagram } from "@/components/RulesDiagrams";
import { useAudio } from "@/providers/AudioProvider";
import {
  EASE_OUT_EXPO,
  HOVER_LIFT,
  OPACITY_FADE,
  SPRING_TACTILE,
  TAP_PRESS,
} from "@/lib/motion";

const STEPS = [
  {
    key: "place",
    nav: "Place 3",
    title: "Place three",
    sentence: "Take turns setting your three heirloom tokens into open ceramic wells.",
    Diagram: PlaceDiagram,
  },
  {
    key: "hop",
    nav: "Hop Anywhere",
    title: "Hop anywhere",
    sentence: "Once all three pieces are down, lift any one of yours and arc it to an empty well.",
    Diagram: HopDiagram,
  },
  {
    key: "win",
    nav: "Align 3",
    title: "Align three",
    sentence: "Form any straight line across, down, or diagonally to win on the spot.",
    Diagram: WinDiagram,
  },
] as const;

const SHORTCUTS = [
  { key: "U", label: "Undo" },
  { key: "Y", label: "Redo" },
  { key: "R", label: "Reset View" },
  { key: "N", label: "Restart" },
  { key: "M", label: "Mute" },
];

export default function RulesPage() {
  const reduced = useReducedMotion();
  const { playChime } = useAudio();
  const [active, setActive] = useState(0);
  const step = STEPS[active];
  const Diagram = step.Diagram;

  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, next));
    if (clamped !== active) playChime("tick");
    setActive(clamped);
  };

  return (
    <main className="site-page rules-page">
      <SiteHeader />

      <div className="rules-shell">
        <header className="rules-hero">
          <span className="eyebrow">How to play</span>
          <h1>Three pieces. Infinite&nbsp;hops.</h1>
          <p>
            Every move stays crisp — once your three tokens are placed, keep hopping until someone
            aligns three in a row.
          </p>
        </header>

        <section className="rules-walk" aria-label="Three steps to play">
          <div className="rules-tabs" role="tablist" aria-label="Rule steps">
            {STEPS.map((item, index) => {
              const selected = index === active;
              return (
                <Fragment key={item.key}>
                  {index > 0 && (
                    <span className="toggle-slash" aria-hidden="true">
                      /
                    </span>
                  )}
                  <button
                    type="button"
                    role="tab"
                    id={`rule-tab-${item.key}`}
                    aria-selected={selected}
                    aria-controls="rule-stage-panel"
                    tabIndex={selected ? 0 : -1}
                    className={`rule-tab${selected ? " is-active" : ""}`}
                    onClick={() => {
                      if (!selected) playChime("tick");
                      setActive(index);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowRight") go(index + 1);
                      if (event.key === "ArrowLeft") go(index - 1);
                    }}
                  >
                    {selected && (
                      <motion.span
                        className="rule-tab__pill"
                        layoutId="rule-step-pill"
                        transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                      />
                    )}
                    <span className="rule-tab__num tnum">{index + 1}</span>
                    <span className="rule-tab__title">{item.nav}</span>
                  </button>
                </Fragment>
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
                className="rules-editorial-panel"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={reduced ? OPACITY_FADE : { duration: 0.28, ease: EASE_OUT_EXPO }}
              >
                <div className="rules-editorial-panel__art">
                  <Diagram />
                </div>

                <div className="rules-editorial-panel__copy">
                  <div className="rule-step-kicker">
                    <span className="rule-step-num font-title tnum" aria-hidden="true">
                      0{active + 1}
                    </span>
                    <span className="eyebrow">Step {active + 1} of 3</span>
                  </div>
                  <h2>{step.title}</h2>
                  <p>{step.sentence}</p>

                  <div className="rules-slide__nav">
                    {active > 0 && (
                      <button
                        type="button"
                        className="rules-btn rules-btn--ghost"
                        onClick={() => go(active - 1)}
                      >
                        <ArrowLeft size={15} aria-hidden="true" /> Back
                      </button>
                    )}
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
                        <Link
                          href="/play?tutorial=1&mode=local"
                          className="rules-btn rules-btn--primary"
                        >
                          <Play size={15} fill="currentColor" aria-hidden="true" /> Start Playing
                        </Link>
                      </motion.span>
                    )}
                    {active < STEPS.length - 1 && (
                      <Link
                        href="/play?tutorial=1&mode=local"
                        className="rules-btn rules-btn--subtle"
                      >
                        <Play size={14} fill="currentColor" aria-hidden="true" /> Play Now
                      </Link>
                    )}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        <section className="rules-strip" aria-label="Modes, draw rule, and controls">
          <div className="rules-strip__group">
            <span className="rules-strip__label">Modes</span>
            <p className="rules-strip__copy">
              Pass &amp; Play · Garden AI (Seedling / Gardener / Master) · Quick Match · Private Room
            </p>
          </div>

          <div className="rules-strip__group">
            <span className="rules-strip__label">Draw &amp; Gestures</span>
            <p className="rules-strip__copy">
              3× same position = Draw · Tap well to place/hop · Drag board to orbit
            </p>
          </div>

          <div className="rules-strip__group">
            <span className="rules-strip__label">Keyboard</span>
            <div className="rules-strip__pills">
              {SHORTCUTS.map((sc) => (
                <span key={sc.key} className="rules-shortcut">
                  <kbd>{sc.key}</kbd> {sc.label}
                </span>
              ))}
            </div>
          </div>

          <motion.div
            className="rules-strip__cta"
            whileHover={reduced ? undefined : HOVER_LIFT}
            whileTap={reduced ? undefined : TAP_PRESS}
            transition={SPRING_TACTILE}
          >
            <Link href="/play?mode=ai&difficulty=seedling" className="rules-btn rules-btn--primary">
              Start Playing <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </motion.div>
        </section>
      </div>
    </main>
  );
}
