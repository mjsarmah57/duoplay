import { test, expect, type Page } from "@playwright/test";
import { newPlayer, createRoom, state, readyBoth } from "./helpers";

test.afterEach(async ({ browser }) => { await Promise.all(browser.contexts().map((c) => c.close())); });

async function pair(browser: import("@playwright/test").Browser, game: string, bestOf: string | null, configure?: (d: import("@playwright/test").Locator) => Promise<void>) {
  const alice = await newPlayer(browser, "Alice");
  const code = await createRoom(alice, game, bestOf, configure);
  const token = (await state(alice, code)).json.room.inviteToken as string;
  const bob = await newPlayer(browser, "Bob", `/join/${token}`);
  await readyBoth(alice, bob);
  return { alice, bob, code };
}
const turnOf = async (a: Page, b: Page) => ((await a.getByTestId("turn").textContent())?.startsWith("Your turn") || (await a.getByTestId("roll").isEnabled().catch(() => false)) ? a : b);

test("ludo: two browsers roll and move; the dice seed stays hidden; tokens can't be moved out of turn", async ({ browser }) => {
  const { alice, bob, code } = await pair(browser, "Ludo", null, async (d) => { await d.getByRole("radio", { name: /2 — quick/ }).click(); });
  await expect(alice.getByTestId("roll")).toBeEnabled();
  await expect(bob.getByTestId("roll")).toBeDisabled();
  let actions = 0;
  for (let i = 0; i < 14; i++) {
    for (const p of [alice, bob]) {
      if (await p.getByTestId("roll").isEnabled()) { await p.getByTestId("roll").click(); actions++; await p.waitForTimeout(450); break; }
      const movable = p.locator('[data-testid^="token-"]:enabled');
      if (await movable.count()) { await movable.first().click(); actions++; await p.waitForTimeout(450); break; }
    }
  }
  expect(actions).toBeGreaterThan(8);
  const s = await state(alice, code);
  const r = s.json.session.rounds[0];
  expect(r.moves.length).toBeGreaterThanOrEqual(actions);           // single-choice token moves happen automatically
  expect(r.server.hash).toMatch(/^[0-9a-f]{64}$/);
  expect(r.server.reveal).toBeNull();
  // a direct API call out of turn is refused
  const waiting = s.json.session.rounds[0].turnUserId === s.json.me.id ? bob : alice;
  const status = await waiting.evaluate(async (id) => (await fetch(`/api/rounds/${id}/move`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ cell: -1, clientMoveId: crypto.randomUUID() }) })).status, r.id);
  expect(status).toBe(403);   // NOT_YOUR_TURN
});

test("snakes & ladders: rolls alternate and pawns move", async ({ browser }) => {
  const { alice, bob, code } = await pair(browser, "Snakes & Ladders", "1 round");
  for (let i = 0; i < 6; i++) {
    const p = i % 2 === 0 ? alice : bob;
    await expect(p.getByTestId("roll")).toBeEnabled();
    await p.getByTestId("roll").click();
    await p.waitForTimeout(400);
  }
  const r = (await state(alice, code)).json.session.rounds[0];
  expect(r.moves.filter((m: any) => m.guess === "roll")).toHaveLength(6);
  expect(r.board.pos.R + r.board.pos.Y).toBeGreaterThan(0);
});

test("dots and boxes: closing a box keeps the turn", async ({ browser }) => {
  const { alice, bob, code } = await pair(browser, "Dots and Boxes", "1 round", async (d) => { await d.getByRole("radio", { name: "3×3" }).click(); });
  for (const [p, l] of [[alice, 0], [bob, 3], [alice, 12]] as const) {
    await expect(p.getByTestId("turn")).toContainText("Your turn");
    await p.getByTestId(`line-${l}`).click(); await p.waitForTimeout(300);
  }
  await expect(bob.getByTestId("turn")).toContainText("Your turn");
  await bob.getByTestId("line-13").click();
  await expect(bob.getByTestId("turn")).toContainText("Box closed — go again");
  expect((await state(bob, code)).json.session.rounds[0].board.boxes[0]).toBe("Y");
});

test("reversi: only legal squares are playable, and a move flips", async ({ browser }) => {
  const { alice, bob, code } = await pair(browser, "Reversi", "1 round");
  await expect(alice.getByTestId("sq-0")).toBeDisabled();
  await expect(alice.getByTestId("sq-19")).toBeEnabled();
  await alice.getByTestId("sq-19").click();
  await expect(bob.getByTestId("turn")).toContainText("Your turn");
  const b = (await state(alice, code)).json.session.rounds[0].board;
  expect(b.counts).toEqual({ R: 4, Y: 1 });

  // the rules are one tap away in every game
  await bob.getByTestId("how-to-play").click();
  const sheet = bob.getByRole("dialog", { name: "How to play Reversi" });
  await expect(sheet).toContainText("Place a disc so that");
  await bob.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});
