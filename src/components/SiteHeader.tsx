"use client";

import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ChevronDown,
  Lock,
  LogOut,
  Pencil,
  UserRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import MusicPill from "./MusicPill";
import AtmospherePill from "./AtmospherePill";
import TriadAvatar from "./TriadAvatar";
import { RollingNumber } from "./TactileLayer";
import { IconCoin, TriadCrestIcon } from "./icons/TriadIcons";
import { usePlayer } from "@/hooks/usePlayer";
import { useAudio } from "@/providers/AudioProvider";
import { EASE_OUT_EXPO, OPACITY_FADE, panelReveal, SPRING_TACTILE } from "@/lib/motion";

const NAV_ITEMS = [
  { href: "/", label: "Menu", key: "menu", locked: false },
  { href: "/rules", label: "Rules", key: "rules", locked: false },
  { href: "/leaderboard", label: "Leaderboard", key: "leaderboard", locked: true },
] as const;

type ActiveKey = (typeof NAV_ITEMS)[number]["key"] | null;

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.92h5.39a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.9-1.74 2.98-4.31 2.98-7.37Z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.98-.9 6.63-2.4l-3.23-2.5c-.9.6-2.05.96-3.4.96-2.61 0-4.82-1.76-5.61-4.13H3.06v2.58A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.39 13.93a6 6 0 0 1 0-3.86V7.49H3.06a10 10 0 0 0 0 9.02l3.33-2.58Z" />
      <path fill="#EA4335" d="M12 5.94c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.63 9.63 0 0 0 12 2a10 10 0 0 0-8.94 5.49l3.33 2.58C7.18 7.7 9.39 5.94 12 5.94Z" />
    </svg>
  );
}

function Brand({ onNavigateHome }: { onNavigateHome?: () => void }) {
  const { playChime } = useAudio();
  const reduced = useReducedMotion();
  return (
    <Link
      className="brand site-brand"
      href="/"
      aria-label="Triad home"
      onClick={(event) => {
        if (onNavigateHome) {
          event.preventDefault();
          onNavigateHome();
        }
      }}
      onMouseEnter={() => {
        if (!reduced) playChime("tick");
      }}
    >
      <motion.span
        className="brand__glyph"
        aria-hidden="true"
        whileHover={reduced ? undefined : { rotate: -10, scale: 1.09 }}
        whileTap={reduced ? undefined : { rotate: 4, scale: 0.94 }}
        transition={SPRING_TACTILE}
      >
        <TriadCrestIcon />
      </motion.span>
      <span className="brand__name">Triad</span>
    </Link>
  );
}

function AccountCluster() {
  const { player, openSignIn, openProfile, signOutPlayer, authBusy } = usePlayer();
  const audio = useAudio();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const reveal = panelReveal(reduced);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (player && !player.isGuest) {
    return (
      <div className={`account-wrap ${open ? "is-open" : ""}`} ref={menuRef}>
        <motion.button
          type="button"
          className="account-pill"
          aria-label={`Account menu for ${player.username}`}
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => {
            audio.playChime("click");
            setOpen((value) => !value);
          }}
          whileHover={reduced ? undefined : { y: -1 }}
          whileTap={reduced ? undefined : { y: 1, scale: 0.97 }}
          transition={SPRING_TACTILE}
        >
          <TriadAvatar username={player.username} image={player.image} size="sm" />
          <span className="account-pill__name">{player.username}</span>
          <span
            className="account-pill__coins tnum"
            aria-label={`${player.coins.toLocaleString("en-US")} coins`}
          >
            <IconCoin size={13} />
            <RollingNumber value={player.coins.toLocaleString("en-US")} />
          </span>
          <ChevronDown size={14} className="account-pill__chev" aria-hidden="true" />
        </motion.button>

        <AnimatePresence>
          {open && (
            <motion.div
              className="account-popover"
              role="menu"
              aria-label="Account options"
              initial={reveal.initial}
              animate={reveal.animate}
              exit={reveal.exit}
              transition={reveal.transition}
            >
              <div className="account-popover__head">
                <TriadAvatar username={player.username} image={player.image} size="md" />
                <div className="min-w-0">
                  <strong className="account-popover__name">{player.username}</strong>
                  <span className="account-popover__meta tnum">
                    {player.rankLabel} · {player.elo.toLocaleString("en-US")} Elo
                  </span>
                </div>
              </div>
              <div className="account-popover__stats tnum">
                <span>
                  <strong>{player.coins.toLocaleString("en-US")}</strong> coins
                </span>
                <span>
                  <strong>Lv. {player.level}</strong>
                </span>
                <span>
                  <strong>{player.winRate}%</strong> win rate
                </span>
              </div>
              <div className="account-popover__menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    openProfile(false);
                  }}
                >
                  <UserRound size={16} aria-hidden="true" /> View Profile
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    openProfile(true);
                  }}
                >
                  <Pencil size={16} aria-hidden="true" /> Edit Username
                </button>
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={!audio.muted}
                  onClick={() => audio.setMuted(!audio.muted)}
                >
                  {audio.muted ? (
                    <VolumeX size={16} aria-hidden="true" />
                  ) : (
                    <Volume2 size={16} aria-hidden="true" />
                  )}
                  <span>Sound</span>
                  <span className={`sound-toggle ${audio.muted ? "" : "is-on"}`} aria-hidden="true">
                    <span />
                  </span>
                  <span className="sr-only">{audio.muted ? "Sound off" : "Sound on"}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="is-danger"
                  disabled={authBusy}
                  onClick={() => {
                    setOpen(false);
                    void signOutPlayer();
                  }}
                >
                  <LogOut size={16} aria-hidden="true" /> {authBusy ? "Signing out…" : "Sign Out"}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="account-cluster" ref={menuRef}>
      <motion.button
        type="button"
        className="google-signin"
        aria-label="Sign in with Google"
        disabled={authBusy}
        onClick={() => {
          audio.playChime("click");
          openSignIn("header");
        }}
        whileHover={reduced ? undefined : { y: -1 }}
        whileTap={reduced ? undefined : { y: 1, scale: 0.97 }}
        transition={SPRING_TACTILE}
      >
        <GoogleGlyph />
        <span className="google-signin__label">{authBusy ? "Signing in…" : "Sign in"}</span>
      </motion.button>
    </div>
  );
}

export default function SiteHeader({
  entranceDelay = 0,
  onLeavePlay,
}: {
  entranceDelay?: number;
  onLeavePlay?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { toggleMute, playChime } = useAudio();
  const reduced = useReducedMotion();
  const isPlaying = Boolean(pathname?.startsWith("/play"));
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false
  );
  const reveal = panelReveal(reduced);

  const requestExit = useCallback(() => {
    playChime("whoosh");
    setConfirmExitOpen(true);
  }, [playChime]);

  const confirmExit = useCallback(() => {
    playChime("pop");
    setConfirmExitOpen(false);
    onLeavePlay?.();
    router.push("/");
  }, [onLeavePlay, playChime, router]);

  useEffect(() => {
    if (!confirmExitOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setConfirmExitOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmExitOpen]);

  const derivedActive: ActiveKey =
    pathname === "/"
      ? "menu"
      : pathname === "/rules"
        ? "rules"
        : pathname === "/leaderboard"
          ? "leaderboard"
          : null;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && target.closest("input, textarea, select, [contenteditable=true]")) return;
      if (event.key.toLowerCase() === "m") {
        toggleMute();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleMute]);

  return (
    <>
      <motion.header
        className="site-header"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={
          reduced ? OPACITY_FADE : { duration: 0.45, ease: EASE_OUT_EXPO, delay: entranceDelay }
        }
      >
        <div className="site-header__inner">
          <Brand onNavigateHome={isPlaying ? requestExit : undefined} />

          {isPlaying ? (
            <nav className="topnav site-nav site-nav--play" aria-label="Match navigation">
              <motion.button
                type="button"
                className="play-back-btn"
                onClick={requestExit}
                whileHover={reduced ? undefined : { y: -1 }}
                whileTap={reduced ? undefined : { y: 1, scale: 0.96 }}
                transition={SPRING_TACTILE}
              >
                <ArrowLeft size={14} className="play-back-btn__icon" aria-hidden="true" />
                <span>Main Menu</span>
              </motion.button>
            </nav>
          ) : (
            <nav className="topnav site-nav" aria-label="Primary">
              {NAV_ITEMS.map((item, index) => {
                const isActive = derivedActive === item.key;
                return (
                  <Fragment key={item.key}>
                    {index > 0 && (
                      <span className="toggle-slash" aria-hidden="true">
                        /
                      </span>
                    )}
                    <Link
                      href={item.href}
                      className={`${isActive ? "is-active" : ""}${item.locked ? " is-locked" : ""}`.trim()}
                      aria-current={isActive ? "page" : undefined}
                      title={item.locked ? "Leaderboard — Coming soon" : undefined}
                      onMouseEnter={() => {
                        if (!reduced && !isActive) playChime("tick");
                      }}
                    >
                      {isActive && (
                        <motion.span
                          className="nav-pill"
                          layoutId="active-nav-pill"
                          transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                        />
                      )}
                      <span className="nav-link__label">
                        {item.label}
                        {item.locked && (
                          <Lock size={11} className="nav-lock-badge" aria-label="Coming soon" />
                        )}
                      </span>
                    </Link>
                  </Fragment>
                );
              })}
            </nav>
          )}

          <div className="topbar__actions site-actions">
            <AtmospherePill />
            <MusicPill />
            <AccountCluster />
          </div>
        </div>
      </motion.header>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {confirmExitOpen && (
              <motion.div
                className="modal-backdrop exit-confirm-backdrop"
                onClick={() => setConfirmExitOpen(false)}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={reduced ? OPACITY_FADE : { duration: 0.16, ease: "easeOut" }}
              >
                <motion.div
                  className="modal exit-confirm-modal"
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="leave-match-title"
                  aria-describedby="leave-match-desc"
                  onClick={(event) => event.stopPropagation()}
                  initial={reveal.initial}
                  animate={reveal.animate}
                  exit={reveal.exit}
                  transition={reveal.transition}
                >
                  <div className="modal__head">
                    <div>
                      <span className="eyebrow">In Match</span>
                      <h2 id="leave-match-title">Back to Main Menu?</h2>
                    </div>
                    <button
                      type="button"
                      className="modal-close"
                      onClick={() => setConfirmExitOpen(false)}
                      aria-label="Stay in match"
                    >
                      ×
                    </button>
                  </div>
                  <p id="leave-match-desc" className="exit-confirm-modal__copy">
                    Your current board progress in this match won&apos;t be saved.
                  </p>
                  <div className="exit-confirm-modal__actions">
                    <button
                      type="button"
                      className="exit-btn exit-btn--stay"
                      onClick={() => {
                        playChime("click");
                        setConfirmExitOpen(false);
                      }}
                    >
                      Keep Playing
                    </button>
                    <button
                      type="button"
                      className="exit-btn exit-btn--leave"
                      onClick={confirmExit}
                    >
                      Leave Match
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
