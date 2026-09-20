import { NextResponse } from "next/server";
import { applyOnlineMove, sanitizeId } from "@/lib/server/rooms";

type Context = { params: Promise<{ code: string }> };

export async function POST(request: Request, { params }: Context) {
  const { code } = await params;
  const body = await request.json().catch(() => ({}));
  const id = sanitizeId(body.playerId);
  const cell = body.cell;
  if (!id || !Number.isInteger(cell) || cell < 0 || cell > 8) {
    return NextResponse.json({ error: "Invalid move" }, { status: 400 });
  }
  const from = Number.isInteger(body.from) && body.from >= 0 && body.from <= 8 ? body.from : null;
  const snapshot = await applyOnlineMove(code, id, cell, from);
  if (!snapshot) return NextResponse.json({ error: "Room not active" }, { status: 409 });
  return NextResponse.json(snapshot);
}
