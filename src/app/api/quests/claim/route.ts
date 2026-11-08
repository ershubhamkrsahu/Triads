import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrCreatePlayer, toPlayerProfile } from "@/lib/server/player";
import { ensureDailyQuests, toQuestView, utcDateKey } from "@/lib/server/quests";
import { levelFromXp } from "@/lib/quests";
import { tooManyRequests } from "@/lib/server/rate-limit";

export async function POST(request: Request) {
  const limited = tooManyRequests(request, "quests-claim", 20);
  if (limited) return limited;
  const body = await request.json().catch(() => ({}));
  const { user } = await getOrCreatePlayer();
  await ensureDailyQuests(user.id);
  const today = utcDateKey();

  const questId = typeof body.questId === "string" ? body.questId : null;
  const questKey = typeof body.questKey === "string" ? body.questKey : null;
  const quest = await prisma.dailyQuestProgress.findFirst({
    where: questId
      ? { id: questId, userId: user.id }
      : { userId: user.id, questKey: questKey ?? "", resetDate: today },
  });
  if (!quest) return NextResponse.json({ error: "Quest not found." }, { status: 404 });
  if (!quest.completed) {
    return NextResponse.json({ error: "Quest is not completed yet." }, { status: 409 });
  }
  if (quest.claimed) {
    return NextResponse.json({ error: "Quest reward already claimed." }, { status: 409 });
  }

  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.dailyQuestProgress.update({
      where: { id: quest.id },
      data: { claimed: true },
    });
    const freshUser = await tx.user.findUniqueOrThrow({ where: { id: user.id } });
    const newXp = freshUser.xp + quest.xpReward;
    const newLevel = Math.max(freshUser.level, levelFromXp(newXp));
    const levelUps = Math.max(0, newLevel - freshUser.level);
    const bonusCoins = levelUps * 100;
    const updatedUser = await tx.user.update({
      where: { id: user.id },
      data: {
        xp: newXp,
        level: newLevel,
        coins: freshUser.coins + quest.coinReward + bonusCoins,
      },
    });
    return { claimed, updatedUser, levelUps, bonusCoins };
  });

  return NextResponse.json({
    quest: toQuestView(result.claimed),
    player: toPlayerProfile(result.updatedUser),
    reward: {
      xp: quest.xpReward,
      coins: quest.coinReward,
      bonusCoins: result.bonusCoins,
      levelUps: result.levelUps,
    },
  });
}
