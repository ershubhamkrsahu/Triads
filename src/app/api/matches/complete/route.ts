import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrCreatePlayer, toPlayerProfile } from "@/lib/server/player";
import { getQuestViews } from "@/lib/server/quests";
import { recordSoloMatch, type WinnerSide } from "@/lib/server/matches";
import { completeRoomForPlayer, sanitizeId } from "@/lib/server/rooms";
import { tooManyRequests } from "@/lib/server/rate-limit";

export async function POST(request: Request) {
  const limited = tooManyRequests(request, "matches-complete", 30);
  if (limited) return limited;
  const body = await request.json().catch(() => ({}));
  const mode = body.mode;
  const { user } = await getOrCreatePlayer();

  if (mode === "LOCAL" || mode === "AI") {
    const winnerSide: WinnerSide =
      body.winner === "X" || body.winner === "O" || body.winner === "DRAW" ? body.winner : "DRAW";
    const result = await recordSoloMatch({
      userId: user.id,
      mode,
      aiDifficulty: typeof body.aiDifficulty === "string" ? body.aiDifficulty : null,
      winnerSide,
      movesCount: Number(body.movesCount ?? 0),
      hopsCount: Number(body.hopsCount ?? 0),
      durationSec: Number(body.durationSec ?? 0),
      clientMatchId: typeof body.clientMatchId === "string" ? body.clientMatchId : null,
    });
    const quests = await getQuestViews(user.id);
    return NextResponse.json({ ...result, quests });
  }

  if (mode === "ONLINE_RANKED" || mode === "PRIVATE_ROOM") {
    const roomCode = typeof body.roomCode === "string" ? body.roomCode.trim() : "";
    const playerId = sanitizeId(body.playerId);
    if (!roomCode || !playerId) {
      return NextResponse.json(
        { error: "Online results must reference a server room (roomCode, playerId)." },
        { status: 400 }
      );
    }
    const completed = await completeRoomForPlayer(roomCode, playerId);
    if ("error" in completed) {
      return NextResponse.json({ error: completed.error }, { status: completed.status });
    }
    const isX = completed.xUserId === user.id;
    const isO = completed.oUserId === user.id;
    if (!isX && !isO) {
      return NextResponse.json({ error: "You are not a player in this room." }, { status: 403 });
    }
    const fresh = await prisma.user.findUnique({ where: { id: user.id } });
    const quests = await getQuestViews(user.id);
    return NextResponse.json({
      alreadyRecorded: true,
      player: fresh ? toPlayerProfile(fresh) : null,
      quests,
      eloDelta: isX ? completed.eloDeltaX : completed.eloDeltaO,
      reward: null,
      newlyCompletedQuests: [],
      roomCode,
    });
  }

  return NextResponse.json({ error: "Unsupported match mode." }, { status: 400 });
}
