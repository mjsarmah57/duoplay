import { roomApi } from "@/lib/api/room";
import { body } from "@/lib/api/handler";
import { ChatBody } from "@/lib/game/schemas";
import { sendChat } from "@/lib/game/service";
export const POST = roomApi(async ({ req, db, user, roomId }) => {
  const b = await body(req, ChatBody);
  return sendChat(db, user.id, roomId, b.body);
}, { mutates: true });
