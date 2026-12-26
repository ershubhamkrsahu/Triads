import type { Metadata } from "next";
import { Suspense } from "react";
import PlayClient from "@/components/PlayClient";

export const metadata: Metadata = {
  title: "Play",
  description:
    "Play Triad free in a sunlit 3D courtyard: pass-and-play locally, challenge three Garden AI tiers, or join live online rooms.",
  alternates: { canonical: "/play" },
};

export default function PlayPage() {
  return (
    <Suspense fallback={<main className="app-shell" aria-busy="true" />}>
      <PlayClient />
    </Suspense>
  );
}
