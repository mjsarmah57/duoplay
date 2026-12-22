import { test, expect, type Page, type Browser } from "@playwright/test";
import { newPlayer, createRoom, state, readyBoth } from "../e2e/helpers";

const DIR = process.env.SHOTS_DIR ?? ".tmp/shots";
const MOBILE = { width: 390, height: 844 };
const snap = (p: Page, name: string, full = true) => p.screenshot({ path: `${DIR}/${name}.png`, fullPage: full });
test.afterEach(async ({ browser }) => { await Promise.all(browser.contexts().map((c) => c.close())); });

async function pair(browser: Browser, game: string, configure?: (d: import("@playwright/test").Locator) => Promise<void>, vp?: typeof MOBILE) {
  const alice = await newPlayer(browser, "Alice", "/dashboard", vp);
  const noRounds = ["Quick Quiz Battle", "Would You Rather", "Colour Mind Meld", "Number Mind Meld", "Couple Mode", "Memory Match", "Ludo"].includes(game);
  const code = await createRoom(alice, game, noRounds ? null : "Best of 3", configure);
  const token = (await state(alice, code)).json.room.inviteToken as string;
  const bob = await newPlayer(browser, "Bob", `/join/${token}`, vp);
  await expect(bob).toHaveURL(new RegExp(`/room/${code}$`));
  return { alice, bob, code };
}
const done = async (...ps: Page[]) => { for (const p of ps) await p.context().close(); };
const tap = async (p: Page, ids: string[]) => { for (const id of ids) { await p.getByTestId(id).click(); } };

test("pages", async ({ browser }) => {
  const ctx = await browser.newContext(); const p = await ctx.newPage();
  await p.goto("/"); await p.waitForTimeout(800); await snap(p, "01-landing");
  const m = await (await browser.newContext({ viewport: MOBILE, isMobile: true, hasTouch: true })).newPage();
  await m.goto("/"); await m.waitForTimeout(800); await snap(m, "01-landing-mobile");
  await p.goto("/dashboard"); await snap(p, "02-signin");
  const a = await newPlayer(browser, "Alice");
  await snap(a, "03-dashboard");
  await a.getByRole("button", { name: /Create private room/ }).first().click();
  await a.waitForTimeout(500); await snap(a, "04-create", false);
  await a.getByRole("dialog").getByRole("button", { name: "Code Breaker" }).click();
  await a.getByRole("dialog").getByRole("button", { name: "Create private room" }).click();
  await expect(a).toHaveURL(/\/room\//); await a.waitForTimeout(500); await snap(a, "05-lobby");
});

test("code breaker + hangman", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Code Breaker", async (d) => { await d.getByRole("radio", { name: "Colours" }).click(); });
  await readyBoth(alice, bob);
  await tap(alice, ["sym-0", "sym-1", "sym-2"]); await snap(alice, "10-codebreaker-setter");
  await tap(alice, ["sym-3"]); await alice.getByRole("button", { name: "Lock my code" }).click();
  for (const g of [["sym-3", "sym-2", "sym-1", "sym-0"], ["sym-0", "sym-1", "sym-4", "sym-5"]]) {
    await tap(bob, g); await bob.getByRole("button", { name: "Try this code" }).click(); await bob.waitForTimeout(400);
  }
  await tap(bob, ["sym-0", "sym-2"]); await snap(bob, "11-codebreaker-guesser"); await snap(alice, "12-codebreaker-watching"); await done(alice, bob);

  const h = await pair(browser, "Hangman");
  await readyBoth(h.alice, h.bob);
  await h.alice.getByLabel("Secret word or phrase").fill("ice cream"); await snap(h.alice, "13-hangman-setter");
  await h.alice.getByRole("button", { name: "Lock my word" }).click();
  for (const k of ["e", "z", "c", "q"]) { await h.bob.getByTestId(`key-${k}`).click(); await h.bob.waitForTimeout(350); }
  await snap(h.bob, "14-hangman");
});

test("connect four + tic tac toe + memory", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Connect Four");
  await readyBoth(alice, bob);
  for (const [p, c] of [[alice, 3], [bob, 3], [alice, 2], [bob, 4], [alice, 4], [bob, 2]] as const) {
    await expect(p.getByTestId("turn")).toContainText("Your turn"); await p.getByTestId(`col-${c}`).click(); await p.waitForTimeout(300);
  }
  await alice.waitForTimeout(600); await snap(alice, "20-connect4"); await done(alice, bob);
  const t = await pair(browser, "Tic Tac Toe");
  await readyBoth(t.alice, t.bob);
  for (const [p, c] of [[t.alice, 4], [t.bob, 0], [t.alice, 2]] as const) {
    await expect(p.getByTestId("turn")).toContainText("Your turn"); await p.getByTestId(`cell-${c}`).click(); await p.waitForTimeout(300);
  }
  await snap(t.bob, "21-tictactoe"); await done(t.alice, t.bob);
  const m = await pair(browser, "Memory Match", async (d) => { await d.getByRole("radio", { name: "8 pairs" }).click(); });
  await readyBoth(m.alice, m.bob);
  await m.alice.getByTestId("card-0").click(); await m.alice.waitForTimeout(300); await m.alice.getByTestId("card-5").click();
  await m.alice.waitForTimeout(500); await snap(m.alice, "22-memory");
});

test("number, color, word", async ({ browser }) => {
  const n = await pair(browser, "Guess the Number"); await readyBoth(n.alice, n.bob);
  await snap(n.alice, "30-number-setter");
  await n.alice.getByLabel("Secret number").fill("42");
  await n.alice.getByRole("button", { name: "Lock my number" }).click(); await n.alice.waitForTimeout(300); await snap(n.alice, "31-confirm", false);
  await n.alice.getByRole("button", { name: "Lock it" }).click();
  for (const g of ["50", "25"]) { await n.bob.getByLabel("Your guess").fill(g); await n.bob.getByRole("button", { name: "Guess", exact: true }).click(); await n.bob.waitForTimeout(400); }
  await snap(n.bob, "32-number-guesser"); await done(n.alice, n.bob);
  const c = await pair(browser, "Guess the Color"); await readyBoth(c.alice, c.bob);
  await snap(c.alice, "33-color-setter");
  await c.alice.getByLabel("HEX").fill("#2f8f6b"); await c.alice.getByRole("button", { name: "Lock my colour" }).click(); await c.alice.getByRole("button", { name: "Lock it" }).click();
  await c.bob.getByLabel("HEX").fill("#336699"); await c.bob.getByRole("button", { name: "Guess this colour" }).click(); await c.bob.waitForTimeout(400);
  await snap(c.bob, "34-color-guesser"); await done(c.alice, c.bob);
  const w = await pair(browser, "Guess the Word"); await readyBoth(w.alice, w.bob);
  await w.alice.getByLabel("Secret word").fill("apple"); await w.alice.getByRole("button", { name: "Lock my word" }).click(); await w.alice.getByRole("button", { name: "Lock it" }).click();
  for (const g of ["paper", "plane"]) { await w.bob.getByLabel("Your guess").fill(g); await w.bob.getByRole("button", { name: "Guess", exact: true }).click(); await w.bob.waitForTimeout(400); }
  await snap(w.bob, "35-word");
});

test("duels + results", async ({ browser }) => {
  const r = await pair(browser, "Rock Paper Scissors"); await readyBoth(r.alice, r.bob);
  await snap(r.alice, "40-rps");
  await r.alice.getByRole("button", { name: "Rock" }).click(); await r.bob.getByRole("button", { name: "Scissors" }).click();
  await r.alice.waitForTimeout(900); await snap(r.alice, "41-rps-reveal"); await done(r.alice, r.bob);
  const q = await pair(browser, "Quick Quiz Battle"); await readyBoth(q.alice, q.bob);
  await snap(q.alice, "42-quiz"); await done(q.alice, q.bob);
  const y = await pair(browser, "Would You Rather"); await readyBoth(y.alice, y.bob); await snap(y.alice, "43-wyr"); await done(y.alice, y.bob);
  const s = await pair(browser, "Colour Mind Meld"); await readyBoth(s.alice, s.bob); await snap(s.alice, "44-sync-color"); await done(s.alice, s.bob);

  const t = await newPlayer(browser, "Alice");
  const code = await createRoom(t, "Tic Tac Toe", "1 round");
  const token = (await state(t, code)).json.room.inviteToken as string;
  const b = await newPlayer(browser, "Bob", `/join/${token}`);
  await readyBoth(t, b);
  for (const [p, c] of [[t, 0], [b, 3], [t, 1], [b, 4], [t, 2]] as const) {
    await expect(p.getByTestId("turn")).toContainText("Your turn"); await p.getByTestId(`cell-${c}`).click(); await p.waitForTimeout(300);
  }
  await expect(t.getByTestId("winner")).toBeVisible(); await t.waitForTimeout(1200); await snap(t, "45-results");
});

test("mobile game", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Connect Four", undefined, MOBILE);
  await readyBoth(alice, bob);
  for (const [p, c] of [[alice, 3], [bob, 3], [alice, 2]] as const) {
    await expect(p.getByTestId("turn")).toContainText("Your turn"); await p.getByTestId(`col-${c}`).click(); await p.waitForTimeout(300);
  }
  await snap(bob, "50-mobile-connect4");
  const c = await pair(browser, "Code Breaker", undefined, MOBILE); await readyBoth(c.alice, c.bob);
  await tap(c.alice, ["sym-1", "sym-2", "sym-3", "sym-4"]); await c.alice.getByRole("button", { name: "Lock my code" }).click();
  await tap(c.bob, ["sym-1", "sym-3", "sym-5", "sym-7"]); await c.bob.getByRole("button", { name: "Try this code" }).click(); await c.bob.waitForTimeout(400);
  await snap(c.bob, "51-mobile-codebreaker");
});

test("light theme", async ({ browser }) => {
  const ctx = await browser.newContext(); await ctx.addInitScript(() => localStorage.setItem("dp-theme", "light"));
  const p = await ctx.newPage(); await p.goto("/"); await p.waitForTimeout(800); await snap(p, "60-light-landing", false);
  const a = await newPlayer(browser, "Alice");
  await a.context().addInitScript(() => localStorage.setItem("dp-theme", "light"));
  const code = await createRoom(a, "Hangman", "1 round");
  const token = (await state(a, code)).json.room.inviteToken as string;
  const b = await newPlayer(browser, "Bob", `/join/${token}`);
  await b.context().addInitScript(() => localStorage.setItem("dp-theme", "light"));
  await readyBoth(a, b);
  await a.getByLabel("Secret word or phrase").fill("goa trip"); await a.getByRole("button", { name: "Lock my word" }).click();
  await b.reload(); for (const k of ["o", "x"]) { await b.getByTestId(`key-${k}`).click(); await b.waitForTimeout(350); }
  await snap(b, "61-light-hangman");
  await b.getByLabel("Solve the whole word").fill("goa trip"); await b.getByRole("button", { name: "Solve" }).click();
  await expect(b.getByTestId("winner")).toBeVisible(); await b.waitForTimeout(1500); await snap(b, "62-light-results");
});

test("previews + account", async ({ browser }) => {
  const a = await newPlayer(browser, "Alice");
  await a.getByRole("button", { name: /Create private room/ }).first().click();
  await a.waitForTimeout(600); await snap(a, "70-picker", false);
  await a.getByRole("dialog").getByRole("button", { name: "Hangman" }).click(); await a.waitForTimeout(300);
  await a.getByRole("dialog").evaluate((d) => d.scrollTo(0, 9999)); await snap(a, "71-picker-selected", false);
  await a.goto("/"); await a.locator("#games").scrollIntoViewIfNeeded(); await a.waitForTimeout(500);
  await a.locator("#games").screenshot({ path: `${DIR}/72-landing-games.png` });
  await a.goto("/account"); await a.waitForTimeout(400); await snap(a, "73-account");
  await a.getByRole("button", { name: /Delete my account/ }).click(); await a.waitForTimeout(400);
  await a.getByLabel(/Type DELETE/).fill("DELETE"); await snap(a, "74-account-confirm", false);
  const m = await newPlayer(browser, "Bob", "/dashboard", MOBILE);
  await m.getByRole("button", { name: /Create private room/ }).first().click(); await m.waitForTimeout(600); await snap(m, "75-picker-mobile", false);
});

test("new board games", async ({ browser }) => {
  const l = await pair(browser, "Ludo", async (d) => { await d.getByRole("radio", { name: /4 — classic/ }).click(); });
  await readyBoth(l.alice, l.bob);
  for (let i = 0; i < 30; i++) {
    for (const p of [l.alice, l.bob]) {
      if (await p.getByTestId("roll").isEnabled()) { await p.getByTestId("roll").click(); await p.waitForTimeout(420); break; }
      const m = p.locator('[data-testid^="token-"]:enabled');
      if (await m.count()) { await m.first().click(); await p.waitForTimeout(420); break; }
    }
  }
  await l.alice.waitForTimeout(800); await snap(l.alice, "80-ludo"); await done(l.alice, l.bob);
  const s = await pair(browser, "Snakes & Ladders");
  await readyBoth(s.alice, s.bob);
  for (let i = 0; i < 8; i++) { const p = i % 2 ? s.bob : s.alice; await expect(p.getByTestId("roll")).toBeEnabled(); await p.getByTestId("roll").click(); await p.waitForTimeout(500); }
  await s.alice.waitForTimeout(900); await snap(s.alice, "81-snakes"); await done(s.alice, s.bob);
  const d = await pair(browser, "Dots and Boxes");
  await readyBoth(d.alice, d.bob);
  for (const ln of [0, 4, 20, 21, 7, 25, 13, 30, 9]) {
    await d.alice.waitForTimeout(350);
    const p = /Your turn|go again/.test((await d.alice.getByTestId("turn").textContent()) ?? "") ? d.alice : d.bob;
    await p.getByTestId(`line-${ln}`).click();
  }
  await d.bob.waitForTimeout(400); await snap(d.bob, "82-dots"); await done(d.alice, d.bob);
  const r = await pair(browser, "Reversi");
  await readyBoth(r.alice, r.bob);
  for (let i = 0; i < 6; i++) {
    const p = i % 2 ? r.bob : r.alice;
    await expect(p.getByTestId("turn")).toContainText("Your turn");
    await p.locator('[data-testid^="sq-"]:enabled').first().click(); await p.waitForTimeout(350);
  }
  await r.alice.waitForTimeout(600); await snap(r.alice, "83-reversi"); await done(r.alice, r.bob);
  const m = await pair(browser, "Ludo", undefined, MOBILE); await readyBoth(m.alice, m.bob);
  await m.alice.getByTestId("roll").click(); await m.alice.waitForTimeout(700); await snap(m.alice, "84-ludo-mobile");
});
