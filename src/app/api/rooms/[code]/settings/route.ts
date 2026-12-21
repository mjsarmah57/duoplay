import { roomApi } from "@/lib/api/room";
import { body } from "@/lib/api/handler";
import { UpdateRoomBody } from "@/lib/game/schemas";
import { updateRoom } from "@/lib/game/service";
export const PUT = roomApi(async ({ req, db, user, roomId }) => {
  const b = await body(req, UpdateRoomBody);
  return updateRoom(db, user.id, roomId, b.gameType, b.bestOf, b.settings);
}, { mutates: true });
