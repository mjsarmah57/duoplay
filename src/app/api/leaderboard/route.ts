import { z } from "zod";
import { api } from "@/lib/api/handler";
import { GAME_TYPES } from "@/lib/game/schemas";
import { leaderboard } from "@/lib/game/social";

const Q = z.object({ scope: z.enum(["global", "friends"]).default("global"), game: z.enum(["all", ...GAME_TYPES]).default("all") });
export const GET = api(async ({ req, user, db }) => {
  const q = Q.parse(Object.fromEntries(new URL(req.url).searchParams));
  return { rows: await leaderboard(db, user.id, q.scope, q.game) };
});
