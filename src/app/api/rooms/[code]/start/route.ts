import { roomApi } from "@/lib/api/room";
import { startGame } from "@/lib/game/service";
export const POST = roomApi(async ({ db, user, roomId }) => startGame(db, user.id, roomId), { mutates: true });
