"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Cell, Player } from "@/lib/game";
import {
  buildInviteUrl,
  identitySnapshot,
  onlineApi,
  saveName,
  seatOf,
  SERVER_IDENTITY,
  subscribeIdentity,
} from "@/lib/online-client";
import type { RoomSnapshot } from "@/lib/server/rooms";

export type ConnectionState = "idle" | "connecting" | "live" | "reconnecting";

let earlyInvite: { code: string; promise: Promise<RoomSnapshot> } | null = null;

function readInviteCode(): string | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("room");
  const clean = raw?.trim().toUpperCase();
  return clean ? clean : null;
}

// Opening /play?room=CODE should put the join request on the wire immediately,
// before first hydration and WebGL setup can occupy the main thread.
if (typeof window !== "undefined") {
  const invite = readInviteCode();
  if (invite && /^[A-Z0-9]{4,6}$/.test(invite)) {
    const identity = identitySnapshot();
    if (identity.id) {
      const promise = onlineApi.joinRoom(identity, invite);
      promise.catch(() => undefined);
      earlyInvite = { code: invite, promise };
    }
  }
}

export function useOnlineRoom(options?: { onInviteJoined?: () => void }) {
  const onInviteJoinedRef = useRef(options?.onInviteJoined);
  useEffect(() => {
    onInviteJoinedRef.current = options?.onInviteJoined;
  }, [options?.onInviteJoined]);
  const identity = useSyncExternalStore(subscribeIdentity, identitySnapshot, () => SERVER_IDENTITY);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionState>("idle");
  const [copied, setCopied] = useState(false);
  const autoJoinedRef = useRef(false);
  const snapshotRef = useRef<RoomSnapshot | null>(null);
  const lastEventAtRef = useRef(0);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const seat: Player | null = seatOf(snapshot, identity.id);
  const code = snapshot?.code ?? null;

  // Real-time room updates over Server-Sent Events with serverless polling fallback
  useEffect(() => {
    if (!code || seat === null || !identity.id) return;
    lastEventAtRef.current = Date.now();
    const source = new EventSource(
      `/api/online/rooms/${encodeURIComponent(code)}/stream?playerId=${encodeURIComponent(identity.id)}`
    );
    source.addEventListener("room", (event) => {
      try {
        const next = JSON.parse((event as MessageEvent).data) as RoomSnapshot;
        lastEventAtRef.current = Date.now();
        setSnapshot(next);
        setConnection(next.matched ? "live" : "connecting");
      } catch {
        // ignore malformed frame
      }
    });
    source.addEventListener("error", (event) => {
      const messageEvent = event as MessageEvent<string>;
      if (messageEvent.data) {
        try {
          const data = JSON.parse(messageEvent.data) as { message?: string };
          if (data.message) setError(data.message);
        } catch {
          // ignore
        }
      } else {
        setConnection("reconnecting");
      }
    });
    source.onopen = () => {
      lastEventAtRef.current = Date.now();
      setConnection((prev) =>
        prev === "live" || snapshotRef.current?.matched ? "live" : "connecting"
      );
    };

    const fallbackPoll = window.setInterval(() => {
      if (document.hidden) return;
      if (source.readyState === EventSource.OPEN && Date.now() - lastEventAtRef.current < 22_000) {
        return;
      }
      void fetch(
        `/api/online/rooms/${encodeURIComponent(code)}?playerId=${encodeURIComponent(identity.id)}`,
        { cache: "no-store" }
      )
        .then((res) => (res.ok ? (res.json() as Promise<RoomSnapshot>) : null))
        .then((next) => {
          if (!next) return;
          lastEventAtRef.current = Date.now();
          setSnapshot(next);
          setConnection(next.matched ? "live" : "connecting");
        })
        .catch(() => undefined);
    }, 2500);

    return () => {
      source.close();
      window.clearInterval(fallbackPoll);
    };
  }, [code, seat, identity.id]);

  const run = useCallback(async (action: () => Promise<RoomSnapshot>) => {
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      setSnapshot(next);
      setConnection(next.matched ? "live" : "connecting");
      return next;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect.");
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const setName = useCallback((name: string) => {
    saveName(name.slice(0, 18));
  }, []);

  const findMatch = useCallback(() => run(() => onlineApi.match(identity)), [run, identity]);

  const cancelMatch = useCallback(async () => {
    setBusy(true);
    await onlineApi.cancelMatch(identity).catch(() => undefined);
    setSnapshot(null);
    setConnection("idle");
    setBusy(false);
  }, [identity]);

  const createRoom = useCallback(() => run(() => onlineApi.createRoom(identity)), [run, identity]);

  const joinCode = useCallback(
    (raw: string) => {
      const clean = raw.trim().toUpperCase();
      if (!/^[A-Z0-9]{4,6}$/.test(clean)) {
        setError("Enter a 5-letter room code.");
        return Promise.resolve(null);
      }
      return run(() => onlineApi.joinRoom(identity, clean));
    },
    [run, identity]
  );

  const sendMove = useCallback(
    async (cell: Cell, from: Cell | null) => {
      if (!snapshot || seat === null || snapshot.state.turn !== seat) return;
      await run(() => onlineApi.move(identity, snapshot.code, cell, from));
    },
    [snapshot, seat, identity, run]
  );

  const voteRematch = useCallback(async () => {
    if (!snapshot) return;
    await run(() => onlineApi.rematch(identity, snapshot.code));
  }, [snapshot, identity, run]);

  const leave = useCallback(async () => {
    if (snapshot) {
      await onlineApi.leave(identity, snapshot.code).catch(() => undefined);
    }
    setSnapshot(null);
    setConnection("idle");
    setError(null);
    if (typeof window !== "undefined" && window.location.search.includes("room=")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      window.history.replaceState({}, "", url.toString());
    }
  }, [snapshot, identity]);

  const copyText = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const input = document.createElement("textarea");
      input.value = text;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  }, []);

  const copyInvite = useCallback(async () => {
    if (!code) return;
    await copyText(buildInviteUrl(code));
  }, [code, copyText]);

  const createRoomAndInvite = useCallback(async () => {
    const created = await run(() => onlineApi.createRoom(identity));
    if (!created) return null;
    await copyText(buildInviteUrl(created.code));
    return created;
  }, [run, identity, copyText]);

  // Auto-join when opening an invite link like /play?room=ABCDE
  useEffect(() => {
    if (autoJoinedRef.current || !identity.id) return;
    const invite = readInviteCode();
    if (!invite) return;
    autoJoinedRef.current = true;
    const prewarmed = earlyInvite?.code === invite ? earlyInvite.promise : null;
    void Promise.resolve().then(async () => {
      const joined = prewarmed ? await run(() => prewarmed) : await joinCode(invite);
      if (joined) onInviteJoinedRef.current?.();
    });
  }, [identity.id, joinCode, run]);

  return {
    identity,
    snapshot,
    seat,
    busy,
    error,
    connection,
    copied,
    setName,
    findMatch,
    cancelMatch,
    createRoom,
    joinCode,
    sendMove,
    voteRematch,
    leave,
    copyInvite,
    createRoomAndInvite,
    clearError: () => setError(null),
  };
}
