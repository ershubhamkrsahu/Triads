"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  Brain,
  CircleDot,
  Compass,
  Lightbulb,
  MousePointerClick,
  Play,
  PlayCircle,
  Repeat,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import SiteHeader from "@/components/SiteHeader";

type Tab = "basics" | "advanced" | "video";

function PlaceIllustration() {
  const cells = ["", "O", "", "O", "X", "", "", "", "X"];
  return (
    <div className="rule-illustration rule-illustration--place" aria-hidden="true">
      <div className="rule-grid">
        {cells.map((cell, index) => (
          <span key={index} className="rule-grid__cell">
            {cell === "X" && <i className="g-piece g-piece--x">+</i>}
            {cell === "O" && <i className="g-piece g-piece--o">O</i>}
          </span>
        ))}
      </div>
      <span className="rule-illus-badge rule-illus-badge--blue">3 max</span>
    </div>
  );
}

function HopIllustration() {
  return (
    <div className="rule-illustration rule-illustration--hop" aria-hidden="true">
      <div className="hop-row">
        <span className="hop-spot hop-spot--from"><i className="g-piece g-piece--x">+</i></span>
        <span className="hop-arrow">
          <svg viewBox="0 0 92 30" fill="none">
            <path d="M4 22C28 4 56 4 86 16" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeDasharray="0.2 9" />
            <path d="m74 6 14 11-16 6" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="hop-spot hop-spot--to"><span className="hop-ring" /></span>
      </div>
      <span className="rule-illus-badge rule-illus-badge--purple">Lift → Hop</span>
    </div>
  );
}

function WinIllustration() {
  return (
    <div className="rule-illustration rule-illustration--win" aria-hidden="true">
      <div className="win-line">
        <span className="win-node"><i className="g-piece g-piece--x">+</i></span>
        <span className="win-node"><i className="g-piece g-piece--x">+</i></span>
        <span className="win-node"><i className="g-piece g-piece--x">+</i></span>
        <span className="win-beam" />
      </div>
      <span className="rule-illus-badge rule-illus-badge--gold"><Trophy size={13} /> Three in a row</span>
    </div>
  );
}

const STEPS = [
  {
    title: "Place your three pieces",
    body: "X and O each get exactly three pieces. Take turns dropping one onto any open tile on the garden board.",
    accent: "blue",
    Illustration: PlaceIllustration,
  },
  {
    title: "The three-piece twist: hop!",
    body: "Once all three are down, you never add a fourth. Lift one of your own pieces and hop it to any empty tile.",
    accent: "purple",
    Illustration: HopIllustration,
  },
  {
    title: "Line up three to win",
    body: "Land three of your pieces in a straight line — across, down, or diagonally — and the garden crown is yours.",
    accent: "gold",
    Illustration: WinIllustration,
  },
];

const STRATEGY_TIPS = [
  {
    icon: Target,
    title: "Own the center and corners",
    body: "The middle tile sits on four winning lines. Corners sit on three. Start there and you will always have more ways to hop into a threat.",
  },
  {
    icon: Brain,
    title: "Build two threats at once",
    body: "A fork is two different winning tiles in the same turn. On your third placement, aim for a line pair that gives your opponent more to block than they can handle.",
  },
  {
    icon: Compass,
    title: "Hop with a purpose",
    body: "Every hop can attack and defend at the same time. Pull a piece out of a blocked line and land it where it blocks your opponent's line while opening yours.",
  },
  {
    icon: ShieldCheck,
    title: "Block before you decorate",
    body: "If your opponent has two in a row with an open end, answer it immediately. A pretty formation means nothing if they line up three on the next turn.",
  },
  {
    icon: Repeat,
    title: "Mind the threefold repeat",
    body: "If the exact same position with the same player to move appears three times, the round is a draw. When you are ahead, change the pattern instead of looping.",
  },
  {
    icon: Sparkles,
    title: "Use the difficulty ladder",
    body: "Practice against Seedling to learn hops, graduate to Gardener for tactical traps, then challenge Master once you can spot forks two moves ahead.",
  },
];

export default function RulesPage() {
  const [tab, setTab] = useState<Tab>("basics");

  return (
    <main className="site-page rules-page garden-sky">
      <div className="menu-aurora" aria-hidden="true">
        <span className="menu-blob menu-blob--one" />
        <span className="menu-blob menu-blob--two" />
        <span className="menu-blob menu-blob--three" />
      </div>
      <SiteHeader active="rules" />

      <div className="rules-shell">
        <header className="rules-hero">
          <span className="eyebrow eyebrow--purple">Garden handbook</span>
          <h1>How to Play Triad</h1>
          <p>
            Tic-tac-toe with a twist you can feel: three pieces each, and once they&apos;re down,
            every move is a hop.
          </p>
        </header>

        <nav className="rules-tabs" aria-label="Rules sections">
          <Link href="/play?tutorial=1" className="rules-tab rules-tab--play">
            <MousePointerClick size={15} /> Interactive Tutorial (Play)
          </Link>
          <button
            type="button"
            className={`rules-tab${tab === "basics" ? " is-active" : ""}`}
            aria-pressed={tab === "basics"}
            onClick={() => setTab("basics")}
          >
            Rules &amp; Basics
          </button>
          <button
            type="button"
            className={`rules-tab${tab === "advanced" ? " is-active" : ""}`}
            aria-pressed={tab === "advanced"}
            onClick={() => setTab("advanced")}
          >
            Advanced Strategy
          </button>
          <button
            type="button"
            className={`rules-tab${tab === "video" ? " is-active" : ""}`}
            aria-pressed={tab === "video"}
            onClick={() => setTab("video")}
          >
            <PlayCircle size={15} /> Watch Video Guide
          </button>
        </nav>

        {tab === "basics" && (
          <motion.div
            key="basics"
            className="rules-panel"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <section className="rule-steps" aria-label="Three steps to win">
              {STEPS.map((step, index) => {
                const Illustration = step.Illustration;
                return (
                  <motion.article
                    key={step.title}
                    className={`rule-step site-glass rule-step--${step.accent}`}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.08, duration: 0.35 }}
                    whileHover={{ y: -6, rotate: index === 1 ? 0 : index === 0 ? -0.6 : 0.6 }}
                  >
                    <div className="rule-step__art">
                      <span className="rule-step__number">Step {index + 1}</span>
                      <Illustration />
                    </div>
                    <div className="rule-step__body">
                      <h2>{step.title}</h2>
                      <p>{step.body}</p>
                    </div>
                  </motion.article>
                );
              })}
            </section>

            <section className="rules-cta site-glass" aria-label="Start playing">
              <div className="rules-cta__copy">
                <span className="eyebrow eyebrow--purple">Ready to try it?</span>
                <h2>Learn the twist in two minutes flat</h2>
                <p>
                  Drop three pieces, hop one into place and feel the &ldquo;aha!&rdquo; moment. Your
                  first win unlocks daily quest rewards.
                </p>
                <div className="rules-cta__actions">
                  <Link href="/play?tutorial=1&mode=local" className="cta-btn cta-btn--primary">
                    <Play size={17} fill="currentColor" /> Start Interactive Tutorial (2 min)
                  </Link>
                  <Link href="/play?mode=ai&difficulty=seedling" className="cta-btn cta-btn--ghost">
                    <Bot size={17} /> Practice vs. Easy AI
                  </Link>
                </div>
              </div>
              <div className="rules-cta__art" aria-hidden="true">
                <span className="cta-orbit cta-orbit--one"><i className="g-piece g-piece--x">+</i></span>
                <span className="cta-orbit cta-orbit--two"><i className="g-piece g-piece--o">O</i></span>
                <span className="cta-orbit cta-orbit--three"><i className="g-piece g-piece--x">+</i></span>
                <span className="cta-orbit cta-orbit--four"><i className="g-piece g-piece--o">O</i></span>
              </div>
            </section>

            <aside className="rules-tip site-glass" role="note">
              <span className="rules-tip__icon" aria-hidden="true"><RotateCw size={22} /></span>
              <div>
                <strong>Tip: spin the board to see every angle.</strong>
                <p>
                  Drag the garden to rotate it, or press <kbd>R</kbd>. Use <kbd>U</kbd> to undo,{" "}
                  <kbd>Y</kbd> to redo, <kbd>N</kbd> to restart and <kbd>M</kbd> to mute music &amp; effects.
                </p>
              </div>
              <Link href="/play" className="rules-tip__link">
                Try it on the board <ArrowRight size={15} />
              </Link>
            </aside>
          </motion.div>
        )}

        {tab === "advanced" && (
          <motion.div
            key="advanced"
            className="rules-panel"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="rules-section-intro">
              <span className="eyebrow eyebrow--purple">Level up your hops</span>
              <h2>Advanced Strategy</h2>
              <p>Six habits that separate a Seedling from a Master gardener.</p>
            </div>
            <div className="strategy-grid">
              {STRATEGY_TIPS.map((tip, index) => {
                const Icon = tip.icon;
                return (
                  <motion.article
                    key={tip.title}
                    className="strategy-card site-glass"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05, duration: 0.32 }}
                    whileHover={{ y: -5 }}
                  >
                    <span className="strategy-card__icon" aria-hidden="true"><Icon size={20} /></span>
                    <h3>{tip.title}</h3>
                    <p>{tip.body}</p>
                  </motion.article>
                );
              })}
            </div>
            <div className="rules-tip rules-tip--strategy site-glass">
              <span className="rules-tip__icon" aria-hidden="true"><Lightbulb size={22} /></span>
              <div>
                <strong>Try it against Master AI</strong>
                <p>Master searches six moves ahead. Beat it once and you are ready for the Global Leaderboard.</p>
              </div>
              <Link href="/play?mode=ai&difficulty=master" className="rules-tip__link">
                Challenge Master <ArrowRight size={15} />
              </Link>
            </div>
          </motion.div>
        )}

        {tab === "video" && (
          <motion.div
            key="video"
            className="rules-panel"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <section className="video-guide site-glass">
              <div className="video-poster" aria-hidden="true">
                <MenuPosterGrid />
                <span className="video-play"><Play size={28} fill="currentColor" /></span>
                <span className="video-length">2:14</span>
                <span className="video-poster__label">Triad in 2 minutes</span>
              </div>
              <div className="video-copy">
                <span className="eyebrow eyebrow--purple">Video guide</span>
                <h2>Watch the three-piece twist in action</h2>
                <p>
                  The animated walkthrough is being polished in the garden shed. In the meantime, the
                  interactive tutorial teaches the exact same flow with a live board — drop three pieces,
                  then hop one into a line of three.
                </p>
                <ul className="video-points">
                  <li><CircleDot size={15} /> Placing versus hopping, shown side by side</li>
                  <li><CircleDot size={15} /> A three-move fork that beats most beginners</li>
                  <li><CircleDot size={15} /> How the threefold-repeat draw works</li>
                </ul>
                <div className="rules-cta__actions">
                  <Link href="/play?tutorial=1" className="cta-btn cta-btn--primary">
                    <MousePointerClick size={17} /> Start Interactive Tutorial
                  </Link>
                  <button type="button" className="cta-btn cta-btn--ghost" onClick={() => setTab("basics")}>
                    Read Rules &amp; Basics
                  </button>
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </div>
    </main>
  );
}

function MenuPosterGrid() {
  return (
    <div className="video-board">
      {Array.from({ length: 9 }).map((_, index) => (
        <span key={index} className={`video-board__cell${index === 0 || index === 4 || index === 8 ? " is-x" : index === 2 || index === 6 ? " is-o" : ""}`}>
          {index === 0 || index === 4 || index === 8 ? "+" : index === 2 || index === 6 ? "O" : ""}
        </span>
      ))}
      <span className="video-board__beam" />
    </div>
  );
}
