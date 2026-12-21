import { z } from "zod";
import { api } from "@/lib/api/handler";
import { history } from "@/lib/game/social";
export const GET = api(async ({ req, user, db }) => {
  const before = z.string().datetime().optional().parse(new URL(req.url).searchParams.get("before") ?? undefined);
  return history(db, user.id, before);
});
