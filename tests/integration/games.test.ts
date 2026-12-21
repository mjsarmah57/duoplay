/**
 * Phase 3–4 integration tests: every new game's rules and anti-cheat
 * properties, plus social features — against the real SQL engine.
 */
import { describe, it, expect, beforeEach } from "vitest";
import type { Db } from "@/lib/db/types";
import * as svc from "@/lib/game/service";
import { getRoomState, type RoundView } from "@/lib/game/state";
import { verifyCommitment } from "@/lib/crypto/commitment";
import { freshDb, makeUser, startedGame, expectCode, sleep, randomUUID } from "./helpers";

let db: Db;
beforeEach(async () => { db = await freshDb(); });

const SERVER = "00000000-0000-0000-0000-000000000000";
async function rounds(userId: string, roomId: string) { return (await getRoomState(db, userId, roomId)).session!.rounds; }
async function current(userId: string, roomId: string): Promise<RoundView> { return (await rounds(userId, roomId)).at(-1)!; }
const move = (u: string, r: string, cell: number) => svc.boardMove(db, u, r, randomUUID(), cell);

describe("Guess the Word", () => {
  it("gives letter-position and presence hints with correct duplicate handling", async () => {
    const g = await startedGame(db, "word", 1, { length: 5 });
    await svc.lockSecret(db, g.alice, g.roundId, "APPLE");
    const r = await svc.submitGuess(db, g.bob, g.roundId, randomUUID(), "paper");
    expect((r.result as any).letters).toEqual(["present", "present", "correct", "present", "absent"]);
    await sleep(300);
    const r2 = await svc.submitGuess(db, g.bob, g.roundId, randomUUID(), "puppy");
    // only two p's exist in APPLE: one correct (index 2), one present; third p absent
    expect((r2.result as any).letters).toEqual(["present", "absent", "correct", "absent", "absent"]);
    await sleep(300);
    await svc.submitGuess(db, g.bob, g.roundId, randomUUID(), "apple");
    const st = await getRoomState(db, g.bob, g.roomId);
    expect(st.session!.status).toBe("finished");
    expect(st.session!.rounds[0].reveal!.answer).toBe("apple");
  });
  it("rejects wrong-length or non-letter words", async () => {
    const g = await startedGame(db, "word", 1, { length: 5 });
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "app"), "INVALID_ANSWER");
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "app1e"), "INVALID_ANSWER");
    await svc.lockSecret(db, g.alice, g.roundId, "apple");
    await expectCode(svc.submitGuess(db, g.bob, g.roundId, randomUUID(), "toolong"), "INVALID_GUESS");
  });
});

describe("Trust Mode — Rock Paper Scissors", () => {
  it("hides the first move until both have locked, then reveals both", async () => {
    const g = await startedGame(db, "rps", 3);
    await svc.submitAnswer(db, g.alice, g.roundId, "paper");
    const bobView = await getRoomState(db, g.bob, g.roomId);
    const [{ salt }] = await db.query<{ salt: string }>(`select salt from private.secret_answers`);
    expect(JSON.stringify(bobView)).not.toContain(salt);     // Alice's sealed move is not in Bob's data
    const r = bobView.session!.rounds[0];
    expect(r.locks.length).toBe(1);
    expect(r.reveals).toEqual([]);
    expect(r.result).toBeNull();
    await svc.submitAnswer(db, g.bob, g.roundId, "rock");
    const done = (await rounds(g.bob, g.roomId))[0];
    expect(done.winnerId).toBe(g.alice);
    expect(done.reveals.length).toBe(2);
    for (const rv of done.reveals) {
      const lock = done.locks.find((l) => l.playerId === rv.playerId)!;
      expect((await verifyCommitment({ roundId: done.id, playerId: rv.playerId, gameType: "rps", answer: rv.answer, salt: rv.salt }, lock.hash)).valid).toBe(true);
    }
  });
  it("can't change a locked move, can't move twice, ties replay", async () => {
    const g = await startedGame(db, "rps", 1);
    await svc.submitAnswer(db, g.alice, g.roundId, "rock");
    await expectCode(svc.submitAnswer(db, g.alice, g.roundId, "paper"), "ALREADY_LOCKED");
    await svc.submitAnswer(db, g.bob, g.roundId, "rock");
    const rs = await rounds(g.alice, g.roomId);
    expect(rs[0].outcome).toBe("tie");
    expect(rs.length).toBe(2);          // tie doesn't count: another throw
    await expectCode(svc.submitAnswer(db, g.alice, g.roundId, "rock"), "ALREADY_LOCKED");
  });
  it("a player who doesn't throw in time loses the round", async () => {
    const g = await startedGame(db, "rps", 1);
    await svc.submitAnswer(db, g.alice, g.roundId, "rock");
    await db.query(`update public.game_rounds set guess_deadline = now() - interval '1 second' where id = $1`, [g.roundId]);
    await svc.tick(db, g.roomId);
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.rounds[0].outcome).toBe("timeout");
    expect(st.session!.winnerId).toBe(g.alice);
  });
  it("rejects invalid moves and outsiders", async () => {
    const g = await startedGame(db, "rps", 1);
    const eve = await makeUser(db, "Eve");
    await expectCode(svc.submitAnswer(db, g.alice, g.roundId, "lizard"), "INVALID_ANSWER");
    await expectCode(svc.submitAnswer(db, eve, g.roundId, "rock"), "ROUND_NOT_FOUND");
  });
});

describe("Quick Quiz Battle", () => {
  it("seals the answer key at question time and keeps it hidden until both answer", async () => {
    const g = await startedGame(db, "quiz", 1, { questions: 3, category: "india" });
    const r = await current(g.alice, g.roomId);
    expect(r.prompt!.options.length).toBe(4);
    expect(r.server!.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(r.server!.reveal).toBeNull();
    const json = JSON.stringify(await getRoomState(db, g.alice, g.roomId));
    const [{ secret }] = await db.query<{ secret: string }>(`select secret from private.server_secrets where round_id = $1`, [r.id]);
    const [{ salt }] = await db.query<{ salt: string }>(`select salt from private.server_secrets where round_id = $1`, [r.id]);
    expect(json).not.toContain(salt);
    await svc.submitAnswer(db, g.alice, r.id, secret);                               // correct
    await svc.submitAnswer(db, g.bob, r.id, String((Number(secret) + 1) % 4));      // wrong
    const done = (await rounds(g.bob, g.roomId))[0];
    expect(done.result!.correct[g.alice]).toBe(true);
    expect(done.result!.points[g.alice]).toBeGreaterThanOrEqual(100);
    expect(done.result!.points[g.bob]).toBe(0);
    const v = await verifyCommitment({ roundId: done.id, playerId: SERVER, gameType: "quiz", answer: done.server!.reveal!.secret, salt: done.server!.reveal!.salt }, done.server!.hash);
    expect(v.valid).toBe(true);
  });
  it("asks different questions each round and ends after the set number, highest score wins", async () => {
    const g = await startedGame(db, "quiz", 1, { questions: 3 });
    const qids = new Set<number>();
    for (let i = 0; i < 3; i++) {
      const r = await current(g.alice, g.roomId);
      qids.add(r.prompt!.qid);
      const [{ secret }] = await db.query<{ secret: string }>(`select secret from private.server_secrets where round_id = $1`, [r.id]);
      await svc.submitAnswer(db, g.alice, r.id, secret);
      await svc.submitAnswer(db, g.bob, r.id, String((Number(secret) + 1) % 4));
    }
    expect(qids.size).toBe(3);
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.status).toBe("finished");
    expect(st.session!.winnerId).toBe(g.alice);
  });
});

describe("Would You Rather + Couple Mode (compatibility)", () => {
  it("WYR: private answers, simultaneous reveal, compatibility %", async () => {
    const g = await startedGame(db, "wyr", 1, { questions: 3 });
    for (let i = 0; i < 3; i++) {
      const r = await current(g.alice, g.roomId);
      await svc.submitAnswer(db, g.alice, r.id, "0");
      await svc.submitAnswer(db, g.bob, r.id, i === 0 ? "1" : "0");
    }
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.status).toBe("finished");
    expect(st.session!.winnerId).toBeNull();
    expect(st.session!.compatibility).toBeCloseTo(66.7, 0);
    const [res] = await db.query<{ compatibility: string }>(`select compatibility from public.game_results`);
    expect(Number(res.compatibility)).toBeCloseTo(66.7, 0);
  });
  it("'Who is more likely' normalises Me / My partner to the same person", async () => {
    const g = await startedGame(db, "couple", 1, { pack: "more_likely", questions: 3 });
    const r = await current(g.alice, g.roomId);
    expect(r.prompt!.mode).toBe("people");
    await svc.submitAnswer(db, g.alice, r.id, "0");  // Alice: "Me"
    await svc.submitAnswer(db, g.bob, r.id, "1");    // Bob: "My partner" → Alice
    expect((await rounds(g.alice, g.roomId))[0].result!.match).toBe(true);
  });
  it("'How well do you know me': predictor scores when they match the subject", async () => {
    const g = await startedGame(db, "couple", 1, { pack: "know_me", questions: 3 });
    const r = await current(g.alice, g.roomId);
    expect(r.prompt!.subject_id).toBe(g.alice);
    await svc.submitAnswer(db, g.alice, r.id, "2");
    await svc.submitAnswer(db, g.bob, r.id, "2");
    const done = (await rounds(g.alice, g.roomId))[0];
    expect(done.winnerId).toBe(g.bob);
    expect(done.result!.points[g.bob]).toBe(100);
    expect((await current(g.alice, g.roomId)).prompt!.subject_id).toBe(g.bob); // subjects alternate
  });
  it("custom questions are private to the room and are used by the custom pack", async () => {
    const alice = await makeUser(db, "Alice"), bob = await makeUser(db, "Bob"), eve = await makeUser(db, "Eve");
    const room = await svc.createRoom(db, alice, "couple", 1, { pack: "custom", questions: 3 });
    await svc.joinRoom(db, bob, { code: room.code });
    await svc.addCustomQuestion(db, alice, room.room_id, "this_or_that", "Our next trip?", ["Goa", "Shillong"]);
    await expectCode(svc.addCustomQuestion(db, eve, room.room_id, "this_or_that", "Spam?", ["a", "b"]), "NOT_A_MEMBER");
    await expectCode(svc.addCustomQuestion(db, bob, room.room_id, "this_or_that", "Bad", ["only one"]), "INVALID_QUESTION");
    expect((await getRoomState(db, bob, room.room_id)).customQuestions[0].text).toBe("Our next trip?");
    await expectCode(getRoomState(db, eve, room.room_id), "NOT_A_MEMBER");
    for (const u of [alice, bob]) await svc.setReady(db, u, room.room_id, true);
    await svc.startGame(db, alice, room.room_id);
    const r = await current(alice, room.room_id);
    expect(r.prompt!.text).toBe("Our next trip?");
    expect(r.prompt!.custom).toBe(true);
    await expectCode(svc.deleteCustomQuestion(db, bob, (await getRoomState(db, bob, room.room_id)).customQuestions[0].id), "NOT_FOUND");
  });
});

describe("Mind Meld sync games (Trust Mode)", () => {
  it("scores how close both players' secret picks are", async () => {
    const g = await startedGame(db, "sync_number", 1, { questions: 3 });
    await svc.submitAnswer(db, g.alice, g.roundId, "40");
    await svc.submitAnswer(db, g.bob, g.roundId, "50");
    expect((await rounds(g.alice, g.roomId))[0].result!.compat).toBeCloseTo(89.9, 0);
  });
  it("colour sync uses RGB similarity", async () => {
    const g = await startedGame(db, "sync_color", 1, { questions: 3 });
    await svc.submitAnswer(db, g.alice, g.roundId, "#ff0000");
    await svc.submitAnswer(db, g.bob, g.roundId, "#ff0000");
    expect((await rounds(g.alice, g.roomId))[0].result!.compat).toBe(100);
  });
});

describe("Tic Tac Toe", () => {
  it("validates turns and squares, detects a win", async () => {
    const g = await startedGame(db, "tictactoe", 1);
    const r = await current(g.alice, g.roomId);
    expect(r.turnUserId).toBe(g.alice);
    await expectCode(move(g.bob, r.id, 0), "NOT_YOUR_TURN");
    await move(g.alice, r.id, 0); await sleep(200);
    await expectCode(move(g.alice, r.id, 1), "NOT_YOUR_TURN");      // can't play twice
    await expectCode(move(g.bob, r.id, 0), "INVALID_MOVE");          // taken
    await expectCode(move(g.bob, r.id, 9), "INVALID_MOVE");          // off board
    await move(g.bob, r.id, 3); await sleep(200);
    await move(g.alice, r.id, 1); await sleep(200);
    await move(g.bob, r.id, 4); await sleep(200);
    await move(g.alice, r.id, 2);
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.rounds[0].result!.line).toEqual([0, 1, 2]);
    expect(st.session!.winnerId).toBe(g.alice);
  });
  it("detects draws and alternates who starts", async () => {
    const g = await startedGame(db, "tictactoe", 3);
    const r = await current(g.alice, g.roomId);
    // X O X / X O O / O X X  → draw
    const seq: [string, number][] = [[g.alice, 0], [g.bob, 1], [g.alice, 2], [g.bob, 4], [g.alice, 3], [g.bob, 5], [g.alice, 7], [g.bob, 6], [g.alice, 8]];
    for (const [u, c] of seq) { await move(u, r.id, c); await sleep(160); }
    const rs = await rounds(g.alice, g.roomId);
    expect(rs[0].outcome).toBe("draw");
    expect(rs[1].turnUserId).toBe(g.bob);
  });
  it("a timed-out turn loses the round", async () => {
    const g = await startedGame(db, "tictactoe", 1);
    await db.query(`update public.game_rounds set guess_deadline = now() - interval '1 second' where id = $1`, [g.roundId]);
    await svc.tick(db, g.roomId);
    expect((await getRoomState(db, g.alice, g.roomId)).session!.winnerId).toBe(g.bob);
  });
  it("replayed moves are rejected", async () => {
    const g = await startedGame(db, "tictactoe", 1);
    const id = randomUUID();
    await svc.boardMove(db, g.alice, g.roundId, id, 4);
    await expectCode(svc.boardMove(db, g.alice, g.roundId, id, 4), "DUPLICATE_MOVE");
  });
});

describe("Memory Match", () => {
  it("keeps the layout secret, reveals only flipped cards, scores pairs, verifies layout at the end", async () => {
    const g = await startedGame(db, "memory", 1, { pairs: 6 });
    const r0 = await current(g.alice, g.roomId);
    expect(r0.board!.size).toBe(12);
    expect(r0.server!.hash).toMatch(/^[0-9a-f]{64}$/);
    const [{ secret }] = await db.query<{ secret: string }>(`select secret from private.server_secrets where round_id = $1`, [r0.id]);
    expect(JSON.stringify(await getRoomState(db, g.bob, g.roomId))).not.toContain(secret);
    const layout = secret.split(",");
    const pos = (v: string) => layout.flatMap((x, i) => (x === v ? [i] : []));

    // Alice misses on purpose → turn passes, the two faces stay visible until the next flip
    const a = pos("0"), b = pos("1");
    await move(g.alice, r0.id, a[0]); await sleep(160);
    await expectCode(move(g.alice, r0.id, a[0]), "INVALID_MOVE");   // already face up
    await move(g.alice, r0.id, b[0]); await sleep(160);
    let r = await current(g.bob, g.roomId);
    expect(r.turnUserId).toBe(g.bob);
    expect(Object.keys(r.board!.faces).length).toBe(2);
    await expectCode(move(g.alice, r0.id, b[1]), "NOT_YOUR_TURN");

    // Bob clears all pairs (he keeps the turn after each match)
    for (let v = 0; v < 6; v++) { const [x, y] = pos(String(v)); await move(g.bob, r0.id, x); await sleep(160); await move(g.bob, r0.id, y); await sleep(160); }
    const st = await getRoomState(db, g.bob, g.roomId);
    expect(st.session!.status).toBe("finished");
    expect(st.session!.winnerId).toBe(g.bob);
    const done = st.session!.rounds[0];
    expect(done.server!.reveal!.secret).toBe(secret);
    expect((await verifyCommitment({ roundId: done.id, playerId: SERVER, gameType: "memory", answer: secret, salt: done.server!.reveal!.salt }, done.server!.hash)).valid).toBe(true);
  });
  it("an idle player loses their turn instead of stalling the game", async () => {
    const g = await startedGame(db, "memory", 1, { pairs: 6 });
    await db.query(`update public.game_rounds set guess_deadline = now() - interval '1 second' where id = $1`, [g.roundId]);
    await svc.tick(db, g.roomId);
    expect((await current(g.alice, g.roomId)).turnUserId).toBe(g.bob);
  });
});

describe("social", () => {
  it("chat: members only, length limits, rate limits", async () => {
    const g = await startedGame(db, "rps", 1);
    const eve = await makeUser(db, "Eve");
    await svc.sendChat(db, g.alice, g.roomId, "hi ❤️");
    await expectCode(svc.sendChat(db, eve, g.roomId, "spam"), "NOT_A_MEMBER");
    await expectCode(svc.sendChat(db, g.alice, g.roomId, "x".repeat(301)), "INVALID_MESSAGE");
    await expectCode(svc.sendChat(db, g.alice, g.roomId, "again"), "RATE_LIMITED");
    const st = await getRoomState(db, g.bob, g.roomId);
    expect(st.chat.map((c) => c.body)).toEqual(["hi ❤️"]);
    expect(st.reactions).toEqual([]);
  });
  it("friends: only people you've played with; request → accept → remove", async () => {
    const g = await startedGame(db, "rps", 1);
    const eve = await makeUser(db, "Eve");
    await expectCode(svc.friendRequest(db, g.alice, eve), "NOT_PLAYED_TOGETHER");
    await expectCode(svc.friendRequest(db, g.alice, g.alice), "INVALID_FRIEND");
    expect((await svc.friendRequest(db, g.alice, g.bob)).status).toBe("pending");
    await expectCode(svc.friendRespond(db, g.alice, g.bob, true), "NOT_FOUND");  // can't accept your own request
    await svc.friendRespond(db, g.bob, g.alice, true);
    const [f] = await db.query<{ status: string }>(`select status from public.friendships`);
    expect(f.status).toBe("accepted");
    await svc.friendRemove(db, g.bob, g.alice);
    expect((await db.query(`select 1 from public.friendships`)).length).toBe(0);
  });
  it("per-game stats and compatibility are recorded; co-op games don't count as draws", async () => {
    const g = await startedGame(db, "sync_number", 1, { questions: 3 });
    for (let i = 0; i < 3; i++) {
      const r = await current(g.alice, g.roomId);
      await svc.submitAnswer(db, g.alice, r.id, "50"); await svc.submitAnswer(db, g.bob, r.id, "50");
    }
    const [st] = await db.query<any>(`select * from public.player_statistics where user_id = $1`, [g.alice]);
    expect(st).toMatchObject({ games_played: 1, wins: 0, losses: 0, draws: 0 });
    const [gs] = await db.query<any>(`select * from public.player_game_stats where user_id = $1`, [g.alice]);
    expect(Number(gs.best_compat)).toBe(100);
  });
  it("daily challenge is deterministic per date", async () => {
    const a = await svc.dailyChallenge(db, "2026-12-21");
    const b = await svc.dailyChallenge(db, "2026-12-21");
    expect(a).toEqual(b);
    expect(a.title.length).toBeGreaterThan(3);
  });
  it("cleanup removes stale rate-limit rows and closes expired rooms", async () => {
    const alice = await makeUser(db, "Alice");
    const room = await svc.createRoom(db, alice, "rps", 1, {});
    await db.query(`update public.game_rooms set expires_at = now() - interval '1 minute' where id = $1`, [room.room_id]);
    await db.query(`update private.rate_events set created_at = now() - interval '2 days'`);
    const r = await svc.cleanup(db);
    expect(r).toMatchObject({ rate_events_deleted: 1, rooms_closed: 1 });
  });
});
