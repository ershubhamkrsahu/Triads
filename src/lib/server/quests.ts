import type { DailyQuestProgress, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DAILY_QUESTS, QUEST_BY_KEY } from "@/lib/quests";
import type { QuestView } from "@/lib/player-types";

export function utcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function toQuestView(row: DailyQuestProgress): QuestView {
  const def = QUEST_BY_KEY[row.questKey];
  return {
    id: row.id,
    key: row.questKey,
    title: def?.title ?? row.questKey,
    description: def?.description ?? "",
    progress: row.progress,
    target: row.target,
    xpReward: row.xpReward,
    coinReward: row.coinReward,
    completed: row.completed,
    claimed: row.claimed,
    resetDate: row.resetDate,
  };
}

export async function ensureDailyQuests(userId: string, dateKey: string = utcDateKey()) {
  const existing = await prisma.dailyQuestProgress.findMany({
    where: { userId, resetDate: dateKey },
  });
  if (existing.length >= DAILY_QUESTS.length) return sortQuests(existing);

  for (const def of DAILY_QUESTS) {
    const found = existing.find((q) => q.questKey === def.key);
    if (found) continue;
    await prisma.dailyQuestProgress.upsert({
      where: { userId_questKey_resetDate: { userId, questKey: def.key, resetDate: dateKey } },
      update: {},
      create: {
        userId,
        questKey: def.key,
        progress: 0,
        target: def.target,
        xpReward: def.xpReward,
        coinReward: def.coinReward,
        completed: false,
        claimed: false,
        resetDate: dateKey,
      },
    });
  }
  const rows = await prisma.dailyQuestProgress.findMany({ where: { userId, resetDate: dateKey } });
  return sortQuests(rows);
}

function sortQuests(rows: DailyQuestProgress[]) {
  const order = new Map(DAILY_QUESTS.map((q, i) => [q.key, i]));
  return [...rows].sort((a, b) => (order.get(a.questKey) ?? 99) - (order.get(b.questKey) ?? 99));
}

export async function getQuestViews(userId: string): Promise<QuestView[]> {
  const rows = await ensureDailyQuests(userId);
  return rows.map(toQuestView);
}

/**
 * Increment daily quest counters inside a transaction. Caller must have
 * ensured today's quests exist already (ensureDailyQuests).
 */
export async function progressQuests(
  tx: Prisma.TransactionClient,
  userId: string,
  increments: Record<string, number>,
  dateKey: string = utcDateKey()
): Promise<string[]> {
  const newlyCompleted: string[] = [];
  for (const [questKey, amount] of Object.entries(increments)) {
    if (!amount || amount <= 0) continue;
    const row = await tx.dailyQuestProgress.findUnique({
      where: { userId_questKey_resetDate: { userId, questKey, resetDate: dateKey } },
    });
    if (!row || row.completed) continue;
    const nextProgress = Math.min(row.target, row.progress + amount);
    const completed = nextProgress >= row.target;
    await tx.dailyQuestProgress.update({
      where: { id: row.id },
      data: { progress: nextProgress, completed },
    });
    if (completed) newlyCompleted.push(questKey);
  }
  return newlyCompleted;
}
