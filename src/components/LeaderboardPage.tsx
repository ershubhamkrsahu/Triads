"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BookOpen, Lock, Play, Sparkles } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { LeaderboardEmptyCrest } from "@/components/icons/TriadIcons";
import { useAudio } from "@/providers/AudioProvider";
import {
  EASE_OUT_EXPO,
  HOVER_LIFT,
  OPACITY_FADE,
  SPRING_TACTILE,
  TAP_PRESS,
} from "@/lib/motion";

const UPCOMING_FEATURES = [
  "Seasonal Elo Tiers",
  "Global & Regional Standings",
  "Friend Leagues",
  "Crown Rewards",
] as const;

export default function LeaderboardPage() {
  const reduced = useReducedMotion();
  const { playChime } = useAudio();
  const [jiggleKey, setJiggleKey] = useState(0);

  return (
    <main className="site-page leaderboard-page">
      <SiteHeader />

      <div className="lb-shell lb-soon-shell">
        <motion.section
          className="lb-stoneware-sheet lb-soon-card"
          aria-labelledby="lb-soon-title"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.97 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          transition={reduced ? OPACITY_FADE : { duration: 0.48, ease: EASE_OUT_EXPO }}
        >
          <div className="lb-soon-badge">
            <Lock size={12} aria-hidden="true" />
            <span>Locked · Coming Soon</span>
          </div>

          <button
            type="button"
            className="lb-soon-emblem"
            aria-label="Locked Leaderboard emblem — click to rattle"
            onClick={() => {
              playChime("invalid");
              setJiggleKey((k) => k + 1);
            }}
          >
            {!reduced && (
              <>
                <motion.span
                  className="lb-soon-halo"
                  aria-hidden="true"
                  animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.35, 0.72, 0.35] }}
                  transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
                />
                <motion.span
                  className="lb-soon-spark lb-soon-spark--1"
                  aria-hidden="true"
                  animate={{ y: [-4, 5, -4], rotate: [0, 12, 0], opacity: [0.7, 1, 0.7] }}
                  transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                >
                  <Sparkles size={14} />
                </motion.span>
                <motion.span
                  className="lb-soon-spark lb-soon-spark--2"
                  aria-hidden="true"
                  animate={{ y: [5, -4, 5], rotate: [0, -14, 0], opacity: [0.6, 1, 0.6] }}
                  transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
                >
                  +
                </motion.span>
                <motion.span
                  className="lb-soon-spark lb-soon-spark--3"
                  aria-hidden="true"
                  animate={{ y: [-3, 4, -3], scale: [0.9, 1.15, 0.9], opacity: [0.65, 1, 0.65] }}
                  transition={{ duration: 2.9, repeat: Infinity, ease: "easeInOut", delay: 0.7 }}
                >
                  ○
                </motion.span>
              </>
            )}

            <motion.div
              key={jiggleKey}
              className="lb-soon-crest-wrap"
              animate={
                reduced
                  ? undefined
                  : jiggleKey > 0
                    ? {
                        rotate: [0, -8, 8, -5, 4, 0],
                        y: [-2, -6, -1],
                      }
                    : { y: [-3, 3, -3] }
              }
              transition={
                jiggleKey > 0
                  ? { duration: 0.42, ease: "easeOut" }
                  : { duration: 3.6, repeat: Infinity, ease: "easeInOut" }
              }
            >
              <LeaderboardEmptyCrest className="lb-soon-crest" />
              <motion.span
                className="lb-soon-lock-pill"
                aria-hidden="true"
                animate={
                  reduced
                    ? undefined
                    : jiggleKey > 0
                      ? { rotate: [0, -16, 16, -8, 0], scale: [1, 1.16, 1] }
                      : { rotate: [-4, 4, -4] }
                }
                transition={
                  jiggleKey > 0
                    ? { duration: 0.36 }
                    : { duration: 2.8, repeat: Infinity, ease: "easeInOut" }
                }
              >
                <Lock size={15} />
              </motion.span>
            </motion.div>

            <motion.span
              className="lb-soon-shadow"
              aria-hidden="true"
              animate={reduced ? undefined : { scaleX: [0.92, 1.06, 0.92], opacity: [0.22, 0.34, 0.22] }}
              transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
            />
          </button>

          <h1 id="lb-soon-title" className="lb-soon-title font-title">
            Leaderboard Coming Soon
          </h1>
          <p className="lb-soon-copy">
            Seasonal global standings, verified Elo tiers, and friend rankings are being tuned in
            the garden workshop.
          </p>

          <div className="lb-soon-chips" aria-label="Upcoming leaderboard features">
            {UPCOMING_FEATURES.map((feature, index) => (
              <motion.span
                key={feature}
                className="lb-soon-chip"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                transition={
                  reduced
                    ? OPACITY_FADE
                    : { ...SPRING_TACTILE, delay: 0.14 + index * 0.055 }
                }
              >
                {feature}
              </motion.span>
            ))}
          </div>

          <div className="lb-soon-actions">
            <motion.span
              whileHover={reduced ? undefined : HOVER_LIFT}
              whileTap={reduced ? undefined : TAP_PRESS}
              transition={SPRING_TACTILE}
            >
              <Link
                href="/play?mode=ai&difficulty=seedling"
                className="rules-btn rules-btn--primary"
                onClick={() => playChime("pop")}
              >
                <Play size={14} fill="currentColor" aria-hidden="true" /> Play a Match
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </motion.span>
            <Link href="/rules" className="rules-btn rules-btn--ghost">
              <BookOpen size={14} aria-hidden="true" /> Read Rules
            </Link>
          </div>
        </motion.section>
      </div>
    </main>
  );
}
