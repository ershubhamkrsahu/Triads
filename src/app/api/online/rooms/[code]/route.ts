import { NextResponse } from "next/server";
import {
  getRoomSnapshot,
  joinRoom,
  sanitizeId,
} from "@/lib/server/rooms";
import { resolveSeatProfile } from "@/lib/server/seat-profile";

type Context = { params: Promise<{ code: string }> };

export async function GET(request: Request, { params }: Context) {
  const { code } = await params;
  const url = new URL(request.url);
  const snapshot = await getRoomSnapshot(code, sanitizeId(url.searchParams.get("playerId")));
  if (!snapshot) return NextResponse.json({ error: "Room not found" }, { status: 404 });
  return NextResponse.json(snapshot);
}

export async function POST(request: Request, { params }: Context) {
  const { code } = await params;
  const body = await request.json().catch(() => ({}));
  const id = sanitizeId(body.playerId);
  if (!id) return NextResponse.json({ error: "Invalid player id" }, { status: 400 });
  const profile = await resolveSeatProfile();
  const snapshot = await joinRoom(code, id, profile.username, profile);
  if (!snapshot) {
    return NextResponse.json({ error: "Room is full or does not exist" }, { status: 409 });
  }
  return NextResponse.json(snapshot);
}
