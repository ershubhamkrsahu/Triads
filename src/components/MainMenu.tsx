"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  CalendarClock,
  Check,
  ChevronDown,
  Coins,
  Crown,
  DoorOpen,
  Flame,
  Gift,
  Globe2,
  PartyPopper,
  Sparkles,
  Star,
  Swords,
  Target,
  Trophy,
  Users,
} from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import MenuGarden from "@/components/MenuGarden";
import TriadAvatar from "@/components/TriadAvatar";
import { usePlayer } from "@/hooks/usePlayer";
import { daysUntilSeasonEnd } from "@/lib/ranks";
import type { QuestView } from "@/lib/player-types";

interface LeaderRow {
  id: string;
  rank: number;
  username: string;
  image: string | null;
  elo: number;
  level: number;
  winRate: number;
  favoritePiece: string;
  isYou?: boolean;
}

const FALLBACK_TOP: LeaderRow[] = [
  { id: "seed-sakura", rank: 1, username: "Sakura_V", image: null, elo: 2840, level: 24, winRate: 74, favoritePiece: "O" },
  { id: "seed-hexa", rank: 2, username: "HexaHop", image: null, elo: 2690, level: 22, winRate: 68, favoritePiece: "X" },
  { id: "seed-pebble", rank: 3, username: "Pebble_King", image: null, elo: 2580, level: 20, winRate: 65, favoritePiece: "X" },
];

const FALLBACK_FRIENDS = [
  { id: "f1", username: "Sakura_V", elo: 2840, status: "In a ranked match" },
  { id: "f2", username: "HexaHop", elo: 2690, status: "Hosting a private room" },
  { id: "f3", username: "MossMage", elo: 2410, status: "Practicing vs. Master AI" },
  { id: "f4", username: "Pebble_King", elo: 2580, status: "On the leaderboard" },
];

const QUEST_ICONS: Record<string, typeof Trophy> = {
  WIN_ONLINE_1: Trophy,
  HOP_5_PIECES: Target,
  PLAY_3_MATCHES: Swords,
};

const QUEST_TONES: Record<string, string> = {
  WIN_ONLINE_1: "quest-row--gold",
  HOP_5_PIECES: "quest-row--purple",
  PLAY_3_MATCHES: "quest-row--green",
};

const MODE_CARDS = [
  {
    key: "local",
    href: "/play?mode=local",
    title: "Local 2-Player",
    blurb: "Pass & play on one screen",
    accent: "blue",
    icon: Users,
    badge: null as string | null,
    cta: "Play together",
  },
  {
    key: "ai",
    href: "/play?mode=ai&difficulty=gardener",
    title: "VS Computer",
    blurb: "3 difficulty levels: Seedling, Gardener, Master",
    accent: "green",
    icon: Bot,
    badge: null,
    cta: "Pick a rival",
  },
  {
    key: "online",
    href: "/play?mode=online&action=match",
    title: "Play Online",
    blurb: "Quick-match a gardener at your Elo",
    accent: "purple",
    icon: Globe2,
    badge: "Live",
    cta: "Find a match",
  },
  {
    key: "private",
    href: "/play?mode=online&action=room",
    title: "Private Room",
    blurb: "Share a 5-letter code with a friend",
    accent: "amber",
    icon: DoorOpen,
    badge: "Party Invite",
    cta: "Create a room",
  },
];

function QuestsContent({
  quests,
  onClaim,
  claimingId,
  claimError,
}: {
  quests: QuestView[];
  onClaim: (id: string) => void;
  claimingId: string | null;
  claimError: string | null;
}) {
  return (
    <div className="quests-content">
      {quests.length === 0 ? (
        <div className="quest-skeletons" aria-hidden="true">
          <span /><span /><span />
        </div>
      ) : (
        <ul className="quest-list">
          {quests.map((quest) => {
            const Icon = QUEST_ICONS[quest.key] ?? Star;
            const tone = QUEST_TONES[quest.key] ?? "quest-row--green";
            const pct = Math.min(100, Math.round((quest.progress / Math.max(1, quest.target)) * 100));
            const canClaim = quest.completed && !quest.claimed;
            return (
              <li key={quest.id} className={`quest-row ${tone} ${quest.completed ? "is-complete" : ""}`}>
                <div className="quest-row__top">
                  <span className="quest-row__icon" aria-hidden="true"><Icon size={16} /></span>
                  <div className="quest-row__text">
                    <strong>{quest.title}</strong>
                    <small>{quest.description}</small>
                  </div>
                  <span className="quest-row__count">{Math.min(quest.progress, quest.target)}/{quest.target}</span>
                </div>
                <div className="quest-row__bottom">
                  <div
                    className="quest-bar"
                    role="progressbar"
                    aria-label={quest.title}
                    aria-valuemin={0}
                    aria-valuemax={quest.target}
                    aria-valuenow={Math.min(quest.progress, quest.target)}
                  >
                    <span style={{ width: `${pct}%` }} />
                  </div>
                  <div className="quest-rewards">
                    <span className="reward-chip reward-chip--xp"><Sparkles size={11} /> {quest.xpReward} XP</span>
                    <span className="reward-chip reward-chip--coin"><Coins size={11} /> {quest.coinReward}</span>
                  </div>
                  {canClaim ? (
                    <button
                      type="button"
                      className="claim-btn"
                      disabled={claimingId === quest.id}
                      onClick={() => onClaim(quest.id)}
                    >
                      {claimingId === quest.id ? "Claiming…" : "Claim"}
                    </button>
                  ) : quest.claimed ? (
                    <span className="claimed-tag"><Check size={12} /> Claimed</span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {claimError && <p className="claim-error" role="alert">{claimError}</p>}
      <div className="event-list">
        <div className="event-row">
          <span className="event-row__icon event-row__icon--gold"><Flame size={15} /></span>
          <div>
            <strong>Garden Bloom Festival</strong>
            <small>Double XP on ranked wins this weekend</small>
          </div>
          <span className="event-tag">Live</span>
        </div>
        <div className="event-row">
          <span className="event-row__icon event-row__icon--pink"><Gift size={15} /></span>
          <div>
            <strong>Blossom Rush</strong>
            <small>Claim 3 daily quests for a bonus coin sprout</small>
          </div>
          <span className="event-tag event-tag--soft">2d left</span>
        </div>
      </div>
    </div>
  );
}

function FriendsContent({
  friends,
  signedIn,
}: {
  friends: typeof FALLBACK_FRIENDS;
  signedIn: boolean;
}) {
  return (
    <div className="friends-content">
      <div className="online-now">
        <span className="live-dot" aria-hidden="true" />
        {friends.length} friends online now
      </div>
      <ul className="friend-list">
        {friends.slice(0, 4).map((friend) => (
          <li key={friend.id} className="friend-row">
            <span className="friend-row__avatar">
              <TriadAvatar username={friend.username} size="sm" />
              <i className="friend-online" aria-hidden="true" />
            </span>
            <div className="friend-row__text">
              <strong>{friend.username}</strong>
              <small>{friend.status}</small>
            </div>
            <span className="friend-row__elo">{friend.elo.toLocaleString("en-US")}</span>
          </li>
        ))}
      </ul>
      {!signedIn && (
        <p className="friends-hint">Sign in to see which of your Triad friends are online.</p>
      )}
    </div>
  );
}

function LeaderPeekContent({ top, me }: { top: LeaderRow[]; me?: LeaderRow | null }) {
  return (
    <div className="peek-content">
      <ul className="peek-list">
        {top.map((entry) => (
          <li key={entry.id} className={`peek-row${entry.rank === 1 ? " peek-row--first" : ""}${entry.isYou ? " is-you" : ""}`}>
            <span className={`peek-rank peek-rank--${entry.rank}`}>
              {entry.rank === 1 ? <Crown size={14} /> : `#${entry.rank}`}
            </span>
            <TriadAvatar username={entry.username} image={entry.image} size="sm" />
            <div className="peek-row__text">
              <strong>
                {entry.username}
                {entry.rank === 1 && <em className="top-seed-tag">Top Seed</em>}
                {entry.isYou && <em className="you-tag">You</em>}
              </strong>
              <small>{entry.elo.toLocaleString("en-US")} Elo • {entry.winRate}% WR</small>
            </div>
          </li>
        ))}
      </ul>
      {me && me.rank > 3 && (
        <div className="peek-you">
          <span className="peek-rank">#{me.rank}</span>
          <TriadAvatar username={me.username} image={me.image} size="sm" />
          <div className="peek-row__text">
            <strong>{me.username} <em className="you-tag">You</em></strong>
            <small>{me.elo.toLocaleString("en-US")} Elo • {me.winRate}% WR</small>
          </div>
        </div>
      )}
      <Link href="/leaderboard" className="peek-link">
        View full leaderboard <ArrowRight size={14} />
      </Link>
    </div>
  );
}

function WidgetShell({
  title,
  icon,
  action,
  children,
  className = "",
}: {
  title: string;
  icon: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.section
      className={`menu-widget site-glass ${className}`}
      whileHover={{ y: -3 }}
      transition={{ type: "spring", stiffness: 320, damping: 26 }}
    >
      <div className="menu-widget__head">
        <h2 className="menu-widget__title">
          <span className="menu-widget__icon" aria-hidden="true">{icon}</span>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </motion.section>
  );
}

export default function MainMenu() {
  const { player, quests, claimQuest, openSignIn } = usePlayer();
  const [top, setTop] = useState<LeaderRow[]>(FALLBACK_TOP);
  const [me, setMe] = useState<LeaderRow | null>(null);
  const [friends, setFriends] = useState(FALLBACK_FRIENDS);
  const [daysLeft, setDaysLeft] = useState(14);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

  useEffect(() => {
    queueMicrotask(() => setDaysLeft(daysUntilSeasonEnd()));
    let cancelled = false;
    void fetch("/api/leaderboard?filter=global&pageSize=3", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { entries?: LeaderRow[]; me?: LeaderRow | null } | null) => {
        if (cancelled || !data) return;
        if (data.entries && data.entries.length >= 3) setTop(data.entries.slice(0, 3));
        if (data.me) setMe(data.me);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [player?.id, player?.wins]);

  useEffect(() => {
    if (!player || player.isGuest) return;
    let cancelled = false;
    void fetch("/api/leaderboard?filter=friends&pageSize=8", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { entries?: LeaderRow[] } | null) => {
        if (cancelled || !data?.entries) return;
        const others = data.entries.filter((entry) => !entry.isYou && entry.id !== player.id);
        if (others.length > 0) {
          setFriends(
            others.slice(0, 4).map((entry, index) => ({
              id: entry.id,
              username: entry.username,
              elo: entry.elo,
              status:
                index === 0
                  ? "In a ranked match"
                  : index === 1
                    ? "Hosting a private room"
                    : index === 2
                      ? "Practicing vs. Master AI"
                      : "Online in the garden",
            }))
          );
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [player]);

  const handleClaim = useCallback(
    async (questId: string) => {
      setClaimingId(questId);
      setClaimError(null);
      const result = await claimQuest(questId);
      setClaimingId(null);
      if (!result.ok) setClaimError(result.error ?? "Could not claim quest.");
    },
    [claimQuest]
  );

  const signedIn = Boolean(player && !player.isGuest);
  const completedCount = useMemo(
    () => quests.filter((quest) => quest.completed && !quest.claimed).length,
    [quests]
  );

  const questsNode = (
    <QuestsContent
      quests={quests}
      onClaim={(id) => void handleClaim(id)}
      claimingId={claimingId}
      claimError={claimError}
    />
  );

  return (
    <main className="site-page menu-page garden-sky">
      <div className="menu-aurora" aria-hidden="true">
        <span className="menu-blob menu-blob--one" />
        <span className="menu-blob menu-blob--two" />
        <span className="menu-blob menu-blob--three" />
        <span className="menu-pollen menu-pollen--one" />
        <span className="menu-pollen menu-pollen--two" />
        <span className="menu-pollen menu-pollen--three" />
      </div>

      <SiteHeader active={null} />

      <div className="menu-shell">
        <section className="menu-hero" aria-labelledby="menu-title">
          <motion.div
            className="menu-hero__eyebrow-row"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <span className="menu-badge-pill">
              <span className="live-dot" aria-hidden="true" /> Season 1 • Garden Bloom
            </span>
          </motion.div>

          <motion.div
            className="menu-title-wrap"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 180, damping: 18 }}
          >
            <span className="menu-piece menu-piece--x" aria-hidden="true">+</span>
            <span className="menu-piece menu-piece--o" aria-hidden="true">O</span>
            <h1 id="menu-title" className="menu-title triad-title-3d">
              TRIAD
            </h1>
          </motion.div>
          <span className="menu-subtitle">The Three-Piece Twist</span>
          <p className="menu-tagline">
            Tic-tac-toe grew a garden — place three pieces, then hop them into a winning line.
          </p>
        </section>

        <div className="menu-layout">
          <div className="menu-main">
            <MenuGarden />

            <section className="menu-modes" aria-labelledby="menu-modes-title">
              <div className="menu-section-head">
                <div>
                  <span className="eyebrow">Pick a patch</span>
                  <h2 id="menu-modes-title">Choose your game</h2>
                </div>
                <span className="menu-section-hint">
                  <Sparkles size={14} /> Every mode counts toward daily quests
                </span>
              </div>
              <div className="mode-grid">
                {MODE_CARDS.map((card, index) => {
                  const Icon = card.icon;
                  return (
                    <motion.div
                      key={card.key}
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.08 + index * 0.07, duration: 0.38 }}
                      whileHover={{ y: -6, scale: 1.015 }}
                      whileTap={{ scale: 0.985 }}
                      className="mode-card-wrap"
                    >
                      <Link href={card.href} className={`mode-card mode-card--${card.accent}`}>
                        <span className="mode-card__top">
                          <span className="mode-card__icon" aria-hidden="true"><Icon size={22} /></span>
                          {card.badge && (
                            <span className={`mode-badge mode-badge--${card.accent}`}>
                              {card.key === "online" && <i className="live-dot" aria-hidden="true" />}
                              {card.badge}
                            </span>
                          )}
                        </span>
                        <span className="mode-card__body">
                          <strong className="mode-card__title">{card.title}</strong>
                          <span className="mode-card__blurb">{card.blurb}</span>
                        </span>
                        <span className="mode-card__cta">
                          {card.cta} <ArrowRight size={15} />
                        </span>
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
            </section>

            <section className="menu-mobile-widgets" aria-label="Quests, friends and leaderboard">
              <details className="mobile-accordion site-glass" open>
                <summary>
                  <span className="mobile-accordion__title"><Sparkles size={16} /> Daily Quests &amp; Events</span>
                  {completedCount > 0 && <span className="accordion-badge">{completedCount} ready</span>}
                  <ChevronDown size={17} className="accordion-chevron" />
                </summary>
                <div className="mobile-accordion__body">{questsNode}</div>
              </details>
              <details className="mobile-accordion site-glass">
                <summary>
                  <span className="mobile-accordion__title"><Users size={16} /> Active Online Friends</span>
                  <span className="accordion-badge accordion-badge--green">{friends.length} online</span>
                  <ChevronDown size={17} className="accordion-chevron" />
                </summary>
                <div className="mobile-accordion__body">
                  <FriendsContent friends={friends} signedIn={signedIn} />
                </div>
              </details>
              <details className="mobile-accordion site-glass">
                <summary>
                  <span className="mobile-accordion__title"><Trophy size={16} /> Leaderboard Sneak Peek</span>
                  <span className="accordion-badge accordion-badge--gold">#1 Top Seed</span>
                  <ChevronDown size={17} className="accordion-chevron" />
                </summary>
                <div className="mobile-accordion__body">
                  <LeaderPeekContent top={top} me={me} />
                </div>
              </details>
            </section>
          </div>

          <aside className="menu-aside" aria-label="Garden widgets">
            <WidgetShell
              title="Daily Quests & Events"
              icon={<Target size={17} />}
              className="menu-widget--quests"
              action={<span className="widget-reset"><CalendarClock size={12} /> Resets 00:00 UTC</span>}
            >
              {questsNode}
            </WidgetShell>

            <div className="menu-aside__grid">
              <WidgetShell
                title="Active Online Friends"
                icon={<Users size={17} />}
                className="menu-widget--friends"
              >
                <FriendsContent friends={friends} signedIn={signedIn} />
              </WidgetShell>
              <WidgetShell
                title="Leaderboard Sneak Peek"
                icon={<Trophy size={17} />}
                className="menu-widget--peek"
                action={<span className="widget-season-tag">Season 1</span>}
              >
                <LeaderPeekContent top={top} me={me} />
              </WidgetShell>
            </div>
          </aside>
        </div>

        <motion.section
          className="season-banner site-glass"
          aria-label="Season 1 Garden Bloom"
          whileHover={{ y: -3 }}
          transition={{ type: "spring", stiffness: 300, damping: 24 }}
        >
          <div className="season-banner__main">
            <span className="season-banner__icon" aria-hidden="true"><PartyPopper size={24} /></span>
            <div>
              <span className="eyebrow eyebrow--gold">Current season</span>
              <h2>Season 1: Garden Bloom</h2>
              <p>
                Climb to <strong>Platinum Rank I</strong> at 2,600 Elo to unlock the{" "}
                <strong>&ldquo;Golden Blossom&rdquo;</strong> board skin before the garden resets.
              </p>
            </div>
          </div>
          <div className="season-banner__side">
            <div className="season-count">
              <strong>{daysLeft}</strong>
              <span>days remaining</span>
            </div>
            {signedIn && player ? (
              <Link href="/leaderboard" className="season-cta">
                {player.rankLabel} • {player.elo.toLocaleString("en-US")} Elo <ArrowRight size={15} />
              </Link>
            ) : (
              <button type="button" className="season-cta" onClick={() => openSignIn("header")}>
                Sign in to climb <ArrowRight size={15} />
              </button>
            )}
          </div>
        </motion.section>

        <footer className="menu-footer">
          <span>Triad — The Three-Piece Twist</span>
          <span className="menu-footer__links">
            <Link href="/rules">How to Play</Link>
            <Link href="/leaderboard">Leaderboard</Link>
            <Link href="/play">Play now</Link>
          </span>
        </footer>
      </div>
    </main>
  );
}
