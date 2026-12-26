import type { Metadata } from "next";
import RulesPage from "@/components/RulesPage";

export const metadata: Metadata = {
  title: "Rules",
  description:
    "Learn how to play Triad in three visual steps: place three pieces, hop anywhere on your turn, and align three to win.",
  alternates: { canonical: "/rules" },
};

export default function RulesRoute() {
  return <RulesPage />;
}
