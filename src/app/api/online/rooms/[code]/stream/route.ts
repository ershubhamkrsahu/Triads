import { NextResponse } from "next/server";
import {
  getRoomStreamState,
  sanitizeId,
  subscribe,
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
  let dbPoll: ReturnType<typeof setInterval> | null = null;
  let lifetime: ReturnType<typeof setTimeout> | null = null;
  let closed = false;
  let lastVersion = initial.version;
  let lastPayload = "";

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (heartbeat) clearInterval(heartbeat);
    if (dbPoll) clearInterval(dbPoll);
    if (lifetime) clearTimeout(lifetime);
    unsubscribe?.();
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      const sendRoom = (snapshot: RoomSnapshot) => {
        const serialized = JSON.stringify(snapshot);
        if (serialized === lastPayload) return;
        lastPayload = serialized;
        enqueue(`event: room\ndata: ${serialized}\n\n`);
      };

      enqueue("retry: 800\n\n");
      sendRoom(initial.snapshot);

      unsubscribe = await subscribe(code, id, sendRoom);
      if (closed || request.signal.aborted) {
        cleanup();
        return;
      }
      if (!unsubscribe) {
        enqueue(`event: error\ndata: ${JSON.stringify({ message: "Room not found or you are not seated" })}\n\n`);
        cleanup();
        try {
          controller.close();
        } catch {
          // already closed
        }
        return;
      }

      let polling = false;
      dbPoll = setInterval(() => {
        if (closed || polling) return;
        polling = true;
        void getRoomStreamState(code, id)
          .then((next) => {
            if (closed) return;
            if (!next || next.seat === null) {
              enqueue(
                `event: error\ndata: ${JSON.stringify({ message: "Room closed" })}\n\n`
              );
              cleanup();
              try {
                controller.close();
              } catch {
                // already closed
              }
              return;
            }
            if (next.version !== lastVersion) {
              lastVersion = next.version;
              sendRoom(next.snapshot);
            }
          })
          .catch(() => undefined)
          .finally(() => {
            polling = false;
          });
      }, 850);

      heartbeat = setInterval(() => {
        enqueue(": ping\n\n");
      }, 15_000);

      // End cleanly before serverless timeout so EventSource auto-reconnects seamlessly.
      lifetime = setTimeout(() => {
        cleanup();
        try {
          controller.close();
        } catch {
          // already closed
        }
      }, 45_000);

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
