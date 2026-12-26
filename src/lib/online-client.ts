import type { Cell, Player } from "@/lib/game";
import type { RoomSnapshot } from "@/lib/server/rooms";

export interface OnlineIdentity {
  id: string;
  name: string;
}

const ID_KEY = "triad-player-id";
const NAME_KEY = "triad-player-name";

const DEFAULT_NAMES = ["Sunny", "Pebble", "Mochi", "Nimbus", "Biscuit", "Pip", "Clover", "Ziggy"];

export function loadIdentity(): OnlineIdentity {
  if (typeof window === "undefined") {
    return { id: "", name: "Player" };
  }
  let id = window.localStorage.getItem(ID_KEY) ?? "";
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
    id = crypto.randomUUID();
    window.localStorage.setItem(ID_KEY, id);
  }
  let name = window.localStorage.getItem(NAME_KEY) ?? "";
  if (!name) {
    name = DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)];
    window.localStorage.setItem(NAME_KEY, name);
  }
  return { id, name };
}

export const SERVER_IDENTITY: OnlineIdentity = { id: "", name: "Player" };

let cachedIdentity: OnlineIdentity | null = null;

export function identitySnapshot(): OnlineIdentity {
  const next = loadIdentity();
  if (cachedIdentity && cachedIdentity.id === next.id && cachedIdentity.name === next.name) {
    return cachedIdentity;
  }
  cachedIdentity = next;
  return next;
}

export function subscribeIdentity(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener("storage", onChange);
  window.addEventListener("triad-identity", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("triad-identity", onChange);
  };
}

export function saveName(name: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(NAME_KEY, name.slice(0, 18));
  window.dispatchEvent(new Event("triad-identity"));
}

async function post<T>(
  url: string,
  body: Record<string, unknown>,
  keepalive = false
): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Something went wrong. Please try again.");
  }
  return data as T;
}

export const onlineApi = {
  match: (identity: OnlineIdentity) =>
    post<RoomSnapshot>("/api/online/match", { playerId: identity.id, name: identity.name }),
  cancelMatch: (identity: OnlineIdentity) =>
    post<{ ok: true }>("/api/online/match/cancel", { playerId: identity.id }),
  createRoom: (identity: OnlineIdentity) =>
    post<RoomSnapshot>("/api/online/rooms", { playerId: identity.id, name: identity.name }),
  joinRoom: (identity: OnlineIdentity, code: string) =>
    post<RoomSnapshot>(`/api/online/rooms/${encodeURIComponent(code.trim().toUpperCase())}`, {
      playerId: identity.id,
      name: identity.name,
    }),
  move: (identity: OnlineIdentity, code: string, cell: Cell, from: Cell | null) =>
    post<RoomSnapshot>(`/api/online/rooms/${encodeURIComponent(code)}/move`, {
      playerId: identity.id,
      cell,
      from,
    }),
  rematch: (identity: OnlineIdentity, code: string) =>
    post<RoomSnapshot>(`/api/online/rooms/${encodeURIComponent(code)}/rematch`, {
      playerId: identity.id,
    }),
  leave: (identity: OnlineIdentity, code: string) =>
    post<{ ok: true }>(
      `/api/online/rooms/${encodeURIComponent(code)}/leave`,
      { playerId: identity.id },
      true
    ),
};

export function seatOf(snapshot: RoomSnapshot | null, id: string): Player | null {
  if (!snapshot || !id) return null;
  if (snapshot.seats[1]?.id === id) return 1;
  if (snapshot.seats[2]?.id === id) return 2;
  return null;
}

export function buildInviteUrl(code: string): string {
  if (typeof window === "undefined") return `/play?room=${code}`;
  const url = new URL("/play", window.location.origin);
  url.searchParams.set("room", code);
  return url.toString();
}
