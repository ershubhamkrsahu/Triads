import type { Metadata } from "next";
import PrivacyPage from "@/components/PrivacyPage";

export const metadata: Metadata = {
  title: "Privacy & Contact",
  description:
    "How Triad handles essential guest cookies, optional Google Sign-In, browser preferences, and maintainer contact details.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyRoute() {
  return <PrivacyPage />;
}
