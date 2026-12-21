import { describe, it, expect } from "vitest";
import { rpc } from "@/lib/game/rpc";
import type { Db } from "@/lib/db/types";

/** Regression: production (postgres.js) stored every room's settings as defaults
 *  because a pre-stringified jsonb argument was JSON-encoded a second time. */
describe("rpc parameter binding", () => {
  function capture() {
    const calls: { text: string; params: unknown[] }[] = [];
    const db: Db = {
      async query(text: string, params: unknown[] = []) { calls.push({ text, params }); return [{ r: { ok: true } }] as never; },
      async exec() {}, async close() {},
    };
    return { db, calls };
  }

  it("sends objects and arrays as JSON text with an explicit jsonb cast", async () => {
    const { db, calls } = capture();
    await rpc(db, "create_room", ["u1", "ABC", "tok", "codebreaker", 3, { mode: "colors", colors: 6 }]);
    expect(calls[0].text).toContain("$6::text::jsonb");
    expect(calls[0].text).not.toContain("$5::");
    expect(calls[0].params[5]).toBe('{"mode":"colors","colors":6}');
    await rpc(db, "add_custom_question", ["u1", "r1", "this_or_that", "Trip?", ["Goa", "Shillong"]]);
    expect(calls[1].text).toContain("$5::text::jsonb");
    expect(calls[1].params[4]).toBe('["Goa","Shillong"]');
  });

  it("leaves scalars and nulls untouched", async () => {
    const { db, calls } = capture();
    await rpc(db, "set_ready", ["u1", "r1", true]);
    expect(calls[0].text).toBe("select private.set_ready($1, $2, $3) as r");
    expect(calls[0].params).toEqual(["u1", "r1", true]);
  });
});
