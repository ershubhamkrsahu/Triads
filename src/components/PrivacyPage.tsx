import Link from "next/link";
import { ArrowRight, Cookie, Mail, Play, ShieldCheck } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";

export default function PrivacyPage() {
  return (
    <main className="site-page privacy-page">
      <SiteHeader />

      <div className="rules-shell">
        <header className="rules-hero">
          <span className="eyebrow">Privacy · Cookies · Contact</span>
          <h1>Transparent, minimalist data</h1>
          <p>
            Triad is free to play without ads, behavioral tracking, or third-party analytics.
          </p>
        </header>

        <section className="privacy-grid" aria-label="Privacy policy sections">
          <article className="privacy-card">
            <div className="privacy-card__head">
              <span className="privacy-card__icon" aria-hidden="true">
                <Cookie size={17} />
              </span>
              <h2>Essential Cookies</h2>
            </div>
            <p>
              Triad sets one strictly necessary HTTP-only cookie (<code>triad_guest</code>) so your
              guest Elo rating, match history, and daily quests stay saved across refreshes.
            </p>
            <p>
              If you choose to sign in with Google, Auth.js sets a signed session cookie strictly
              for authentication.
            </p>
          </article>

          <article className="privacy-card">
            <div className="privacy-card__head">
              <span className="privacy-card__icon" aria-hidden="true">
                <ShieldCheck size={17} />
              </span>
              <h2>Account &amp; Browser Data</h2>
            </div>
            <p>
              Local browser storage keeps your online room identity (<code>triad-player-id</code>),
              table display name, sound preferences, and cookie notice dismissal on your device.
            </p>
            <p>
              Signing in with Google links only your name, email, and avatar URL to sync your
              profile and merge guest progress.
            </p>
          </article>

          <article className="privacy-card privacy-card--wide" id="contact">
            <div className="privacy-card__head">
              <span className="privacy-card__icon" aria-hidden="true">
                <Mail size={17} />
              </span>
              <h2>Contact &amp; Data Requests</h2>
            </div>
            <p>
              Questions, bug reports, or data deletion requests? Open an issue or reach the
              maintainer directly via the public repository:
            </p>
            <div className="privacy-contact-links">
              <a
                href="https://github.com/ershubhamkrsahu/Triads/issues"
                target="_blank"
                rel="noopener noreferrer"
                className="privacy-contact-pill"
              >
                GitHub Support &amp; Issues <ArrowRight size={14} aria-hidden="true" />
              </a>
              <a
                href="https://github.com/ershubhamkrsahu/Triads"
                target="_blank"
                rel="noopener noreferrer"
                className="privacy-contact-pill"
              >
                ershubhamkrsahu/Triads
              </a>
            </div>
          </article>
        </section>

        <section className="rules-strip" aria-label="Quick actions">
          <div className="rules-strip__group">
            <span className="rules-strip__label">Pricing</span>
            <div className="rules-strip__pills">
              <span className="rules-chip">100% Free to Play</span>
              <span className="rules-chip">No Ads · No Paywalls</span>
            </div>
          </div>

          <div className="rules-strip__cta">
            <Link href="/play?mode=local" className="rules-btn rules-btn--primary">
              <Play size={15} fill="currentColor" aria-hidden="true" /> Play Now — Free
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
