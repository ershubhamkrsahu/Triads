export const isMockAuthEnabled = () =>
  process.env.VERCEL !== "1" &&
  (process.env.AUTH_DEV_BYPASS === "1" || process.env.NODE_ENV === "development");

export const isGoogleConfigured = () =>
  Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

export const GUEST_COOKIE = "triad_guest";
export const GUEST_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function shouldUseSecureCookies(request?: {
  headers?: { get(name: string): string | null };
  nextUrl?: { protocol?: string };
}): boolean {
  if (process.env.VERCEL === "1") return true;
  if ((process.env.AUTH_URL ?? "").startsWith("https://")) return true;
  if (request?.headers?.get("x-forwarded-proto") === "https") return true;
  if (request?.nextUrl?.protocol === "https:") return true;
  return false;
}

export const MOCK_USERS: Record<string, { username: string; name: string }> = {
  "nimbus@triad.test": { username: "Nimbus", name: "Nimbus" },
  "merge-test@triad.test": { username: "MergeTester", name: "Merge Tester" },
  "fresh-google@triad.test": { username: "FreshGoogle", name: "Fresh Google" },
};
