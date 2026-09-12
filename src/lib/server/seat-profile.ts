import { getOrCreatePlayer } from "@/lib/server/player";
import type { SeatProfileInput } from "@/lib/server/rooms";

/** Resolve the authenticated or guest player and shape it for online rooms. */
export async function resolveSeatProfile(): Promise<SeatProfileInput> {
  const { user, profile } = await getOrCreatePlayer();
  return {
    userId: user.id,
    username: profile.username,
    avatar: profile.image,
    elo: profile.elo,
    level: profile.level,
    equippedPieceSkin: profile.equippedPieceSkin,
    isGuest: profile.isGuest,
  };
}
