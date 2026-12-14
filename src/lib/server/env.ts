/**
 * Production environment guard. In production the server refuses to boot
 * with the development fallback secret or missing configuration instead of
 * silently running with a publicly known AUTH_SECRET. Skipped during the
 * production build phase, when runtime secrets may legitimately be absent.
 */
export function assertServerEnv(): void {
  if (process.env.NODE_ENV !== "production" && process.env.VERCEL !== "1") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const problems: string[] = [];
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "";
  if (
    secret.length < 32 ||
    secret === "triad-development-secret-change-me-in-production" ||
    secret === "replace-with-a-long-random-secret"
  ) {
    problems.push(
      "AUTH_SECRET (or NEXTAUTH_SECRET) must be a random value of at least 32 characters"
    );
  }
  if (!process.env.DATABASE_URL) {
    problems.push("DATABASE_URL is required (PostgreSQL connection string)");
  }
  if (process.env.AUTH_DEV_BYPASS === "1") {
    problems.push("AUTH_DEV_BYPASS must never be enabled in production");
  }

  if (problems.length > 0) {
    throw new Error(`Invalid production environment: ${problems.join("; ")}`);
  }
}
