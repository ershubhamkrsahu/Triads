import type { CSSProperties } from "react";

const GRADIENTS = [
  ["#6aa8ff", "#4f74ff"],
  ["#ff8fbd", "#f25f9b"],
  ["#7ddf9f", "#2fae76"],
  ["#ffc66d", "#f39a3c"],
  ["#b79cff", "#7c5cff"],
  ["#6fd6e8", "#2e9fbf"],
  ["#ff9d7a", "#f0685a"],
  ["#a5d86e", "#69ad40"],
];

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

export function initialsFor(username: string): string {
  const clean = username.replace(/^Guest_/, "G").trim();
  const parts = clean.split(/[\s_.-]+/).filter(Boolean);
  if (parts.length === 0) return "T";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function TriadAvatar({
  username,
  image,
  size = "md",
  className = "",
  ring = true,
}: {
  username: string;
  image?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  ring?: boolean;
}) {
  const [from, to] = GRADIENTS[hashString(username) % GRADIENTS.length];
  const style: CSSProperties = {
    background: `linear-gradient(140deg, ${from}, ${to})`,
  };
  const sizeClass =
    size === "xs"
      ? "h-6 w-6 text-[9px]"
      : size === "sm"
        ? "h-8 w-8 text-[11px]"
        : size === "lg"
          ? "h-14 w-14 text-lg"
          : size === "xl"
            ? "h-20 w-20 text-2xl"
            : "h-10 w-10 text-xs";
  return (
    <span
      className={`triad-avatar ${sizeClass} ${ring ? "ring-2 ring-white/80" : ""} ${className}`}
      style={style}
      aria-hidden="true"
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" referrerPolicy="no-referrer" />
      ) : (
        initialsFor(username)
      )}
    </span>
  );
}
