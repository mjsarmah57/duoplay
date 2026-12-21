import { roomApi } from "@/lib/api/room";
import { body } from "@/lib/api/handler";
import { ReadyBody } from "@/lib/game/schemas";
import { setReady } from "@/lib/game/service";
export const POST = roomApi(async ({ req, db, user, roomId }) => {
  const b = await body(req, ReadyBody);
  return setReady(db, user.id, roomId, b.ready);
}, { mutates: true });
