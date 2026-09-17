import { prisma } from "@/lib/prisma";
import { levelFromXp } from "@/lib/quests";
import { eloDeltas, tierForElo } from "@/lib/ranks";
import { ensureDailyQuests, progressQuests, utcDateKey } from "@/lib/server/quests";
import { toPlayerProfile } from "@/lib/server/player";
import type { MatchRewardSummary, PlayerProfile } from "@/lib/player-types";

export type SoloMode = "LOCAL" | "AI";
export type WinnerSide = "X" | "O" | "DRAW";

const SOLO_REWARDS: Record<"WIN" | "LOSS" | "DRAW", { xp: number; coins: number }> = {
  WIN: { xp: 100, coins: 40 },
  LOSS: { xp: 30, coins: 10 },
  DRAW: { xp: 55, coins: 20 },
};

const ONLINE_REWARDS: Record<"WIN" | "LOSS" | "DRAW", { xp: number; coins: number }> = {
  WIN: { xp: 150, coins: 60 },
  LOSS: { xp: 50, coins: 15 },
  DRAW: { xp: 75, coins: 25 },
};

const LEVEL_UP_BONUS_COINS = 100;

function clampInt(value: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function cleanId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return /^[a-zA-Z0-9:_-]{6,100}$/.test(trimmed) ? trimmed : null;
}

export interface SoloMatchInput {
  userId: string;
  mode: SoloMode;
  aiDifficulty?: string | null;
  winnerSide: WinnerSide;
  movesCount: number;
  hopsCount: number;
  durationSec: number;
  clientMatchId?: string | null;
}

export interface MatchCompletionResult {
  alreadyRecorded: boolean;
  reward: MatchRewardSummary;
  player: PlayerProfile;
  newlyCompletedQuests: string[];
  eloDelta: number;
  opponentEloDelta?: number;
  opponent?: PlayerProfile;
}

async function awardUser(
  user: { id: string; xp: number; coins: number; level: number },
  xpGain: number,
  coinGain: number
) {
  const newXp = user.xp + xpGain;
  const newLevel = Math.max(user.level, levelFromXp(newXp));
  const levelUps = Math.max(0, newLevel - user.level);
  const bonusCoins = levelUps * LEVEL_UP_BONUS_COINS;
  return {
    newXp,
    newLevel,
    levelUps,
    bonusCoins,
    newCoins: user.coins + coinGain + bonusCoins,
  };
}

export async function recordSoloMatch(input: SoloMatchInput): Promise<MatchCompletionResult> {
  const { userId, mode } = input;
  const winnerSide: WinnerSide =
    input.winnerSide === "X" || input.winnerSide === "O" || input.winnerSide === "DRAW"
      ? input.winnerSide
      : "DRAW";
  const movesCount = clampInt(input.movesCount, 0, 300, 0);
  const hopsCount = clampInt(input.hopsCount, 0, movesCount || 300, 0);
  const durationSec = clampInt(input.durationSec, 0, 86400, 0);
  const aiDifficulty =
    mode === "AI"
      ? input.aiDifficulty === "seedling" || input.aiDifficulty === "casual"
        ? "seedling"
        : input.aiDifficulty === "gardener"
          ? "gardener"
          : "master"
      : null;
  const clientMatchId = cleanId(input.clientMatchId) ?? `solo:${userId}:${crypto.randomUUID()}`;

  const existing = await prisma.matchHistory.findUnique({ where: { clientMatchId } });
  if (existing) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error("Player not found");
    return {
      alreadyRecorded: true,
      reward: { xp: 0, coins: 0, levelUps: 0, bonusCoins: 0, eloDelta: 0, newLevel: user.level },
      player: toPlayerProfile(user),
      newlyCompletedQuests: [],
      eloDelta: 0,
    };
  }

  await ensureDailyQuests(userId);
  const outcome = winnerSide === "X" ? "WIN" : winnerSide === "O" ? "LOSS" : "DRAW";
  const baseReward = SOLO_REWARDS[outcome];

  try {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) throw new Error("Player not found");

      const money = await awardUser(user, baseReward.xp, baseReward.coins);
      const winStreak = outcome === "WIN" ? user.winStreak + 1 : 0;
      const bestStreak = Math.max(user.bestStreak, winStreak);

      await tx.user.update({
        where: { id: userId },
        data: {
          xp: money.newXp,
          level: money.newLevel,
          coins: money.newCoins,
          wins: user.wins + (outcome === "WIN" ? 1 : 0),
          losses: user.losses + (outcome === "LOSS" ? 1 : 0),
          draws: user.draws + (outcome === "DRAW" ? 1 : 0),
          winStreak,
          bestStreak,
          totalHops: user.totalHops + hopsCount,
          favoritePiece: movesCount > 0 && hopsCount % 2 === 0 ? "X" : user.favoritePiece,
        },
      });

      await tx.matchHistory.create({
        data: {
          mode,
          aiDifficulty,
          playerXId: userId,
          playerOId: null,
          winnerId: outcome === "WIN" ? userId : null,
          winnerSide,
          movesCount,
          hopsCount,
          durationSec,
          eloDeltaX: 0,
          eloDeltaO: 0,
          clientMatchId,
        },
      });

      const newlyCompletedQuests = await progressQuests(tx, userId, {
        PLAY_3_MATCHES: 1,
        HOP_5_PIECES: hopsCount,
      });
      const fresh = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      return { fresh, money, newlyCompletedQuests };
    });

    return {
      alreadyRecorded: false,
      reward: {
        xp: baseReward.xp,
        coins: baseReward.coins,
        levelUps: result.money.levelUps,
        bonusCoins: result.money.bonusCoins,
        eloDelta: 0,
        newLevel: result.money.newLevel,
      },
      player: toPlayerProfile(result.fresh),
      newlyCompletedQuests: result.newlyCompletedQuests,
      eloDelta: 0,
    };
  } catch (err) {
    // Idempotency race: another request recorded the same clientMatchId.
    const duplicate = await prisma.matchHistory.findUnique({ where: { clientMatchId } });
    if (duplicate) {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (user) {
        return {
          alreadyRecorded: true,
          reward: { xp: 0, coins: 0, levelUps: 0, bonusCoins: 0, eloDelta: 0, newLevel: user.level },
          player: toPlayerProfile(user),
          newlyCompletedQuests: [],
          eloDelta: 0,
        };
      }
    }
    throw err;
  }
}

export interface OnlineMatchInput {
  roomCode: string;
  round: number;
  ranked: boolean;
  xUserId: string;
  oUserId: string;
  winnerSide: WinnerSide;
  winnerUserId: string | null;
  movesCount: number;
  hopsX: number;
  hopsO: number;
  durationSec: number;
}

export async function recordOnlineMatch(input: OnlineMatchInput): Promise<{
  alreadyRecorded: boolean;
  xPlayer: PlayerProfile | null;
  oPlayer: PlayerProfile | null;
  eloDeltaX: number;
  eloDeltaO: number;
  rewards: { x: MatchRewardSummary; o: MatchRewardSummary } | null;
}> {
  const clientMatchId = `online:${input.roomCode.toUpperCase()}:${input.round}`;
  const existing = await prisma.matchHistory.findUnique({ where: { clientMatchId } });
  if (existing) {
    const [x, o] = await Promise.all([
      prisma.user.findUnique({ where: { id: input.xUserId } }),
      prisma.user.findUnique({ where: { id: input.oUserId } }),
    ]);
    return {
      alreadyRecorded: true,
      xPlayer: x ? toPlayerProfile(x) : null,
      oPlayer: o ? toPlayerProfile(o) : null,
      eloDeltaX: existing.eloDeltaX,
      eloDeltaO: existing.eloDeltaO,
      rewards: null,
    };
  }

  const [xUser, oUser] = await Promise.all([
    prisma.user.findUnique({ where: { id: input.xUserId } }),
    prisma.user.findUnique({ where: { id: input.oUserId } }),
  ]);
  if (!xUser || !oUser) {
    return { alreadyRecorded: false, xPlayer: null, oPlayer: null, eloDeltaX: 0, eloDeltaO: 0, rewards: null };
  }

  await Promise.all([ensureDailyQuests(input.xUserId), ensureDailyQuests(input.oUserId)]);

  const movesCount = clampInt(input.movesCount, 0, 300, 0);
  const hopsX = clampInt(input.hopsX, 0, 300, 0);
  const hopsO = clampInt(input.hopsO, 0, 300, 0);
  const durationSec = clampInt(input.durationSec, 0, 86400, 0);
  const winnerSide = input.winnerSide;

  const elo = input.ranked
    ? eloDeltas(xUser.elo, oUser.elo, winnerSide)
    : { deltaX: 0, deltaO: 0, newX: xUser.elo, newO: oUser.elo };

  const outcomeX = winnerSide === "X" ? "WIN" : winnerSide === "O" ? "LOSS" : "DRAW";
  const outcomeO = winnerSide === "O" ? "WIN" : winnerSide === "X" ? "LOSS" : "DRAW";
  const xpX = ONLINE_REWARDS[outcomeX].xp;
  const coinsX = ONLINE_REWARDS[outcomeX].coins;
  const xpO = ONLINE_REWARDS[outcomeO].xp;
  const coinsO = ONLINE_REWARDS[outcomeO].coins;

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Re-read inside transaction to avoid stale updates on the same row.
      const freshX = await tx.user.findUniqueOrThrow({ where: { id: input.xUserId } });
      const sameUser = input.xUserId === input.oUserId;
      const freshO = sameUser ? freshX : await tx.user.findUniqueOrThrow({ where: { id: input.oUserId } });

      const moneyX = await awardUser(freshX, xpX, coinsX);
      const streakX = outcomeX === "WIN" ? freshX.winStreak + 1 : 0;
      await tx.user.update({
        where: { id: freshX.id },
        data: {
          xp: moneyX.newXp,
          level: moneyX.newLevel,
          coins: moneyX.newCoins,
          wins: freshX.wins + (outcomeX === "WIN" ? 1 : 0),
          losses: freshX.losses + (outcomeX === "LOSS" ? 1 : 0),
          draws: freshX.draws + (outcomeX === "DRAW" ? 1 : 0),
          winStreak: streakX,
          bestStreak: Math.max(freshX.bestStreak, streakX),
          totalHops: freshX.totalHops + hopsX,
          elo: elo.newX,
          peakElo: Math.max(freshX.peakElo, elo.newX),
          rankTier: tierForElo(elo.newX),
        },
      });

      let moneyO = { newLevel: freshO.level, levelUps: 0, bonusCoins: 0 };
      if (!sameUser) {
        const calcO = await awardUser(freshO, xpO, coinsO);
        moneyO = calcO;
        const streakO = outcomeO === "WIN" ? freshO.winStreak + 1 : 0;
        await tx.user.update({
          where: { id: freshO.id },
          data: {
            xp: calcO.newXp,
            level: calcO.newLevel,
            coins: calcO.newCoins,
            wins: freshO.wins + (outcomeO === "WIN" ? 1 : 0),
            losses: freshO.losses + (outcomeO === "LOSS" ? 1 : 0),
            draws: freshO.draws + (outcomeO === "DRAW" ? 1 : 0),
            winStreak: streakO,
            bestStreak: Math.max(freshO.bestStreak, streakO),
            totalHops: freshO.totalHops + hopsO,
            elo: elo.newO,
            peakElo: Math.max(freshO.peakElo, elo.newO),
            rankTier: tierForElo(elo.newO),
          },
        });
      }

      await tx.matchHistory.create({
        data: {
          mode: input.ranked ? "ONLINE_RANKED" : "PRIVATE_ROOM",
          aiDifficulty: null,
          playerXId: input.xUserId,
          playerOId: input.oUserId,
          winnerId: input.winnerSide === "DRAW" ? null : input.winnerUserId,
          winnerSide,
          movesCount,
          hopsCount: hopsX + hopsO,
          durationSec,
          eloDeltaX: elo.deltaX,
          eloDeltaO: elo.deltaO,
          clientMatchId,
        },
      });

      const xQuests = await progressQuests(tx, input.xUserId, {
        WIN_ONLINE_1: outcomeX === "WIN" ? 1 : 0,
        HOP_5_PIECES: hopsX,
        PLAY_3_MATCHES: 1,
      });
      const oQuests = sameUser
        ? []
        : await progressQuests(tx, input.oUserId, {
            WIN_ONLINE_1: outcomeO === "WIN" ? 1 : 0,
            HOP_5_PIECES: hopsO,
            PLAY_3_MATCHES: 1,
          });

      const [newX, newO] = await Promise.all([
        tx.user.findUniqueOrThrow({ where: { id: input.xUserId } }),
        sameUser ? Promise.resolve(null) : tx.user.findUniqueOrThrow({ where: { id: input.oUserId } }),
      ]);

      return { newX, newO, moneyX, moneyO, xQuests, oQuests };
    });

    return {
      alreadyRecorded: false,
      xPlayer: toPlayerProfile(result.newX),
      oPlayer: result.newO ? toPlayerProfile(result.newO) : null,
      eloDeltaX: elo.deltaX,
      eloDeltaO: elo.deltaO,
      rewards: {
        x: {
          xp: xpX,
          coins: coinsX,
          levelUps: result.moneyX.levelUps,
          bonusCoins: result.moneyX.bonusCoins,
          eloDelta: elo.deltaX,
          newLevel: result.moneyX.newLevel,
        },
        o: {
          xp: xpO,
          coins: coinsO,
          levelUps: result.moneyO.levelUps,
          bonusCoins: result.moneyO.bonusCoins,
          eloDelta: elo.deltaO,
          newLevel: result.moneyO.newLevel,
        },
      },
    };
  } catch (err) {
    const duplicate = await prisma.matchHistory.findUnique({ where: { clientMatchId } });
    if (duplicate) {
      const [x, o] = await Promise.all([
        prisma.user.findUnique({ where: { id: input.xUserId } }),
        prisma.user.findUnique({ where: { id: input.oUserId } }),
      ]);
      return {
        alreadyRecorded: true,
        xPlayer: x ? toPlayerProfile(x) : null,
        oPlayer: o ? toPlayerProfile(o) : null,
        eloDeltaX: duplicate.eloDeltaX,
        eloDeltaO: duplicate.eloDeltaO,
        rewards: null,
      };
    }
    throw err;
  }
}

export function questDateKeyForToday() {
  return utcDateKey();
}
