import "server-only";
import { api, type Ctx } from "./handler";
import { RoomCodeParam } from "@/lib/game/schemas";
import { resolveMemberRoom, tick } from "@/lib/game/service";
import { notifyRoom } from "@/lib/realtime/server";

type P = { code: string };
/** Resolves :code to a room the caller belongs to, runs timers, then the
 *  handler; mutating handlers notify the room afterwards. */
export function roomApi(fn: (ctx: Ctx<P> & { roomId: string }) => Promise<unknown>, opts: { mutates?: boolean } = {}) {
  return api<P>(async (ctx) => {
    const roomId = await resolveMemberRoom(ctx.db, ctx.user.id, RoomCodeParam.parse(ctx.params.code));
    const ticked = await tick(ctx.db, roomId);
    const out = await fn({ ...ctx, roomId });
    if (opts.mutates || ticked === true) await notifyRoom(roomId);
    return out;
  });
}
