import { NextResponse } from "next/server";
import { cancelMatch, sanitizeId } from "@/lib/server/rooms";


export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const id = sanitizeId(body.playerId);
  if (id) await cancelMatch(id);
  return NextResponse.json({ ok: true });
}
