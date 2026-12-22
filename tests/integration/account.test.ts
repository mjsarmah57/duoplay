/** Account deletion: personal data goes, the opponent's verifiable history stays. */
import { describe, it, expect, beforeEach } from "vitest";
import type { Db } from "@/lib/db/types";
import * as svc from "@/lib/game/service";
import { getRoomState } from "@/lib/game/state";
import { leaderboard, listFriends, history } from "@/lib/game/social";
import { freshDb, startedGame, makeUser, expectCode, randomUUID } from "./helpers";

let db: Db;
beforeEach(async () => { db = await freshDb(); });
const one = async <T,>(sql: string, p: unknown[]) => (await db.query<T>(sql, p))[0];

/** Bob cracks Alice's number at Guess the Number, then they become friends and chat. */
async function finishedGameWithFriends() {
  const g = await startedGame(db, "number", 1, { min: 1, max: 10 });
  await svc.lockSecret(db, g.alice, g.roundId, "7");
  await svc.submitGuess(db, g.bob, g.roundId, randomUUID(), "7");
  await svc.friendRequest(db, g.alice, g.bob);
  await svc.friendRespond(db, g.bob, g.alice, true);
  await svc.sendChat(db, g.alice, g.roomId, "good game!");
  return g;
}

describe("delete account", () => {
  it("removes personal data and anonymises the shared game", async () => {
    const g = await finishedGameWithFriends();
    await svc.deleteAccount(db, g.alice);

    expect(await one<{ nickname: string }>("select nickname from public.player_profiles where user_id=$1", [g.alice])).toEqual({ nickname: "Deleted player" });
    const u = await one<{ email: string | null; deleted_at: string | null }>("select email, deleted_at from public.users where id=$1", [g.alice]);
    expect(u.email).toBeNull(); expect(u.deleted_at).not.toBeNull();
    for (const [sql, label] of [
      ["select count(*)::int n from public.friendships where $1 in (user_id, friend_id)", "friendships"],
      ["select count(*)::int n from public.chat_messages where user_id=$1", "chat"],
      ["select count(*)::int n from public.player_statistics where user_id=$1", "stats"],
      ["select count(*)::int n from public.player_game_stats where user_id=$1", "game stats"],
      ["select count(*)::int n from public.room_players where user_id=$1", "room seats"],
    ] as const) expect((await one<{ n: number }>(sql, [g.alice])).n, label).toBe(0);

    // Bob keeps his history and the result, now against "Deleted player"
    const h = await history(db, g.bob);
    expect(h.games).toHaveLength(1);
    expect(h.games[0]).toMatchObject({ result: "win" });
    expect(JSON.stringify(h.games[0])).toContain("Deleted player");
    // the seal and moves are untouched (write-once)
    expect((await one<{ n: number }>("select count(*)::int n from public.secret_commitments where player_id=$1", [g.alice])).n).toBe(1);
    // Alice no longer appears in Bob's friends, suggestions or the leaderboard
    const f = await listFriends(db, g.bob);
    expect([...f.friends, ...f.suggestions].map((x) => x.id)).not.toContain(g.alice);
    expect((await leaderboard(db, g.bob, "global", "all")).map((r) => r.id)).not.toContain(g.alice);
  });

  it("forfeits a game in progress to the opponent", async () => {
    const g = await startedGame(db, "connect4", 3);
    const r = await svc.deleteAccount(db, g.bob);
    expect(r.forfeited).toBe(1);
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.status).toBe("abandoned");
    expect(st.session!.winnerId).toBe(g.alice);
    expect(st.players.map((p) => p.id)).toEqual([g.alice]);
  });

  it("is permanent: the id can't come back, act, or be befriended", async () => {
    const g = await finishedGameWithFriends();
    await svc.deleteAccount(db, g.alice);
    await expectCode(svc.ensureUser(db, { id: g.alice, isGuest: true }, { nickname: "Alice", avatar: "nova" }), "UNAUTHENTICATED");
    await expectCode(svc.deleteAccount(db, g.alice), "UNAUTHENTICATED");
    await expectCode(svc.friendRequest(db, g.bob, g.alice), "NOT_FOUND");
    // nickname wasn't silently restored
    expect((await one<{ nickname: string }>("select nickname from public.player_profiles where user_id=$1", [g.alice])).nickname).toBe("Deleted player");
  });

  it("only touches the person deleting", async () => {
    const g = await finishedGameWithFriends();
    const carol = await makeUser(db, "Carol");
    await svc.deleteAccount(db, g.alice);
    expect((await one<{ nickname: string }>("select nickname from public.player_profiles where user_id=$1", [g.bob])).nickname).toBe("Bob");
    expect((await one<{ nickname: string }>("select nickname from public.player_profiles where user_id=$1", [carol])).nickname).toBe("Carol");
    expect((await one<{ d: string | null }>("select deleted_at d from public.users where id=$1", [g.bob])).d).toBeNull();
    expect((await one<{ n: number }>("select count(*)::int n from public.player_statistics where user_id=$1", [g.bob])).n).toBe(1);
  });
});
