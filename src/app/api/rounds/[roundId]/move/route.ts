import { api, body } from "@/lib/api/handler";
import { MoveBody, UuidParam } from "@/lib/game/schemas";
import { boardMove } from "@/lib/game/service";
import { notifyRoom } from "@/lib/realtime/server";

export const POST = api<{ roundId: string }>(async ({ req, params, user, db }) => {
  const b = await body(req, MoveBody);
  const r = await boardMove(db, user.id, UuidParam.parse(params.roundId), b.clientMoveId, b.cell);
  await notifyRoom(r.roomId);
  return { ok: true, result: r.result ?? null };
});
