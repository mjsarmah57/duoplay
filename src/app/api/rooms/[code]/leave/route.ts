import { roomApi } from "@/lib/api/room";
import { leaveRoom } from "@/lib/game/service";
export const POST = roomApi(async ({ db, user, roomId }) => leaveRoom(db, user.id, roomId), { mutates: true });
