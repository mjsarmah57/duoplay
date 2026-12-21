import { api, body } from "@/lib/api/handler";
import { LockBody, UuidParam } from "@/lib/game/schemas";
import { lockSecret } from "@/lib/game/service";
import { notifyRoom } from "@/lib/realtime/server";

export const POST = api<{ roundId: string }>(async ({ req, params, user, db }) => {
  const { answer } = await body(req, LockBody);
  const r = await lockSecret(db, user.id, UuidParam.parse(params.roundId), answer);
  await notifyRoom(r.roomId);
  // Only the commitment is returned — never the answer or the salt.
  return { commitment: r.commitment, lockedAt: r.locked_at };
});
