import { NextResponse } from "next/server";
import {
  getRoomSnapshot,
  joinRoom,
  sanitizeId,
  sanitizeName,
} from "@/lib/server/rooms";


type Context = { params: Promise<{ code: string }> };

export async function GET(request: Request, { params }: Context) {
  const { code } = await params;
  const url = new URL(request.url);
  const snapshot = getRoomSnapshot(code, sanitizeId(url.searchParams.get("playerId")));
  if (!snapshot) return NextResponse.json({ error: "Room not found" }, { status: 404 });
  return NextResponse.json(snapshot);
}

export async function POST(request: Request, { params }: Context) {
  const { code } = await params;
  const body = await request.json().catch(() => ({}));
  const id = sanitizeId(body.playerId);
  if (!id) return NextResponse.json({ error: "Invalid player id" }, { status: 400 });
  const snapshot = joinRoom(code, id, sanitizeName(body.name));
  if (!snapshot) {
    return NextResponse.json({ error: "Room is full or does not exist" }, { status: 409 });
  }
  return NextResponse.json(snapshot);
}
