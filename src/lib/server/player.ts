import { cookies } from "next/headers";
import type { Prisma, User } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  GUEST_COOKIE,
  GUEST_COOKIE_MAX_AGE,
  shouldUseSecureCookies,
} from "@/lib/server/auth-flags";
import { levelFromXp } from "@/lib/quests";
import {
  nextRankDisplay,
  nextTierForElo,
  rankDisplay,
  tierForElo,
} from "@/lib/ranks";
import type { PlayerProfile, RecentMatch } from "@/lib/player-types";

export type ResolvedPlayer = {
  user: User;
  profile: PlayerProfile;
  isGuest: boolean;
};

export function toPlayerProfile(user: User): PlayerProfile {
  const xpIntoLevel = Math.max(0, user.xp) % 250;
  const nextTier = nextTierForElo(user.elo);
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    email: user.email,
    image: user.image,
    isGuest: user.isGuest,
    level: user.level,
    xp: user.xp,
    xpIntoLevel,
    xpForLevel: 250,
    coins: user.coins,
    elo: user.elo,
    peakElo: user.peakElo,
    rankTier: tierForElo(user.elo),
    rankLabel: rankDisplay(user.elo),
    nextRankLabel: nextRankDisplay(user.elo),
    nextTierElo: nextTier?.min ?? user.elo,
    region: user.region,
    wins: user.wins,
    losses: user.losses,
    draws: user.draws,
    winRate: winRate(user),
    winStreak: user.winStreak,
    bestStreak: user.bestStreak,
    totalHops: user.totalHops,
    favoritePiece: user.favoritePiece,
    equippedBoardSkin: user.equippedBoardSkin,
    equippedPieceSkin: user.equippedPieceSkin,
    soundEnabled: user.soundEnabled,
    createdAt: user.createdAt.toISOString(),
  };
}

export function winRate(user: Pick<User, "wins" | "losses" | "draws">): number {
  const total = user.wins + user.losses + user.draws;
  if (total === 0) return 0;
  return Math.round((user.wins / total) * 100);
}

function makeGuestToken() {
  return `g_${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

async function makeGuestUsername(token: string): Promise<string> {
  const stem = token.replace(/^g_/, "").slice(0, 5).toUpperCase() || "GARDN";
  for (let attempt = 0; attempt < 30; attempt++) {
    const suffix = attempt === 0 ? stem : `${stem}${Math.floor(10 + Math.random() * 89)}`;
    const candidate = `Guest_${suffix}`.slice(0, 18);
    const taken = await prisma.user.findUnique({ where: { username: candidate }, select: { id: true } });
    if (!taken) return candidate;
  }
  return `Guest_${Date.now().toString(36).slice(-6)}`;
}

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: shouldUseSecureCookies(),
    path: "/",
    maxAge: GUEST_COOKIE_MAX_AGE,
  };
}

/**
 * Read-only helper for Server Components. Returns the signed-in Google user
 * or the guest account tied to the httpOnly guest cookie (null if not yet created).
 */
export async function getCurrentPlayer(): Promise<PlayerProfile | null> {
  const session = await auth();
  if (session?.user?.id) {
    const user = await prisma.user.findUnique({ where: { id: session.user.id } });
    if (user) return toPlayerProfile(user);
  }
  const store = await cookies();
  const token = store.get(GUEST_COOKIE)?.value;
  if (!token) return null;
  const guest = await prisma.user.findUnique({ where: { guestKey: token } });
  return guest ? toPlayerProfile(guest) : null;
}

/**
 * Resolve the current player for route handlers/server actions. Creates a
 * guest account on first touch so progress, quests and matches persist and
 * can be merged when the guest later signs in with Google.
 */
export async function getOrCreatePlayer(): Promise<ResolvedPlayer> {
  const session = await auth();
  if (session?.user?.id) {
    const user = await prisma.user.findUnique({ where: { id: session.user.id } });
    if (user) {
      return { user, profile: toPlayerProfile(user), isGuest: false };
    }
  }

  const store = await cookies();
  let token = store.get(GUEST_COOKIE)?.value;
  if (!token) {
    token = makeGuestToken();
    try {
      store.set({ name: GUEST_COOKIE, value: token, ...getCookieOptions() });
    } catch {
      // Server components cannot set cookies; API routes can.
    }
  }

  let guest = await prisma.user.findUnique({ where: { guestKey: token } });
  if (!guest) {
    try {
      const username = await makeGuestUsername(token);
      guest = await prisma.user.upsert({
        where: { guestKey: token },
        update: {},
        create: {
          isGuest: true,
          guestKey: token,
          username,
          name: "Guest",
          email: null,
        },
      });
    } catch {
      guest = await prisma.user.findUnique({ where: { guestKey: token } });
    }
  }
  if (!guest) throw new Error("Could not resolve guest player");
  return { user: guest, profile: toPlayerProfile(guest), isGuest: true };
}

export async function requireAuthedUser(): Promise<User | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  return prisma.user.findUnique({ where: { id: session.user.id } });
}

export async function getRecentMatches(userId: string, limit = 8): Promise<RecentMatch[]> {
  const rows = await prisma.matchHistory.findMany({
    where: { OR: [{ playerXId: userId }, { playerOId: userId }] },
    include: {
      playerX: { select: { username: true } },
      playerO: { select: { username: true } },
      winner: { select: { username: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return rows.map((row) => {
    const side = row.playerXId === userId ? "X" : "O";
    const result: RecentMatch["result"] =
      row.winnerSide === "DRAW" ? "DRAW" : row.winnerSide === side ? "WIN" : "LOSS";
    let opponent = row.playerXId === userId ? row.playerO?.username : row.playerX?.username;
    if (!opponent) {
      if (row.mode === "AI") opponent = `Garden AI (${row.aiDifficulty ?? "Sharp"})`;
      else if (row.mode === "LOCAL") opponent = "Pass & Play";
      else opponent = "Opponent";
    }
    return {
      id: row.id,
      mode: row.mode,
      aiDifficulty: row.aiDifficulty,
      result,
      opponent: opponent ?? "Opponent",
      playerSide: side,
      scoreLabel: row.winnerSide === "DRAW" ? "Draw" : `${result === "WIN" ? "Win" : "Loss"}`,
      movesCount: row.movesCount,
      durationSec: row.durationSec,
      eloDelta: side === "X" ? row.eloDeltaX : row.eloDeltaO,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

export async function updatePlayerProfile(
  userId: string,
  data: { username?: string; soundEnabled?: boolean; favoritePiece?: string }
): Promise<{ player?: PlayerProfile; error?: string }> {
  const patch: Prisma.UserUpdateInput = {};
  if (data.username !== undefined) {
    const username = data.username.trim();
    if (!/^[\p{L}\p{N}_ ]{3,18}$/u.test(username)) {
      return { error: "Username must be 3–18 letters, numbers, spaces or underscores." };
    }
    const existing = await prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (existing && existing.id !== userId) {
      return { error: "That username is already taken." };
    }
    patch.username = username;
  }
  if (data.soundEnabled !== undefined) patch.soundEnabled = Boolean(data.soundEnabled);
  if (data.favoritePiece === "X" || data.favoritePiece === "O") patch.favoritePiece = data.favoritePiece;
  if (Object.keys(patch).length === 0) return { error: "Nothing to update." };

  try {
    const user = await prisma.user.update({ where: { id: userId }, data: patch });
    return { player: toPlayerProfile(user) };
  } catch {
    return { error: "Could not update your profile." };
  }
}

/**
 * Merge a guest account's stats, coins, XP, quests, inventory and match
 * history into a freshly signed-in Google account, then remove the guest.
 */
export async function mergeGuestIntoUser(guestToken: string, targetUserId: string): Promise<{
  merged: boolean;
  migrated: { matches: number; quests: number; inventory: number; xp: number; coins: number };
}> {
  const empty = { matches: 0, quests: 0, inventory: 0, xp: 0, coins: 0 };
  if (!guestToken || !targetUserId) return { merged: false, migrated: empty };

  const guest = await prisma.user.findUnique({ where: { guestKey: guestToken } });
  if (!guest || !guest.isGuest || guest.id === targetUserId) {
    return { merged: false, migrated: empty };
  }
  const target = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!target) return { merged: false, migrated: empty };

  return prisma.$transaction(async (tx) => {
    const freshGuest = await tx.user.findUnique({ where: { id: guest.id } });
    if (!freshGuest || !freshGuest.isGuest) return { merged: false, migrated: empty };

    // A brand-new guest (250 starter coins, no matches/xp/hops) has nothing to
    // merge. Skip it so signing in from a fresh browser can't mint coins.
    const hasProgress =
      freshGuest.xp > 0 ||
      freshGuest.level > 1 ||
      freshGuest.wins + freshGuest.losses + freshGuest.draws > 0 ||
      freshGuest.totalHops > 0 ||
      freshGuest.coins !== 250;
    if (!hasProgress) {
      const [guestMatches, guestQuests] = await Promise.all([
        tx.matchHistory.count({
          where: { OR: [{ playerXId: guest.id }, { playerOId: guest.id }] },
        }),
        tx.dailyQuestProgress.count({
          where: {
            userId: guest.id,
            OR: [{ progress: { gt: 0 } }, { claimed: true }, { completed: true }],
          },
        }),
      ]);
      if (guestMatches === 0 && guestQuests === 0) {
        await tx.user.delete({ where: { id: guest.id } });
        return { merged: false, migrated: empty };
      }
    }

    // 1. Match history
    const matchesX = await tx.matchHistory.updateMany({
      where: { playerXId: guest.id },
      data: { playerXId: targetUserId },
    });
    const matchesO = await tx.matchHistory.updateMany({
      where: { playerOId: guest.id },
      data: { playerOId: targetUserId },
    });
    await tx.matchHistory.updateMany({
      where: { winnerId: guest.id },
      data: { winnerId: targetUserId },
    });

    // 2. Quests — combine with target's same-day rows when both exist
    const guestQuests = await tx.dailyQuestProgress.findMany({ where: { userId: guest.id } });
    let migratedQuests = 0;
    for (const q of guestQuests) {
      const existing = await tx.dailyQuestProgress.findUnique({
        where: {
          userId_questKey_resetDate: {
            userId: targetUserId,
            questKey: q.questKey,
            resetDate: q.resetDate,
          },
        },
      });
      if (existing) {
        const progress = Math.min(existing.target, existing.progress + q.progress);
        await tx.dailyQuestProgress.update({
          where: { id: existing.id },
          data: {
            progress,
            completed: existing.completed || q.completed || progress >= existing.target,
            claimed: existing.claimed || q.claimed,
          },
        });
        await tx.dailyQuestProgress.delete({ where: { id: q.id } });
      } else {
        await tx.dailyQuestProgress.update({ where: { id: q.id }, data: { userId: targetUserId } });
      }
      migratedQuests += 1;
    }

    // 3. Inventory
    const guestItems = await tx.userInventory.findMany({ where: { userId: guest.id } });
    let migratedItems = 0;
    for (const item of guestItems) {
      const existing = await tx.userInventory.findUnique({
        where: { userId_itemId: { userId: targetUserId, itemId: item.itemId } },
      });
      if (existing) {
        await tx.userInventory.delete({ where: { id: item.id } });
      } else {
        await tx.userInventory.update({ where: { id: item.id }, data: { userId: targetUserId } });
      }
      migratedItems += 1;
    }

    // 4. Friendships
    const sent = await tx.friendship.findMany({ where: { requesterId: guest.id } });
    for (const f of sent) {
      const dup = await tx.friendship.findUnique({
        where: { requesterId_addresseeId: { requesterId: targetUserId, addresseeId: f.addresseeId } },
      });
      if (dup) await tx.friendship.delete({ where: { id: f.id } });
      else await tx.friendship.update({ where: { id: f.id }, data: { requesterId: targetUserId } });
    }
    const received = await tx.friendship.findMany({ where: { addresseeId: guest.id } });
    for (const f of received) {
      const dup = await tx.friendship.findUnique({
        where: { requesterId_addresseeId: { requesterId: f.requesterId, addresseeId: targetUserId } },
      });
      if (dup) await tx.friendship.delete({ where: { id: f.id } });
      else await tx.friendship.update({ where: { id: f.id }, data: { addresseeId: targetUserId } });
    }

    // 5. Merge progression. Elo carries over when the Google account is fresh.
    const newXp = target.xp + guest.xp;
    const newCoins = target.coins + guest.coins;
    const newElo =
      target.wins + target.losses + target.draws === 0 && target.elo === 1000
        ? guest.elo
        : target.elo;
    const targetPlayed = target.wins + target.losses + target.draws;
    const updated = await tx.user.update({
      where: { id: targetUserId },
      data: {
        xp: newXp,
        level: Math.max(target.level, levelFromXp(newXp)),
        coins: newCoins,
        wins: target.wins + guest.wins,
        losses: target.losses + guest.losses,
        draws: target.draws + guest.draws,
        winStreak: targetPlayed > 0 ? target.winStreak : guest.winStreak,
        bestStreak: Math.max(target.bestStreak, guest.bestStreak),
        totalHops: target.totalHops + guest.totalHops,
        elo: newElo,
        peakElo: Math.max(target.peakElo, guest.peakElo, newElo),
        rankTier: tierForElo(newElo),
        favoritePiece: targetPlayed > 0 ? target.favoritePiece : guest.favoritePiece,
        equippedBoardSkin:
          target.equippedBoardSkin === "ivory-ceramic" && targetPlayed === 0
            ? guest.equippedBoardSkin
            : target.equippedBoardSkin,
        equippedPieceSkin:
          target.equippedPieceSkin === "classic-gloss" && targetPlayed === 0
            ? guest.equippedPieceSkin
            : target.equippedPieceSkin,
      },
    });
    void updated;

    // 6. Remove guest account
    await tx.user.delete({ where: { id: guest.id } });

    return {
      merged: true,
      migrated: {
        matches: matchesX.count + matchesO.count,
        quests: migratedQuests,
        inventory: migratedItems,
        xp: guest.xp,
        coins: guest.coins,
      },
    };
  });
}
