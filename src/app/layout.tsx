import type { Metadata, Viewport } from "next";
import { Fredoka, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import "./site.css";
import "./tailwind.css";
import { PlayerProvider } from "@/providers/PlayerProvider";
import { AudioProvider } from "@/providers/AudioProvider";
import PlayerModals from "@/components/PlayerModals";

const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-fredoka",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Triad — The Three-Piece Twist",
  description:
    "A tactile 3D garden take on three-in-a-row. Place three pieces, hop to a line, and play local, against the garden AI, or online.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAF8F3",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fredoka.variable} ${jakarta.variable}`}>
      <body>
        <PlayerProvider>
          <AudioProvider>
            {children}
            <PlayerModals />
          </AudioProvider>
        </PlayerProvider>
      </body>
    </html>
  );
}
