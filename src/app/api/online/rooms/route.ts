import { NextResponse } from "next/server";
import { createRoom, sanitizeId, sanitizeName } from "@/lib/server/rooms";


export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const id = sanitizeId(body.playerId);
  if (!id) return NextResponse.json({ error: "Invalid player id" }, { status: 400 });
  const snapshot = createRoom(id, sanitizeName(body.name), false);
  return NextResponse.json(snapshot, { status: 201 });
}
