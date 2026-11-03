"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronDown, Coins, Swords, Target, Trophy, X } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import MenuGarden from "@/components/MenuGarden";
import { usePlayer } from "@/hooks/usePlayer";
import { useAudio } from "@/providers/AudioProvider";
import { AI_DIFFICULTIES } from "@/lib/game";
import type { QuestView } from "@/lib/player-types";
import {
  EASE_OUT_EXPO,
  ENTRANCE,
  HOVER_LIFT,
  OPACITY_FADE,
  SPRING_TACTILE,
  TAP_PRESS,
  panelReveal,
} from "@/lib/motion";

/* ---------- Bespoke dock icons ---------- */

function LocalPlayIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="10" cy="10.5" r="3.4" />
      <path d="M4.4 24.2c.6-4.2 2.9-6.3 5.6-6.3s5 2.1 5.6 6.3" />
      <circle cx="22" cy="10.5" r="3.4" />
      <path d="M16.4 24.2c.6-4.2 2.9-6.3 5.6-6.3s5 2.1 5.6 6.3" />
      <path d="M13.2 16.6c1.5 1 4.1 1 5.6 0" />
    </svg>
  );
}

function GardenAiIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M16 27V13.5" />
      <path d="M16 19.2c-5 0-8-2.7-8-7.2 4.7 0 8 2.3 8 7.2Z" />
      <path d="M16 15c0-4.8 3.1-7.8 8.2-7.8 0 4.9-2.9 7.8-8.2 7.8Z" />
      <path d="M11 27h10" />
      <path d="M25.4 19.4v4M23.4 21.4h4" />
    </svg>
  );
}

function QuickMatchIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <rect x="3.5" y="3.5" width="25" height="25" rx="7.5" />
      <path d="m10.6 10.6 4.6 4.6m0-4.6-4.6 4.6" />
      <circle cx="20.8" cy="20.8" r="3.4" />
      <path d="M10.5 21.4h5M16 10.6h5" opacity=".45" />
    </svg>
  );
}

function PrivateRoomIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="11.2" cy="12.8" r="5.6" />
      <path d="m15.4 17 10.2 10.2" />
      <path d="m21.2 22.8 2.8-2.8M24.2 25.8l2.4-2.4" />
    </svg>
  );
}

const QUEST_ICONS: Record<string, typeof Trophy> = {
  WIN_ONLINE_1: Trophy,
  HOP_5_PIECES: Target,
  PLAY_3_MATCHES: Swords,
};

/* ---------- Daily quests (real DB data only) ---------- */

function QuestList({
  quests,
  ready,
  claimingId,
  claimError,
  onClaim,
}: {
  quests: QuestView[];
  ready: boolean;
  claimingId: string | null;
  claimError: string | null;
  onClaim: (id: string) => void;
}) {
  if (quests.length === 0) {
    return (
      <p className="quest-empty">
        {ready ? "No quests today. Fresh quests arrive each day." : "Loading today's quests…"}
      </p>
    );
  }
  return (
    <>
      <ul className="quest-list">
        {quests.map((quest) => {
          const Icon = QUEST_ICONS[quest.key] ?? Target;
          const pct = Math.min(100, Math.round((quest.progress / Math.max(1, quest.target)) * 100));
          const canClaim = quest.completed && !quest.claimed;
          const shownProgress = Math.min(quest.progress, quest.target);
          return (
            <li key={quest.id} className={`quest-row${quest.completed ? " is-complete" : ""}${quest.claimed ? " is-claimed" : ""}`}>
              <div className="quest-row__top">
                <span className="quest-row__icon" aria-hidden="true"><Icon size={15} /></span>
                <div className="quest-row__text">
                  <strong>{quest.title}</strong>
                  <small>{quest.description}</small>
                </div>
                <span className="quest-row__count tnum">{shownProgress}/{quest.target}</span>
              </div>
              <div className="quest-row__bottom">
                <div
                  className="quest-bar"
                  role="progressbar"
                  aria-label={quest.title}
                  aria-valuemin={0}
                  aria-valuemax={quest.target}
                  aria-valuenow={shownProgress}
                >
                  <span style={{ width: `${pct}%` }} />
                </div>
                <div className="quest-rewards tnum">
                  <span className="reward-chip">{quest.xpReward} XP</span>
                  <span className="reward-chip"><Coins size={10} aria-hidden="true" /> {quest.coinReward}</span>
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
                  <span className="claimed-tag"><Check size={12} aria-hidden="true" /> Claimed</span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {claimError && <p className="claim-error" role="alert">{claimError}</p>}
    </>
  );
}

/* ---------- Mode dock ---------- */

type ModeKey = "local" | "ai" | "match" | "room";

const MODE_ORDER: Array<{
  key: Exclude<ModeKey, "ai">;
  title: string;
  sub: string;
  href: string;
  tone: string;
  Icon: () => React.JSX.Element;
}> = [
  { key: "local", title: "Play Local", sub: "Pass & play", href: "/play?mode=local", tone: "wood", Icon: LocalPlayIcon },
  { key: "match", title: "Quick Match", sub: "Live online", href: "/play?mode=online&action=match", tone: "cobalt", Icon: QuickMatchIcon },
  { key: "room", title: "Private Room", sub: "Invite with a code", href: "/play?mode=online", tone: "clay", Icon: PrivateRoomIcon },
];

function DockTileFace({
  title,
  sub,
  icon,
  trailing,
}: {
  title: string;
  sub: string;
  icon: React.ReactNode;
  trailing?: React.ReactNode;
}) {
  return (
    <span className="dock-tile__face">
      <span className="dock-tile__icon" aria-hidden="true">{icon}</span>
      <span className="dock-tile__copy">
        <strong className="dock-tile__title">{title}</strong>
        <span className="dock-tile__sub">{sub}</span>
      </span>
      {trailing}
    </span>
  );
}

export default function MainMenu() {
  const { quests, claimQuest, ready } = usePlayer();
  const { playChime } = useAudio();
  const reduced = useReducedMotion();
  const [aiOpen, setAiOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const dockLayerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aiOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAiOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (dockLayerRef.current && !dockLayerRef.current.contains(event.target as Node)) {
        setAiOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [aiOpen]);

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

  const claimable = useMemo(
    () => quests.filter((quest) => quest.completed && !quest.claimed).length,
    [quests]
  );

  const containerVariants = {
    hidden: {},
    show: {
      transition: {
        staggerChildren: reduced ? 0 : ENTRANCE.dockStagger,
        delayChildren: reduced ? 0 : ENTRANCE.dock,
      },
    },
  };

  const tileVariants = reduced
    ? {
        hidden: { opacity: 0 },
        show: { opacity: 1, transition: { duration: 0.15, ease: "easeOut" as const } },
      }
    : {
        hidden: { opacity: 0, y: 16 },
        show: { opacity: 1, y: 0, transition: { duration: 0.44, ease: EASE_OUT_EXPO } },
      };

  const titleReveal = reduced
    ? OPACITY_FADE
    : { duration: 0.7, ease: EASE_OUT_EXPO, delay: ENTRANCE.title };
  const trayReveal = panelReveal(reduced);

  return (
    <main className="menu-scene">
      <motion.div
        className="menu-scene__canvas"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={reduced ? OPACITY_FADE : { duration: 0.55, ease: "easeOut" }}
      >
        <MenuGarden onFigurinePoke={() => playChime("poke")} />
      </motion.div>

      <SiteHeader entranceDelay={ENTRANCE.header} />

      <section className="menu-editorial" aria-labelledby="menu-title">
        <motion.h1
          id="menu-title"
          className="menu-title"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={titleReveal}
        >
          TRIAD
        </motion.h1>
        <motion.p
          className="menu-subtitle"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduced ? OPACITY_FADE : { duration: 0.55, ease: EASE_OUT_EXPO, delay: ENTRANCE.title + 0.08 }}
        >
          THE THREE-PIECE TWIST
        </motion.p>
      </section>

      <button
        type="button"
        className="quest-toggle"
        aria-expanded={questsOpen}
        aria-controls="daily-quests"
        onClick={() => {
          playChime("click");
          setQuestsOpen((value) => !value);
        }}
      >
        <Target size={15} aria-hidden="true" />
        <span>Quests</span>
        {claimable > 0 && <i className="quest-toggle__dot tnum">{claimable}</i>}
      </button>

      <aside id="daily-quests" className={`quest-dock${questsOpen ? " is-open" : ""}`} aria-label="Daily quests">
        <div className="quest-dock__head">
          <span className="quest-dock__title"><Target size={15} aria-hidden="true" /> Daily quests</span>
          <button
            type="button"
            className="quest-dock__close"
            aria-label="Close quests"
            onClick={() => setQuestsOpen(false)}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
        <QuestList
          quests={quests}
          ready={ready}
          claimingId={claimingId}
          claimError={claimError}
          onClaim={(id) => void handleClaim(id)}
        />
      </aside>

      <div className="menu-dock-layer" ref={dockLayerRef}>
        <AnimatePresence>
          {aiOpen && (
            <motion.div
              id="ai-difficulty-tray"
              className="ai-tray"
              role="group"
              aria-label="Choose Garden AI difficulty"
              initial={trayReveal.initial}
              animate={trayReveal.animate}
              exit={trayReveal.exit}
              transition={trayReveal.transition}
            >
              <span className="ai-tray__label">Garden AI</span>
              <div className="ai-tray__chips">
                {AI_DIFFICULTIES.map((level) => (
                  <Link
                    key={level.id}
                    href={`/play?mode=ai&difficulty=${level.id}`}
                    className={`ai-chip ai-chip--${level.id}`}
                    title={level.blurb}
                    onClick={() => playChime("click")}
                  >
                    {level.label}
                  </Link>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          className="mode-dock"
          variants={containerVariants}
          initial="hidden"
          animate="show"
          aria-label="Game modes"
        >
          {MODE_ORDER.slice(0, 1).map((mode) => (
            <motion.div
              key={mode.key}
              className="dock-tile-wrap"
              variants={tileVariants}
              whileHover={reduced ? undefined : HOVER_LIFT}
              whileTap={reduced ? undefined : TAP_PRESS}
              transition={SPRING_TACTILE}
            >
              <Link
                href={mode.href}
                className={`dock-tile dock-tile--${mode.tone}`}
                onClick={() => playChime("click")}
              >
                <DockTileFace title={mode.title} sub={mode.sub} icon={<mode.Icon />} />
              </Link>
            </motion.div>
          ))}

          <motion.div
            className="dock-tile-wrap"
            variants={tileVariants}
            whileHover={reduced ? undefined : HOVER_LIFT}
            whileTap={reduced ? undefined : TAP_PRESS}
            transition={SPRING_TACTILE}
          >
            <button
              type="button"
              className={`dock-tile dock-tile--ai${aiOpen ? " is-open" : ""}`}
              aria-expanded={aiOpen}
              aria-controls="ai-difficulty-tray"
              onClick={() => {
                playChime("click");
                setAiOpen((value) => !value);
              }}
            >
              <DockTileFace
                title="VS Garden AI"
                sub="Solo match"
                icon={<GardenAiIcon />}
                trailing={
                  <ChevronDown
                    size={16}
                    className={`dock-tile__chev${aiOpen ? " is-open" : ""}`}
                    aria-hidden="true"
                  />
                }
              />
            </button>
          </motion.div>

          {MODE_ORDER.slice(1).map((mode) => (
            <motion.div
              key={mode.key}
              className="dock-tile-wrap"
              variants={tileVariants}
              whileHover={reduced ? undefined : HOVER_LIFT}
              whileTap={reduced ? undefined : TAP_PRESS}
              transition={SPRING_TACTILE}
            >
              <Link
                href={mode.href}
                className={`dock-tile dock-tile--${mode.tone}`}
                onClick={() => playChime("click")}
              >
                <DockTileFace title={mode.title} sub={mode.sub} icon={<mode.Icon />} />
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </main>
  );
}
