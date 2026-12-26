"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { applyMove, type Cell, type Player } from "@/lib/game";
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
  const moveInFlightRef = useRef(0);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const seat: Player | null = seatOf(snapshot, identity.id);
  const code = snapshot?.code ?? null;

  const commitIncoming = useCallback((next: RoomSnapshot, fromBroadcast = false) => {
    setSnapshot((prev) => {
      if (
        prev &&
        prev.code === next.code &&
        moveInFlightRef.current > 0 &&
        next.round === prev.round &&
        next.state.moveCount < prev.state.moveCount
      ) {
        return prev;
      }
      return next;
    });
    setConnection(next.matched ? "live" : "connecting");
    if (!fromBroadcast) {
      try {
        channelRef.current?.postMessage(next);
      } catch {
        // ignore channel closed
      }
    }
  }, []);

  // Real-time room updates over Server-Sent Events + BroadcastChannel + focus sync
  useEffect(() => {
    if (!code || seat === null || !identity.id) return;
    lastEventAtRef.current = Date.now();

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(`triad-room-${code}`);
        channelRef.current = channel;
        channel.onmessage = (event) => {
          const next = event.data as RoomSnapshot | null;
          if (!next || next.code !== code) return;
          lastEventAtRef.current = Date.now();
          commitIncoming(next, true);
        };
      } catch {
        channel = null;
      }
    }

    const syncNow = () => {
      if (document.hidden) return;
      void fetch(
        `/api/online/rooms/${encodeURIComponent(code)}?playerId=${encodeURIComponent(identity.id)}`,
        { cache: "no-store" }
      )
        .then((res) => (res.ok ? (res.json() as Promise<RoomSnapshot>) : null))
        .then((next) => {
          if (!next) return;
          lastEventAtRef.current = Date.now();
          commitIncoming(next);
        })
        .catch(() => undefined);
    };

    const source = new EventSource(
      `/api/online/rooms/${encodeURIComponent(code)}/stream?playerId=${encodeURIComponent(identity.id)}`
    );
    source.addEventListener("room", (event) => {
      try {
        const next = JSON.parse((event as MessageEvent).data) as RoomSnapshot;
        lastEventAtRef.current = Date.now();
        commitIncoming(next);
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

    const onVisible = () => {
      if (!document.hidden) syncNow();
    };
    window.addEventListener("focus", syncNow);
    window.addEventListener("online", syncNow);
    document.addEventListener("visibilitychange", onVisible);

    // Quick recovery poll only when SSE isn't OPEN or silently stalls while waiting
    const fallbackPoll = window.setInterval(() => {
      if (document.hidden) return;
      const cur = snapshotRef.current;
      const awaitingOpponent =
        !cur?.matched ||
        (cur.state.turn !== seat && !cur.state.winner && !cur.state.draw);
      const staleMs = awaitingOpponent ? 3500 : 12_000;
      if (
        source.readyState === EventSource.OPEN &&
        Date.now() - lastEventAtRef.current < staleMs
      ) {
        return;
      }
      syncNow();
    }, 1000);

    return () => {
      source.close();
      channel?.close();
      if (channelRef.current === channel) channelRef.current = null;
      window.clearInterval(fallbackPoll);
      window.removeEventListener("focus", syncNow);
      window.removeEventListener("online", syncNow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [code, seat, identity.id, commitIncoming]);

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
      const prev = snapshotRef.current;
      if (!prev || seat === null || prev.state.turn !== seat || prev.state.winner || prev.state.draw) {
        return;
      }
      const nextState = applyMove(prev.state, { from, to: cell });
      if (nextState === prev.state) return;

      const optimistic: RoomSnapshot = {
        ...prev,
        state: nextState,
        rematchVotes: [],
      };
      setError(null);
      setSnapshot(optimistic);
      try {
        channelRef.current?.postMessage(optimistic);
      } catch {
        // ignore
      }

      moveInFlightRef.current += 1;
      try {
        const authoritative = await onlineApi.move(identity, prev.code, cell, from);
        moveInFlightRef.current = Math.max(0, moveInFlightRef.current - 1);
        lastEventAtRef.current = Date.now();
        commitIncoming(authoritative);
      } catch (err) {
        moveInFlightRef.current = Math.max(0, moveInFlightRef.current - 1);
        setSnapshot(prev);
        setError(err instanceof Error ? err.message : "Could not send move.");
      }
    },
    [seat, identity, commitIncoming]
  );

  const voteRematch = useCallback(async () => {
    const prev = snapshotRef.current;
    if (!prev || seat === null) return;
    if (!prev.rematchVotes.includes(seat)) {
      const optimistic: RoomSnapshot = {
        ...prev,
        rematchVotes: [...prev.rematchVotes, seat],
      };
      setSnapshot(optimistic);
    }
    try {
      const next = await onlineApi.rematch(identity, prev.code);
      lastEventAtRef.current = Date.now();
      commitIncoming(next);
    } catch (err) {
      setSnapshot(prev);
      setError(err instanceof Error ? err.message : "Could not connect.");
    }
  }, [seat, identity, commitIncoming]);

  const leave = useCallback(async () => {
    const prev = snapshotRef.current;
    setSnapshot(null);
    setConnection("idle");
    setError(null);
    if (typeof window !== "undefined" && window.location.search.includes("room=")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      window.history.replaceState({}, "", url.toString());
    }
    if (prev) {
      await onlineApi.leave(identity, prev.code).catch(() => undefined);
    }
  }, [identity]);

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
