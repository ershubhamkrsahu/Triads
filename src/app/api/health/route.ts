import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";

/** Liveness/readiness probe: reports only reachability, never internals. */
export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", db: true }, { headers });
  } catch {
    return NextResponse.json({ status: "error", db: false }, { status: 503, headers });
  }
}
