import { NextResponse } from "next/server";
import { matchmake, sanitizeId, sanitizeName } from "@/lib/server/rooms";


export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const id = sanitizeId(body.playerId);
  if (!id) return NextResponse.json({ error: "Invalid player id" }, { status: 400 });
  const snapshot = matchmake(id, sanitizeName(body.name));
  return NextResponse.json(snapshot);
}
