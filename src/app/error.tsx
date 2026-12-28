"use client";

import Link from "next/link";

/**
 * Route-segment error boundary. Keeps the garden frame intact and offers a
 * retry instead of the framework's bare error page.
 */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="site-page">
      <div className="subpage-shell" style={{ textAlign: "center", paddingTop: "18vh" }}>
        <span className="eyebrow">Something toppled over</span>
        <h1 style={{ marginTop: 12 }}>The garden hit a snag</h1>
        <p style={{ margin: "14px auto 0", maxWidth: "42ch" }}>
          An unexpected error interrupted this view. Your saved progress is safe — try again, or
          head back to the garden.
        </p>
        <div className="error-actions">
          <button
            type="button"
            className="cta-btn cta-btn--primary cta-btn--hero-primary"
            onClick={reset}
          >
            Try again
          </button>
          <Link href="/" className="cta-btn cta-btn--outline-alt">
            Back to the garden
          </Link>
        </div>
      </div>
    </main>
  );
}
