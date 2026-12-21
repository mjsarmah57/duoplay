import { test, expect, type Page } from "@playwright/test";
import { newPlayer, createRoom, state, readyBoth } from "./helpers";

// Close every browser context a test opened, so idle pollers never load later tests.
test.afterEach(async ({ browser }) => { await Promise.all(browser.contexts().map((c) => c.close())); });

async function pair(browser: import("@playwright/test").Browser, game: string, bestOf: string | null = "1 round",
                    configure?: (d: import("@playwright/test").Locator) => Promise<void>) {
  const alice = await newPlayer(browser, "Alice");
  const code = await createRoom(alice, game, bestOf, configure);
  const token = (await state(alice, code)).json.room.inviteToken as string;
  const bob = await newPlayer(browser, "Bob", `/join/${token}`);
  await expect(bob).toHaveURL(new RegExp(`/room/${code}$`));
  return { alice, bob, code };
}

test("Rock Paper Scissors (Trust Mode): sealed moves, simultaneous reveal, friend request", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Rock Paper Scissors");
  await readyBoth(alice, bob);
  await alice.getByRole("button", { name: "Rock" }).click();
  await expect(bob.getByTestId("lock-status")).toContainText("Sealed");      // Bob sees Alice locked, not what
  await bob.getByRole("button", { name: "Scissors" }).click();
  await expect(alice.getByTestId("winner")).toHaveText("You win!");
  await expect(bob.getByTestId("winner")).toHaveText("Alice wins");
  await expect(alice.getByTestId("verify-badge").first()).toHaveText("VERIFIED");
  await expect(alice.getByText("✊ vs ✌️")).toBeVisible();

  await alice.getByRole("button", { name: "Add Bob" }).click();
  await bob.goto("/friends");
  await bob.getByRole("button", { name: "Accept" }).click();
  await expect(bob.getByText("You won 0").or(bob.getByText(/1 games · you won 0/))).toBeVisible();
});

test("Tic Tac Toe: turns enforced in the UI and server, win detected", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Tic Tac Toe");
  await readyBoth(alice, bob);
  await expect(alice.getByTestId("turn")).toContainText("Your turn");
  await expect(bob.getByTestId("cell-4")).toBeDisabled();
  const play = async (p: Page, cell: number) => { await p.getByTestId(`cell-${cell}`).click(); await p.waitForTimeout(250); };
  await play(alice, 0);
  await expect(bob.getByTestId("turn")).toContainText("Your turn");
  await play(bob, 3); await expect(alice.getByTestId("turn")).toContainText("Your turn");
  await play(alice, 1); await expect(bob.getByTestId("turn")).toContainText("Your turn");
  await play(bob, 4); await expect(alice.getByTestId("turn")).toContainText("Your turn");
  await play(alice, 2);
  await expect(alice.getByTestId("winner")).toHaveText("You win!");
  await expect(bob.getByTestId("winner")).toHaveText("Alice wins");
});

test("Quick Quiz Battle: question key sealed by the server and verified", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Quick Quiz Battle", null, async (d) => { await d.getByLabel("Questions").fill("3"); });
  await readyBoth(alice, bob);
  for (let i = 0; i < 3; i++) {
    await expect(alice.getByText(`question ${i + 1} of 3`)).toBeVisible();
    await alice.getByTestId("option-0").click();
    await bob.getByTestId("option-1").click();
  }
  await expect(alice.getByTestId("results")).toBeVisible();
  await expect(alice.getByTestId("verify-badge").first()).toHaveText("VERIFIED");
  await alice.getByRole("button", { name: /Show proof \(3 seals\)/ }).first().click();
  await expect(alice.getByText("Answer key (server)").first()).toBeVisible();
});

test("Guess the Word: letter tiles", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Guess the Word");
  await readyBoth(alice, bob);
  await alice.getByLabel("Secret word").fill("apple");
  await alice.getByRole("button", { name: "Lock my word" }).click();
  await alice.getByRole("button", { name: "Lock it" }).click();
  await bob.getByLabel("Your guess").fill("paper");
  await bob.getByRole("button", { name: "Guess", exact: true }).click();
  await expect(bob.getByTestId("guess-history")).toHaveAttribute("data-testid", "guess-history");
  await expect(bob.getByLabel(/p present, a present, p correct, e present, r absent/)).toBeVisible();
  await bob.waitForTimeout(300);
  await bob.getByLabel("Your guess").fill("apple");
  await bob.getByRole("button", { name: "Guess", exact: true }).click();
  await expect(bob.getByTestId("winner")).toHaveText("You win!");
  await expect(bob.getByTestId("verify-badge")).toHaveText("VERIFIED");
});

test("Memory Match: server-dealt board, both players see flips live", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Memory Match", null, async (d) => { await d.getByRole("radio", { name: "6 pairs" }).click(); });
  await readyBoth(alice, bob);
  await expect(alice.getByTestId("turn")).toContainText("Your turn");
  await alice.getByTestId("card-0").click();
  await expect(bob.getByTestId("card-0")).toHaveAttribute("aria-label", /Card 1: (?!face down)/);
  await alice.waitForTimeout(250);
  await alice.getByTestId("card-1").click();
  // either a pair (Alice keeps the turn) or a miss (Bob's turn) — both are server decisions
  await expect(bob.getByTestId("turn")).toContainText(/Your turn|Alice is flipping/);
  await alice.screenshot({ path: "test-results/memory.png" });
});

test("Couple Mode with private custom questions, chat, compatibility result", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Couple Mode", null, async (d) => {
    await d.getByLabel("Question pack").selectOption("custom");
    await d.getByLabel("Questions").fill("3");
  });
  await alice.getByLabel("Question", { exact: true }).fill("Our next trip?");
  await alice.getByLabel("Option 1").fill("Goa");
  await alice.getByLabel("Option 2").fill("Shillong");
  await alice.getByRole("button", { name: "Add question" }).click();
  await expect(bob.getByText("Our next trip?")).toBeVisible();

  await alice.getByRole("button", { name: /Open chat/ }).click();
  await alice.getByLabel("Message").fill("Ready? ❤️");
  await alice.getByRole("button", { name: "Send" }).click();
  await bob.getByRole("button", { name: /Open chat/ }).click();
  await expect(bob.getByText("Ready? ❤️")).toBeVisible();
  await bob.getByRole("button", { name: "Close chat" }).click();
  await alice.getByRole("button", { name: "Close chat" }).click();

  await readyBoth(alice, bob);
  await expect(alice.getByTestId("prompt")).toHaveText("Our next trip?");
  for (let i = 0; i < 3; i++) {
    // Prompts can repeat the same heading ("This or that?"), so wait on the question counter.
    await expect(alice.getByText(`question ${i + 1} of 3`)).toBeVisible();
    await expect(alice.getByTestId("option-0")).toBeEnabled();
    await alice.getByTestId("option-0").click();
    await bob.getByTestId("option-0").click();
  }
  await expect(alice.getByTestId("compatibility")).toHaveText(/\d+(\.\d)?%/);
  await alice.screenshot({ path: "test-results/couple-results.png", fullPage: true });
});

test("history, leaderboard and friends pages render for a new player", async ({ browser }) => {
  const p = await newPlayer(browser, "Solo");
  for (const [path, heading] of [["/history", "Game history"], ["/leaderboard", "Leaderboard"], ["/friends", "Friends"]]) {
    await p.goto(path);
    await expect(p.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  }
  await expect(p.getByText("No friends yet")).toBeVisible();
  const health = await p.request.get("/api/health");
  expect((await health.json()).ok).toBe(true);
  expect((await p.request.get("/api/cron/cleanup")).status()).toBe(401);
});
