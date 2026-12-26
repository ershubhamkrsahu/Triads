import { NextResponse } from "next/server";
import {
  getRoomStreamState,
  getRoomVersion,
  sanitizeId,
  subscribeLocal,
  type RoomSnapshot,
} from "@/lib/server/rooms";

export const maxDuration = 55;

type Context = { params: Promise<{ code: string }> };

export async function GET(request: Request, { params }: Context) {
  const { code } = await params;
  const url = new URL(request.url);
  const id = sanitizeId(url.searchParams.get("playerId"));
  if (!id) return NextResponse.json({ error: "Invalid player id" }, { status: 400 });

  const initial = await getRoomStreamState(code, id);
  if (!initial || initial.seat === null) {
    return NextResponse.json({ error: "Room not found or you are not seated" }, { status: 404 });
  }

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let lifetime: ReturnType<typeof setTimeout> | null = null;
  let closed = false;
  let lastVersion = initial.version;
  let lastMatched = initial.snapshot.matched;
  let lastFinished = Boolean(initial.snapshot.state.winner || initial.snapshot.state.draw);
  let lastPayload = "";

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (heartbeat) clearInterval(heartbeat);
    if (pollTimer) clearTimeout(pollTimer);
    if (lifetime) clearTimeout(lifetime);
    unsubscribe?.();
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const enqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      const closeStream = () => {
        cleanup();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      const sendRoom = (snapshot: RoomSnapshot) => {
        lastMatched = snapshot.matched;
        lastFinished = Boolean(snapshot.state.winner || snapshot.state.draw);
        const serialized = JSON.stringify(snapshot);
        if (serialized === lastPayload) return;
        lastPayload = serialized;
        enqueue(`event: room\ndata: ${serialized}\n\n`);
      };

      enqueue("retry: 250\n\n");
      sendRoom(initial.snapshot);

      unsubscribe = subscribeLocal(code, ({ snapshot, version }) => {
        if (version >= lastVersion) lastVersion = version;
        sendRoom(snapshot);
      });

      const nextIntervalMs = () => {
        if (lastMatched && !lastFinished) return 140;
        if (!lastMatched) return 220;
        return 480;
      };

      const schedulePoll = () => {
        if (closed) return;
        pollTimer = setTimeout(async () => {
          if (closed) return;
          try {
            const ver = await getRoomVersion(code);
            if (closed) return;
            if (!ver || ver.expired) {
              enqueue(
                `event: error\ndata: ${JSON.stringify({ message: "Room closed" })}\n\n`
              );
              closeStream();
              return;
            }
            if (ver.version !== lastVersion) {
              const next = await getRoomStreamState(code, id);
              if (closed) return;
              if (!next || next.seat === null) {
                enqueue(
                  `event: error\ndata: ${JSON.stringify({ message: "Room closed" })}\n\n`
                );
                closeStream();
                return;
              }
              lastVersion = next.version;
              sendRoom(next.snapshot);
            }
          } catch {
            // Transient DB blip; retry next tick
          }
          schedulePoll();
        }, nextIntervalMs());
      };

      schedulePoll();

      heartbeat = setInterval(() => {
        enqueue(": ping\n\n");
      }, 15_000);

      // End cleanly before serverless timeout so EventSource auto-reconnects seamlessly.
      lifetime = setTimeout(closeStream, 50_000);

      request.signal.addEventListener("abort", cleanup, { once: true });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
