import { api, body } from "@/lib/api/handler";
import { ProfileBody } from "@/lib/game/schemas";
import { updateProfile } from "@/lib/game/service";
import { getProfile } from "@/lib/auth/server";

export const GET = api(async ({ user }) => ({ user, profile: await getProfile(user.id) }));
export const PUT = api(async ({ req, user, db }) => {
  const p = await body(req, ProfileBody);
  await updateProfile(db, user.id, p.nickname, p.avatar);
  return { ok: true };
});
