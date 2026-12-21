import { describe, it, expect } from "vitest";
import { freshDb, startedGame, sleep, randomUUID } from "./helpers";
import * as svc from "@/lib/game/service";
import { getRoomState } from "@/lib/game/state";

describe("smoke", () => {
  it("plays a number round end to end", async () => {
    const db = await freshDb();
    const g = await startedGame(db);
    const lock = await svc.lockSecret(db, g.alice, g.roundId, "42");
    expect(lock.commitment).toMatch(/^[0-9a-f]{64}$/);
    const r1 = await svc.submitGuess(db, g.bob, g.roundId, randomUUID(), "50");
    expect((r1.result as any).hint).toBe("too_high");
    await sleep(300);
    const r2 = await svc.submitGuess(db, g.bob, g.roundId, randomUUID(), "42");
    expect((r2.result as any).hint).toBe("correct");
    const st = await getRoomState(db, g.bob, g.roomId);
    expect(st.session!.rounds[0].reveal!.answer).toBe("42");
    expect(st.session!.rounds.length).toBe(2);
    expect(st.session!.rounds[1].setterId).toBe(g.bob);
  });
});
