/** Resolve the canonical origin for metadata, sitemaps, and robots.txt. */
export function getSiteUrl(): string {
  const prodHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const branchHost = process.env.VERCEL_URL;
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.AUTH_URL ||
    (prodHost ? `https://${prodHost}` : "") ||
    (branchHost ? `https://${branchHost}` : "");
  return (configured || "http://localhost:3123").replace(/\/+$/, "");
}
