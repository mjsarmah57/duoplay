import { api, body } from "@/lib/api/handler";
import { CreateRoomBody } from "@/lib/game/schemas";
import { createRoom } from "@/lib/game/service";

export const POST = api(async ({ req, user, db }) => {
  const b = await body(req, CreateRoomBody);
  const r = await createRoom(db, user.id, b.gameType, b.bestOf, b.settings);
  return { code: r.code };
});
