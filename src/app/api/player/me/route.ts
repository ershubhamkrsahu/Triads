import { NextResponse } from "next/server";
import { getOrCreatePlayer, getRecentMatches, toPlayerProfile, updatePlayerProfile } from "@/lib/server/player";
import { getQuestViews } from "@/lib/server/quests";
import { isGoogleConfigured, isMockAuthEnabled } from "@/lib/server/auth-flags";

export async function GET() {
  const { user } = await getOrCreatePlayer();
  const [recentMatches, quests] = await Promise.all([
    getRecentMatches(user.id, 8),
    getQuestViews(user.id),
  ]);
  return NextResponse.json({
    player: toPlayerProfile(user),
    recentMatches,
    quests,
    mockAuth: isMockAuthEnabled(),
    googleAuthConfigured: isGoogleConfigured(),
  });
}

export async function PATCH(request: Request) {
  const { user } = await getOrCreatePlayer();
  const body = await request.json().catch(() => ({}));
  const data: { username?: string; soundEnabled?: boolean; favoritePiece?: string } = {};
  if (typeof body.username === "string") data.username = body.username;
  if (typeof body.soundEnabled === "boolean") data.soundEnabled = body.soundEnabled;
  if (body.favoritePiece === "X" || body.favoritePiece === "O") data.favoritePiece = body.favoritePiece;

  const result = await updatePlayerProfile(user.id, data);
  if (result.error || !result.player) {
    return NextResponse.json({ error: result.error ?? "Could not update profile" }, { status: 400 });
  }
  return NextResponse.json({ player: result.player });
}
