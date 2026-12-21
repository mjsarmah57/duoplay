import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db";
import { resolveMemberRoom } from "@/lib/game/service";
import { RoomCodeParam } from "@/lib/game/schemas";
import { bus } from "@/lib/realtime/server";
import { errorResponse } from "@/lib/api/handler";

export const dynamic = "force-dynamic";

/** Server-Sent Events for local mode (Supabase mode uses Supabase Realtime).
 *  Emits only "changed" pings — never game data. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  try {
    const user = await requireUser();
    const roomId = await resolveMemberRoom(await getDb(), user.id, RoomCodeParam.parse((await params).code));
    const enc = new TextEncoder();
    let cleanup = () => {};
    const stream = new ReadableStream({
      start(ctrl) {
        const send = () => { try { ctrl.enqueue(enc.encode(`event: changed\ndata: {}\n\n`)); } catch { cleanup(); } };
        const ping = setInterval(() => { try { ctrl.enqueue(enc.encode(`: ping\n\n`)); } catch { cleanup(); } }, 15000);
        bus.on(`room:${roomId}`, send);
        cleanup = () => { clearInterval(ping); bus.off(`room:${roomId}`, send); };
        req.signal.addEventListener("abort", () => { cleanup(); try { ctrl.close(); } catch {} });
        ctrl.enqueue(enc.encode(`retry: 2000\n\n`));
      },
      cancel() { cleanup(); },
    });
    return new Response(stream, { headers: {
      "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", Connection: "keep-alive" } });
  } catch (e) { return errorResponse(e); }
}
