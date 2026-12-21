import { api, body } from "@/lib/api/handler";
import { AnswerBody, UuidParam } from "@/lib/game/schemas";
import { submitAnswer } from "@/lib/game/service";
import { notifyRoom } from "@/lib/realtime/server";

/** Trust Mode commit. Returns only the commitment hash — never the answer. */
export const POST = api<{ roundId: string }>(async ({ req, params, user, db }) => {
  const { answer } = await body(req, AnswerBody);
  const r = await submitAnswer(db, user.id, UuidParam.parse(params.roundId), answer);
  await notifyRoom(r.roomId);
  return { commitment: r.commitment, bothLocked: r.both_locked };
});
