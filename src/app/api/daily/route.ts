import { api } from "@/lib/api/handler";
import { createRoom, dailyChallenge } from "@/lib/game/service";
import { RoomSettings, GAME_TYPES, type GameType } from "@/lib/game/schemas";

const today = () => new Date().toISOString().slice(0, 10);
export const GET = api(async ({ db }) => dailyChallenge(db, today()));
/** Start a private room pre-configured with today's challenge. */
export const POST = api(async ({ user, db }) => {
  const d = await dailyChallenge(db, today());
  if (!(GAME_TYPES as readonly string[]).includes(d.game)) throw new Error("bad daily game");
  const r = await createRoom(db, user.id, d.game as GameType, d.game === "tictactoe" || d.game === "rps" ? 3 : 1,
    RoomSettings.parse(d.settings));
  return { code: r.code };
});
