import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSiteUrl();
  const lastModified = new Date();
  return [
    { url: `${base}/`, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/play`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/rules`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/leaderboard`, lastModified, changeFrequency: "daily", priority: 0.7 },
    { url: `${base}/privacy`, lastModified, changeFrequency: "yearly", priority: 0.4 },
  ];
}
