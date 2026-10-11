"use client";

import { useSearchParams } from "next/navigation";
import GameShell, { type PlayAction } from "@/components/GameShell";
import type { Difficulty } from "@/lib/game";

const DIFFICULTIES: Difficulty[] = ["seedling", "gardener", "master"];
const ACTIONS: PlayAction[] = ["match", "room", "invite"];

export default function PlayClient() {
  const params = useSearchParams();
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
  const tutorial = params.get("tutorial") === "1";

  return (
    <GameShell
      initialMode={mode}
      initialDifficulty={difficulty}
      initialAction={action}
      tutorial={tutorial}
    />
  );
}
