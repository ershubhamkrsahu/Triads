import Link from "next/link";

export default function NotFound() {
  return (
    <main className="site-page">
      <div className="subpage-shell" style={{ textAlign: "center", paddingTop: "18vh" }}>
        <span className="eyebrow">Lost in the garden</span>
        <h1 style={{ marginTop: 12 }}>This path doesn&apos;t lead anywhere</h1>
        <p style={{ margin: "14px auto 0", maxWidth: "42ch" }}>
          The page you were looking for isn&apos;t in this garden. Head back to the board and play
          a round instead.
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 26, flexWrap: "wrap" }}>
          <Link href="/" className="cta-btn cta-btn--primary">
            Back to the garden
          </Link>
          <Link href="/play" className="cta-btn">
            Play a match
          </Link>
        </div>
      </div>
    </main>
  );
}
