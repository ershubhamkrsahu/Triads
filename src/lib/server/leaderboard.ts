import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  daysUntilSeasonEnd,
  rankDisplay,
  SEASON_ENDS_AT,
  SEASON_NAME,
  tierForElo,
} from "@/lib/ranks";
import { winRate } from "@/lib/server/player";

export interface LeaderboardEntry {
  rank: number;
  id: string;
  username: string;
  image: string | null;
  level: number;
  elo: number;
  peakElo: number;
  winRate: number;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  favoritePiece: string;
  region: string;
  rankTier: string;
  rankLabel: string;
  isYou: boolean;
  onlineMatches: number;
  aiWins: number;
}

export type LeaderboardFilter = "global" | "friends" | "regional" | "all-time";
export type LeaderboardMode = "1v1" | "vs-computer";

const userSelect = {
  id: true,
  username: true,
  image: true,
  level: true,
  elo: true,
  peakElo: true,
  wins: true,
  losses: true,
  draws: true,
  favoritePiece: true,
  region: true,
  isGuest: true,
  xp: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

type BoardUser = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toEntry(
  user: BoardUser,
  rank: number,
  viewerId: string | null,
  onlineMatches: number,
  aiWins: number
): LeaderboardEntry {
  return {
    rank,
    id: user.id,
    username: user.username,
    image: user.image,
    level: user.level,
    elo: user.elo,
    peakElo: user.peakElo,
    winRate: winRate(user),
    matches: user.wins + user.losses + user.draws,
    wins: user.wins,
    losses: user.losses,
    draws: user.draws,
    favoritePiece: user.favoritePiece,
    region: user.region,
    rankTier: tierForElo(user.elo),
    rankLabel: rankDisplay(user.elo),
    isYou: viewerId !== null && user.id === viewerId,
    onlineMatches,
    aiWins,
  };
}

export async function getLeaderboard(options: {
  filter: LeaderboardFilter;
  mode: LeaderboardMode;
  page: number;
  pageSize: number;
  viewer: {
    id: string;
    elo: number;
    peakElo: number;
    username: string;
    image: string | null;
    level: number;
    wins: number;
    losses: number;
    draws: number;
    favoritePiece: string;
    region: string;
    xp: number;
    createdAt: Date | string;
    isGuest: boolean;
  } | null;
}) {
  const { filter, mode, viewer, pageSize } = options;
  const viewerId = viewer?.id ?? null;

  const allUsers = await prisma.user.findMany({ select: userSelect });
  const onlineCounts = await prisma.matchHistory.groupBy({
    by: ["playerXId"],
    where: { mode: "ONLINE_RANKED" },
    _count: { _all: true },
  });
  const onlineMap = new Map(onlineCounts.map((row) => [row.playerXId, row._count._all]));
  const aiWinsRaw = await prisma.matchHistory.groupBy({
    by: ["winnerId"],
    where: { mode: "AI", winnerId: { not: null } },
    _count: { _all: true },
  });
  const aiMap = new Map(aiWinsRaw.map((row) => [row.winnerId as string, row._count._all]));

  // Keep seeded/real accounts and guests who actually finished a match.
  const eligible = allUsers.filter((u) => {
    const played = u.wins + u.losses + u.draws > 0;
    return !u.isGuest || played;
  });

  let pool: BoardUser[];
  if (filter === "friends") {
    if (!viewerId) {
      pool = [];
    } else {
      const friendships = await prisma.friendship.findMany({
        where: {
          status: "ACCEPTED",
          OR: [{ requesterId: viewerId }, { addresseeId: viewerId }],
        },
      });
      const friendIds = new Set<string>([viewerId]);
      for (const f of friendships) {
        friendIds.add(f.requesterId === viewerId ? f.addresseeId : f.requesterId);
      }
      pool = eligible.filter((u) => friendIds.has(u.id));
    }
  } else if (filter === "regional") {
    const region = viewer?.region ?? allUsers[0]?.region ?? "Garden Grove";
    pool = eligible.filter((u) => u.region === region);
  } else {
    pool = eligible;
  }

  const sorted = [...pool].sort((a, b) => {
    if (mode === "vs-computer") {
      const aiDiff = (aiMap.get(b.id) ?? 0) - (aiMap.get(a.id) ?? 0);
      if (aiDiff !== 0) return aiDiff;
      if (b.xp !== a.xp) return b.xp - a.xp;
    }
    if (filter === "all-time") {
      if (b.peakElo !== a.peakElo) return b.peakElo - a.peakElo;
    }
    if (b.elo !== a.elo) return b.elo - a.elo;
    const bPlayed = b.wins + b.losses + b.draws;
    const aPlayed = a.wins + a.losses + a.draws;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (bPlayed !== aPlayed) return bPlayed - aPlayed;
    return a.username.localeCompare(b.username);
  });

  const ranked = sorted.map((user, index) =>
    toEntry(user, index + 1, viewerId, onlineMap.get(user.id) ?? 0, aiMap.get(user.id) ?? 0)
  );

  const total = ranked.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.max(1, Math.min(options.page, totalPages));
  const start = (safePage - 1) * pageSize;
  const entries = ranked.slice(start, start + pageSize);

  // Viewer's exact rank. Unplayed guests are marked unranked (rank 0) instead
  // of sharing an occupied global rank number.
  let me: LeaderboardEntry | null = null;
  if (viewer) {
    const inPool = ranked.find((entry) => entry.id === viewer.id);
    if (inPool) {
      me = inPool;
    } else {
      const playedMatches = viewer.wins + viewer.losses + viewer.draws;
      let rankNumber = 0;
      if (playedMatches > 0 || !viewer.isGuest) {
        const globalSorted = [...eligible].sort((a, b) => {
          if (b.elo !== a.elo) return b.elo - a.elo;
          return b.wins - a.wins;
        });
        const ahead = globalSorted.filter(
          (u) => u.elo > viewer.elo || (u.elo === viewer.elo && u.wins > viewer.wins)
        ).length;
        rankNumber = ahead + 1;
      }
      const pseudo: BoardUser = {
        id: viewer.id,
        username: viewer.username,
        image: viewer.image,
        level: viewer.level,
        elo: viewer.elo,
        peakElo: viewer.peakElo,
        wins: viewer.wins,
        losses: viewer.losses,
        draws: viewer.draws,
        favoritePiece: viewer.favoritePiece,
        region: viewer.region,
        isGuest: viewer.isGuest,
        xp: viewer.xp,
        createdAt: viewer.createdAt instanceof Date ? viewer.createdAt : new Date(viewer.createdAt),
      };
      me = toEntry(
        pseudo,
        rankNumber,
        viewerId,
        onlineMap.get(viewer.id) ?? 0,
        aiMap.get(viewer.id) ?? 0
      );
    }
  }

  return {
    entries,
    total,
    page: safePage,
    pageSize,
    totalPages,
    filter,
    mode,
    me,
    season: {
      name: SEASON_NAME,
      endsAt: SEASON_ENDS_AT,
      daysRemaining: daysUntilSeasonEnd(),
    },
  };
}
