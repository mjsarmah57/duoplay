import { test, expect } from "@playwright/test";
import { newPlayer, createRoom, state, readyBoth } from "./helpers";

// Close every browser context a test opened, so idle pollers never load later tests.
test.afterEach(async ({ browser }) => { await Promise.all(browser.contexts().map((c) => c.close())); });

test("Guess the Number: two browsers, invite link, lock, guess, verified reveal", async ({ browser }) => {
  const alice = await newPlayer(browser, "Alice");
  const code = await createRoom(alice, "Guess the Number");
  await expect(alice.getByTestId("room-code")).toContainText(code);

  // Bob arrives through the invite link (token read the way the Copy button gets it)
  const token = (await state(alice, code)).json.room.inviteToken as string;
  const bob = await newPlayer(browser, "Bob", `/join/${token}`);
  await expect(bob).toHaveURL(new RegExp(`/room/${code}$`));
  await expect(alice.getByText("Bob")).toBeVisible(); // realtime: Alice sees Bob join

  await readyBoth(alice, bob);

  // Round 1: Alice sets, Bob guesses
  await expect(alice.getByRole("heading", { name: "Pick your secret number" })).toBeVisible();
  await expect(bob.getByText("Alice is choosing a secret")).toBeVisible();
  await alice.getByLabel("Secret number").fill("42");
  await alice.getByRole("button", { name: "Lock my number" }).click();
  await alice.getByRole("button", { name: "Lock it" }).click();
  await expect(alice.getByTestId("seal")).toBeVisible();

  // Bob receives the seal BEFORE guessing, and the answer is not in his data
  await expect(bob.getByTestId("seal-hash")).toHaveText(/^[0-9a-f]{64}$/);
  const sealSeenByBob = await bob.getByTestId("seal-hash").textContent();
  const bobView = await state(bob, code);
  expect(bobView.json.session.rounds[0].reveal).toBeNull();
  expect(bobView.json.session.rounds[0].commitment.hash).toBe(sealSeenByBob);

  // Alice can't change her answer through the API either
  const relock = await alice.request.post(`/api/rounds/${bobView.json.session.rounds[0].id}/lock`, { data: { answer: "7" }, headers: { origin: "http://localhost:3100" } });
  expect(relock.status()).toBe(409);
  expect((await relock.json()).error.code).toBe("ALREADY_LOCKED");

  const guess = async (v: string, expectText: RegExp) => {
    await bob.getByLabel("Your guess").fill(v);
    await bob.getByRole("button", { name: "Guess", exact: true }).click();
    await expect(bob.getByTestId("guess-history").locator("li").first()).toContainText(expectText);
    await bob.waitForTimeout(350);
  };
  await guess("50", /Too high/);
  // Alice sees the attempt count but not the guess
  await expect(alice.getByText("Attempt 1 of 7 used")).toBeVisible();
  expect((await state(alice, code)).json.session.rounds[0].moves).toBeNull();
  await guess("25", /Too low/);
  await expect(bob.getByText(/between\s*26\s*and\s*49/)).toBeVisible();

  // Refresh mid-round: nothing resets
  await bob.reload();
  await expect(bob.getByTestId("attempts-left")).toHaveText("5 attempts left");
  await bob.getByLabel("Your guess").fill("42");
  await bob.getByRole("button", { name: "Guess", exact: true }).click(); // correct → match over

  // Results with in-browser verification on both sides
  for (const [p, headline] of [[bob, "You win!"], [alice, "Bob wins"]] as const) {
    await expect(p.getByTestId("winner")).toHaveText(headline);
    await expect(p.getByTestId("verify-badge")).toHaveText("VERIFIED");
  }
  await bob.getByRole("button", { name: "Show proof" }).click();
  await expect(bob.getByText(/Matches — received/)).toBeVisible();
  await bob.screenshot({ path: "test-results/number-results.png", fullPage: true });
});

test("Guess the Color: palette/hex guessing with similarity, best of 3 continues to round 2", async ({ browser }) => {
  const alice = await newPlayer(browser, "Asha");
  const code = await createRoom(alice, "Guess the Color", "Best of 3");
  const bob = await newPlayer(browser, "Rahul", `/join?code=${code}`);
  await bob.getByRole("button", { name: "Join room" }).click();
  await expect(bob).toHaveURL(new RegExp(`/room/${code}$`));
  await readyBoth(alice, bob);

  await alice.getByLabel("HEX").fill("#8b5cf6");
  await alice.getByRole("button", { name: "Lock my colour" }).click();
  await alice.getByRole("button", { name: "Lock it" }).click();
  await expect(bob.getByTestId("seal-hash")).toBeVisible();

  await bob.getByLabel("HEX").fill("#000000");
  await bob.getByRole("button", { name: "Guess this colour" }).click();
  await expect(bob.getByTestId("guess-history")).toContainText("Distance");
  await expect(bob.getByTestId("guess-history")).toContainText("R↑ G↑ B↑");
  await bob.waitForTimeout(350);
  await bob.getByLabel("HEX").fill("#8a5cf0");
  await bob.getByRole("button", { name: "Guess this colour" }).click();

  // Round 2 starts with roles swapped; previous round shows VERIFIED
  await expect(bob.getByRole("heading", { name: "Pick your secret colour" })).toBeVisible();
  await expect(alice.getByText("Rahul is choosing a secret")).toBeVisible();
  await expect(alice.getByTestId("prev-round").getByTestId("verify-badge")).toHaveText("VERIFIED");
  await alice.screenshot({ path: "test-results/color-round2.png", fullPage: true });
});

test("security at the HTTP layer: outsiders, forged ids, cross-origin", async ({ browser }) => {
  const alice = await newPlayer(browser, "Alice");
  const code = await createRoom(alice, "Guess the Number");
  const eve = await newPlayer(browser, "Eve");

  expect((await state(eve, code)).status).toBe(404); // tampered room code
  const anon = await browser.newContext();
  expect((await anon.request.get(`/api/rooms/${code}/state`)).status()).toBe(401);

  const forged = await alice.request.post(`/api/rooms`, { data: { gameType: "number", bestOf: 3, hostId: "00000000-0000-0000-0000-000000000000" } });
  expect(forged.status()).toBe(400);

  const csrf = await alice.request.post(`/api/rooms`, { data: { gameType: "number", bestOf: 3 }, headers: { origin: "https://evil.example" } });
  expect(csrf.status()).toBe(403);
});

test("mobile layout renders the lobby", async ({ browser }) => {
  const p = await newPlayer(browser, "Phone", "/dashboard", { width: 390, height: 844 });
  await createRoom(p, "Guess the Number");
  await expect(p.getByText("Waiting for player 2")).toBeVisible();
  await p.screenshot({ path: "test-results/mobile-lobby.png", fullPage: true });
});
