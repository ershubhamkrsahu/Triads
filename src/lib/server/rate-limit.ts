import { NextResponse } from "next/server";

/**
 * Per-instance fixed-window rate limiter for mutation endpoints.
 * Bounds bucket growth automatically for long-running containers and hot
 * Vercel Fluid Compute instances; swap for Redis/KV if strict global limits
 * across all regions are needed.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (buckets.size > 1000) {
    for (const [k, entry] of buckets) {
      if (entry.resetAt <= now) buckets.delete(k);
    }
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

export function clientKey(request: Request, scope: string): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
  return `${scope}:${ip}`;
}

/** Returns a 429 response when limited, otherwise null. */
export function tooManyRequests(request: Request, scope: string, limit: number, windowMs = 60_000) {
  if (rateLimit(clientKey(request, scope), limit, windowMs)) return null;
  return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429 });
}
