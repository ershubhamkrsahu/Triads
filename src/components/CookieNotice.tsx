"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";

const STORAGE_KEY = "triad-cookie-notice";

export default function CookieNotice() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(STORAGE_KEY)) {
        const timer = window.setTimeout(() => setVisible(true), 600);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  const dismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore
    }
  };

  // Never cover controls during active gameplay on /play
  if (!visible || pathname?.startsWith("/play")) return null;

  return (
    <aside className="cookie-notice" aria-label="Cookie and privacy notice">
      <p className="cookie-notice__text">
        Essential guest cookie &amp; local preferences keep matches and scores saved. Zero ad
        trackers.{" "}
        <Link href="/privacy" className="cookie-notice__link">
          Privacy Policy
        </Link>
      </p>
      <div className="cookie-notice__actions">
        <button type="button" className="cookie-notice__ok" onClick={dismiss}>
          Got it
        </button>
        <button
          type="button"
          className="cookie-notice__close"
          onClick={dismiss}
          aria-label="Dismiss cookie notice"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
