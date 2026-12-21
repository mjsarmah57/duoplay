import { roomApi } from "@/lib/api/room";
import { body } from "@/lib/api/handler";
import { CustomQuestionBody, UuidParam } from "@/lib/game/schemas";
import { addCustomQuestion, deleteCustomQuestion } from "@/lib/game/service";

export const POST = roomApi(async ({ req, db, user, roomId }) => {
  const b = await body(req, CustomQuestionBody);
  return addCustomQuestion(db, user.id, roomId, b.kind, b.text, b.options);
}, { mutates: true });

export const DELETE = roomApi(async ({ req, db, user }) => {
  const id = UuidParam.parse(new URL(req.url).searchParams.get("id"));
  return deleteCustomQuestion(db, user.id, id);
}, { mutates: true });
