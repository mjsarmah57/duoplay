/**
 * Anti-cheat integration tests — run against a real Postgres engine
 * (embedded PGlite) with the exact production migrations.
 */
import { describe, it, expect, beforeEach } from "vitest";
import type { Db } from "@/lib/db/types";
import * as svc from "@/lib/game/service";
import { getRoomState } from "@/lib/game/state";
import { rpc } from "@/lib/game/rpc";
import { computeCommitment, verifyCommitment } from "@/lib/crypto/commitment";
import { GuessBody, LockBody, CreateRoomBody } from "@/lib/game/schemas";
import { freshDb, makeUser, startedGame, expectCode, sleep, randomUUID } from "./helpers";

let db: Db;
beforeEach(async () => { db = await freshDb(); });

const guess = (g: { bob: string; roundId: string }, value: string, id = randomUUID()) =>
  svc.submitGuess(db, g.bob, g.roundId, id, value);

async function asRole(role: "anon" | "authenticated", userId: string | null, sql: string, params: unknown[] = []) {
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(userId ? { sub: userId, role } : { role })]);
  await db.query(`set role ${role}`);
  try { return await db.query(sql, params); }
  finally { await db.query(`reset role`); }
}

describe("1. changing a locked answer", () => {
  it("rejects a second lock through the API path", async () => {
    const g = await startedGame(db);
    const first = await svc.lockSecret(db, g.alice, g.roundId, "42");
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "7"), "ALREADY_LOCKED");
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.rounds[0].commitment!.hash).toBe(first.commitment);
  });

  it("blocks UPDATE/DELETE on commitments and answers even with direct DB access", async () => {
    const g = await startedGame(db);
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    await expect(db.query(`update public.secret_commitments set commitment = repeat('0', 64)`)).rejects.toThrow(/ALREADY_LOCKED/);
    await expect(db.query(`update private.secret_answers set answer = '7'`)).rejects.toThrow(/IMMUTABLE/);
    await expect(db.query(`delete from private.secret_answers`)).rejects.toThrow(/IMMUTABLE/);
    await expect(db.query(`delete from public.secret_commitments`)).rejects.toThrow(/IMMUTABLE/);
    const [a] = await db.query<{ answer: string }>(`select answer from private.secret_answers`);
    expect(a.answer).toBe("42");
  });

  it("reconnecting does not allow re-locking", async () => {
    const g = await startedGame(db);
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    const rejoin = await svc.joinRoom(db, g.alice, { code: g.code });
    expect(rejoin.rejoined).toBe(true);
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "43"), "ALREADY_LOCKED");
  });
});

describe("2. reading another player's secret", () => {
  it("never includes the answer or salt in either player's state before reveal", async () => {
    const g = await startedGame(db, "number", 3, { min: 1000, max: 9999 });
    await svc.lockSecret(db, g.alice, g.roundId, "7391");
    const [{ salt }] = await db.query<{ salt: string }>(`select salt from private.secret_answers`);
    for (const who of [g.alice, g.bob]) {
      const json = JSON.stringify(await getRoomState(db, who, g.roomId));
      expect(json).not.toContain(salt);
      expect(json).not.toContain("7391");
    }
    const bobView = await getRoomState(db, g.bob, g.roomId);
    expect(bobView.session!.rounds[0].reveal).toBeNull();
    expect(bobView.session!.rounds[0].commitment!.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("hides the guesser's guesses from the setter until the round ends", async () => {
    const g = await startedGame(db);
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    await guess(g, "10");
    const aliceView = await getRoomState(db, g.alice, g.roomId);
    expect(aliceView.session!.rounds[0].moves).toBeNull();
    expect(aliceView.session!.rounds[0].attemptsUsed).toBe(1);
    expect((await getRoomState(db, g.bob, g.roomId)).session!.rounds[0].moves!.length).toBe(1);
  });

  it("reveals answer + salt to both players once the round is finished", async () => {
    const g = await startedGame(db);
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    await guess(g, "42");
    const r = (await getRoomState(db, g.alice, g.roomId)).session!.rounds[0];
    expect(r.reveal!.answer).toBe("42");
    expect(r.moves!.length).toBe(1);
  });
});

describe("3. sending a guess out of turn", () => {
  it("rejects guesses before the secret is locked", async () => {
    const g = await startedGame(db);
    await expectCode(guess(g, "50"), "NOT_LOCKED");
  });
  it("rejects the setter guessing their own secret", async () => {
    const g = await startedGame(db);
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    await expectCode(svc.submitGuess(db, g.alice, g.roundId, randomUUID(), "42"), "NOT_YOUR_TURN");
  });
  it("rejects the guesser trying to set the secret", async () => {
    const g = await startedGame(db);
    await expectCode(svc.lockSecret(db, g.bob, g.roundId, "42"), "NOT_YOUR_TURN");
  });
  it("rejects outsiders", async () => {
    const g = await startedGame(db);
    const eve = await makeUser(db, "Eve");
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    await expectCode(svc.submitGuess(db, eve, g.roundId, randomUUID(), "42"), "ROUND_NOT_FOUND");
    await expectCode(rpc(db, "submit_guess", [eve, g.roundId, randomUUID(), "42"]), "NOT_A_PLAYER");
  });
});

describe("4. duplicate submissions", () => {
  it("rejects a replayed move id and counts it once", async () => {
    const g = await startedGame(db);
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    const id = randomUUID();
    await guess(g, "10", id);
    await sleep(300);
    await expectCode(guess(g, "10", id), "DUPLICATE_MOVE");
    expect((await getRoomState(db, g.bob, g.roomId)).session!.rounds[0].attemptsUsed).toBe(1);
  });
  it("concurrent duplicate requests cannot both succeed", async () => {
    const g = await startedGame(db);
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    const id = randomUUID();
    const results = await Promise.allSettled([guess(g, "10", id), guess(g, "10", id)]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
  });
  it("rate-limits rapid-fire guessing", async () => {
    const g = await startedGame(db);
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    await guess(g, "10");
    await expectCode(guess(g, "11"), "RATE_LIMITED");
  });
});

describe("5. modifying game results", () => {
  it("results, moves and audit logs are write-once", async () => {
    const g = await startedGame(db, "number", 1);
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    await guess(g, "42");
    const [res] = await db.query<{ winner_id: string }>(`select winner_id from public.game_results`);
    expect(res.winner_id).toBe(g.bob);
    await expect(db.query(`update public.game_results set winner_id = $1`, [g.alice])).rejects.toThrow(/IMMUTABLE/);
    await expect(db.query(`update public.game_moves set guess = '1'`)).rejects.toThrow(/IMMUTABLE/);
    await expect(db.query(`delete from public.game_audit_logs`)).rejects.toThrow(/IMMUTABLE/);
  });
  it("browsers' database roles cannot write scores at all", async () => {
    const g = await startedGame(db, "number", 1);
    await expect(asRole("authenticated", g.alice,
      `update public.player_statistics set wins = 999 where user_id = $1`, [g.alice])).rejects.toThrow(/permission denied/);
    await expect(asRole("authenticated", g.alice,
      `update public.game_rounds set winner_id = $1`, [g.alice])).rejects.toThrow(/permission denied/);
  });
  it("request bodies carrying scores or winners are rejected by validation", () => {
    expect(CreateRoomBody.safeParse({ gameType: "number", bestOf: 3, settings: {}, winner: "me" }).success).toBe(false);
  });
});

describe("6. joining a full room", () => {
  it("rejects a third player", async () => {
    const g = await startedGame(db);
    const eve = await makeUser(db, "Eve");
    await expectCode(svc.joinRoom(db, eve, { code: g.code }), "ROOM_FULL");
  });
  it("two simultaneous joiners cannot both take the last seat", async () => {
    const alice = await makeUser(db, "Alice");
    const room = await svc.createRoom(db, alice, "number", 3, {});
    const [b, c] = [await makeUser(db, "Bob"), await makeUser(db, "Cara")];
    const r = await Promise.allSettled([svc.joinRoom(db, b, { code: room.code }), svc.joinRoom(db, c, { code: room.code })]);
    expect(r.filter((x) => x.status === "fulfilled").length).toBe(1);
    const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from public.room_players where room_id = $1`, [room.room_id]);
    expect(n).toBe(2);
  });
});

describe("7. guessing after the timer expires", () => {
  it("rejects late guesses and awards the round to the setter", async () => {
    const g = await startedGame(db);
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    await db.query(`update public.game_rounds set guess_deadline = now() - interval '1 second' where id = $1`, [g.roundId]);
    await expectCode(rpc(db, "submit_guess", [g.bob, g.roundId, randomUUID(), "42"]), "GUESS_EXPIRED");
    await svc.tick(db, g.roomId);
    const r = (await getRoomState(db, g.bob, g.roomId)).session!.rounds[0];
    expect(r.outcome).toBe("timeout");
    expect(r.winnerId).toBe(g.alice);
    // and the service path (which ticks first) sees a finished round
    await expectCode(guess(g, "42"), "INVALID_STATE");
  });
  it("a setter who never locks forfeits the round", async () => {
    const g = await startedGame(db);
    await db.query(`update public.game_rounds set setting_deadline = now() - interval '1 second' where id = $1`, [g.roundId]);
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "42"), "INVALID_STATE");
    const r = (await getRoomState(db, g.bob, g.roomId)).session!.rounds[0];
    expect(r.outcome).toBe("setter_timeout");
    expect(r.winnerId).toBe(g.bob);
  });
});

describe("8. reconnecting after a disconnect", () => {
  it("preserves state, attempts and commitment across a rejoin", async () => {
    const g = await startedGame(db);
    const { commitment } = await svc.lockSecret(db, g.alice, g.roundId, "42");
    await guess(g, "10");
    await db.query(`update public.room_players set last_seen_at = now() - interval '5 minutes' where user_id = $1`, [g.bob]);
    const before = await getRoomState(db, g.bob, g.roomId);
    expect(before.players.find((p) => p.id === g.bob)!.connected).toBe(false);
    await svc.joinRoom(db, g.bob, { code: g.code });
    await svc.heartbeat(db, g.bob, g.roomId);
    const after = await getRoomState(db, g.bob, g.roomId);
    expect(after.players.find((p) => p.id === g.bob)!.connected).toBe(true);
    expect(after.session!.rounds[0].attemptsUsed).toBe(1);
    expect(after.session!.rounds[0].commitment!.hash).toBe(commitment);
    expect(after.session!.audit.some((a) => a.event === "player_reconnected") ||
      (await db.query(`select 1 from public.game_audit_logs where event = 'player_reconnected'`)).length > 0).toBe(true);
  });
  it("forfeit can only be claimed after the reconnection window", async () => {
    const g = await startedGame(db);
    await expectCode(svc.claimForfeit(db, g.alice, g.roomId), "OPPONENT_CONNECTED");
    await db.query(`update public.room_players set last_seen_at = now() - interval '10 minutes' where user_id = $1`, [g.bob]);
    await svc.claimForfeit(db, g.alice, g.roomId);
    const [res] = await db.query<{ winner_id: string; finish_reason: string }>(`select * from public.game_results`);
    expect(res.winner_id).toBe(g.alice);
    expect(res.finish_reason).toBe("forfeit");
  });
});

describe("9. tampering with room ids", () => {
  it("outsiders cannot read or act on someone else's room", async () => {
    const g = await startedGame(db);
    const eve = await makeUser(db, "Eve");
    await expectCode(getRoomState(db, eve, g.roomId), "NOT_A_MEMBER");
    await expectCode(svc.resolveMemberRoom(db, eve, g.code), "NOT_A_MEMBER");
    await expectCode(svc.setReady(db, eve, g.roomId, true), "NOT_A_MEMBER");
    await expectCode(svc.startGame(db, eve, g.roomId), "NOT_A_MEMBER");
    await expectCode(svc.heartbeat(db, eve, g.roomId), "NOT_A_MEMBER");
  });
  it("only the host can start or reconfigure", async () => {
    const alice = await makeUser(db, "Alice"); const bob = await makeUser(db, "Bob");
    const room = await svc.createRoom(db, alice, "number", 3, {});
    await svc.joinRoom(db, bob, { code: room.code });
    await expectCode(svc.updateRoom(db, bob, room.room_id, "color", 5, {}), "HOST_ONLY");
    await expectCode(svc.startGame(db, bob, room.room_id), "HOST_ONLY");
  });
});

describe("10. forging player ids", () => {
  it("API bodies cannot carry a player id", () => {
    expect(GuessBody.safeParse({ guess: "42", clientMoveId: randomUUID(), playerId: randomUUID() }).success).toBe(false);
    expect(LockBody.safeParse({ answer: "42", playerId: randomUUID() }).success).toBe(false);
  });
  it("the commitment binds the answer to the real player and round", async () => {
    const g = await startedGame(db);
    const { commitment } = await svc.lockSecret(db, g.alice, g.roundId, "42");
    const [a] = await db.query<{ salt: string }>(`select salt from private.secret_answers`);
    const asBob = await verifyCommitment({ roundId: g.roundId, playerId: g.bob, gameType: "number", answer: "42", salt: a.salt }, commitment);
    expect(asBob.valid).toBe(false);
  });
});

describe("11. invalid cryptographic commitments", () => {
  it("TypeScript and Postgres compute the identical commitment", async () => {
    const g = await startedGame(db);
    const { commitment } = await svc.lockSecret(db, g.alice, g.roundId, "042");
    const [a] = await db.query<{ answer: string; salt: string }>(`select answer, salt from private.secret_answers`);
    expect(a.answer).toBe("42"); // canonicalised
    expect(await computeCommitment({ roundId: g.roundId, playerId: g.alice, gameType: "number", answer: "42", salt: a.salt })).toBe(commitment);
  });
  it("detects a tampered answer, salt, round or hash", async () => {
    const g = await startedGame(db);
    const { commitment } = await svc.lockSecret(db, g.alice, g.roundId, "42");
    const [a] = await db.query<{ salt: string }>(`select salt from private.secret_answers`);
    const base = { roundId: g.roundId, playerId: g.alice, gameType: "number", answer: "42", salt: a.salt };
    expect((await verifyCommitment(base, commitment)).valid).toBe(true);
    expect((await verifyCommitment({ ...base, answer: "43" }, commitment)).valid).toBe(false);
    expect((await verifyCommitment({ ...base, salt: "0".repeat(64) }, commitment)).valid).toBe(false);
    expect((await verifyCommitment({ ...base, roundId: randomUUID() }, commitment)).valid).toBe(false);
    expect((await verifyCommitment(base, "f".repeat(64))).valid).toBe(false);
  });
  it("rejects malformed answers and salts at lock time", async () => {
    const g = await startedGame(db);
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "500"), "INVALID_ANSWER");
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "4\n2"), "INVALID_ANSWER");
    await expectCode(rpc(db, "lock_secret", [g.alice, g.roundId, "42", "abc"]), "INVALID_SALT");
  });
});

describe("12. unauthorized database access (RLS + grants)", () => {
  it("browser roles can never read private secrets", async () => {
    const g = await startedGame(db);
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    await expect(asRole("anon", null, `select * from private.secret_answers`)).rejects.toThrow(/permission denied/);
    await expect(asRole("authenticated", g.bob, `select * from private.secret_answers`)).rejects.toThrow(/permission denied/);
  });
  it("browser roles cannot call game functions", async () => {
    const g = await startedGame(db);
    await expect(asRole("authenticated", g.alice, `select private.lock_secret($1, $2, '1', repeat('a', 64))`, [g.alice, g.roundId]))
      .rejects.toThrow(/permission denied/);
  });
  it("RLS hides rooms, rounds and guesses from non-members and early setters", async () => {
    const g = await startedGame(db);
    const eve = await makeUser(db, "Eve");
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    await guess(g, "10");
    expect((await asRole("authenticated", eve, `select * from public.game_rooms`)).length).toBe(0);
    expect((await asRole("authenticated", eve, `select * from public.game_rounds`)).length).toBe(0);
    expect((await asRole("authenticated", eve, `select * from public.secret_commitments`)).length).toBe(0);
    expect((await asRole("authenticated", g.alice, `select * from public.game_moves`)).length).toBe(0); // setter, round live
    expect((await asRole("authenticated", g.bob, `select * from public.game_moves`)).length).toBe(1);
    expect((await asRole("anon", null, `select * from public.game_rooms`).catch(() => [])).length).toBe(0);
  });
});

describe("game rules", () => {
  it("color: similarity, channel hints and solve threshold", async () => {
    const g = await startedGame(db, "color", 1, { difficulty: "medium" });
    await svc.lockSecret(db, g.alice, g.roundId, "#8B5CF6");
    const far = await guess(g, "#000000");
    expect((far.result as any).solved).toBe(false);
    expect((far.result as any).channels).toEqual({ r: "up", g: "up", b: "up" });
    await sleep(300);
    const close = await guess(g, "#8a5cf0");
    expect((close.result as any).solved).toBe(true);
    expect((close.result as any).similarity).toBeGreaterThan(98);
    const st = await getRoomState(db, g.bob, g.roomId);
    expect(st.session!.status).toBe("finished");
    expect(st.session!.rounds[0].reveal!.answer).toBe("#8b5cf6");
  });

  it("best of 3 ends early at 2–0 and updates statistics", async () => {
    const g = await startedGame(db, "number", 3, { attempts: 3 });
    await svc.lockSecret(db, g.alice, g.roundId, "42");
    await guess(g, "42"); // Bob wins round 1
    let st = await getRoomState(db, g.alice, g.roomId);
    const r2 = st.session!.rounds[1];
    await svc.lockSecret(db, g.bob, r2.id, "7");          // Bob sets round 2
    for (const v of ["1", "2", "3"]) { await svc.submitGuess(db, g.alice, r2.id, randomUUID(), v); await sleep(300); }
    st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.status).toBe("finished");
    expect(st.session!.winnerId).toBe(g.bob);
    expect(st.session!.score[g.bob].rounds).toBe(2);
    expect(st.room.status).toBe("open");
    const [stats] = await db.query<{ wins: number; games_played: number }>(`select * from public.player_statistics where user_id = $1`, [g.bob]);
    expect(stats).toMatchObject({ wins: 1, games_played: 1 });
  });

  it("limits room creation per user", async () => {
    const alice = await makeUser(db, "Alice");
    for (let i = 0; i < 10; i++) await svc.createRoom(db, alice, "number", 3, {});
    await expectCode(svc.createRoom(db, alice, "number", 3, {}), "RATE_LIMITED");
  });

  it("leaving mid-game forfeits to the opponent", async () => {
    const g = await startedGame(db);
    await svc.leaveRoom(db, g.alice, g.roomId);
    const [res] = await db.query<{ winner_id: string }>(`select * from public.game_results`);
    expect(res.winner_id).toBe(g.bob);
  });
});
