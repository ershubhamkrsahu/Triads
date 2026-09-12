import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { GUEST_COOKIE } from "@/lib/server/auth-flags";
import { mergeGuestIntoUser, toPlayerProfile } from "@/lib/server/player";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in with Google to merge guest progress." }, { status: 401 });
  }
  const body = await request.json().catch(() => ({}));
  const cookieStore = await cookies();
  const rawToken =
    typeof body.guestToken === "string" && body.guestToken.length > 0
      ? body.guestToken
      : cookieStore.get(GUEST_COOKIE)?.value;
  const guestToken =
    typeof rawToken === "string" && /^g_[a-zA-Z0-9_-]{12,100}$/.test(rawToken) ? rawToken : "";

  const target = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!target || target.isGuest) {
    return NextResponse.json({ error: "Google account not found." }, { status: 401 });
  }

  const result = await mergeGuestIntoUser(guestToken, session.user.id);
  const fresh = await prisma.user.findUnique({ where: { id: session.user.id } });
  return NextResponse.json({
    merged: result.merged,
    player: fresh ? toPlayerProfile(fresh) : null,
    migrated: result.migrated,
  });
}
