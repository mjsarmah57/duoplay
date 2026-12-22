import type { Db } from "@/lib/db/types";
import { fromDbError } from "./errors";

const ALLOWED = new Set([
  "ensure_user", "delete_account", "update_profile", "create_room", "join_room", "update_room", "set_ready",
  "heartbeat", "start_game", "lock_secret", "submit_guess", "claim_forfeit", "leave_room", "tick_room", "react",
  "submit_answer", "board_move", "send_chat", "friend_request", "friend_respond", "friend_remove",
  "add_custom_question", "delete_custom_question", "daily_challenge", "cleanup",
]);

/** Call a private.* game function. Arguments are always bound parameters. */
export async function rpc<T = Record<string, unknown>>(db: Db, fn: string, args: unknown[]): Promise<T> {
  if (!ALLOWED.has(fn)) throw new Error(`Unknown rpc ${fn}`);
  // JSON arguments (objects/arrays) are sent as text and cast explicitly. Drivers
  // disagree on how to bind them: postgres.js JSON-encodes a pre-stringified value
  // a second time (a jsonb *string*), and turns JS arrays into Postgres arrays.
  const params = args.map((a) => (a !== null && typeof a === "object" ? JSON.stringify(a) : a));
  const placeholders = args
    .map((a, i) => (a !== null && typeof a === "object" ? `$${i + 1}::text::jsonb` : `$${i + 1}`))
    .join(", ");
  try {
    const rows = await db.query<{ r: T }>(`select private.${fn}(${placeholders}) as r`, params);
    const r = rows[0]?.r;
    return (typeof r === "string" ? JSON.parse(r) : r) as T;
  } catch (e) {
    throw fromDbError(e) ?? e;
  }
}
