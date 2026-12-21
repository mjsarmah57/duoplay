import { roomApi } from "@/lib/api/room";
import { getRoomState } from "@/lib/game/state";
export const GET = roomApi(async ({ db, user, roomId }) => getRoomState(db, user.id, roomId));
