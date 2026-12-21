import { api, body } from "@/lib/api/handler";
import { JoinRoomBody } from "@/lib/game/schemas";
import { joinRoom } from "@/lib/game/service";
import { notifyRoom } from "@/lib/realtime/server";

export const POST = api(async ({ req, user, db }) => {
  const b = await body(req, JoinRoomBody);
  const r = await joinRoom(db, user.id, b);
  await notifyRoom(r.room_id);
  return { code: r.code, rejoined: r.rejoined };
});
