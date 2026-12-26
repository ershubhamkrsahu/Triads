import type { CSSProperties } from "react";

interface IconProps {
  className?: string;
  size?: number;
}

/** Custom minimal isometric ceramic tile emblem with nested + and O inlays. */
export function TriadCrestIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {/* Walnut bezel bottom lip */}
      <path
        d="M22 40.5 6.5 31.5V26.2L22 35.2l15.5-9v5.3L22 40.5Z"
        fill="#5E3B28"
        stroke="#3F2B22"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Isometric glazed ivory stoneware face */}
      <path
        d="M22 5.5 37.5 14.5 22 23.5 6.5 14.5 22 5.5Z"
        fill="#FFFDF7"
        stroke="#5E3B28"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M6.5 14.5v11.7L22 35.2V23.5L6.5 14.5Z"
        fill="#EFE6D5"
        stroke="#5E3B28"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M37.5 14.5v11.7L22 35.2V23.5l15.5-9Z"
        fill="#E5D7BF"
        stroke="#5E3B28"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Inlaid cobalt X and coral O inside the ceramic top */}
      <path
        d="M16.2 11.7 21.8 17.3M21.8 11.7 16.2 17.3"
        stroke="#2874F0"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <ellipse
        cx="25.8"
        cy="14.6"
        rx="3.4"
        ry="2.2"
        stroke="#F05D74"
        strokeWidth="2.2"
        fill="none"
      />
    </svg>
  );
}

/** Play Local: two facing heirloom tokens (+ and O) on a warm tray. */
export function ModeLocalIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="3.5"
        y="21.5"
        width="25"
        height="5.5"
        rx="2.75"
        fill="rgba(255,253,247,0.18)"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      {/* Cobalt X token */}
      <circle
        cx="11"
        cy="13"
        r="6.2"
        fill="rgba(40,116,240,0.28)"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path d="M8.8 10.8 13.2 15.2M13.2 10.8 8.8 15.2" stroke="currentColor" strokeWidth="2.1" />
      {/* Coral O token */}
      <circle
        cx="21.2"
        cy="13"
        r="6.2"
        fill="rgba(240,93,116,0.26)"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <circle cx="21.2" cy="13" r="2.7" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

/** VS AI: clockwork botanical sprout-bot. */
export function ModeAiIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {/* Sprout crest */}
      <path d="M16 9.5V5.5" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M16 7.5c-3.4 0-5.4-1.8-5.4-4.5 3.2 0 5.4 1.5 5.4 4.5Z"
        fill="rgba(255,253,247,0.25)"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <path
        d="M16 6.2c0-2.8 2.1-4.5 5.2-4.5 0 2.9-1.9 4.5-5.2 4.5Z"
        fill="rgba(255,253,247,0.18)"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      {/* Ceramic bot dome */}
      <rect
        x="6.5"
        y="9.5"
        width="19"
        height="16.5"
        rx="7.5"
        fill="rgba(255,253,247,0.18)"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      {/* Brass wind-up key side detail */}
      <path d="M25.5 17.5h3M28.5 15.2v4.6" stroke="currentColor" strokeWidth="1.75" />
      {/* Friendly eyes & smile */}
      <circle cx="12.5" cy="17.2" r="1.35" fill="currentColor" />
      <circle cx="19.5" cy="17.2" r="1.35" fill="currentColor" />
      <path d="M13.5 21c1.4 1.1 3.6 1.1 5 0" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

/** Quick Match: sparkling globe / garden compass. */
export function ModeQuickMatchIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="15.5"
        cy="16.5"
        r="10.2"
        fill="rgba(255,253,247,0.15)"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <ellipse cx="15.5" cy="16.5" rx="4.5" ry="10.2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5.6 16.5h19.8" stroke="currentColor" strokeWidth="1.5" />
      {/* Compass diamond spark */}
      <path
        d="M25.5 4.2 26.5 7l2.8 1-2.8 1-1 2.8-1-2.8-2.8-1 2.8-1 1-2.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Private Room: brass garden key. */
export function ModePrivateRoomIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="11.2"
        cy="12.2"
        r="5.6"
        fill="rgba(240,93,116,0.14)"
        stroke="currentColor"
        strokeWidth="1.85"
      />
      <circle cx="11.2" cy="12.2" r="2" fill="currentColor" />
      <path d="M15.3 16.3 25.8 26.8" stroke="currentColor" strokeWidth="1.95" />
      <path d="M21 22l3-3M24 25l2.6-2.6" stroke="currentColor" strokeWidth="1.95" />
    </svg>
  );
}

export function IconUndo({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.95"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8.5 5.5 4 10l4.5 4.5" />
      <path d="M4.5 10h9.4a5.2 5.2 0 1 1 0 10.4H10" />
    </svg>
  );
}

export function IconRedo({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.95"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15.5 5.5 20 10l-4.5 4.5" />
      <path d="M19.5 10h-9.4a5.2 5.2 0 1 0 0 10.4H14" />
    </svg>
  );
}

export function IconRotateCamera({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20.5 12a8.5 8.5 0 1 1-2.5-6" />
      <path d="M20.5 4v5h-5" />
      <rect x="9.2" y="9.2" width="5.6" height="5.6" rx="1.6" fill="currentColor" opacity="0.2" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function IconRestart({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 12a8 8 0 0 1 14-5.3" />
      <path d="M18 3.5v4.2h-4.2" />
      <path d="M20 12a8 8 0 0 1-14 5.3" />
      <path d="M6 20.5v-4.2h4.2" />
    </svg>
  );
}

export function IconPlusToken({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.9"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M7.2 7.2 16.8 16.8M16.8 7.2 7.2 16.8" />
    </svg>
  );
}

export const IconXToken = IconPlusToken;

export function IconRingToken({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.7"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="5.8" />
      <circle cx="12" cy="12" r="3.4" stroke="#EDD195" strokeWidth="1" opacity="0.85" />
    </svg>
  );
}

/** Animated 3-bar SVG equalizer driven by playback state & track BPM. */
export function SoundEqualizerBars({
  playing,
  bpm = 122,
  className = "",
}: {
  playing: boolean;
  bpm?: number;
  className?: string;
}) {
  const beatDur = `${(60 / Math.max(60, bpm)).toFixed(3)}s`;
  const style = { ["--eq-dur" as string]: beatDur } as CSSProperties;
  return (
    <svg
      className={`eq-svg ${playing ? "is-playing" : ""} ${className}`}
      style={style}
      viewBox="0 0 16 14"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="eq-bar eq-bar--1" x="1.5" y="2" width="3" height="10" rx="1.5" />
      <rect className="eq-bar eq-bar--2" x="6.5" y="1" width="3" height="12" rx="1.5" />
      <rect className="eq-bar eq-bar--3" x="11.5" y="3" width="3" height="9" rx="1.5" />
    </svg>
  );
}

export function IconQuests({ className, size = 16 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" fill="rgba(107,158,120,0.14)" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconCoin({ className, size = 14 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" fill="#FFF1D6" stroke="#D89A2B" strokeWidth="1.85" />
      <circle cx="12" cy="12" r="5.5" stroke="#E2A43B" strokeWidth="1.35" />
      <path d="M12 9v6M10.2 12h3.6" stroke="#C58118" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

/** Refined botanical laurel + ceramic crown illustration for empty leaderboard states. */
export function LeaderboardEmptyCrest({ className }: IconProps) {
  return (
    <svg
      className={className}
      width="96"
      height="76"
      viewBox="0 0 96 76"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {/* Left sage laurel spray */}
      <path
        d="M27 59c-10-8-14-21-9-34"
        stroke="#4C7A5B"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path d="M17 44c-5-2-7-6-5-10 4 1 7 5 5 10Z" fill="#CFE3CC" stroke="#4C7A5B" strokeWidth="1.5" />
      <path d="M16 33c-5-3-6-7-3-10 4 2 6 6 3 10Z" fill="#A6CFA8" stroke="#4C7A5B" strokeWidth="1.5" />
      <path d="M22 53c-5-1-8-4-7-8 4 0 7 3 7 8Z" fill="#A6CFA8" stroke="#4C7A5B" strokeWidth="1.5" />
      {/* Right sage laurel spray */}
      <path
        d="M69 59c10-8 14-21 9-34"
        stroke="#4C7A5B"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path d="M79 44c5-2 7-6 5-10-4 1-7 5-5 10Z" fill="#CFE3CC" stroke="#4C7A5B" strokeWidth="1.5" />
      <path d="M80 33c5-3 6-7 3-10-4 2-6 6-3 10Z" fill="#A6CFA8" stroke="#4C7A5B" strokeWidth="1.5" />
      <path d="M74 53c5-1 8-4 7-8-4 0-7 3-7 8Z" fill="#A6CFA8" stroke="#4C7A5B" strokeWidth="1.5" />
      {/* Center ceramic medallion */}
      <circle cx="48" cy="40" r="21" fill="#FFFDF7" stroke="#5E3B28" strokeWidth="1.75" />
      <circle cx="48" cy="40" r="16.5" fill="#F4EFE4" stroke="rgba(94,59,40,0.18)" strokeWidth="1.2" />
      {/* Brushed-brass crown */}
      <path
        d="M36.5 45.5h23l2-12.5-7 5-6.5-7.5-6.5 7.5-7-5 2 12.5Z"
        fill="#FFE6A8"
        stroke="#B47C1C"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <circle cx="48" cy="28" r="2" fill="#2874F0" />
      <circle cx="34.5" cy="31" r="1.7" fill="#F05D74" />
      <circle cx="61.5" cy="31" r="1.7" fill="#F05D74" />
      <rect x="37.5" y="47.5" width="21" height="3" rx="1.5" fill="#D8B36A" />
    </svg>
  );
}
