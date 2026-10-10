"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, CalendarHeart, MessageCircle, PartyPopper, Sparkles, Users } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import TriadAvatar from "@/components/TriadAvatar";

const FRIENDS = ["Sakura_V", "HexaHop", "Pebble_King", "MossMage", "KoiKnight", "FernGale"];

export default function CommunityPage() {
  return (
    <main className="site-page community-page garden-sky">
      <div className="menu-aurora" aria-hidden="true">
        <span className="menu-blob menu-blob--one" />
        <span className="menu-blob menu-blob--two" />
      </div>
      <SiteHeader active="community" />
      <div className="subpage-shell">
        <header className="subpage-hero">
          <span className="eyebrow eyebrow--purple"><Users size={14} /> Garden community</span>
          <h1>Grow together</h1>
          <p>Season events, friendly rivals and the gardeners online right now.</p>
        </header>
        <div className="community-grid">
          <motion.section className="community-card site-glass" whileHover={{ y: -5 }}>
            <span className="community-icon community-icon--gold"><PartyPopper size={22} /></span>
            <span className="eyebrow eyebrow--gold">Live event</span>
            <h2>Garden Bloom Festival</h2>
            <p>Double XP on every ranked online win all weekend. Look for the golden bloom badge after your match.</p>
            <div className="community-meta"><CalendarHeart size={15} /> Ends in 2 days</div>
            <Link href="/play?mode=online&action=match" className="cta-btn cta-btn--primary">
              Jump into ranked <ArrowRight size={15} />
            </Link>
          </motion.section>
          <motion.section className="community-card site-glass" whileHover={{ y: -5 }}>
            <span className="community-icon community-icon--purple"><Sparkles size={22} /></span>
            <span className="eyebrow eyebrow--purple">This week&apos;s challenge</span>
            <h2>Hop Club</h2>
            <p>Complete your Hop 5 pieces daily quest three days in a row to earn the Sprout avatar frame.</p>
            <div className="community-meta"><MessageCircle size={15} /> 1,284 gardeners hopping</div>
            <Link href="/play?mode=local" className="cta-btn cta-btn--ghost">
              Practice hops <ArrowRight size={15} />
            </Link>
          </motion.section>
        </div>
        <section className="community-friends site-glass">
          <div className="community-friends__head">
            <div>
              <span className="eyebrow eyebrow--purple">Around the garden</span>
              <h2>Gardeners online</h2>
            </div>
            <span className="online-now"><span className="live-dot" /> 4,812 online</span>
          </div>
          <ul className="community-friend-grid">
            {FRIENDS.map((name, index) => (
              <li key={name}>
                <span className="friend-row__avatar">
                  <TriadAvatar username={name} size="md" />
                  <i className="friend-online" aria-hidden="true" />
                </span>
                <strong>{name}</strong>
                <small>{["Ranked ladder", "Private room", "Vs Master AI", "Daily quests", "Ranked ladder", "Practicing hops"][index]}</small>
              </li>
            ))}
          </ul>
        </section>
        <div className="subpage-cta site-glass">
          <div>
            <strong>Invite a friend to a private room</strong>
            <p>Share a five-letter room code — they join in one tap as Player O.</p>
          </div>
          <Link href="/play?mode=online&action=invite" className="cta-btn cta-btn--primary">
            Create &amp; invite <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </main>
  );
}
