import { Suspense } from "react";
import PlayClient from "@/components/PlayClient";

export default function PlayPage() {
  return (
    <Suspense fallback={<main className="app-shell" aria-busy="true" />}>
      <PlayClient />
    </Suspense>
  );
}
