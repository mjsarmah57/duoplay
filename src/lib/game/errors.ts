export class GameError extends Error {
  constructor(public code: string, message: string, public status = statusFor(code)) {
    super(message);
  }
}

export function statusFor(code: string): number {
  switch (code) {
    case "UNAUTHENTICATED": return 401;
    case "NOT_A_MEMBER":
    case "ROOM_NOT_FOUND":
    case "ROUND_NOT_FOUND": return 404;
    case "NOT_A_PLAYER":
    case "HOST_ONLY":
    case "NOT_YOUR_TURN":
    case "FORBIDDEN": return 403;
    case "RATE_LIMITED": return 429;
    case "ALREADY_LOCKED":
    case "DUPLICATE_MOVE":
    case "ROOM_FULL":
    case "INVALID_STATE":
    case "NOT_LOCKED":
    case "NOT_READY":
    case "NEED_TWO_PLAYERS":
    case "OPPONENT_CONNECTED":
    case "LOCK_EXPIRED":
    case "GUESS_EXPIRED":
    case "NO_ATTEMPTS_LEFT":
    case "ROOM_EXPIRED": return 409;
    default: return 400;
  }
}

/** Translate a raised `DP:CODE:message` Postgres error into a GameError. */
export function fromDbError(e: unknown): GameError | null {
  const msg = e instanceof Error ? e.message : String(e);
  const m = /DP:([A-Z_]+):(.*)/s.exec(msg);
  if (m) return new GameError(m[1], m[2].trim() || m[1]);
  return null;
}
