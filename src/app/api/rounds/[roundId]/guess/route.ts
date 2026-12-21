import { api, body } from "@/lib/api/handler";
import { GuessBody, UuidParam } from "@/lib/game/schemas";
import { submitGuess } from "@/lib/game/service";
import { notifyRoom } from "@/lib/realtime/server";

export const POST = api<{ roundId: string }>(async ({ req, params, user, db }) => {
  const b = await body(req, GuessBody);
  const r = await submitGuess(db, user.id, UuidParam.parse(params.roundId), b.clientMoveId, b.guess);
  await notifyRoom(r.roomId);
  return { moveNumber: r.move_number, result: r.result, attemptsLeft: r.attempts_left };
});
