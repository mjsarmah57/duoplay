import { test, expect } from "@playwright/test";
import { newPlayer, createRoom, state, readyBoth } from "./helpers";

test.afterEach(async ({ browser }) => { await Promise.all(browser.contexts().map((c) => c.close())); });

test("delete account: confirmation required, game forfeited, session ended, opponent keeps history", async ({ browser }) => {
  const alice = await newPlayer(browser, "Alice");
  const code = await createRoom(alice, "Tic Tac Toe", "1 round");
  const token = (await state(alice, code)).json.room.inviteToken as string;
  const bob = await newPlayer(browser, "Bob", `/join/${token}`);
  await readyBoth(alice, bob);

  // Bob opens his account from the header and deletes it mid-game
  await bob.goto("/dashboard");
  await bob.getByRole("link", { name: "Your account" }).click();
  await expect(bob).toHaveURL(/\/account$/);
  await bob.getByRole("button", { name: /Delete my account/ }).click();
  const dialog = bob.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Delete my account" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/Type DELETE/).fill("delete");          // typed lowercase: upper-cased for you
  await expect(confirm).toBeEnabled();

  // the API itself refuses without the confirmation word
  const bad = await bob.evaluate(async () => (await fetch("/api/account", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: "yes" }) })).status);
  expect(bad).toBe(400);

  await confirm.click();
  await expect(bob).toHaveURL(/\/$/);
  // the old session is gone: protected pages send Bob to sign in
  await bob.goto("/dashboard");
  await expect(bob).toHaveURL(/\/signin/);
  const me = await bob.evaluate(async () => (await fetch("/api/profile")).status);
  expect(me).toBe(401);

  // Alice won by forfeit, and the result names a deleted player
  await expect(alice.getByTestId("winner")).toHaveText("You win!", { timeout: 15_000 });
  await alice.goto("/history");
  await expect(alice.getByText("Deleted player").first()).toBeVisible();
});
