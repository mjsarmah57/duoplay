import { roomApi } from "@/lib/api/room";
import { body } from "@/lib/api/handler";
import { ReactBody } from "@/lib/game/schemas";
import { react } from "@/lib/game/service";
export const POST = roomApi(async ({ req, db, user, roomId }) => {
  const { emoji } = await body(req, ReactBody);
  return react(db, user.id, roomId, emoji);
}, { mutates: true });
