"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Coins, Lock, Sparkles } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { usePlayer } from "@/hooks/usePlayer";
import { EASE_OUT_EXPO, HOVER_LIFT, SPRING_TACTILE, TAP_PRESS } from "@/lib/motion";

type WardrobeItem = {
  id: string;
  name: string;
  type: "Board skin" | "Piece skin" | "Avatar frame";
  tone: "gold" | "pink" | "green" | "blue" | "sage";
  note: string;
  requirement?: string;
};

/**
 * The wardrobe catalogue mirrors the cosmetic item ids that exist in the
 * database inventory schema. Nothing here is for sale yet — the page shows
 * what is equipped on the real player profile and which reward is live.
 */
const ITEMS: WardrobeItem[] = [
  {
    id: "golden-blossom",
    name: "Golden Blossom",
    type: "Board skin",
    tone: "gold",
    note: "The Platinum rank reward for climbing the ladder.",
    requirement: "Reach Platinum — 2,600 Elo",
  },
  {
    id: "cherry-blossom",
    name: "Cherry Blossom",
    type: "Board skin",
    tone: "pink",
    note: "Petal-soft tiles for spring hoppers.",
  },
  {
    id: "moss-velvet",
    name: "Moss Velvet",
    type: "Board skin",
    tone: "green",
    note: "Deep forest felt under fairy lights.",
  },
  {
    id: "classic-gloss",
    name: "Classic Gloss",
    type: "Piece skin",
    tone: "blue",
    note: "The original ceramic finish for X and O.",
  },
  {
    id: "blossom-pop",
    name: "Blossom Pop",
    type: "Piece skin",
    tone: "sage",
    note: "Candy-bright pieces that pop on every hop.",
  },
  {
    id: "sprout-frame",
    name: "Sprout Frame",
    type: "Avatar frame",
    tone: "green",
    note: "A tiny leaf crown for your avatar.",
  },
];

export default function ShopPage() {
  const { player } = usePlayer();
  const reduced = useReducedMotion();

  const ownedLabel = (item: WardrobeItem): string | null => {
    if (!player) return null;
    if (item.type === "Board skin" && player.equippedBoardSkin === item.id) return "Equipped";
    if (item.type === "Piece skin" && player.equippedPieceSkin === item.id) return "Equipped";
    return null;
  };

  return (
    <main className="site-page wardrobe-page">
      <SiteHeader />
      <div className="subpage-shell">
        <header className="subpage-hero">
          <span className="eyebrow">Wardrobe</span>
          <h1>Dress up your garden</h1>
          <p>
            Board skins, piece finishes and avatar frames. Cosmetic only — every piece hops the same.
          </p>
          <div className="wardrobe-wallet">
            <Coins size={15} aria-hidden="true" />
            <strong className="tnum">{player ? player.coins.toLocaleString("en-US") : "—"}</strong>
            <span>coins</span>
            {player && (
              <span className={`wardrobe-tag${player.isGuest ? " wardrobe-tag--guest" : ""}`}>
                {player.isGuest ? "Guest" : `Lv. ${player.level}`}
              </span>
            )}
          </div>
        </header>

        <div className="wardrobe-grid">
          {ITEMS.map((item, index) => {
            const equipped = ownedLabel(item);
            return (
              <motion.article
                key={item.id}
                className={`wardrobe-card wardrobe-card--${item.tone}`}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                transition={
                  reduced
                    ? { duration: 0.15, ease: "easeOut" }
                    : { duration: 0.5, ease: EASE_OUT_EXPO, delay: index * 0.04 }
                }
                whileHover={reduced ? undefined : HOVER_LIFT}
              >
                <div className="wardrobe-swatch" aria-hidden="true">
                  <span className="wardrobe-swatch__x">
                    <svg viewBox="0 0 24 24" fill="none">
                      <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                    </svg>
                  </span>
                  <span className="wardrobe-swatch__o" />
                </div>
                <span className="eyebrow">{item.type}</span>
                <h2>{item.name}</h2>
                <p>{item.note}</p>
                <div className="wardrobe-card__foot">
                  {equipped ? (
                    <span className="wardrobe-equip">
                      <Sparkles size={13} aria-hidden="true" /> {equipped}
                    </span>
                  ) : item.requirement ? (
                    <span className="wardrobe-req">{item.requirement}</span>
                  ) : (
                    <motion.button
                      type="button"
                      className="wardrobe-soon"
                      disabled
                      whileTap={reduced ? undefined : TAP_PRESS}
                      transition={SPRING_TACTILE}
                    >
                      <Lock size={13} aria-hidden="true" /> Coming soon
                    </motion.button>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>

        <div className="subpage-cta">
          <div>
            <strong>Earn coins by playing</strong>
            <p>Every finished match and claimed daily quest grows your coin pile.</p>
          </div>
          <Link href="/play" className="cta-btn cta-btn--primary">
            Play a match <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </main>
  );
}
