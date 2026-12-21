import "server-only";
import { EventEmitter } from "node:events";
import { AUTH_MODE, SUPABASE_URL } from "@/lib/config";

/**
 * Realtime notifications carry NO game data — only "room changed".
 * Each client then refetches its own redacted state over an authenticated
 * request. Secrets therefore can never leak through a broadcast.
 */
const g = globalThis as unknown as { __duoplayBus?: EventEmitter };
export const bus = (g.__duoplayBus ??= Object.assign(new EventEmitter(), {}).setMaxListeners(1000));

export async function notifyRoom(roomId: string) {
  bus.emit(`room:${roomId}`, Date.now());
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (AUTH_MODE !== "supabase" || !key) return;
  try {
    await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ messages: [{ topic: `room:${roomId}`, event: "changed", payload: { t: Date.now() } }] }),
    });
  } catch (e) {
    console.warn("realtime broadcast failed (clients will fall back to polling)", e);
  }
}
