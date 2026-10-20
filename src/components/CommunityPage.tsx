"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Globe2, KeyRound, ListChecks, Trophy } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { EASE_OUT_EXPO, HOVER_LIFT } from "@/lib/motion";

const WAYS_TO_PLAY = [
  {
    href: "/play?mode=online&action=room",
    Icon: KeyRound,
    tag: "Private room",
    title: "Invite a friend with a code",
    body: "Create a five-letter room, copy the invite link, and your friend joins straight into the match.",
    cta: "Create a private room",
  },
  {
    href: "/play?mode=online&action=match",
    Icon: Globe2,
    tag: "Quick match",
    title: "Meet someone at your Elo",
    body: "Queue for a live online match. Elo moves after every finished game.",
    cta: "Find a match",
  },
  {
    href: "/leaderboard",
    Icon: Trophy,
    tag: "Leaderboard",
    title: "See who is on top today",
    body: "The ranking table is built from real finished matches — no staged names.",
    cta: "Open the leaderboard",
  },
  {
    href: "/rules",
    Icon: ListChecks,
    tag: "Rules",
    title: "Learn the three-piece twist",
    body: "A three-step visual walkthrough: place three, hop to move, line up three.",
    cta: "Read the rules",
  },
] as const;

/**
 * Community page with no invented activity: no fake friends list, no staged
 * events and no invented online count. It simply points to the real ways
 * players can meet in the garden today.
 */
export default function CommunityPage() {
  const reduced = useReducedMotion();

  return (
    <main className="site-page community-page">
      <SiteHeader />
      <div className="subpage-shell">
        <header className="subpage-hero">
          <span className="eyebrow">Community</span>
          <h1>Grow together</h1>
          <p>
            Triad is quiet by design: no noisy chat feed, just real matches. Here is every way to
            play with someone else right now.
          </p>
        </header>

        <div className="community-grid">
          {WAYS_TO_PLAY.map((way, index) => {
            const Icon = way.Icon;
            return (
              <motion.article
                key={way.title}
                className="community-card"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                transition={
                  reduced
                    ? { duration: 0.15, ease: "easeOut" }
                    : { duration: 0.5, ease: EASE_OUT_EXPO, delay: index * 0.05 }
                }
                whileHover={reduced ? undefined : HOVER_LIFT}
              >
                <span className="community-card__icon" aria-hidden="true">
                  <Icon size={20} />
                </span>
                <span className="eyebrow">{way.tag}</span>
                <h2>{way.title}</h2>
                <p>{way.body}</p>
                <Link href={way.href} className="community-card__link">
                  {way.cta} <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </motion.article>
            );
          })}
        </div>

        <section className="community-note" aria-label="Friends">
          <div>
            <span className="eyebrow">Friends list</span>
            <h2>Nothing staged here</h2>
            <p>
              There is no public activity feed yet. When friends lists arrive they will show real
              accounts only — until then, share a private room code to play together.
            </p>
          </div>
          <Link href="/play?mode=online&action=room" className="cta-btn cta-btn--primary">
            Invite a friend <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </main>
  );
}
