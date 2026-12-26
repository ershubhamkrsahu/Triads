import {
  applyMove,
  initialState,
  playerCoins,
  type Cell,
  type GameState,
  type Player,
} from "@/lib/game";
import { prisma } from "@/lib/prisma";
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

export interface RoomPushPayload {
  snapshot: RoomSnapshot;
  version: number;
}

export interface RoomLastResult {
  eloDeltaX: number;
  eloDeltaO: number;
  recordedAt: number;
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
  lastResult: RoomLastResult | null;
  version: number;
  updatedAt: number;
  lastActivity: number;
}

type OnlineRoomRecord = {
  code: string;
  seat1Id: string | null;
  seat2Id: string | null;
  seat1Json: string | null;
  seat2Json: string | null;
  stateJson: string;
  rematchVotesJson: string;
  round: number;
  ranked: boolean;
  inQueue: boolean;
  recordedResult: boolean;
  lastResultJson: string | null;
  version: number;
  startedAt: Date;
  updatedAt: Date;
  lastActivity: Date;
};

const globalStore = globalThis as typeof globalThis & {
  __triadRoomListeners?: Map<string, Set<(payload: RoomPushPayload) => void>>;
  __triadLastPruneAt?: number;
};

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_TTL_MS = 15 * 60 * 1000;
const QUEUE_TTL_MS = 5 * 60 * 1000;
const PRUNE_INTERVAL_MS = 30 * 1000;

function getListenersMap() {
  if (!globalStore.__triadRoomListeners) {
    globalStore.__triadRoomListeners = new Map();
  }
  return globalStore.__triadRoomListeners;
}

function isPrismaError(err: unknown, code: string): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === code
  );
}

function randomCode(): string {
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

function parseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function parseRoom(row: OnlineRoomRecord): Room {
  return {
    code: row.code,
    seats: {
      1: parseJson<PlayerInfo | null>(row.seat1Json, null),
      2: parseJson<PlayerInfo | null>(row.seat2Json, null),
    },
    state: parseJson<GameState>(row.stateJson, initialState()),
    rematchVotes: parseJson<Player[]>(row.rematchVotesJson, []),
    round: row.round,
    ranked: row.ranked,
    recordedResult: row.recordedResult,
    startedAt: row.startedAt.getTime(),
    lastResult: parseJson<RoomLastResult | null>(row.lastResultJson, null),
    version: row.version,
    updatedAt: row.updatedAt.getTime(),
    lastActivity: row.lastActivity.getTime(),
  };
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

function applyProfileToSeat(
  seat: PlayerInfo,
  now: number,
  profile?: SeatProfileInput | null
): PlayerInfo {
  if (!profile) return { ...seat, name: seat.username, lastSeen: now };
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

function emitLocal(room: Room) {
  const listeners = getListenersMap().get(room.code);
  if (!listeners || listeners.size === 0) return;
  const payload: RoomPushPayload = {
    snapshot: snapshotOf(room),
    version: room.version,
  };
  for (const listener of listeners) {
    try {
      listener(payload);
    } catch {
      // ignore failed listener
    }
  }
}

export async function pruneExpired(force = false) {
  const now = Date.now();
  if (
    !force &&
    globalStore.__triadLastPruneAt &&
    now - globalStore.__triadLastPruneAt < PRUNE_INTERVAL_MS
  ) {
    return;
  }
  globalStore.__triadLastPruneAt = now;
  const roomCutoff = new Date(now - ROOM_TTL_MS);
  const queueCutoff = new Date(now - QUEUE_TTL_MS);

  await Promise.all([
    prisma.onlineRoom.deleteMany({
      where: { lastActivity: { lt: roomCutoff } },
    }),
    prisma.onlineRoom.updateMany({
      where: { inQueue: true, startedAt: { lt: queueCutoff } },
      data: { inQueue: false },
    }),
  ]).catch(() => undefined);
}

export async function createRoom(
  id: string,
  name: string,
  withQueue: boolean,
  profile?: SeatProfileInput | null
): Promise<RoomSnapshot> {
  const now = Date.now();
  const info = makePlayerInfo(id, name, now, profile);
  const initial = initialState();

  for (let attempt = 0; attempt < 10; attempt++) {
    const code = attempt < 9 ? randomCode() : `R${now.toString(36).toUpperCase().slice(-5)}`;
    try {
      const row = await prisma.onlineRoom.create({
        data: {
          code,
          seat1Id: id,
          seat2Id: null,
          seat1Json: JSON.stringify(info),
          seat2Json: null,
          stateJson: JSON.stringify(initial),
          rematchVotesJson: "[]",
          round: 1,
          ranked: withQueue,
          inQueue: withQueue,
          recordedResult: false,
          lastResultJson: null,
          version: 1,
          startedAt: new Date(now),
          lastActivity: new Date(now),
        },
      });
      return snapshotOf(parseRoom(row));
    } catch (err) {
      if (!isPrismaError(err, "P2002") || attempt === 9) throw err;
    }
  }

  throw new Error("Could not allocate room code");
}

export async function joinRoom(
  codeRaw: string,
  id: string,
  name: string,
  profile?: SeatProfileInput | null
): Promise<RoomSnapshot | null> {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return null;

  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await prisma.onlineRoom.findUnique({ where: { code } });
    if (!row) return null;
    const now = Date.now();
    if (now - row.lastActivity.getTime() > ROOM_TTL_MS) {
      await prisma.onlineRoom.deleteMany({ where: { code } }).catch(() => undefined);
      return null;
    }

    const room = parseRoom(row);
    let nextSeat1 = room.seats[1];
    let nextSeat2 = room.seats[2];
    let nextSeat1Id = row.seat1Id;
    let nextSeat2Id = row.seat2Id;
    let nextRematch = room.rematchVotes;
    let nextInQueue = row.inQueue;

    if (room.seats[1]?.id === id) {
      nextSeat1 = applyProfileToSeat(room.seats[1], now, profile);
    } else if (room.seats[2]?.id === id) {
      nextSeat2 = applyProfileToSeat(room.seats[2], now, profile);
    } else if (!room.seats[1]) {
      nextSeat1 = makePlayerInfo(id, name, now, profile);
      nextSeat1Id = id;
    } else if (!room.seats[2]) {
      nextSeat2 = makePlayerInfo(id, name, now, profile);
      nextSeat2Id = id;
      nextRematch = [];
      nextInQueue = false;
    } else {
      return null;
    }

    try {
      const updated = await prisma.onlineRoom.update({
        where: { code, version: row.version },
        data: {
          seat1Id: nextSeat1Id,
          seat2Id: nextSeat2Id,
          seat1Json: nextSeat1 ? JSON.stringify(nextSeat1) : null,
          seat2Json: nextSeat2 ? JSON.stringify(nextSeat2) : null,
          rematchVotesJson: JSON.stringify(nextRematch),
          inQueue: nextInQueue,
          lastActivity: new Date(now),
          version: { increment: 1 },
        },
      });
      const parsed = parseRoom(updated);
      emitLocal(parsed);
      return snapshotOf(parsed);
    } catch (err) {
      if (!isPrismaError(err, "P2025")) throw err;
    }
  }

  return null;
}

export async function cancelMatch(id: string): Promise<void> {
  await prisma.onlineRoom.deleteMany({
    where: {
      inQueue: true,
      seat1Id: id,
      seat2Id: null,
    },
  });
}

export async function matchmake(
  id: string,
  name: string,
  profile?: SeatProfileInput | null
): Promise<RoomSnapshot> {
  await cancelMatch(id);

  const now = Date.now();
  const queueCutoff = new Date(now - QUEUE_TTL_MS);
  const candidates = await prisma.onlineRoom.findMany({
    where: {
      inQueue: true,
      seat2Id: null,
      seat1Id: { not: id },
      startedAt: { gt: queueCutoff },
    },
    orderBy: { startedAt: "asc" },
    take: 8,
  });

  for (const candidate of candidates) {
    const hostSeat = parseJson<PlayerInfo | null>(candidate.seat1Json, null);
    if (profile?.userId && hostSeat?.userId === profile.userId) continue;

    const guestInfo = makePlayerInfo(id, name, now, profile);
    try {
      const updated = await prisma.onlineRoom.update({
        where: {
          code: candidate.code,
          seat2Id: null,
          inQueue: true,
          version: candidate.version,
        },
        data: {
          seat2Id: id,
          seat2Json: JSON.stringify(guestInfo),
          inQueue: false,
          rematchVotesJson: "[]",
          lastActivity: new Date(now),
          version: { increment: 1 },
        },
      });
      const parsed = parseRoom(updated);
      emitLocal(parsed);
      return snapshotOf(parsed);
    } catch (err) {
      if (!isPrismaError(err, "P2025")) throw err;
    }
  }

  return createRoom(id, name, true, profile);
}

export async function getRoomSnapshot(
  codeRaw: string,
  id: string
): Promise<(RoomSnapshot & { seat: Player | null }) | null> {
  const row = await prisma.onlineRoom.findUnique({
    where: { code: codeRaw.trim().toUpperCase() },
  });
  if (!row) return null;
  if (Date.now() - row.lastActivity.getTime() > ROOM_TTL_MS) {
    await prisma.onlineRoom.deleteMany({ where: { code: row.code } }).catch(() => undefined);
    return null;
  }
  const room = parseRoom(row);
  return { ...snapshotOf(room), seat: getSeat(room, id) };
}

export async function getRoomVersion(
  codeRaw: string
): Promise<{ version: number; expired: boolean } | null> {
  const code = codeRaw.trim().toUpperCase();
  const row = await prisma.onlineRoom.findUnique({
    where: { code },
    select: { version: true, lastActivity: true },
  });
  if (!row) return null;
  const expired = Date.now() - row.lastActivity.getTime() > ROOM_TTL_MS;
  if (expired) {
    await prisma.onlineRoom.deleteMany({ where: { code } }).catch(() => undefined);
  }
  return { version: row.version, expired };
}

export async function getRoomStreamState(
  codeRaw: string,
  id: string
): Promise<{ snapshot: RoomSnapshot; seat: Player | null; version: number } | null> {
  const row = await prisma.onlineRoom.findUnique({
    where: { code: codeRaw.trim().toUpperCase() },
  });
  if (!row) return null;
  if (Date.now() - row.lastActivity.getTime() > ROOM_TTL_MS) {
    await prisma.onlineRoom.deleteMany({ where: { code: row.code } }).catch(() => undefined);
    return null;
  }
  const room = parseRoom(row);
  return {
    snapshot: snapshotOf(room),
    seat: getSeat(room, id),
    version: room.version,
  };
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

async function recordFinishedRoom(room: Room): Promise<Room> {
  if (room.recordedResult) return room;
  const x = room.seats[1];
  const o = room.seats[2];
  if (!x || !o) return room;
  if (!room.state.winner && !room.state.draw) return room;

  const claim = await prisma.onlineRoom.updateMany({
    where: {
      code: room.code,
      round: room.round,
      recordedResult: false,
    },
    data: { recordedResult: true },
  });
  if (claim.count === 0) {
    const fresh = await prisma.onlineRoom.findUnique({ where: { code: room.code } });
    return fresh ? parseRoom(fresh) : room;
  }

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
    const lastResult: RoomLastResult = {
      eloDeltaX: result.eloDeltaX,
      eloDeltaO: result.eloDeltaO,
      recordedAt: Date.now(),
    };
    const updated = await prisma.onlineRoom.update({
      where: { code: room.code },
      data: {
        lastResultJson: JSON.stringify(lastResult),
        version: { increment: 1 },
      },
    });
    return parseRoom(updated);
  } catch (err) {
    await prisma.onlineRoom
      .updateMany({
        where: { code: room.code, round: room.round },
        data: { recordedResult: false },
      })
      .catch(() => undefined);
    console.error("[triad] failed to record online match", err);
    return room;
  }
}

export async function applyOnlineMove(
  codeRaw: string,
  id: string,
  cell: Cell,
  from?: Cell | null
): Promise<RoomSnapshot | null> {
  const code = codeRaw.trim().toUpperCase();
  const row = await prisma.onlineRoom.findUnique({ where: { code } });
  if (!row) return null;

  const room = parseRoom(row);
  if (!room.seats[1] || !room.seats[2]) return null;
  const seat = getSeat(room, id);
  if (!seat || room.state.turn !== seat || room.state.winner || room.state.draw) {
    return snapshotOf(room);
  }

  const coins = playerCoins(room.state.board, seat);
  const move =
    coins.length < 3
      ? { from: null, to: cell }
      : { from: typeof from === "number" ? from : null, to: cell };

  if (move.from !== null && !coins.includes(move.from)) return snapshotOf(room);

  const nextState =
    move.from === null && coins.length < 3
      ? applyMove(room.state, move)
      : handleCellClickWithSource(room.state, move.from, move.to);

  if (nextState === room.state) return snapshotOf(room);
  const finished = Boolean(nextState.winner || nextState.draw);

  try {
    const updated = await prisma.onlineRoom.update({
      where: { code, version: row.version },
      data: {
        stateJson: JSON.stringify(nextState),
        rematchVotesJson: "[]",
        lastActivity: new Date(),
        version: { increment: 1 },
      },
    });
    let currentRoom = parseRoom(updated);
    if (finished) {
      currentRoom = await recordFinishedRoom(currentRoom);
    }
    emitLocal(currentRoom);
    return snapshotOf(currentRoom);
  } catch (err) {
    if (!isPrismaError(err, "P2025")) throw err;
    const fresh = await prisma.onlineRoom.findUnique({ where: { code } });
    return fresh ? snapshotOf(parseRoom(fresh)) : null;
  }
}

function handleCellClickWithSource(state: GameState, from: Cell | null, to: Cell): GameState {
  if (from === null) return state;
  return applyMove(state, { from, to });
}

export async function voteRematch(codeRaw: string, id: string): Promise<RoomSnapshot | null> {
  const code = codeRaw.trim().toUpperCase();

  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await prisma.onlineRoom.findUnique({ where: { code } });
    if (!row) return null;
    const room = parseRoom(row);
    const seat = getSeat(room, id);
    if (!seat) return snapshotOf(room);

    const nextVotes = room.rematchVotes.includes(seat)
      ? [...room.rematchVotes]
      : [...room.rematchVotes, seat];
    const startNextRound = nextVotes.length >= 2 && Boolean(room.seats[1] && room.seats[2]);

    const nextState = startNextRound
      ? { ...initialState(), turn: 1 as Player }
      : room.state;

    try {
      const updated = await prisma.onlineRoom.update({
        where: { code, version: row.version },
        data: {
          stateJson: JSON.stringify(nextState),
          rematchVotesJson: JSON.stringify(startNextRound ? [] : nextVotes),
          round: startNextRound ? room.round + 1 : room.round,
          recordedResult: startNextRound ? false : room.recordedResult,
          lastResultJson: startNextRound ? null : row.lastResultJson,
          startedAt: startNextRound ? new Date() : row.startedAt,
          lastActivity: new Date(),
          version: { increment: 1 },
        },
      });
      const parsed = parseRoom(updated);
      emitLocal(parsed);
      return snapshotOf(parsed);
    } catch (err) {
      if (!isPrismaError(err, "P2025")) throw err;
    }
  }

  return null;
}

export async function leaveRoom(codeRaw: string, id: string): Promise<RoomSnapshot | null> {
  const code = codeRaw.trim().toUpperCase();
  await cancelMatch(id);

  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await prisma.onlineRoom.findUnique({ where: { code } });
    if (!row) return null;
    const room = parseRoom(row);
    const seat = getSeat(room, id);
    if (!seat) return snapshotOf(room);

    const nextSeat1 = seat === 1 ? null : room.seats[1];
    const nextSeat2 = seat === 2 ? null : room.seats[2];
    const nextSeat1Id = seat === 1 ? null : row.seat1Id;
    const nextSeat2Id = seat === 2 ? null : row.seat2Id;

    if (!nextSeat1 && !nextSeat2) {
      await prisma.onlineRoom.deleteMany({ where: { code } });
      getListenersMap().delete(code);
      return snapshotOf({ ...room, seats: { 1: null, 2: null }, rematchVotes: [] });
    }

    try {
      const updated = await prisma.onlineRoom.update({
        where: { code, version: row.version },
        data: {
          seat1Id: nextSeat1Id,
          seat2Id: nextSeat2Id,
          seat1Json: nextSeat1 ? JSON.stringify(nextSeat1) : null,
          seat2Json: nextSeat2 ? JSON.stringify(nextSeat2) : null,
          rematchVotesJson: "[]",
          inQueue: false,
          lastActivity: new Date(),
          version: { increment: 1 },
        },
      });
      const parsed = parseRoom(updated);
      emitLocal(parsed);
      return snapshotOf(parsed);
    } catch (err) {
      if (!isPrismaError(err, "P2025")) throw err;
    }
  }

  return null;
}

/**
 * Idempotently finalize a finished room on behalf of a seated player. Used by
 * POST /api/matches/complete?roomCode=... to expose the authoritative online
 * result through the Match Completion API.
 */
export async function completeRoomForPlayer(codeRaw: string, id: string) {
  const code = codeRaw.trim().toUpperCase();
  const row = await prisma.onlineRoom.findUnique({ where: { code } });
  if (!row) return { error: "Room not found", status: 404 as const };
  let room = parseRoom(row);
  const seat = getSeat(room, id);
  if (!seat) return { error: "You are not seated in this room", status: 403 as const };
  if (!room.state.winner && !room.state.draw) {
    return { error: "Match is not finished yet", status: 409 as const };
  }
  room = await recordFinishedRoom(room);
  return {
    room,
    seat,
    xUserId: room.seats[1]?.userId ?? null,
    oUserId: room.seats[2]?.userId ?? null,
    eloDeltaX: room.lastResult?.eloDeltaX ?? 0,
    eloDeltaO: room.lastResult?.eloDeltaO ?? 0,
  };
}

export function subscribeLocal(
  codeRaw: string,
  listener: (payload: RoomPushPayload) => void
): () => void {
  const code = codeRaw.trim().toUpperCase();
  const listenersMap = getListenersMap();
  let set = listenersMap.get(code);
  if (!set) {
    set = new Set();
    listenersMap.set(code, set);
  }
  set.add(listener);

  return () => {
    set?.delete(listener);
    if (set && set.size === 0) listenersMap.delete(code);
  };
}

export async function subscribe(
  codeRaw: string,
  id: string,
  listener: (snapshot: RoomSnapshot) => void
): Promise<(() => void) | null> {
  const code = codeRaw.trim().toUpperCase();
  const row = await prisma.onlineRoom.findUnique({ where: { code } });
  if (!row) return null;
  const room = parseRoom(row);
  if (!getSeat(room, id)) return null;
  return subscribeLocal(code, ({ snapshot }) => listener(snapshot));
}
