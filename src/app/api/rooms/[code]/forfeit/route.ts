import { roomApi } from "@/lib/api/room";
import { claimForfeit } from "@/lib/game/service";
export const POST = roomApi(async ({ db, user, roomId }) => claimForfeit(db, user.id, roomId), { mutates: true });
