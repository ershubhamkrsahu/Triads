import type { Metadata, Viewport } from "next";
import { Fredoka, Nunito } from "next/font/google";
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

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-nunito",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Triad — The Three-Piece Twist",
  description:
    "A miniature 3D toy-world tic-tac-toe with glossy blue X, pink rubber O, three pieces per player, daily quests and live online rooms.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#c4e8b1",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fredoka.variable} ${nunito.variable}`}>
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
