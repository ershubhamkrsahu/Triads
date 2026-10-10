"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Coins, Lock, Sparkles, Store } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { usePlayer } from "@/hooks/usePlayer";

const ITEMS = [
  { name: "Golden Blossom", type: "Board skin", price: "Season reward", tone: "gold", note: "Reach Platinum at 2,600 Elo in Season 1" },
  { name: "Cherry Blossom", type: "Board skin", price: "1,200", tone: "pink", note: "Petal-soft tiles for spring hoppers" },
  { name: "Moss Velvet", type: "Board skin", price: "900", tone: "green", note: "Deep forest felt under fairy lights" },
  { name: "Blossom Pop", type: "Piece skin", price: "650", tone: "purple", note: "Candy-gloss pieces that pop on every hop" },
  { name: "Koi Swirl", type: "Piece skin", price: "800", tone: "blue", note: "Rippling garden-pond patterns" },
  { name: "Sprout Frame", type: "Avatar frame", price: "400", tone: "green", note: "A tiny leaf crown for your avatar" },
];

export default function ShopPage() {
  const { player } = usePlayer();
  return (
    <main className="site-page shop-page garden-sky">
      <div className="menu-aurora" aria-hidden="true">
        <span className="menu-blob menu-blob--one" />
        <span className="menu-blob menu-blob--two" />
      </div>
      <SiteHeader active="shop" />
      <div className="subpage-shell">
        <header className="subpage-hero">
          <span className="eyebrow eyebrow--purple"><Store size={14} /> Garden shop</span>
          <h1>Dress up your garden</h1>
          <p>Board skins, piece finishes and avatar frames. Cosmetic only — every piece hops the same.</p>
          <div className="subpage-wallet site-glass-soft">
            <Coins size={16} /> <strong>{player?.coins.toLocaleString("en-US") ?? "250"}</strong> coins
            {player && !player.isGuest ? (
              <span className="you-tag">Lv. {player.level}</span>
            ) : (
              <span className="guest-tag">Guest</span>
            )}
          </div>
        </header>
        <div className="shop-grid">
          {ITEMS.map((item, index) => (
            <motion.article
              key={item.name}
              className={`shop-card site-glass shop-card--${item.tone}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              whileHover={{ y: -6 }}
            >
              <div className={`shop-swatch shop-swatch--${item.tone}`} aria-hidden="true">
                <span>+</span><span>O</span>
              </div>
              <span className="eyebrow">{item.type}</span>
              <h2>{item.name}</h2>
              <p>{item.note}</p>
              <div className="shop-card__foot">
                <span className="shop-price">
                  {item.price === "Season reward" ? <><Sparkles size={14} /> {item.price}</> : <><Coins size={14} /> {item.price}</>}
                </span>
                <button type="button" className="shop-buy" disabled>
                  <Lock size={13} /> Coming soon
                </button>
              </div>
            </motion.article>
          ))}
        </div>
        <div className="subpage-cta site-glass">
          <div>
            <strong>Earn coins by playing</strong>
            <p>Every finished match and claimed daily quest grows your coin pile.</p>
          </div>
          <Link href="/play" className="cta-btn cta-btn--primary">
            Play a match <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </main>
  );
}
