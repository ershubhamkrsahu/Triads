import { NextResponse } from "next/server";
import { getOrCreatePlayer, toPlayerProfile } from "@/lib/server/player";
import { getQuestViews } from "@/lib/server/quests";

export async function GET() {
  const { user } = await getOrCreatePlayer();
  const quests = await getQuestViews(user.id);
  return NextResponse.json({ quests, player: toPlayerProfile(user) });
}
