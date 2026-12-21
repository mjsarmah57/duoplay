import "server-only";
import { EventEmitter } from "node:events";
import { AUTH_MODE } from "@/lib/config";
import { getDb } from "@/lib/db";

/**
 * Realtime notifications carry NO game data — only "room changed".
 * Each client then refetches its own redacted state over an authenticated
 * request. Secrets therefore can never leak through a broadcast.
 *
 * Supabase mode: broadcast from inside Postgres with realtime.send(), so no
 * service-role key is needed. Local mode: in-process emitter → SSE.
 */
const g = globalThis as unknown as { __duoplayBus?: EventEmitter };
export const bus = (g.__duoplayBus ??= new EventEmitter().setMaxListeners(1000));

export async function notifyRoom(roomId: string) {
  bus.emit(`room:${roomId}`, Date.now());
  if (AUTH_MODE !== "supabase" || !process.env.DATABASE_URL) return;
  try {
    const db = await getDb();
    await db.query(`select realtime.send(jsonb_build_object('t', extract(epoch from now())), 'changed', $1, false)`, [`room:${roomId}`]);
  } catch (e) {
    console.warn(JSON.stringify({ level: "warn", msg: "realtime broadcast failed; clients fall back to polling", err: String(e) }));
  }
}
