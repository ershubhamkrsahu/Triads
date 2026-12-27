import type { Metadata, Viewport } from "next";
import {
  Darumadrop_One,
  JetBrains_Mono,
  Mochiy_Pop_One,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "./globals.css";
import "./site.css";
import "./tailwind.css";
import { PlayerProvider } from "@/providers/PlayerProvider";
import { AudioProvider } from "@/providers/AudioProvider";
import { AtmosphereProvider } from "@/providers/AtmosphereProvider";
import { TactileProvider } from "@/components/TactileLayer";
import PlayerModals from "@/components/PlayerModals";
import CookieNotice from "@/components/CookieNotice";
import { getSiteUrl } from "@/lib/site-url";

const darumadropOne = Darumadrop_One({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-title",
  display: "swap",
});

const mochiyPopOne = Mochiy_Pop_One({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  applicationName: "Triad",
  alternates: {
    canonical: "/",
  },
  title: {
    default: "Triad — Three pieces · Infinite hops",
    template: "%s · Triad",
  },
  description:
    "A tactile 3D garden take on three-in-a-row. Place three pieces, hop to a line, and play local, against the garden AI, or online.",
  openGraph: {
    type: "website",
    siteName: "Triad",
    title: "Triad — Three pieces · Infinite hops",
    description:
      "Place three pieces, hop to a line, and play local, against the garden AI, or online in a sunlit 3D garden.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Triad — Three pieces · Infinite hops",
    description:
      "Place three pieces, hop to a line, and play local, against the garden AI, or online.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAF8F3",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body
        className={`${darumadropOne.variable} ${mochiyPopOne.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      >
        <PlayerProvider>
          <AtmosphereProvider>
            <AudioProvider>
              <TactileProvider>
                {children}
                <PlayerModals />
                <CookieNotice />
              </TactileProvider>
            </AudioProvider>
          </AtmosphereProvider>
        </PlayerProvider>
      </body>
    </html>
  );
}
