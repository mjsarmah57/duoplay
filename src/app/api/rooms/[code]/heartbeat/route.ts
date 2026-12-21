import { roomApi } from "@/lib/api/room";
import { heartbeat } from "@/lib/game/service";
export const POST = roomApi(async ({ db, user, roomId }) => heartbeat(db, user.id, roomId), { mutates: false });
