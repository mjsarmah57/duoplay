/** Code Breaker, Hangman, Connect Four — rules and anti-cheat, on the real SQL engine. */
import { describe, it, expect, beforeEach } from "vitest";
import type { Db } from "@/lib/db/types";
import * as svc from "@/lib/game/service";
import { getRoomState } from "@/lib/game/state";
import { freshDb, startedGame, expectCode, sleep, randomUUID } from "./helpers";

let db: Db;
beforeEach(async () => { db = await freshDb(); });
const guess = (g: { bob: string; roundId: string }, v: string) => svc.submitGuess(db, g.bob, g.roundId, randomUUID(), v);
const current = async (u: string, room: string) => (await getRoomState(db, u, room)).session!.rounds.at(-1)!;

describe("Code Breaker", () => {
  it("scores exact and partial positions like Mastermind", async () => {
    const g = await startedGame(db, "codebreaker", 1, { length: 4 });
    await svc.lockSecret(db, g.alice, g.roundId, "1234");
    expect((await guess(g, "1243")).result).toEqual({ exact: 2, partial: 2, solved: false });
    await sleep(300);
    expect((await guess(g, "5678")).result).toEqual({ exact: 0, partial: 0, solved: false });
    await sleep(300);
    expect((await guess(g, "4321")).result).toEqual({ exact: 0, partial: 4, solved: false });
    await sleep(300);
    expect((await guess(g, "1234")).result).toEqual({ exact: 4, partial: 0, solved: true });
    const st = await getRoomState(db, g.bob, g.roomId);
    expect(st.session!.winnerId).toBe(g.bob);
    expect(st.session!.rounds[0].reveal!.answer).toBe("1234");
  });
  it("counts repeated symbols correctly (partials never double-count)", async () => {
    const g = await startedGame(db, "codebreaker", 1, { mode: "colors", colors: 6, length: 4, repeats: true });
    await svc.lockSecret(db, g.alice, g.roundId, "0012");
    // guess 0000 → two exact (positions 1,2), zero partial
    expect((await guess(g, "0000")).result).toMatchObject({ exact: 2, partial: 0 });
    await sleep(300);
    // guess 2100 → 0 exact; symbols 2,1,0,0 all present → 4 partial
    expect((await guess(g, "2100")).result).toMatchObject({ exact: 0, partial: 4 });
  });
  it("enforces length, palette and the repeats rule", async () => {
    const g = await startedGame(db, "codebreaker", 1, { mode: "colors", colors: 6, length: 4 });
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "012"), "INVALID_ANSWER");
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "0127"), "INVALID_ANSWER");   // 7 not on a 6-colour palette
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "0012"), "INVALID_ANSWER");   // repeats off
    await svc.lockSecret(db, g.alice, g.roundId, "0123");
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "3210"), "ALREADY_LOCKED");
    expect((await guess(g, "0000")).result).toMatchObject({ exact: 1 });  // guesses may repeat
  });
  it("keeps the code out of both players' state until the round ends", async () => {
    const g = await startedGame(db, "codebreaker", 1, { length: 5 });
    await svc.lockSecret(db, g.alice, g.roundId, "97531");
    for (const u of [g.alice, g.bob]) expect(JSON.stringify(await getRoomState(db, u, g.roomId))).not.toContain("97531");
    expect((await current(g.alice, g.roomId)).moves).toBeNull();
  });
  it("rejects invalid settings", async () => {
    await expectCode(svc.createRoom(db, await (await import("./helpers")).makeUser(db, "Xavi"), "codebreaker", 1,
      { mode: "colors", colors: 6, length: 6, repeats: false, attempts: 30 } as never), "INVALID_SETTINGS");
  });
});

describe("Hangman", () => {
  it("reveals only guessed letters, wrong letters cost lives, solving wins", async () => {
    const g = await startedGame(db, "hangman", 1, { lives: 5 });
    await svc.lockSecret(db, g.alice, g.roundId, "Ice Cream");
    let r = await current(g.bob, g.roomId);
    expect(r.board!.mask).toBe("___ _____");
    expect(JSON.stringify(await getRoomState(db, g.bob, g.roomId))).not.toContain("cream");
    const e = await guess(g, "E");
    expect(e.result).toMatchObject({ hit: true, mask: "__e __e__", lives_left: 5 });
    await sleep(250);
    expect((await guess(g, "z")).result).toMatchObject({ hit: false, lives_left: 4 });
    await sleep(250);
    await expectCode(guess(g, "e"), "ALREADY_GUESSED");
    await expectCode(guess(g, "4"), "INVALID_GUESS");
    r = await current(g.bob, g.roomId);
    expect(r.board!.wrong).toEqual(["z"]);
    await sleep(250);
    expect((await guess(g, "ice cream")).result).toMatchObject({ solved: true, mask: "ice cream" });
    const st = await getRoomState(db, g.bob, g.roomId);
    expect(st.session!.winnerId).toBe(g.bob);
  });
  it("running out of lives gives the round to the setter", async () => {
    const g = await startedGame(db, "hangman", 1, { lives: 4 });
    await svc.lockSecret(db, g.alice, g.roundId, "cat");
    for (const l of ["x", "y", "z", "q"]) { await guess(g, l); await sleep(220); }
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.rounds[0].outcome).toBe("failed");
    expect(st.session!.winnerId).toBe(g.alice);
  });
  it("setter can't guess; bad words are rejected", async () => {
    const g = await startedGame(db, "hangman", 1);
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "ab"), "INVALID_ANSWER");
    await expectCode(svc.lockSecret(db, g.alice, g.roundId, "hello1"), "INVALID_ANSWER");
    await svc.lockSecret(db, g.alice, g.roundId, "hello world");
    await expectCode(svc.submitGuess(db, g.alice, g.roundId, randomUUID(), "h"), "NOT_YOUR_TURN");
  });
});

describe("Connect Four", () => {
  const drop = (u: string, r: string, col: number) => svc.boardMove(db, u, r, randomUUID(), col);
  it("applies gravity, enforces turns, detects a vertical win", async () => {
    const g = await startedGame(db, "connect4", 1);
    const r = g.roundId;
    await expectCode(drop(g.bob, r, 0), "NOT_YOUR_TURN");
    await drop(g.alice, r, 3); await sleep(170);
    let b = (await current(g.alice, g.roomId)).board!;
    expect(b.cells[5 * 7 + 3]).toBe("R");                       // bottom row
    await drop(g.bob, r, 3); await sleep(170);
    b = (await current(g.alice, g.roomId)).board!;
    expect(b.cells[4 * 7 + 3]).toBe("Y");                       // stacked on top
    for (const [u, c] of [[g.alice, 0], [g.bob, 1], [g.alice, 0], [g.bob, 1], [g.alice, 0], [g.bob, 1], [g.alice, 0]] as const) {
      await drop(u, r, c); await sleep(170);
    }
    const st = await getRoomState(db, g.alice, g.roomId);
    expect(st.session!.winnerId).toBe(g.alice);
    expect(st.session!.rounds[0].result!.line.length).toBeGreaterThanOrEqual(4);
  });
  it("detects diagonal wins", async () => {
    const g = await startedGame(db, "connect4", 1);
    const r = g.roundId;
    // Build a / diagonal for Alice (R): columns 0..3 rising
    const seq: [string, number][] = [[g.alice, 0], [g.bob, 1], [g.alice, 1], [g.bob, 2], [g.alice, 2], [g.bob, 3],
      [g.alice, 2], [g.bob, 3], [g.alice, 3], [g.bob, 6], [g.alice, 3]];
    for (const [u, c] of seq) { await drop(u, r, c); await sleep(170); }
    expect((await getRoomState(db, g.alice, g.roomId)).session!.winnerId).toBe(g.alice);
  });
  it("rejects full columns and off-board columns", async () => {
    const g = await startedGame(db, "connect4", 1);
    const r = g.roundId;
    await expectCode(drop(g.alice, r, 7), "INVALID_MOVE");
    const turns = [g.alice, g.bob];
    for (let i = 0; i < 6; i++) { await drop(turns[i % 2], r, 5); await sleep(170); }
    await expectCode(drop(g.alice, r, 5), "INVALID_MOVE");
  });
  it("a timed-out turn loses the round", async () => {
    const g = await startedGame(db, "connect4", 1);
    await db.query(`update public.game_rounds set guess_deadline = now() - interval '1 second' where id = $1`, [g.roundId]);
    await svc.tick(db, g.roomId);
    expect((await getRoomState(db, g.alice, g.roomId)).session!.winnerId).toBe(g.bob);
  });
});

it("older games still behave identically after the wrappers", async () => {
  const g = await startedGame(db, "number", 1);
  await svc.lockSecret(db, g.alice, g.roundId, "42");
  expect((await guess(g, "50")).result).toMatchObject({ hint: "too_high" });
  const t = await startedGame(db, "tictactoe", 1);
  await svc.boardMove(db, t.alice, t.roundId, randomUUID(), 4);
  expect((await current(t.alice, t.roomId)).board!.cells[4]).toBe("X");
});
