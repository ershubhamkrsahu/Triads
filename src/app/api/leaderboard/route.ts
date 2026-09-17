import { NextResponse } from "next/server";
import { getOrCreatePlayer } from "@/lib/server/player";
import { getLeaderboard, type LeaderboardFilter, type LeaderboardMode } from "@/lib/server/leaderboard";

const FILTERS: LeaderboardFilter[] = ["global", "friends", "regional", "all-time"];

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawFilter = url.searchParams.get("filter") ?? "global";
  const filter: LeaderboardFilter = (FILTERS as string[]).includes(rawFilter)
    ? (rawFilter as LeaderboardFilter)
    : "global";
  const mode: LeaderboardMode =
    url.searchParams.get("mode") === "vs-computer" ? "vs-computer" : "1v1";
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const pageSize = Math.max(
    3,
    Math.min(50, Number.parseInt(url.searchParams.get("pageSize") ?? "8", 10) || 8)
  );

  const { profile } = await getOrCreatePlayer();
  const data = await getLeaderboard({
    filter,
    mode,
    page,
    pageSize,
    viewer: profile,
  });

  return NextResponse.json(data);
}
