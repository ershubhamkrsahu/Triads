"use client";

import { useSearchParams } from "next/navigation";
import GameShell, { type PlayAction } from "@/components/GameShell";
import type { Difficulty } from "@/lib/game";
import { useAtmosphere } from "@/providers/AtmosphereProvider";

const DIFFICULTIES: Difficulty[] = ["seedling", "gardener", "master"];
const ACTIONS: PlayAction[] = ["match", "room", "invite"];

export default function PlayClient() {
  const params = useSearchParams();
  const { menuLaunchSeq } = useAtmosphere();
  const rawMode = params.get("mode");
  const mode = rawMode === "ai" || rawMode === "online" ? rawMode : "local";
  const rawDifficulty = params.get("difficulty");
  const difficulty = DIFFICULTIES.includes(rawDifficulty as Difficulty)
    ? (rawDifficulty as Difficulty)
    : mode === "ai"
      ? "gardener"
      : "master";
  const rawAction = params.get("action");
  const action = ACTIONS.includes(rawAction as PlayAction) ? (rawAction as PlayAction) : null;
  const roomKey = params.get("room") ?? "";
  const tutorial = params.get("tutorial") === "1";

  return (
    <GameShell
      key={`${mode}-${difficulty}-${action ?? "none"}-${roomKey}-${menuLaunchSeq}`}
      initialMode={mode}
      initialDifficulty={difficulty}
      initialAction={action}
      tutorial={tutorial}
    />
  );
}
