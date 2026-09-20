import { NextResponse } from "next/server";
import { createRoom, sanitizeId } from "@/lib/server/rooms";
import { resolveSeatProfile } from "@/lib/server/seat-profile";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const id = sanitizeId(body.playerId);
  if (!id) return NextResponse.json({ error: "Invalid player id" }, { status: 400 });
  const profile = await resolveSeatProfile();
  const snapshot = createRoom(id, profile.username, false, profile);
  return NextResponse.json(snapshot, { status: 201 });
}
