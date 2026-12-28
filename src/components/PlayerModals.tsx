"use client";

import { useEffect, useState, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  CalendarDays,
  Check,
  Clock3,
  Coins,
  Flame,
  Gamepad2,
  Pencil,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserRound,
  X,
} from "lucide-react";
import TriadAvatar from "./TriadAvatar";
import { IconRingToken, IconXToken } from "./icons/TriadIcons";
import { usePlayer } from "@/hooks/usePlayer";
import { OPACITY_FADE, panelReveal, SPRING_GENTLE } from "@/lib/motion";

const MOCK_ACCOUNTS = [
  { email: "nimbus@triad.test", label: "Nimbus — Lv. 7 • 2,450 Elo" },
  { email: "fresh-google@triad.test", label: "Fresh Google account" },
  { email: "merge-test@triad.test", label: "Merge test account" },
];

function GoogleG({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.92h5.39a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.9-1.74 2.98-4.31 2.98-7.37Z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.98-.9 6.63-2.4l-3.23-2.5c-.9.6-2.05.96-3.4.96-2.61 0-4.82-1.76-5.61-4.13H3.06v2.58A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.39 13.93a6 6 0 0 1 0-3.86V7.49H3.06a10 10 0 0 0 0 9.02l3.33-2.58Z" />
      <path fill="#EA4335" d="M12 5.94c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.63 9.63 0 0 0 12 2a10 10 0 0 0-8.94 5.49l3.33 2.58C7.18 7.7 9.39 5.94 12 5.94Z" />
    </svg>
  );
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

function ModalFrame({
  className = "",
  labelledBy,
  onClose,
  children,
}: {
  className?: string;
  labelledBy: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const reveal = panelReveal(reduced);
  return (
    <motion.div
      className="site-modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={reduced ? OPACITY_FADE : { duration: 0.18, ease: "easeOut" }}
      onClick={onClose}
    >
      <motion.div
        className={`site-modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        initial={reveal.initial}
        animate={reveal.animate}
        transition={reveal.transition}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

function SignInModal() {
  const {
    signInModal,
    closeSignIn,
    signIn,
    authBusy,
    authError,
    mockAuth,
    googleAuthConfigured,
  } = usePlayer();
  const [mockEmail, setMockEmail] = useState("nimbus@triad.test");
  useEscape(signInModal.open, closeSignIn);

  if (!signInModal.open) return null;

  const submit = async () => {
    const result = await signIn({ email: mockEmail });
    if (result.ok) closeSignIn();
  };

  return (
    <ModalFrame className="signin-modal" labelledBy="signin-title" onClose={closeSignIn}>
      <button type="button" className="site-modal__close" onClick={closeSignIn} aria-label="Close sign in">
        <X size={18} aria-hidden="true" />
      </button>
      <div className="signin-modal__art" aria-hidden="true">
        <div className="signin-medallion signin-medallion--blue">
          <IconXToken />
        </div>
        <div className="signin-medallion signin-medallion--pink">
          <IconRingToken />
        </div>
        <Sparkles className="signin-spark signin-spark--one" size={20} />
        <Sparkles className="signin-spark signin-spark--two" size={14} />
      </div>
      <span className="eyebrow">
        {signInModal.reason === "first-game" ? "Nice first match!" : "Triad account"}
      </span>
      <h2 id="signin-title" className="signin-modal__title">
        Save your Elo. Grow your garden.
      </h2>
      <p className="signin-modal__copy">
        Save your Elo, keep your coins and daily quests, and climb the Global Leaderboard.
      </p>
      <ul className="signin-benefits">
        <li><Shield size={15} aria-hidden="true" /> Your guest stats, coins and quests merge automatically</li>
        <li><Trophy size={15} aria-hidden="true" /> Persistent ranked Elo and match history</li>
        <li><Sparkles size={15} aria-hidden="true" /> One account across every device</li>
      </ul>

      {mockAuth && (
        <label className="signin-mock-field">
          <span>Dev mock account (Playwright / local E2E)</span>
          <select
            aria-label="Dev mock account"
            value={mockEmail}
            onChange={(event) => setMockEmail(event.target.value)}
          >
            {MOCK_ACCOUNTS.map((account) => (
              <option key={account.email} value={account.email}>
                {account.label}
              </option>
            ))}
          </select>
        </label>
      )}

      {authError && (
        <p className="signin-error" role="alert">
          {authError}
        </p>
      )}

      <button
        type="button"
        className="google-btn"
        onClick={() => void submit()}
        disabled={authBusy}
      >
        <span className="google-btn__icon"><GoogleG size={18} /></span>
        <span>{authBusy ? "Signing in…" : "Continue with Google"}</span>
      </button>

      {!mockAuth && !googleAuthConfigured && (
        <p className="signin-note">
          Add <code>AUTH_GOOGLE_ID</code> and <code>AUTH_GOOGLE_SECRET</code> to enable Google sign-in, or set{" "}
          <code>AUTH_DEV_BYPASS=1</code> for local mock accounts.
        </p>
      )}

      <button type="button" className="signin-later" onClick={closeSignIn}>
        Continue as guest
      </button>
    </ModalFrame>
  );
}

function formatRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(0, Math.round(diffMs / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

const MODE_LABEL: Record<string, string> = {
  LOCAL: "Pass & Play",
  AI: "Vs Garden AI",
  ONLINE_RANKED: "Ranked Online",
  PRIVATE_ROOM: "Private Room",
};

const BOARD_NAMES: Record<string, string> = {
  "ivory-ceramic": "Ivory Ceramic",
  "cherry-blossom": "Cherry Blossom",
  "moss-velvet": "Moss Velvet",
  "golden-blossom": "Golden Blossom",
};

const PIECE_NAMES: Record<string, string> = {
  "classic-gloss": "Classic Gloss",
  "blossom-pop": "Blossom Pop",
  "pebble-matte": "Pebble Matte",
};

function ProfileModal() {
  const {
    profileModal,
    closeProfile,
    player,
    recentMatches,
    updateUsername,
    openSignIn,
    signOutPlayer,
    authBusy,
  } = usePlayer();
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  useEscape(profileModal.open, closeProfile);

  useEffect(() => {
    if (profileModal.open) {
      queueMicrotask(() => {
        setDraftName(player?.username ?? "");
        setEditing(profileModal.edit);
        setError(null);
      });
    }
  }, [profileModal.open, profileModal.edit, player?.username]);

  if (!profileModal.open) return null;

  const submitName = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    const result = await updateUsername(draftName);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Could not save username.");
      return;
    }
    setEditing(false);
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 2200);
  };

  return (
    <ModalFrame className="profile-modal" labelledBy="profile-title" onClose={closeProfile}>
      <button type="button" className="site-modal__close" onClick={closeProfile} aria-label="Close profile">
        <X size={18} aria-hidden="true" />
      </button>

      {player ? (
        <>
          <div className="profile-head">
            <div className="profile-head__avatar">
              <TriadAvatar username={player.username} image={player.image} size="lg" />
              <span className="profile-level tnum">Lv. {player.level}</span>
            </div>
            <div className="profile-head__main">
              <span className="eyebrow">Player Profile</span>
              {editing ? (
                <form className="profile-name-form" onSubmit={submitName}>
                  <input
                    aria-label="Username"
                    className="text-input profile-name-input"
                    value={draftName}
                    maxLength={18}
                    autoFocus
                    onChange={(event) => setDraftName(event.target.value)}
                  />
                  <button type="submit" className="header-btn header-btn--primary" disabled={saving}>
                    {saving ? "Saving…" : "Save Username"}
                  </button>
                  <button
                    type="button"
                    className="header-btn"
                    onClick={() => {
                      setEditing(false);
                      setDraftName(player.username);
                      setError(null);
                    }}
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="profile-head__name-row">
                  <h2 id="profile-title">{player.username}</h2>
                  <button
                    type="button"
                    className="profile-edit-btn"
                    onClick={() => setEditing(true)}
                    aria-label="Edit Username"
                  >
                    <Pencil size={14} aria-hidden="true" /> Edit
                  </button>
                </div>
              )}
              {error && <p className="signin-error" role="alert">{error}</p>}
              {savedFlash && <p className="profile-saved"><Check size={14} aria-hidden="true" /> Username updated</p>}
              <div className="profile-head__meta">
                <span className={`guest-badge ${player.isGuest ? "" : "guest-badge--google"}`}>
                  {player.isGuest ? "Guest account" : "Google account"}
                </span>
                <span className="profile-rank-chip tnum">
                  <Trophy size={14} aria-hidden="true" /> {player.rankLabel} · {player.elo.toLocaleString("en-US")} Elo
                </span>
              </div>
            </div>
          </div>

          {player.isGuest && (
            <div className="profile-guest-cta">
              <div>
                <strong>Keep your progress safe</strong>
                <p>Sign in with Google to merge this guest account and keep your stats on every device.</p>
              </div>
              <button
                type="button"
                className="google-btn google-btn--compact"
                onClick={() => {
                  closeProfile();
                  openSignIn("profile");
                }}
              >
                <span className="google-btn__icon"><GoogleG size={16} /></span>
                Sign in with Google
              </button>
            </div>
          )}

          <div className="profile-stat-grid tnum">
            <div className="profile-stat">
              <Trophy size={17} aria-hidden="true" />
              <span>Elo Rating</span>
              <strong>{player.elo.toLocaleString("en-US")}</strong>
              <small>Peak {player.peakElo.toLocaleString("en-US")}</small>
            </div>
            <div className="profile-stat">
              <Swords size={17} aria-hidden="true" />
              <span>Win Rate</span>
              <strong>{player.winRate}%</strong>
              <small>{player.wins}W · {player.losses}L · {player.draws}D</small>
            </div>
            <div className="profile-stat">
              <Flame size={17} aria-hidden="true" />
              <span>Win Streak</span>
              <strong>{player.winStreak}</strong>
              <small>Best {player.bestStreak}</small>
            </div>
            <div className="profile-stat">
              <Coins size={17} aria-hidden="true" />
              <span>Coins</span>
              <strong>{player.coins.toLocaleString("en-US")}</strong>
              <small>{player.totalHops} total hops</small>
            </div>
          </div>

          <div className="profile-xp">
            <div className="profile-xp__head">
              <span><Gamepad2 size={15} aria-hidden="true" /> Level {player.level}</span>
              <span className="tnum">{player.xpIntoLevel} / {player.xpForLevel} XP</span>
            </div>
            <div
              className="site-progress"
              role="progressbar"
              aria-label={`Level progress ${player.xpIntoLevel} of ${player.xpForLevel} XP`}
              aria-valuemin={0}
              aria-valuemax={player.xpForLevel}
              aria-valuenow={player.xpIntoLevel}
            >
              <span style={{ width: `${Math.min(100, Math.round((player.xpIntoLevel / player.xpForLevel) * 100))}%` }} />
            </div>
          </div>

          <div className="profile-section">
            <div className="profile-section__head">
              <h3>Garden style</h3>
              <span className="profile-fav">Fav piece: <strong>{player.favoritePiece}</strong></span>
            </div>
            <div className="profile-loadout">
              <div className="profile-loadout__item">
                <span className="profile-swatch profile-swatch--board" aria-hidden="true" />
                <div>
                  <small>Board skin</small>
                  <strong>{BOARD_NAMES[player.equippedBoardSkin] ?? player.equippedBoardSkin}</strong>
                </div>
              </div>
              <div className="profile-loadout__item">
                <span className="profile-swatch profile-swatch--piece" aria-hidden="true">×○</span>
                <div>
                  <small>Piece skin</small>
                  <strong>{PIECE_NAMES[player.equippedPieceSkin] ?? player.equippedPieceSkin}</strong>
                </div>
              </div>
            </div>
          </div>

          <div className="profile-section">
            <div className="profile-section__head">
              <h3><Clock3 size={15} aria-hidden="true" /> Recent matches</h3>
              <span className="profile-fav">
                <CalendarDays size={13} aria-hidden="true" /> Joined {new Date(player.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </span>
            </div>
            {recentMatches.length === 0 ? (
              <p className="profile-empty">No finished matches yet. Your history will appear here after your first game.</p>
            ) : (
              <ul className="match-list">
                {recentMatches.slice(0, 6).map((match) => (
                  <li key={match.id} className="match-row">
                    <span className={`match-result match-result--${match.result.toLowerCase()}`}>
                      {match.result === "WIN" ? "Win" : match.result === "LOSS" ? "Loss" : "Draw"}
                    </span>
                    <span className="match-row__opponent">
                      <strong>{match.opponent}</strong>
                      <small>{MODE_LABEL[match.mode] ?? match.mode} · {match.movesCount} moves</small>
                    </span>
                    <span className="match-row__meta tnum">
                      {match.eloDelta !== 0 && (
                        <strong className={match.eloDelta > 0 ? "is-positive" : "is-negative"}>
                          {match.eloDelta > 0 ? "+" : ""}{match.eloDelta} Elo
                        </strong>
                      )}
                      <small>{formatRelative(match.createdAt)}</small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {!player.isGuest && (
            <div className="profile-foot">
              <button
                type="button"
                className="profile-signout"
                disabled={authBusy}
                onClick={() => {
                  closeProfile();
                  void signOutPlayer();
                }}
              >
                {authBusy ? "Signing out…" : "Sign Out"}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="profile-empty-wrap">
          <UserRound size={28} aria-hidden="true" />
          <h2 id="profile-title">Loading your garden profile…</h2>
          <p>Your guest progress is being prepared.</p>
        </div>
      )}
    </ModalFrame>
  );
}

function MergedNotice() {
  const { mergedNotice, dismissMergedNotice } = usePlayer();
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!mergedNotice) return;
    const timer = window.setTimeout(dismissMergedNotice, 6000);
    return () => window.clearTimeout(timer);
  }, [mergedNotice, dismissMergedNotice]);
  if (!mergedNotice) return null;
  return (
    <motion.div
      className="merged-toast"
      role="status"
      aria-live="polite"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={reduced ? OPACITY_FADE : { ...SPRING_GENTLE }}
    >
      <span className="merged-toast__icon"><Check size={15} aria-hidden="true" /></span>
      <span>{mergedNotice}</span>
      <button type="button" onClick={dismissMergedNotice} aria-label="Dismiss merge notice">
        <X size={15} aria-hidden="true" />
      </button>
    </motion.div>
  );
}

export default function PlayerModals() {
  return (
    <>
      <SignInModal />
      <ProfileModal />
      <MergedNotice />
    </>
  );
}
