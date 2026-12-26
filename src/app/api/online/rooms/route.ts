import { after, NextResponse } from "next/server";
import { createRoom, pruneExpired, sanitizeId } from "@/lib/server/rooms";
import { resolveSeatProfile } from "@/lib/server/seat-profile";
import { tooManyRequests } from "@/lib/server/rate-limit";

export async function POST(request: Request) {
  const limited = tooManyRequests(request, "online-rooms", 20);
  if (limited) return limited;
  const body = await request.json().catch(() => ({}));
  const id = sanitizeId(body.playerId);
  if (!id) return NextResponse.json({ error: "Invalid player id" }, { status: 400 });
  const profile = await resolveSeatProfile();
  const snapshot = await createRoom(id, profile.username, false, profile);
  after(() => pruneExpired(false));
  return NextResponse.json(snapshot, { status: 201 });
}
