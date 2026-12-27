"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronDown, Swords, Target, Trophy, X } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import TriadWordmark from "@/components/TriadWordmark";
import { MagneticTile } from "@/components/TactileLayer";
import {
  IconCoin,
  IconQuests,
  ModeAiIcon,
  ModeLocalIcon,
  ModePrivateRoomIcon,
  ModeQuickMatchIcon,
} from "@/components/icons/TriadIcons";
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

const MenuGarden = dynamic(() => import("@/components/MenuGarden"), {
  ssr: false,
});

const QUEST_ICONS: Record<string, typeof Trophy> = {
  WIN_ONLINE_1: Trophy,
  HOP_5_PIECES: Target,
  PLAY_3_MATCHES: Swords,
};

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
            <li
              key={quest.id}
              className={`quest-row${quest.completed ? " is-complete" : ""}${quest.claimed ? " is-claimed" : ""}`}
            >
              <div className="quest-row__top">
                <span className="quest-row__icon" aria-hidden="true">
                  <Icon size={15} />
                </span>
                <div className="quest-row__text">
                  <strong>{quest.title}</strong>
                  <small>{quest.description}</small>
                </div>
                <span className="quest-row__count tnum">
                  {shownProgress}/{quest.target}
                </span>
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
                  <span className="reward-chip">
                    <IconCoin size={11} /> {quest.coinReward}
                  </span>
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
                  <span className="claimed-tag">
                    <Check size={12} aria-hidden="true" /> Claimed
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {claimError && (
        <p className="claim-error" role="alert">
          {claimError}
        </p>
      )}
    </>
  );
}

const MODE_ORDER = [
  {
    key: "local" as const,
    title: "Play Local",
    sub: "Pass & play",
    href: "/play?mode=local",
    tone: "wood",
    Icon: ModeLocalIcon,
  },
  {
    key: "match" as const,
    title: "Quick Match",
    sub: "Live online",
    href: "/play?mode=online&action=match",
    tone: "cobalt",
    Icon: ModeQuickMatchIcon,
  },
  {
    key: "room" as const,
    title: "Private Room",
    sub: "Invite code",
    href: "/play?mode=online",
    tone: "clay",
    Icon: ModePrivateRoomIcon,
  },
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
      <span className="dock-tile__icon" aria-hidden="true">
        {icon}
      </span>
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
      if (result.ok) {
        playChime("pop");
      } else {
        setClaimError(result.error ?? "Could not claim quest.");
      }
    },
    [claimQuest, playChime]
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
        hidden: { opacity: 0, y: 14 },
        show: { opacity: 1, y: 0, transition: { duration: 0.42, ease: EASE_OUT_EXPO } },
      };

  const titleReveal = reduced
    ? OPACITY_FADE
    : { duration: 0.65, ease: EASE_OUT_EXPO, delay: ENTRANCE.title };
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

      <div className="menu-top-scrim" aria-hidden="true" />

      <SiteHeader entranceDelay={ENTRANCE.header} />

      <section className="menu-editorial" aria-labelledby="menu-title">
        <motion.h1
          id="menu-title"
          className="menu-title"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={titleReveal}
        >
          <TriadWordmark />
        </motion.h1>
        <motion.p
          className="menu-subtitle"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={
            reduced
              ? OPACITY_FADE
              : { duration: 0.5, ease: EASE_OUT_EXPO, delay: ENTRANCE.title + 0.08 }
          }
        >
          Three pieces · Infinite hops · Free &amp; instant
        </motion.p>
      </section>

      <aside
        id="daily-quests"
        className={`quest-dock${questsOpen ? " is-open" : ""}`}
        aria-label="Daily quests"
      >
        <div className="quest-dock__head">
          <span className="quest-dock__title">
            <IconQuests size={16} /> Daily quests
          </span>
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
              <span className="ai-tray__label">Difficulty</span>
              <div className="ai-tray__chips">
                {AI_DIFFICULTIES.map((level, index) => (
                  <motion.div
                    key={level.id}
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.92 }}
                    animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                    transition={
                      reduced
                        ? OPACITY_FADE
                        : { ...SPRING_TACTILE, delay: index * 0.045 }
                    }
                    whileHover={reduced ? undefined : { y: -2, scale: 1.04 }}
                    whileTap={reduced ? undefined : { y: 1, scale: 0.95 }}
                  >
                    <Link
                      href={`/play?mode=ai&difficulty=${level.id}`}
                      className={`ai-chip ai-chip--${level.id}`}
                      title={level.blurb}
                      onMouseEnter={() => {
                        if (!reduced) playChime("tick");
                      }}
                      onClick={() => playChime("pop")}
                    >
                      {level.label}
                    </Link>
                  </motion.div>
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
              <MagneticTile>
                <Link
                  href={mode.href}
                  className={`dock-tile dock-tile--${mode.tone}`}
                  onClick={() => playChime("click")}
                >
                  <DockTileFace title={mode.title} sub={mode.sub} icon={<mode.Icon />} />
                </Link>
              </MagneticTile>
            </motion.div>
          ))}

          <motion.div
            className="dock-tile-wrap"
            variants={tileVariants}
            whileHover={reduced ? undefined : HOVER_LIFT}
            whileTap={reduced ? undefined : TAP_PRESS}
            transition={SPRING_TACTILE}
          >
            <MagneticTile>
              <button
                type="button"
                className={`dock-tile dock-tile--ai${aiOpen ? " is-open" : ""}`}
                aria-expanded={aiOpen}
                aria-controls="ai-difficulty-tray"
                onClick={() => {
                  playChime(aiOpen ? "click" : "whoosh");
                  setAiOpen((value) => !value);
                }}
              >
                <DockTileFace
                  title="VS AI"
                  sub="Pick difficulty"
                  icon={<ModeAiIcon />}
                  trailing={
                    <ChevronDown
                      size={16}
                      className={`dock-tile__chev${aiOpen ? " is-open" : ""}`}
                      aria-hidden="true"
                    />
                  }
                />
              </button>
            </MagneticTile>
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
              <MagneticTile>
                <Link
                  href={mode.href}
                  className={`dock-tile dock-tile--${mode.tone}`}
                  onClick={() => playChime("click")}
                >
                  <DockTileFace title={mode.title} sub={mode.sub} icon={<mode.Icon />} />
                </Link>
              </MagneticTile>
            </motion.div>
          ))}
        </motion.div>

        <footer className="menu-legal-row" aria-label="Quests, privacy, and contact">
          <button
            type="button"
            className={`menu-utility-btn${questsOpen ? " is-open" : ""}`}
            aria-expanded={questsOpen}
            aria-controls="daily-quests"
            onClick={() => {
              playChime("click");
              setQuestsOpen((value) => !value);
            }}
          >
            <IconQuests size={14} />
            <span>Quests</span>
            {claimable > 0 && <i className="quest-toggle__dot tnum">{claimable}</i>}
          </button>
          <span aria-hidden="true">·</span>
          <Link href="/privacy" className="menu-utility-link">
            Privacy &amp; Cookies
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/privacy#contact" className="menu-utility-link">
            Contact
          </Link>
        </footer>
      </div>
    </main>
  );
}
