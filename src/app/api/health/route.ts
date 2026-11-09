import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";

/** Liveness/readiness probe: reports only reachability, never internals. */
export async function GET() {
  await connection();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", db: true });
  } catch {
    return NextResponse.json({ status: "error", db: false }, { status: 503 });
  }
}
