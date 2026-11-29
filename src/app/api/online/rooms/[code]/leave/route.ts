import { NextResponse } from "next/server";
import { leaveRoom, sanitizeId } from "@/lib/server/rooms";


type Context = { params: Promise<{ code: string }> };

export async function POST(request: Request, { params }: Context) {
  const { code } = await params;
  const body = await request.json().catch(() => ({}));
  const id = sanitizeId(body.playerId);
  if (!id) return NextResponse.json({ error: "Invalid player id" }, { status: 400 });
  await leaveRoom(code, id);
  return NextResponse.json({ ok: true });
}
