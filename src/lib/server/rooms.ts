import {
  applyMove,
  initialState,
  playerCoins,
  type Cell,
  type GameState,
  type Player,
} from "@/lib/game";
import { recordOnlineMatch } from "@/lib/server/matches";
import { rankDisplay } from "@/lib/ranks";

export interface SeatProfileInput {
  userId: string;
  username: string;
  avatar: string | null;
  elo: number;
  level: number;
  equippedPieceSkin: string;
  isGuest?: boolean;
}

export interface PlayerInfo {
  id: string;
  name: string;
  userId: string;
  username: string;
  avatar: string | null;
  elo: number;
  rankLabel: string;
  level: number;
  equippedPieceSkin: string;
  isGuest: boolean;
  joinedAt: number;
  lastSeen: number;
}

export interface RoomSnapshot {
  code: string;
  state: GameState;
  seats: Record<1, PlayerInfo | null> & Record<2, PlayerInfo | null>;
  matched: boolean;
  rematchVotes: Player[];
  round: number;
  ranked: boolean;
}

export interface Room {
  code: string;
  seats: Record<1, PlayerInfo | null> & Record<2, PlayerInfo | null>;
  state: GameState;
  rematchVotes: Player[];
  round: number;
  ranked: boolean;
  recordedResult: boolean;
  startedAt: number;
  lastResult: {
    eloDeltaX: number;
    eloDeltaO: number;
    recordedAt: number;
  } | null;
  updatedAt: number;
  lastActivity: number;
}

interface WaitingPlayer {
  id: string;
  name: string;
  profile: SeatProfileInput | null;
  roomCode: string;
  seat: Player;
  joinedAt: number;
}

interface RoomStore {
  rooms: Map<string, Room>;
  queue: WaitingPlayer[];
  listeners: Map<string, Set<(snapshot: RoomSnapshot) => void>>;
}

const globalStore = globalThis as typeof globalThis & {
  __triadRoomStore?: RoomStore;
};

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_TTL_MS = 15 * 60 * 1000;

function getStore(): RoomStore {
  if (!globalStore.__triadRoomStore) {
    globalStore.__triadRoomStore = {
      rooms: new Map(),
      queue: [],
      listeners: new Map(),
    };
  }
  return globalStore.__triadRoomStore;
}

function makeCode(store: RoomStore): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = "";
    for (let i = 0; i < 5; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!store.rooms.has(code)) return code;
  }
  return `R${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

export function sanitizeName(raw: unknown): string {
  const text = typeof raw === "string" ? raw.trim().slice(0, 18) : "";
  return text.replace(/[^\p{L}\p{N} _.-]/gu, "") || "Player";
}

export function sanitizeId(raw: unknown): string {
  return typeof raw === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(raw) ? raw : "";
}

function makePlayerInfo(
  id: string,
  fallbackName: string,
  now: number,
  profile?: SeatProfileInput | null
): PlayerInfo {
  const username = profile?.username || sanitizeName(fallbackName);
  return {
    id,
    name: username,
    userId: profile?.userId ?? `anon_${id}`,
    username,
    avatar: profile?.avatar ?? null,
    elo: profile?.elo ?? 1000,
    rankLabel: rankDisplay(profile?.elo ?? 1000),
    level: profile?.level ?? 1,
    equippedPieceSkin: profile?.equippedPieceSkin ?? "classic-gloss",
    isGuest: profile?.isGuest ?? true,
    joinedAt: now,
    lastSeen: now,
  };
}

export function snapshotOf(room: Room): RoomSnapshot {
  return {
    code: room.code,
    state: room.state,
    seats: {
      1: room.seats[1] ? { ...room.seats[1] } : null,
      2: room.seats[2] ? { ...room.seats[2] } : null,
    },
    matched: Boolean(room.seats[1] && room.seats[2]),
    rematchVotes: [...room.rematchVotes],
    round: room.round,
    ranked: room.ranked,
  };
}

function broadcast(room: Room) {
  const store = getStore();
  room.updatedAt = Date.now();
  const listeners = store.listeners.get(room.code);
  if (!listeners) return;
  const snapshot = snapshotOf(room);
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // ignore failed listener
    }
  }
}

function pruneExpired() {
  const store = getStore();
  const now = Date.now();
  for (const [code, room] of store.rooms) {
    if (now - room.lastActivity > ROOM_TTL_MS) {
      store.rooms.delete(code);
      store.listeners.delete(code);
      store.queue = store.queue.filter((entry) => entry.roomCode !== code);
    }
  }
  store.queue = store.queue.filter((entry) => {
    const room = store.rooms.get(entry.roomCode);
    return room !== undefined && now - entry.joinedAt < 5 * 60 * 1000 && !room.seats[2];
  });
}

export function createRoom(
  id: string,
  name: string,
  withQueue: boolean,
  profile?: SeatProfileInput | null
): RoomSnapshot {
  pruneExpired();
  const store = getStore();
  const code = makeCode(store);
  const now = Date.now();
  const info = makePlayerInfo(id, name, now, profile);
  const room: Room = {
    code,
    seats: { 1: info, 2: null },
    state: initialState(),
    rematchVotes: [],
    round: 1,
    ranked: withQueue,
    recordedResult: false,
    startedAt: now,
    lastResult: null,
    updatedAt: now,
    lastActivity: now,
  };
  store.rooms.set(code, room);
  if (withQueue) {
    store.queue.push({ id, name: info.name, profile: profile ?? null, roomCode: code, seat: 1, joinedAt: now });
  }
  return snapshotOf(room);
}

export function joinRoom(
  codeRaw: string,
  id: string,
  name: string,
  profile?: SeatProfileInput | null
): RoomSnapshot | null {
  pruneExpired();
  const store = getStore();
  const code = codeRaw.trim().toUpperCase();
  const room = store.rooms.get(code);
  if (!room) return null;

  const now = Date.now();
  const applyProfile = (seat: PlayerInfo): PlayerInfo => {
    if (!profile) return { ...seat, name: seat.username };
    return {
      ...seat,
      name: profile.username,
      username: profile.username,
      userId: profile.userId,
      avatar: profile.avatar,
      elo: profile.elo,
      rankLabel: rankDisplay(profile.elo),
      level: profile.level,
      equippedPieceSkin: profile.equippedPieceSkin,
      isGuest: profile.isGuest ?? seat.isGuest,
      lastSeen: now,
    };
  };

  // Reconnecting seat owner
  if (room.seats[1]?.id === id) {
    room.seats[1] = applyProfile(room.seats[1]);
    room.lastActivity = now;
    broadcast(room);
    return snapshotOf(room);
  }
  if (room.seats[2]?.id === id) {
    room.seats[2] = applyProfile(room.seats[2]);
    room.lastActivity = now;
    broadcast(room);
    return snapshotOf(room);
  }
  if (!room.seats[1]) {
    room.seats[1] = makePlayerInfo(id, name, now, profile);
    room.lastActivity = now;
    broadcast(room);
    return snapshotOf(room);
  }
  if (!room.seats[2]) {
    room.seats[2] = makePlayerInfo(id, name, now, profile);
    room.lastActivity = now;
    room.rematchVotes = [];
    // If this room was in the matchmaking queue, remove it now that it is full.
    store.queue = store.queue.filter((entry) => entry.roomCode !== code);
    broadcast(room);
    return snapshotOf(room);
  }
  return null; // full
}

export function cancelMatch(id: string) {
  const store = getStore();
  store.queue = store.queue.filter((entry) => entry.id !== id);
}

export function matchmake(
  id: string,
  name: string,
  profile?: SeatProfileInput | null
): RoomSnapshot {
  pruneExpired();
  cancelMatch(id);
  const store = getStore();
  const other = store.queue.find((entry) => entry.id !== id && entry.profile?.userId !== profile?.userId);
  if (other) {
    const room = store.rooms.get(other.roomCode);
    if (room && !room.seats[2]) {
      store.queue = store.queue.filter((entry) => entry.roomCode !== room.code);
      const joined = joinRoom(room.code, id, name, profile);
      if (joined) return joined;
    }
  }
  return createRoom(id, name, true, profile);
}

export function getRoomSnapshot(
  codeRaw: string,
  id: string
): (RoomSnapshot & { seat: Player | null }) | null {
  const store = getStore();
  const room = store.rooms.get(codeRaw.trim().toUpperCase());
  if (!room) return null;
  return { ...snapshotOf(room), seat: getSeat(room, id) };
}

export function getSeat(room: Room, id: string): Player | null {
  if (room.seats[1]?.id === id) return 1;
  if (room.seats[2]?.id === id) return 2;
  return null;
}

function countPlayerHops(state: GameState, player: Player): number {
  let count = 0;
  for (const entry of [...state.history, state]) {
    if (entry.lastMove && entry.lastMove.from !== null && entry.lastMovePlayer === player) count += 1;
  }
  return count;
}

async function recordFinishedRoom(room: Room): Promise<void> {
  if (room.recordedResult) return;
  const x = room.seats[1];
  const o = room.seats[2];
  if (!x || !o) return;
  if (!room.state.winner && !room.state.draw) return;

  const winnerSide = room.state.winner === 1 ? "X" : room.state.winner === 2 ? "O" : "DRAW";
  const winnerUserId = room.state.winner === 1 ? x.userId : room.state.winner === 2 ? o.userId : null;
  const durationSec = Math.max(0, Math.round((Date.now() - room.startedAt) / 1000));

  try {
    const result = await recordOnlineMatch({
      roomCode: room.code,
      round: room.round,
      ranked: room.ranked,
      xUserId: x.userId,
      oUserId: o.userId,
      winnerSide,
      winnerUserId,
      movesCount: room.state.moveCount,
      hopsX: countPlayerHops(room.state, 1),
      hopsO: countPlayerHops(room.state, 2),
      durationSec,
    });
    room.recordedResult = true;
    room.lastResult = {
      eloDeltaX: result.eloDeltaX,
      eloDeltaO: result.eloDeltaO,
      recordedAt: Date.now(),
    };
  } catch (err) {
    console.error("[triad] failed to record online match", err);
  }
}

export async function applyOnlineMove(
  codeRaw: string,
  id: string,
  cell: Cell,
  from?: Cell | null
): Promise<RoomSnapshot | null> {
  pruneExpired();
  const store = getStore();
  const room = store.rooms.get(codeRaw.trim().toUpperCase());
  if (!room || !room.seats[1] || !room.seats[2]) return null;
  const seat = getSeat(room, id);
  if (!seat || room.state.turn !== seat || room.state.winner || room.state.draw) {
    return snapshotOf(room);
  }

  const coins = playerCoins(room.state.board, seat);
  const move =
    coins.length < 3
      ? { from: null, to: cell }
      : { from: typeof from === "number" ? from : null, to: cell };

  // If the player has 3 coins, `from` must be one of their own coins.
  if (move.from !== null && !coins.includes(move.from)) return snapshotOf(room);

  const nextState =
    move.from === null && coins.length < 3
      ? applyMove(room.state, move)
      : handleCellClickWithSource(room.state, move.from, move.to);

  if (nextState === room.state) return snapshotOf(room);
  const finished = Boolean(nextState.winner || nextState.draw);
  room.state = nextState;
  room.lastActivity = Date.now();
  room.rematchVotes = [];

  if (finished) {
    // Persist rewards/Elo before broadcasting the win so clients refreshing
    // their profile immediately after the win toast see the updated totals.
    await recordFinishedRoom(room);
  }

  broadcast(room);
  return snapshotOf(room);
}

function handleCellClickWithSource(state: GameState, from: Cell | null, to: Cell): GameState {
  if (from === null) return state;
  return applyMove(state, { from, to });
}

export function voteRematch(codeRaw: string, id: string): RoomSnapshot | null {
  const store = getStore();
  const room = store.rooms.get(codeRaw.trim().toUpperCase());
  if (!room) return null;
  const seat = getSeat(room, id);
  if (!seat) return snapshotOf(room);

  if (!room.rematchVotes.includes(seat)) room.rematchVotes.push(seat);
  if (room.rematchVotes.length >= 2 && room.seats[1] && room.seats[2]) {
    room.state = initialState();
    room.state.turn = 1;
    room.rematchVotes = [];
    room.round += 1;
    room.recordedResult = false;
    room.startedAt = Date.now();
    room.lastResult = null;
  }
  room.lastActivity = Date.now();
  broadcast(room);
  return snapshotOf(room);
}

export function leaveRoom(codeRaw: string, id: string): RoomSnapshot | null {
  const store = getStore();
  const code = codeRaw.trim().toUpperCase();
  const room = store.rooms.get(code);
  if (!room) return null;
  const seat = getSeat(room, id);
  if (seat) {
    room.seats[seat] = null;
    room.rematchVotes = [];
    room.lastActivity = Date.now();
    broadcast(room);
    if (!room.seats[1] && !room.seats[2]) {
      store.rooms.delete(code);
      store.listeners.delete(code);
    }
  }
  store.queue = store.queue.filter((entry) => entry.id !== id);
  return snapshotOf(room);
}

/**
 * Idempotently finalize a finished room on behalf of a seated player. Used by
 * POST /api/matches/complete?roomCode=... to expose the authoritative online
 * result through the Match Completion API.
 */
export async function completeRoomForPlayer(codeRaw: string, id: string) {
  const store = getStore();
  const code = codeRaw.trim().toUpperCase();
  const room = store.rooms.get(code);
  if (!room) return { error: "Room not found", status: 404 as const };
  const seat = getSeat(room, id);
  if (!seat) return { error: "You are not seated in this room", status: 403 as const };
  if (!room.state.winner && !room.state.draw) {
    return { error: "Match is not finished yet", status: 409 as const };
  }
  await recordFinishedRoom(room);
  return {
    room,
    seat,
    xUserId: room.seats[1]?.userId ?? null,
    oUserId: room.seats[2]?.userId ?? null,
    eloDeltaX: room.lastResult?.eloDeltaX ?? 0,
    eloDeltaO: room.lastResult?.eloDeltaO ?? 0,
  };
}

export function subscribe(
  codeRaw: string,
  id: string,
  listener: (snapshot: RoomSnapshot) => void
): (() => void) | null {
  const store = getStore();
  const code = codeRaw.trim().toUpperCase();
  const room = store.rooms.get(code);
  if (!room) return null;
  const seat = getSeat(room, id);
  if (!seat) return null;

  room.seats[seat] = { ...room.seats[seat]!, lastSeen: Date.now() };
  room.lastActivity = Date.now();
  let set = store.listeners.get(code);
  if (!set) {
    set = new Set();
    store.listeners.set(code, set);
  }
  set.add(listener);
  broadcast(room);

  return () => {
    set?.delete(listener);
    if (set && set.size === 0) store.listeners.delete(code);
  };
}
