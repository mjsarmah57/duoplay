/** Ludo, Snakes & Ladders, Dots and Boxes, Reversi — rules enforced in the database. */
import { describe, it, expect, beforeEach } from "vitest";
import type { Db } from "@/lib/db/types";
import * as svc from "@/lib/game/service";
import { getRoomState } from "@/lib/game/state";
import { diceRoll, verifyRolls } from "@/lib/crypto/dice";
import { freshDb, startedGame, makeUser, expectCode, sleep, randomUUID } from "./helpers";

let db: Db;
beforeEach(async () => { db = await freshDb(); });

const board = async (roundId: string) => (await db.query<{ board: any }>("select board from public.game_rounds where id=$1", [roundId]))[0].board;
const setBoard = (roundId: string, patch: Record<string, unknown>) =>
  db.query("update public.game_rounds set board = board || $2::text::jsonb where id=$1", [roundId, JSON.stringify(patch)]);
const seed = async (roundId: string) => (await db.query<{ secret: string }>("select secret from private.server_secrets where round_id=$1", [roundId]))[0].secret;
/** Make the next die show `want`: pick a roll number whose sealed value is `want`. */
async function nextDie(roundId: string, want: number, after = 0) {
  const s = await seed(roundId);
  for (let n = after + 1; n < after + 500; n++) if ((await diceRoll(s, n)) === want) { await setBoard(roundId, { rolls: n - 1 }); return n; }
  throw new Error("no such roll");
}
const move = async (user: string, roundId: string, cell: number) => { await sleep(170); return svc.boardMove(db, user, roundId, randomUUID(), cell); };
const round = async (user: string, roomId: string) => (await getRoomState(db, user, roomId)).session!.rounds.at(-1)!;

describe("dice", () => {
  it("the browser derivation matches the database for every roll", async () => {
    const s = "a".repeat(64);
    const sql = await db.query<{ n: number; d: number }>("select n, private.dice_roll($1, n) d from generate_series(1, 60) n", [s]);
    for (const r of sql) expect(await diceRoll(s, r.n)).toBe(r.d);
    const counts = [0, 0, 0, 0, 0, 0];
    for (let n = 1; n <= 600; n++) counts[(await diceRoll(s, n)) - 1]++;
    for (const c of counts) expect(c).toBeGreaterThan(70);       // roughly uniform
  });
});

describe("ludo", () => {
  it("seals the dice seed and never shows it during play", async () => {
    const g = await startedGame(db, "ludo");
    const r = await round(g.bob, g.roomId);
    expect(r.server?.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(r.server?.reveal).toBeNull();
    expect(JSON.stringify(await getRoomState(db, g.bob, g.roomId))).not.toContain(await seed(g.roundId));
  });

  it("needs a six to leave base; a six means rolling again", async () => {
    const g = await startedGame(db, "ludo", 1, { tokens: 2 });
    await nextDie(g.roundId, 3);
    await move(g.alice, g.roundId, -1);
    let b = await board(g.roundId);
    expect(b).toMatchObject({ dice: 3, phase: "roll" });
    expect((await round(g.alice, g.roomId)).turnUserId).toBe(g.bob);   // no legal move: turn passes

    await nextDie(g.roundId, 6, b.rolls);
    await move(g.bob, g.roundId, -1);
    b = await board(g.roundId);
    expect(b).toMatchObject({ dice: 6, phase: "move", legal: [0, 1] });
    await move(g.bob, g.roundId, 1);
    b = await board(g.roundId);
    expect(b.tokens.Y).toEqual([-1, 0]);
    expect(b.phase).toBe("roll");
    expect((await round(g.bob, g.roomId)).turnUserId).toBe(g.bob);     // six: go again
  });

  it("captures on ordinary squares, not on safe ones, and a capture earns another roll", async () => {
    const g = await startedGame(db, "ludo", 1, { tokens: 2 });
    // red 10 → 14 lands on absolute square 14, where yellow sits at relative 40 ((26+40)%52 = 14)
    await setBoard(g.roundId, { tokens: { R: [10, -1], Y: [40, -1] }, phase: "move", dice: 4, legal: [0] });
    await move(g.alice, g.roundId, 0);
    let b = await board(g.roundId);
    expect(b.tokens).toEqual({ R: [14, -1], Y: [-1, -1] });
    expect(b.last).toMatchObject({ captured: 1 });
    expect((await round(g.alice, g.roomId)).turnUserId).toBe(g.alice);

    // red 4 → 8 is a star (safe): yellow at relative 34 ((26+34)%52 = 8) survives
    await setBoard(g.roundId, { tokens: { R: [4, -1], Y: [34, -1] }, phase: "move", dice: 4, legal: [0] });
    await move(g.alice, g.roundId, 0);
    b = await board(g.roundId);
    expect(b.tokens).toEqual({ R: [8, -1], Y: [34, -1] });
    expect((await round(g.alice, g.roomId)).turnUserId).toBe(g.bob);
  });

  it("home needs the exact count; finishing all tokens wins", async () => {
    const g = await startedGame(db, "ludo", 1, { tokens: 2 });
    await setBoard(g.roundId, { tokens: { R: [53, 56], Y: [-1, -1] } });
    await nextDie(g.roundId, 4);
    await move(g.alice, g.roundId, -1);
    expect((await board(g.roundId)).phase).toBe("roll");              // 53+4 overshoots: no move
    await expectCode(move(g.alice, g.roundId, 0), "NOT_YOUR_TURN");

    await setBoard(g.roundId, { tokens: { R: [53, 56], Y: [-1, -1] }, phase: "move", dice: 3, legal: [0] });
    await db.query("update public.game_rounds set turn_user_id=$2 where id=$1", [g.roundId, g.alice]);
    await move(g.alice, g.roundId, 0);
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.status).toBe("finished");
    expect(st.session!.winnerId).toBe(g.alice);
  });

  it("three sixes in a row lose the turn", async () => {
    const g = await startedGame(db, "ludo", 1, { tokens: 2 });
    await setBoard(g.roundId, { sixes: 2 });
    await nextDie(g.roundId, 6);
    await move(g.alice, g.roundId, -1);
    expect(await board(g.roundId)).toMatchObject({ phase: "roll", sixes: 0, last: { kind: "three_sixes" } });
    expect((await round(g.alice, g.roomId)).turnUserId).toBe(g.bob);
  });

  it("rejects illegal actions", async () => {
    const g = await startedGame(db, "ludo", 1, { tokens: 2 });
    await expectCode(move(g.bob, g.roundId, -1), "NOT_YOUR_TURN");
    await expectCode(move(g.alice, g.roundId, 0), "INVALID_MOVE");     // must roll first
    await setBoard(g.roundId, { tokens: { R: [5, -1], Y: [-1, -1] }, phase: "move", dice: 2, legal: [0] });
    await expectCode(move(g.alice, g.roundId, 1), "INVALID_MOVE");     // token in base can't move on a 2
    await expectCode(move(g.alice, g.roundId, -1), "INVALID_MOVE");    // already rolled
  });

  it("an idle player's turn is played for them, and every roll verifies against the revealed seed", async () => {
    const g = await startedGame(db, "ludo", 1, { tokens: 2 });
    await db.query("update public.game_rounds set guess_deadline = now() - interval '1 second' where id=$1", [g.roundId]);
    await svc.tick(db, g.roomId);
    const moves = (await round(g.alice, g.roomId)).moves!;
    expect(moves).toHaveLength(1);
    expect(moves[0].result).toMatchObject({ auto: true, roll: 1 });
    // finish the game, then check the reveal
    await setBoard(g.roundId, { tokens: { R: [56, 55], Y: [-1, -1] }, phase: "move", dice: 1, legal: [1] });
    await db.query("update public.game_rounds set turn_user_id=$2, guess_deadline = now() + interval '1 minute' where id=$1", [g.roundId, g.alice]);
    await move(g.alice, g.roundId, 1);
    const r = await round(g.alice, g.roomId);
    expect(r.server?.reveal?.secret).toBe(await seed(g.roundId));
    const rolls = r.moves!.filter((m) => m.guess === "roll").map((m) => m.result as { roll: number; dice: number });
    expect(await verifyRolls(r.server!.reveal!.secret, rolls)).toMatchObject({ ok: true, checked: 1 });
  });
});

describe("snakes & ladders", () => {
  it("ladders climb, snakes slide, overshooting stays put, exactly 100 wins", async () => {
    const g = await startedGame(db, "snakes", 1);
    await nextDie(g.roundId, 1);                                        // 0 → 1, ladder to 38
    await move(g.alice, g.roundId, -1);
    let b = await board(g.roundId);
    expect(b.pos.R).toBe(38);
    expect(b.last).toMatchObject({ land: 1, to: 38 });

    await setBoard(g.roundId, { pos: { R: 38, Y: 14 } });
    await nextDie(g.roundId, 2, b.rolls);                               // 14 → 16, snake to 6
    await move(g.bob, g.roundId, -1);
    b = await board(g.roundId);
    expect(b.pos.Y).toBe(6);

    await setBoard(g.roundId, { pos: { R: 98, Y: 6 } });                // 98 + 5 overshoots: stays on 98 (no snake ride)
    await nextDie(g.roundId, 5, b.rolls);
    await move(g.alice, g.roundId, -1);
    b = await board(g.roundId);
    expect(b.pos.R).toBe(98);

    await setBoard(g.roundId, { pos: { R: 98, Y: 97 } });
    await nextDie(g.roundId, 3, b.rolls);
    await move(g.bob, g.roundId, -1);
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.winnerId).toBe(g.bob);
  });
});

describe("dots and boxes", () => {
  // 3×3 boxes: horizontal lines 0..11 (row*3+col), vertical 12..23 (12 + row*4 + col)
  it("closing a box scores it and keeps the turn; an open line passes it", async () => {
    const g = await startedGame(db, "dots", 1, { size: 3 });
    await move(g.alice, g.roundId, 0);       // top of box 0
    await move(g.bob, g.roundId, 3);         // bottom of box 0
    await move(g.alice, g.roundId, 12);      // left of box 0
    expect((await round(g.alice, g.roomId)).turnUserId).toBe(g.bob);
    await move(g.bob, g.roundId, 13);        // right of box 0 → Bob closes it
    const b = await board(g.roundId);
    expect(b.boxes[0]).toBe("Y");
    expect(b.scores).toEqual({ R: 0, Y: 1 });
    expect((await round(g.bob, g.roomId)).turnUserId).toBe(g.bob);
    await expectCode(move(g.bob, g.roundId, 13), "INVALID_MOVE");     // taken
    await expectCode(move(g.bob, g.roundId, 24), "INVALID_MOVE");     // off the board
  });

  it("the full board decides the winner", async () => {
    const g = await startedGame(db, "dots", 1, { size: 3 });
    // every line but one, with Alice to draw the last; she completes boxes 7 and 8 at once? use a single last line
    const lines = Array(24).fill("Y"); lines[23] = null;                 // right edge of box 8 open
    const boxes = ["Y", "Y", "Y", "Y", "R", "R", "R", "R", null];
    await setBoard(g.roundId, { lines, boxes, scores: { R: 4, Y: 4 } });
    await move(g.alice, g.roundId, 23);
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.winnerId).toBe(g.alice);
    expect(st.session!.rounds[0].result).toMatchObject({ boxes: { R: 5, Y: 4 } });
  });
});

describe("reversi", () => {
  it("opening: a legal move flips, an illegal one is refused", async () => {
    const g = await startedGame(db, "reversi", 1);
    await expectCode(move(g.alice, g.roundId, 0), "INVALID_MOVE");
    await move(g.alice, g.roundId, 19);      // (2,3): flips (3,3)
    const b = await board(g.roundId);
    expect(b.cells[19]).toBe("R"); expect(b.cells[27]).toBe("R");
    expect(b.counts).toEqual({ R: 4, Y: 1 });
    expect((await round(g.alice, g.roomId)).turnUserId).toBe(g.bob);
    await expectCode(move(g.bob, g.roundId, 19), "INVALID_MOVE");
  });

  it("a player with no move is skipped; when nobody can move, most discs wins", async () => {
    const g = await startedGame(db, "reversi", 1);
    // Row 0: R Y _ ... rest empty. Alice plays 2, flips 1 → board all red: Bob can't move, Alice can't either → game over.
    const cells = Array(64).fill(null); cells[0] = "R"; cells[1] = "Y";
    await setBoard(g.roundId, { cells, counts: { R: 1, Y: 1 } });
    await move(g.alice, g.roundId, 2);
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.status).toBe("finished");
    expect(st.session!.winnerId).toBe(g.alice);
    expect(st.session!.rounds[0].result).toMatchObject({ discs: { R: 3, Y: 0 } });
  });

  it("times out to the opponent, like Connect Four", async () => {
    const g = await startedGame(db, "reversi", 1);
    await db.query("update public.game_rounds set guess_deadline = now() - interval '1 second' where id=$1", [g.roundId]);
    await svc.tick(db, g.roomId);
    const st = await getRoomState(db, g.bob, g.roomId);
    expect(st.session!.winnerId).toBe(g.bob);
  });
});

describe("settings", () => {
  it("validates per game", async () => {
    const g = await startedGame(db, "ludo", 1, { tokens: 2, time_limit_sec: 20 });
    expect((await getRoomState(db, g.alice, g.roomId)).room.settings).toMatchObject({ tokens: 2, time_limit_sec: 20 });
    const a = await makeUser(db, "Carol");
    await expectCode(svc.createRoom(db, a, "ludo" as never, 1, { tokens: 3 } as never), "INVALID_SETTINGS");
    await expectCode(svc.createRoom(db, a, "dots" as never, 1, { size: 9 } as never), "INVALID_SETTINGS");
  });
});
