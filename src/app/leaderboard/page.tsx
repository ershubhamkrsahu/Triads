import type { Metadata } from "next";
import LeaderboardPage from "@/components/LeaderboardPage";

export const metadata: Metadata = {
  title: "Leaderboard",
  description:
    "Global Triad seasonal Elo standings, win rates, and solo AI progression.",
  alternates: { canonical: "/leaderboard" },
};

export default function LeaderboardRoute() {
  return <LeaderboardPage />;
}
