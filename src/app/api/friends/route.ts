import { api, body } from "@/lib/api/handler";
import { FriendBody, FriendRespondBody } from "@/lib/game/schemas";
import { friendRequest, friendRespond, friendRemove } from "@/lib/game/service";
import { listFriends } from "@/lib/game/social";

export const GET = api(async ({ user, db }) => listFriends(db, user.id));
export const POST = api(async ({ req, user, db }) => friendRequest(db, user.id, (await body(req, FriendBody)).userId));
export const PUT = api(async ({ req, user, db }) => {
  const b = await body(req, FriendRespondBody);
  return friendRespond(db, user.id, b.userId, b.accept);
});
export const DELETE = api(async ({ req, user, db }) => friendRemove(db, user.id, (await body(req, FriendBody)).userId));
