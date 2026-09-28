"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Coins,
  LogOut,
  Pencil,
  UserRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import MusicPill from "./MusicPill";
import TriadAvatar from "./TriadAvatar";
import { usePlayer } from "@/hooks/usePlayer";
import { useAudio } from "@/providers/AudioProvider";

const NAV_ITEMS = [
  { href: "/play", label: "Play", key: "play" },
  { href: "/rules", label: "Rules", key: "rules" },
  { href: "/leaderboard", label: "Leaderboard", key: "leaderboard" },
  { href: "/shop", label: "Shop", key: "shop" },
  { href: "/community", label: "Community", key: "community" },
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

function Brand() {
  return (
    <Link className="brand site-brand" href="/" aria-label="Triad home">
      <span className="brand__glyph" aria-hidden="true">
        <svg viewBox="0 0 44 44" fill="none">
          <rect x="2" y="2" width="40" height="40" rx="13" fill="#FFF8E9" />
          <rect x="2.75" y="2.75" width="38.5" height="38.5" rx="12.25" stroke="rgba(36,51,82,0.08)" strokeWidth="1.5" />
          <path d="M14 14 30 30M30 14 14 30" stroke="#2E7BFF" strokeWidth="5" strokeLinecap="round" />
          <circle cx="22" cy="22" r="12.2" stroke="#FF6FA5" strokeWidth="3.4" />
        </svg>
      </span>
      <span className="brand__text">
        <span className="brand__name">Triad</span>
        <span className="brand__tagline">The Three-Piece Twist</span>
      </span>
    </Link>
  );
}

function AccountCluster() {
  const { player, openSignIn, openProfile, signOutPlayer, authBusy, ready } = usePlayer();
  const audio = useAudio();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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
        <button
          type="button"
          className="account-pill"
          aria-label={`Account menu for ${player.username}`}
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => setOpen((value) => !value)}
        >
          <TriadAvatar username={player.username} image={player.image} size="sm" />
          <span className="account-pill__name">{player.username}</span>
          <span className="rank-badge account-pill__level">Lv. {player.level}</span>
          <span className="account-pill__coins" aria-label={`${player.coins.toLocaleString("en-US")} coins`}>
            <Coins size={13} aria-hidden="true" />
            {player.coins.toLocaleString("en-US")}
          </span>
          <ChevronDown size={14} className="account-pill__chev" aria-hidden="true" />
        </button>

        {open && (
          <div className="account-popover site-glass" role="menu" aria-label="Account options">
            <div className="account-popover__head">
              <TriadAvatar username={player.username} image={player.image} size="md" />
              <div className="min-w-0">
                <strong className="account-popover__name">{player.username}</strong>
                <span className="account-popover__meta">
                  {player.rankLabel} • {player.elo.toLocaleString("en-US")} Elo
                </span>
              </div>
            </div>
            <div className="account-popover__stats">
              <span><strong>{player.coins.toLocaleString("en-US")}</strong> coins</span>
              <span><strong>Lv. {player.level}</strong></span>
              <span><strong>{player.winRate}%</strong> win rate</span>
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
                <UserRound size={16} /> View Profile
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  openProfile(true);
                }}
              >
                <Pencil size={16} /> Edit Username
              </button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={!audio.muted}
                onClick={() => audio.setMuted(!audio.muted)}
              >
                {audio.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                <span>Sound</span>
                <span className={`sound-toggle ${audio.muted ? "" : "is-on"}`}>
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
                <LogOut size={16} /> {authBusy ? "Signing out…" : "Sign Out"}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="account-cluster" ref={menuRef}>
      <span className="guest-tag" title="Guest progress is saved on this device">
        {ready ? "Guest" : "…"}
      </span>
      <span className="coin-chip" aria-label={`${(player?.coins ?? 250).toLocaleString("en-US")} coins`}>
        <Coins size={14} aria-hidden="true" />
        {(player?.coins ?? 250).toLocaleString("en-US")}
      </span>
      <button
        type="button"
        className="google-signin"
        aria-label="Sign in with Google"
        onClick={() => openSignIn("header")}
      >
        <GoogleGlyph />
        <span className="google-signin__label">Sign in with Google</span>
        <span className="google-signin__short">Sign in</span>
      </button>
    </div>
  );
}

export default function SiteHeader({
  active,
  onInvite,
  onCreateRoom,
  busy = false,
}: {
  active?: ActiveKey;
  onInvite?: () => void;
  onCreateRoom?: () => void;
  busy?: boolean;
}) {
  const pathname = usePathname();
  const { toggleMute } = useAudio();
  const derivedActive: ActiveKey =
    active !== undefined
      ? active
      : pathname === "/play"
        ? "play"
        : pathname === "/rules"
          ? "rules"
          : pathname === "/leaderboard"
            ? "leaderboard"
            : pathname === "/shop"
              ? "shop"
              : pathname === "/community"
                ? "community"
                : null;

  // Global M shortcut keeps the header music pill and game SFX mute in sync.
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

  const inviteHref = "/play?mode=online&action=invite";
  const roomHref = "/play?mode=online&action=room";

  return (
    <header className={`topbar site-header ${onInvite ? "site-header--game" : ""}`}>
      <Brand />

      <nav className="topnav site-nav" aria-label="Primary">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            className={derivedActive === item.key ? "is-active" : ""}
            aria-current={derivedActive === item.key ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
        <span className="site-nav__extra">
          {onInvite ? (
            <button type="button" onClick={onInvite} disabled={busy}>
              + Invite
            </button>
          ) : (
            <Link href={inviteHref}>+ Invite</Link>
          )}
          {onCreateRoom ? (
            <button type="button" onClick={onCreateRoom} disabled={busy}>
              + Create Room
            </button>
          ) : (
            <Link href={roomHref}>+ Create Room</Link>
          )}
        </span>
      </nav>

      <div className="topbar__actions site-actions">
        <MusicPill />
        <AccountCluster />
        {onInvite ? (
          <button
            type="button"
            className="header-btn header-btn--primary site-invite-btn"
            onClick={onInvite}
            disabled={busy}
            aria-busy={busy}
          >
            + Invite
          </button>
        ) : (
          <Link href={inviteHref} className="header-btn header-btn--primary site-invite-btn">
            + Invite
          </Link>
        )}
        {onCreateRoom ? (
          <button
            type="button"
            className="header-btn site-room-btn"
            onClick={onCreateRoom}
            disabled={busy}
            aria-busy={busy}
          >
            + Create Room
          </button>
        ) : (
          <Link href={roomHref} className="header-btn site-room-btn">
            + Create Room
          </Link>
        )}
      </div>
    </header>
  );
}
