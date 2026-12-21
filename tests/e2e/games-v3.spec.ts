import { test, expect, type Page } from "@playwright/test";
import { newPlayer, createRoom, state, readyBoth } from "./helpers";

// Close every browser context a test opened, so idle pollers never load later tests.
test.afterEach(async ({ browser }) => { await Promise.all(browser.contexts().map((c) => c.close())); });

async function pair(browser: import("@playwright/test").Browser, game: string, configure?: (d: import("@playwright/test").Locator) => Promise<void>) {
  const alice = await newPlayer(browser, "Alice");
  const code = await createRoom(alice, game, "1 round", configure);
  const token = (await state(alice, code)).json.room.inviteToken as string;
  const bob = await newPlayer(browser, "Bob", `/join/${token}`);
  await expect(bob).toHaveURL(new RegExp(`/room/${code}$`));
  return { alice, bob, code };
}
const tap = async (p: Page, ids: string[]) => { for (const id of ids) await p.getByTestId(id).click(); };

test("Code Breaker (numbers): exact / wrong-spot feedback, sealed code, verified reveal", async ({ browser }) => {
  const { alice, bob, code } = await pair(browser, "Code Breaker");
  await readyBoth(alice, bob);
  await expect(bob.getByText(/Alice is making a secret code/)).toBeVisible();
  await tap(alice, ["sym-1", "sym-2", "sym-3", "sym-4"]);
  await alice.getByRole("button", { name: "Lock my code" }).click();
  await expect(bob.getByTestId("seal-hash")).toBeVisible();
  expect((await state(bob, code)).text).not.toContain("1234");

  await tap(bob, ["sym-1", "sym-2", "sym-4", "sym-3"]);
  await bob.getByRole("button", { name: "Try this code" }).click();
  const row = bob.getByTestId("cb-row-1");
  await expect(row).toHaveAttribute("data-exact", "2");
  await expect(row).toHaveAttribute("data-partial", "2");
  await bob.waitForTimeout(300);
  await tap(bob, ["sym-1", "sym-2", "sym-3", "sym-4"]);
  await bob.getByRole("button", { name: "Try this code" }).click();
  await expect(bob.getByTestId("winner")).toHaveText("You win!");
  await expect(alice.getByTestId("winner")).toHaveText("Bob wins");
  await expect(bob.getByTestId("verify-badge")).toHaveText("VERIFIED");
});

test("Code Breaker (colours): colour palette and pegs", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Code Breaker", async (d) => { await d.getByRole("radio", { name: "Colours" }).click(); });
  await readyBoth(alice, bob);
  await tap(alice, ["sym-0", "sym-1", "sym-2", "sym-3"]);
  await expect(alice.getByTestId("sym-0")).toBeDisabled();            // repeats off: used colours disable for the setter
  await alice.getByRole("button", { name: "Lock my code" }).click();
  await tap(bob, ["sym-3", "sym-2", "sym-1", "sym-0"]);
  await bob.getByRole("button", { name: "Try this code" }).click();
  await expect(bob.getByTestId("cb-row-1")).toHaveAttribute("data-partial", "4");
  await bob.screenshot({ path: "test-results/codebreaker-colors.png", fullPage: true });
});

test("Hangman: letters reveal, misses cost hearts, solve wins", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Hangman");
  await readyBoth(alice, bob);
  await alice.getByLabel("Secret word or phrase").fill("ice cream");
  await alice.getByRole("button", { name: "Lock my word" }).click();
  await expect(bob.getByTestId("mask")).toBeVisible();
  await bob.getByTestId("key-e").click();
  await expect(bob.getByTestId("mask")).toHaveAttribute("aria-label", /Word: blank blank e/);
  await expect(alice.getByTestId("mask")).toHaveAttribute("aria-label", /blank blank e/);   // setter watches live
  await bob.waitForTimeout(250);
  await bob.getByTestId("key-z").click();
  await expect(bob.getByTestId("lives")).toHaveAttribute("aria-label", "6 of 7 lives left");
  await bob.screenshot({ path: "test-results/hangman.png", fullPage: true });
  await bob.waitForTimeout(250);
  await bob.getByLabel("Solve the whole word").fill("ice cream");
  await bob.getByRole("button", { name: "Solve" }).click();
  await expect(bob.getByTestId("winner")).toHaveText("You win!");
});

test("Connect Four: gravity, turns, four in a row", async ({ browser }) => {
  const { alice, bob } = await pair(browser, "Connect Four");
  await readyBoth(alice, bob);
  const drop = async (p: Page, other: Page, col: number, last = false) => {
    await expect(p.getByTestId("turn")).toContainText("Your turn");
    await p.getByTestId(`col-${col}`).click();
    if (!last) await expect(other.getByTestId("turn")).toContainText("Your turn");
  };
  await expect(bob.getByTestId("col-0")).toBeDisabled();
  for (let i = 0; i < 3; i++) { await drop(alice, bob, 0); await drop(bob, alice, 1); }
  await alice.screenshot({ path: "test-results/connect4.png", fullPage: true });
  await drop(alice, bob, 0, true);
  await expect(alice.getByTestId("winner")).toHaveText("You win!");
  await expect(bob.getByTestId("winner")).toHaveText("Alice wins");
});
